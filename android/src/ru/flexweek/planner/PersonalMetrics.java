package ru.flexweek.planner;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.WebView;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** First-party measurements for the personal planner; the WebView can send only fixed event names. */
final class PersonalMetrics {
    static final String PREFIX = "https://appassets.androidplatform.net/__plany_personal/v1/";
    static final String REVISION = "android-appmetrica-2026-12-22-v1";
    private static final String ENDPOINT = "https://plany-app.ru/android-stats.php";
    private static final Set<String> EVENTS = new HashSet<>(Arrays.asList("personal_task_created", "resource_checkin", "analytics_opened", "recommendation_shown", "recommendation_accepted", "recommendation_declined", "planned_session_done", "planned_session_done_recommended"));
    private final Activity activity;
    private final WebView web;
    private final SharedPreferences preferences;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final SecureRandom random = new SecureRandom();
    private volatile String token;
    private volatile long generation;
    private volatile boolean personal;
    private boolean foreground, granting, destroyed, promptOpen;
    private boolean sdkReady, consentReady, sdkChecking;
    private boolean firstInFlight, activeInFlight;
    private long started;
    private long intervalWall;
    private String lastDay = "";
    private final Runnable tick = new Runnable() {
        @Override public void run() { if (destroyed) return; flushTime(); update(); ui.postDelayed(this, 15000); }
    };

