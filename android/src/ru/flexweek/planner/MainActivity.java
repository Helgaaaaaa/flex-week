package ru.flexweek.planner;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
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
    private WebView web;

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
        web.setWebChromeClient(new WebChromeClient()); // Local JS confirmation/reset dialogs only.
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
