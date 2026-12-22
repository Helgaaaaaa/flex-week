package ru.flexweek.planner;

import android.app.Activity;
import io.appmetrica.analytics.AppMetrica;
import io.appmetrica.analytics.AppMetricaConfig;
import java.util.HashMap;
import java.util.Map;

/** SDK activation occurs only after the server authorizes this consent revision. */
public final class AppMetricaTransport {
    private static boolean initialized;
    private static boolean sending;
    public static synchronized void start(Activity activity){
        if(!initialized){
            AppMetricaConfig config=AppMetricaConfig.newConfigBuilder(BuildConfig.APPMETRICA_SDK_ID)
                .withLocationTracking(false)
                .withCrashReporting(false)
                .withNativeCrashReporting(false)
                .withRevenueAutoTrackingEnabled(false)
                .withAppOpenTrackingEnabled(false)
                .withSessionsAutoTrackingEnabled(false)
                .withDataSendingEnabled(true)
                .build();
            AppMetrica.activate(activity.getApplicationContext(),config);
            initialized=true;
        }else AppMetrica.setDataSendingEnabled(true);
        sending=true;
    }
    public static synchronized void stop(){
        if(initialized)AppMetrica.setDataSendingEnabled(false);
        sending=false;
    }
    public static synchronized void event(String name,int seconds,String date,String eventId){
        if(!sending)return;
        Map<String,Object> fields=new HashMap<>();
        if(name.equals("personal_screen_time")){
            fields.put("duration_sec",seconds);fields.put("day_msk",date);fields.put("interval_id",eventId);
        }
        if(name.startsWith("planned_session_done")){
            fields.put("from_recommendation",name.endsWith("_recommended"));name="planned_session_done";
        }
        AppMetrica.reportEvent(name,fields);
        AppMetrica.sendEventsBuffer();
    }
}