    PersonalMetrics(Activity activity, WebView web) {
        this.activity=activity; this.web=web;
        preferences=activity.getSharedPreferences("personal-metrics",Activity.MODE_PRIVATE);
        token=preferences.getString("token",null);
        if (!REVISION.equals(preferences.getString("revision",null))) token=null;
        // Reconfirm the server permission each process before invoking SDK methods.
        if(token!=null)checkPermission();
        // A grant interrupted by process death is revoked before a fresh choice.
        String pending=preferences.getString("pendingGrant",null);
        if(pending!=null)preferences.edit().remove("pendingGrant").putString("revoke",pending).commit();
        retryRevocation();
        ui.postDelayed(tick,15000);
    }
    private String id() { byte[] bytes=new byte[24]; random.nextBytes(bytes); StringBuilder result=new StringBuilder(); for(byte b:bytes) result.append(String.format(Locale.ROOT,"%02x",b&255)); return result.toString(); }
    private static String day() { return day(System.currentTimeMillis()); }
    private static String day(long millis) { SimpleDateFormat f=new SimpleDateFormat("yyyy-MM-dd",Locale.ROOT); f.setTimeZone(TimeZone.getTimeZone("Europe/Moscow")); return f.format(new Date(millis)); }
    void request(String path) {
        ui.post(()->{
            if(destroyed)return;
            if(path.equals("personal")){personal=true;checkSdkPermission();update();if(foreground&&!preferences.getBoolean("asked",false)&&token==null)ask();}
            else if(path.equals("other")){flushTime();personal=false;started=0;stopSdk();}
            else if(path.equals("status"))notifyStatus();
            else if(path.equals("allow"))ask();
            else if(path.equals("appmetrica"))askAppMetrica();
            else if(path.equals("deny"))revoke();
            else if(path.startsWith("event/") && EVENTS.contains(path.substring(6)) && personal && foreground) event(path.substring(6),0,day());
        });
    }
    private void notifyStatus() {
        if(destroyed)return;
        web.evaluateJavascript("if(window.AndroidMetrics)AndroidMetrics.status("+(token!=null&&consentReady)+","+JSONObject.quote(token==null?"":token)+","+sdkReady+")",null);
    }
    private JSONObject payload(String action,String key) throws Exception { JSONObject p=new JSONObject();p.put("action",action);p.put("token",key);p.put("revision",REVISION);return p; }
    private int postCode(JSONObject data) {
        HttpsURLConnection c=null;
        try {
            c=(HttpsURLConnection)new URL(ENDPOINT).openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(5000);c.setReadTimeout(5000);c.setRequestMethod("POST");c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("User-Agent","PlanyAndroid/1.4.6");c.setDoOutput(true);
            byte[] body=data.toString().getBytes(StandardCharsets.UTF_8);c.setFixedLengthStreamingMode(body.length);
            try(java.io.OutputStream out=c.getOutputStream()){out.write(body);}
            return c.getResponseCode();
        }catch(Exception e){return 0;}finally{if(c!=null)c.disconnect();}
    }
    private boolean post(JSONObject data){return postCode(data)==204;}
    private void checkPermission(){
        final String key=token;final long version=generation;if(key==null)return;
        worker.execute(()->{boolean ok=false;try{ok=post(payload("status",key));}catch(Exception ignored){}final boolean verified=ok;
            ui.post(()->{if(destroyed||version!=generation||!key.equals(token))return;if(verified){consentReady=true;checkSdkPermission();update();}else {consentReady=false;stopSdk();}notifyStatus();});});
    }
    private void askAppMetrica(){
        if(!consentReady||token==null||promptOpen||sdkReady)return;
        promptOpen=true;
        new AlertDialog.Builder(activity).setTitle("Отдельное согласие на AppMetrica")
            .setMessage("Разрешить дополнительно передавать статистику в ООО «Яндекс»? Состав, цели и условия обработки указаны в согласии AppMetrica. Сбор включится только при доступности разрешённого режима размещения данных.")
            .setNegativeButton("Отклонить",null).setPositiveButton("Разрешить",(d,w)->grantAppMetrica())
            .setOnDismissListener(d->promptOpen=false).show();
    }
    private void grantAppMetrica(){
        final String key=token;final long version=generation;if(key==null)return;
        worker.execute(()->{boolean ok=false;try{ok=post(payload("appmetrica-grant",key));}catch(Exception ignored){}final boolean verified=ok;
            ui.post(()->{if(destroyed||version!=generation||!key.equals(token))return;if(verified){preferences.edit().putBoolean("sdkConsent",true).commit();if(personal&&foreground)sdkReady=startSdk();}else android.widget.Toast.makeText(activity,"AppMetrica пока не доступна. Статистика в России продолжает работать.",android.widget.Toast.LENGTH_LONG).show();notifyStatus();});});
    }
    private void checkSdkPermission(){
        final String key=token;final long version=generation;
        if(key==null||sdkChecking||!personal||!foreground||!preferences.getBoolean("sdkConsent",false))return;
        sdkChecking=true;
        worker.execute(()->{boolean ok=false;try{ok=post(payload("appmetrica-status",key));}catch(Exception ignored){}final boolean verified=ok;
            ui.post(()->{sdkChecking=false;if(destroyed||version!=generation||!key.equals(token))return;if(verified&&personal&&foreground)sdkReady=startSdk();else stopSdk();notifyStatus();});});
    }
    private boolean startSdk(){
        try{Class.forName("ru.flexweek.planner.AppMetricaTransport").getMethod("start",Activity.class).invoke(null,activity);return true;}catch(Exception e){return false;}
    }
    private void stopSdk(){
        sdkReady=false;
        try{Class.forName("ru.flexweek.planner.AppMetricaTransport").getMethod("stop").invoke(null);}catch(Exception ignored){}
    }
    private void reportToSdk(String name,int seconds,String date,String eventId){
        if(!sdkReady)return;
        try{Class.forName("ru.flexweek.planner.AppMetricaTransport").getMethod("event",String.class,int.class,String.class,String.class).invoke(null,name,seconds,date,eventId);}catch(Exception ignored){}
    }
    private void ask() {
        if(token!=null||granting||destroyed||promptOpen||preferences.contains("revoke")){retryRevocation();notifyStatus();return;}
        promptOpen=true;
        new AlertDialog.Builder(activity).setTitle("Согласие на статистику приложения")
            .setMessage("Разрешить Калюжной Ольге Ивановне (ts.product.sup@yandex.ru) собирать статистику на сервере Beget в России? Передаются случайный номер согласия, IP при соединении, события, дни использования и время видимого экрана. Для AppMetrica предусмотрено отдельное разрешение. Задачи, календарь и оценки сил не передаются. Отказ не ограничивает приложение. Подробности и отзыв — в настройках и политике.")
            .setNegativeButton("Отклонить",(d,w)->{preferences.edit().putBoolean("asked",true).apply();notifyStatus();})
            .setPositiveButton("Разрешить",(d,w)->grant())
            .setOnDismissListener(d->promptOpen=false).show();
    }
    private void grant(){
        if(granting||token!=null)return;
        granting=true; final String key=id(); final long version=++generation;
        preferences.edit().putBoolean("asked",true).putString("pendingGrant",key).commit();
        worker.execute(()->{
            boolean ok=false;
            try{ok=post(payload("grant",key));}catch(Exception ignored){}
            final boolean confirmed=ok;
            ui.post(()->{
                granting=false;
                if(destroyed)return; // The next activity revokes any interrupted grant.
                if(version!=generation||!confirmed){
                    preferences.edit().remove("pendingGrant").putString("revoke",key).commit();
                    retryRevocation();
                    if(!confirmed)android.widget.Toast.makeText(activity,"Согласие не подтверждено сервером. Статистика выключена.",android.widget.Toast.LENGTH_LONG).show();
                }else {
                    token=key;
                    preferences.edit().remove("pendingGrant").putString("token",key).putString("revision",REVISION).remove("first").commit();
                    lastDay="";consentReady=true;update();
                }
                notifyStatus();
            });
        });
    }
    private void queueRevoke(String key){
        preferences.edit().putString("revoke",key).commit();retryRevocation();
    }
    private void retryRevocation(){
        final String key=preferences.getString("revoke",null);if(key==null||worker.isShutdown())return;
        worker.execute(()->{try{if(post(payload("revoke",key))&&key.equals(preferences.getString("revoke",null)))preferences.edit().remove("revoke").apply();}catch(Exception ignored){}});
    }
    private void revoke() {
        stopSdk();consentReady=false;String key=token;token=null;generation++;started=0;lastDay="";firstInFlight=false;activeInFlight=false;
        preferences.edit().remove("token").remove("first").remove("sdkConsent").remove("revision").putBoolean("asked",true).commit();
        if(key!=null)queueRevoke(key);notifyStatus();
    }
    private void event(String name,int seconds,String date){
        final String key=token;final long version=generation;if(key==null||!consentReady)return;
        final String eventId=id();
        worker.execute(()->{
            if(!key.equals(token)||version!=generation)return;
            boolean ok=false;
            try{JSONObject p=payload("event",key);p.put("id",eventId);p.put("name",name);p.put("day",date);if(seconds>0)p.put("seconds",seconds);ok=post(p);}catch(Exception ignored){}
            final boolean sent=ok;
            ui.post(()->{
                if(version!=generation||!key.equals(token))return;
                if(sent&&sdkReady)reportToSdk(name,seconds,date,eventId);
                if(name.equals("personal_first_open")){
                    firstInFlight=false;
                    if(sent)preferences.edit().putBoolean("first",true).apply();
                }
                if(name.equals("personal_active_day")){activeInFlight=false;if(sent)lastDay=date;}
            });
        });
    }
    private void update(){
        if(!foreground||!personal||token==null||!consentReady||destroyed)return;
        String now=day();
        if(!preferences.getBoolean("first",false)&&!firstInFlight){firstInFlight=true;event("personal_first_open",0,now);}
        if(!now.equals(lastDay)&&!activeInFlight){activeInFlight=true;event("personal_active_day",0,now);}
        if(started==0){started=SystemClock.elapsedRealtime();intervalWall=System.currentTimeMillis();}
    }
    private void flushTime(){
        if(started==0)return;
        long elapsed=SystemClock.elapsedRealtime()-started;started=0;
        if(token==null||!personal||elapsed<1000)return;
        // Split a visible interval at midnight Moscow time, without using wall-clock differences for duration.
        long end=intervalWall+Math.min(60000,elapsed);
        long midnight=(Math.floorDiv(intervalWall+10800000L,86400000L)+1)*86400000L-10800000L;
        int before=(int)((Math.min(end,midnight)-intervalWall)/1000);
        if(before>0)event("personal_screen_time",before,day(intervalWall));
        int after=(int)((end-Math.min(end,midnight))/1000);
        if(after>0)event("personal_screen_time",after,day(midnight));
    }
    void resume(){foreground=true;retryRevocation();if(token!=null){if(!consentReady)checkPermission();else checkSdkPermission();}update();if(personal&&!preferences.getBoolean("asked",false)&&token==null)ask();}
    void pause(){flushTime();foreground=false;}
    void pageChanged(){flushTime();personal=false;started=0;stopSdk();}
    void destroy(){pause();stopSdk();destroyed=true;ui.removeCallbacks(tick);worker.shutdown();}
}
