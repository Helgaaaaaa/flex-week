package ru.flexweek.planner;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import javax.net.ssl.HttpsURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** Planner content stays on a local asset origin; demo metrics use an isolated native transport. */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String PREFIX = "/assets/";
    private static final String INDEX = "index.html";
    private static final String ORIGIN = "https://" + HOST;
    private static final String CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            + "img-src 'self' data:; font-src 'self'; connect-src 'self'; "
            + "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'";
    private static final String APP_PAGE = ORIGIN + PREFIX + INDEX;
    private static final String DEMO_PAGE = APP_PAGE + "?demo=1";
    private static final String METER = ORIGIN + "/__plany_stats/v1/";
    private static final String COUNT = "https://plany-flex-week.goatcounter.com/count?e=true&p=android_";
    private static final String[] EVENTS = {"demo_started", "proposal_shown", "plan_accepted"};
    private final ExecutorService meter = Executors.newSingleThreadExecutor();
    private volatile boolean demoPage;
    private volatile boolean consent;
    private volatile int consentGeneration;
    private int meterStep;
    private String metricClient;
    private static final int PICK_CALENDAR = 1042;
    private static final int MAX_CALENDAR_BYTES = 4 * 1024 * 1024;
    private WebView web;
    private boolean calendarPickerActive;

    @Override @SuppressWarnings("deprecation") protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        final FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(18, 55, 43));
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                    Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    Insets keyboard = insets.getInsets(WindowInsets.Type.ime());
                    view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
                    return WindowInsets.CONSUMED;
                }
            });
        }
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        final WebSettings settings = web.getSettings();
        // Use the real WebView engine signature without model, build, or OS version.
        final String webViewAgent = settings.getUserAgentString();
        metricClient = webViewAgent.replaceFirst("\\([^)]*\\)", "(Linux; Android; Mobile; wv)") + " Plany/1";
        settings.setUserAgentString(webViewAgent + " FlexWeekAndroid/1");
        settings.setJavaScriptEnabled(true); // Only CSP-approved, bundled scripts run.
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setGeolocationEnabled(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        WebView.setWebContentsDebuggingEnabled(false);
        CookieManager.getInstance().setAcceptCookie(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture()
                        && (APP_PAGE.equals(view.getUrl()) || DEMO_PAGE.equals(view.getUrl()))
                        && (openCalendarImport(url) || openSupportMail(url))) return true;
                return !request.isForMainFrame() || !INDEX.equals(allowedAsset(url));
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !INDEX.equals(allowedAsset(Uri.parse(url)));
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!"GET".equals(request.getMethod())) return error(405, "Method Not Allowed");
                if (!request.isForMainFrame() && request.getUrl().toString().startsWith(METER))
                    return metricResponse(request.getUrl().toString());
                return assetResponse(request.getUrl());
            }
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                return assetResponse(Uri.parse(url));
            }
        });
        setContentView(root);
        web.loadUrl(APP_PAGE);
    }

    private synchronized void resetConsent() {
        consent = false;
        consentGeneration++;
        meterStep = 0;
    }

    private void confirmDemoConsent() {
        if (web == null || !DEMO_PAGE.equals(web.getUrl()) || isFinishing() || isDestroyed()) return;
        new AlertDialog.Builder(this)
                .setTitle("Статистика учебного демо")
                .setMessage("Отправлять в GoatCounter три события учебного демо? При соединении сервис видит IP-адрес. Личные задачи, календарь и оценки сил не отправляются.")
                .setNegativeButton("Не отправлять", (dialog, which) -> notifyDemoConsent())
                .setPositiveButton("Разрешить", (dialog, which) -> {
                    if (web == null || !DEMO_PAGE.equals(web.getUrl())) return;
                    demoPage = true;
                    consent = true;
                    notifyDemoConsent();
                }).show();
    }

    private void notifyDemoConsent() {
        if (web != null && DEMO_PAGE.equals(web.getUrl()))
            web.evaluateJavascript("LaunchDemo.nativeConsent(" + consent + ")", null);
    }

    private synchronized WebResourceResponse metricResponse(String url) {
        if (url.equals(METER + "allow")) {
            runOnUiThread(this::confirmDemoConsent);
            return ok();
        }
        if (url.equals(METER + "deny")) {
            resetConsent();
            runOnUiThread(this::notifyDemoConsent);
            return ok();
        }
        if (!demoPage || !consent || meterStep >= EVENTS.length
                || !url.equals(METER + EVENTS[meterStep])) return error(403, "Forbidden");
        final String label = EVENTS[meterStep++];
        final int generation = consentGeneration;
        meter.execute(() -> {
            if (!consent || !demoPage || generation != consentGeneration) return;
            HttpsURLConnection connection = null;
            try {
                connection = (HttpsURLConnection) new URL(COUNT + label).openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(3500);
                connection.setReadTimeout(3500);
                connection.setUseCaches(false);
                connection.setRequestProperty("User-Agent", metricClient);
                final int status = connection.getResponseCode();
                android.util.Log.i("PlanyStats", "Demo counter HTTP " + status);
            } catch (IOException ignored) {
                android.util.Log.i("PlanyStats", "Demo counter unavailable: " + ignored.getClass().getSimpleName());
                // Optional telemetry never blocks or retries the offline workflow.
            } finally {
                if (connection != null) connection.disconnect();
            }
        });
        return ok();
    }

    private static WebResourceResponse ok() {
        return new WebResourceResponse("text/plain", "UTF-8", 200, "OK", headers(),
                new ByteArrayInputStream(new byte[0]));
    }

    /** Accept only an explicit navigation gesture from the packaged top-level page. */
    private boolean openCalendarImport(Uri uri) {
        if (uri == null || !"flexweek:calendar-import".equals(uri.toString())) return false;
        if (calendarPickerActive) return true;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        // File providers sometimes report an .ics file as generic octet-stream.
        intent.setType("*/*");
        try {
            calendarPickerActive = true;
            startActivityForResult(intent, PICK_CALENDAR);
        } catch (ActivityNotFoundException ignored) {
            calendarPickerActive = false;
            calendarResult(web, "", "read");
        }
        return true;
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != PICK_CALENDAR || !calendarPickerActive) return;
        calendarPickerActive = false;
        final Uri uri = data == null ? null : data.getData();
        final WebView view = web;
        if (view == null) return;
        if (resultCode != RESULT_OK || uri == null) {
            calendarResult(view, "", "cancel");
            return;
        }
        if (!"content".equals(uri.getScheme())) {
            calendarResult(view, "", "read");
            return;
        }
        new Thread(() -> {
            try (InputStream input = getContentResolver().openInputStream(uri);
                 ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                if (input == null) throw new IOException("No stream");
                byte[] buffer = new byte[8192];
                int n;
                while ((n = input.read(buffer)) != -1) {
                    if (bytes.size() + n > MAX_CALENDAR_BYTES) {
                        runOnUiThread(() -> calendarResult(view, "", "size"));
                        return;
                    }
                    bytes.write(buffer, 0, n);
                }
                final String encoded = Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP);
                runOnUiThread(() -> calendarResult(view, encoded, "ok"));
            } catch (IOException | SecurityException ignored) {
                runOnUiThread(() -> calendarResult(view, "", "read"));
            }
        }).start();
    }

    private void calendarResult(WebView view, String encoded, String result) {
        if (web != view || isFinishing() || isDestroyed() || !(APP_PAGE.equals(view.getUrl()) || DEMO_PAGE.equals(view.getUrl()))) return;
        for (int i = 0; i < encoded.length(); i += 32000) {
            // Standard Base64 alphabet cannot break out of the JavaScript string.
            String chunk = encoded.substring(i, Math.min(i + 32000, encoded.length()));
            view.evaluateJavascript("CalendarImport.nativeChunk('" + chunk + "')", null);
        }
        view.evaluateJavascript("CalendarImport.finishNative('" + result + "')", null);
    }

    /** Only an explicit tap can hand a single bare email address to the user's mail app. */
    private boolean openSupportMail(Uri uri) {
        if (uri == null || !"mailto".equals(uri.getScheme()) || uri.getFragment() != null) return false;
        String address = uri.getEncodedSchemeSpecificPart();
        if (address == null || !address.matches("[A-Za-z0-9._+-]{1,64}@[A-Za-z0-9][A-Za-z0-9.-]{0,188}\\.[A-Za-z]{2,24}")) {
            return false;
        }
        try {
            startActivity(new Intent(Intent.ACTION_SENDTO, uri));
        } catch (ActivityNotFoundException ignored) {
            Toast.makeText(this, "Почтовое приложение не найдено. Скопируй адрес поддержки.", Toast.LENGTH_LONG).show();
        }
        return true;
    }

    private static String allowedAsset(Uri url) {
        if (url != null && DEMO_PAGE.equals(url.toString())) return INDEX;
        if (url == null || !"https".equals(url.getScheme()) || !HOST.equals(url.getHost())
                || url.getPort() != -1 || url.getUserInfo() != null || url.getQuery() != null) return null;
        final String path = url.getEncodedPath();
        if (path == null || !path.startsWith(PREFIX)) return null;
        final String name = path.substring(PREFIX.length());
        return name.matches("[a-zA-Z0-9_/-]+\\.[a-zA-Z0-9]{1,6}") && mime(name) != null ? name : null;
    }

    private WebResourceResponse assetResponse(Uri url) {
        final String name = allowedAsset(url);
        if (name == null) return error(403, "Forbidden");
        try {
            if (INDEX.equals(name)) {
                try (InputStream input = getAssets().open("www/"+INDEX);
                     ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                    final byte[] buffer = new byte[8192];
                    int n;
                    while ((n = input.read(buffer)) != -1) output.write(buffer, 0, n);
                    final String html = new String(output.toByteArray(), StandardCharsets.UTF_8)
                            .replace("connect-src 'none';", "connect-src 'self';");
                    return new WebResourceResponse("text/html", "UTF-8", 200, "OK", headers(),
                            new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8)));
                }
            }
            return new WebResourceResponse(mime(name), "UTF-8", 200, "OK", headers(),
                    getAssets().open("www/" + name));
        } catch (IOException ignored) {
            return error(404, "Not Found");
        }
    }

    private static Map<String, String> headers() {
        final Map<String, String> headers = new HashMap<>();
        headers.put("Content-Security-Policy", CSP);
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Cache-Control", "no-store");
        return headers;
    }

    private static WebResourceResponse error(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason, headers(),
                new ByteArrayInputStream(reason.getBytes(StandardCharsets.UTF_8)));
    }

    private static String mime(String name) {
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".js") || name.endsWith(".mjs")) return "text/javascript";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".json")) return "application/json";
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".webp")) return "image/webp";
        if (name.endsWith(".ico")) return "image/x-icon";
        if (name.endsWith(".woff2")) return "font/woff2";
        return null;
    }

    @Override protected void onDestroy() {
        resetConsent();
        meter.shutdownNow();
        if (web != null) {
            web.stopLoading();
            if (web.getParent() instanceof FrameLayout) ((FrameLayout) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
