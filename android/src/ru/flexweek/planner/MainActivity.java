package ru.flexweek.planner;

import android.app.Activity;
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
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** An offline-only app; the HTTPS origin is resolved exclusively from the packaged assets. */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String PREFIX = "/assets/";
    private static final String INDEX = "index.html";
    private static final String ORIGIN = "https://" + HOST;
    private static final String CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            + "img-src 'self' data:; font-src 'self'; connect-src 'none'; "
            + "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'";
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
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, android.webkit.ValueCallback<Uri[]> callback,
                                                        FileChooserParams params) {
                if (view != web || !(ORIGIN + PREFIX + INDEX).equals(view.getUrl())
                        || calendarPickerActive || params.getMode() != FileChooserParams.MODE_OPEN) return false;
                boolean calendar = false;
                for (String type : params.getAcceptTypes()) {
                    if (type.contains(".ics") || type.contains("text/calendar")) calendar = true;
                }
                if (!calendar) return false;
                // The picker grants access to the selected document only. WebView file/content
                // access and Internet access stay disabled; no URI enters the page.
                callback.onReceiveValue(null);
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                // Some Android providers label an .ics file as octet-stream.
                intent.setType("*/*");
                try {
                    calendarPickerActive = true;
                    startActivityForResult(intent, PICK_CALENDAR);
                } catch (ActivityNotFoundException ignored) {
                    calendarPickerActive = false;
                    calendarResult(view, "", "read");
                }
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture()
                        && (ORIGIN + PREFIX + INDEX).equals(view.getUrl())
                        && openSupportMail(url)) return true;
                return !request.isForMainFrame() || !INDEX.equals(allowedAsset(url));
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !INDEX.equals(allowedAsset(Uri.parse(url)));
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!"GET".equals(request.getMethod())) return error(405, "Method Not Allowed");
                return assetResponse(request.getUrl());
            }
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                return assetResponse(Uri.parse(url));
            }
        });
        setContentView(root);
        web.loadUrl(ORIGIN + PREFIX + INDEX);
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != PICK_CALENDAR || !calendarPickerActive) return;
        calendarPickerActive = false;
        final Uri uri = data == null ? null : data.getData();
        final WebView view = web;
        if (resultCode != RESULT_OK || uri == null || view == null) return;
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
        if (web != view || isFinishing() || isDestroyed() || !(ORIGIN + PREFIX + INDEX).equals(view.getUrl())) return;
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
        if (web != null) {
            web.stopLoading();
            if (web.getParent() instanceof FrameLayout) ((FrameLayout) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
