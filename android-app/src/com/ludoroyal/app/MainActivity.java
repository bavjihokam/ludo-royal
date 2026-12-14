package com.ludoroyal.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends Activity {

    private static final String APP_URL = "https://ludo-royal-blue.vercel.app";
    private static final String ALLOWED_HOST = "ludo-royal-blue.vercel.app";
    private static final int APP_VERSION_CODE = 6;
    private static final int REQ_AUDIO_PERMISSION = 1001;
    private static final int REQ_NOTIF_PERMISSION = 1002;
    private static final String NOTIF_CHANNEL_ID = "ludo_royal_alerts";

    private FrameLayout rootContainer;
    private WebView webView;
    private LinearLayout splashOverlay;
    private LinearLayout errorOverlay;
    private TextView offlineBanner;
    private ProgressBar loadingBar;

    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;
    private PermissionRequest pendingWebPermission;
    private long lastBackPressMs = 0L;
    private boolean pageLoadedOnce = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            // 1. Build layout & call setContentView() FIRST so DecorView is initialized before InsetsController
            buildLayout();
            configureWindowAndStatusBar();
            setupKeyboardAndSystemInsets();
            configureWebView();
            registerNetworkMonitor();
            checkForAppUpdates();

            // Safety guard: never leave splash stuck forever
            rootContainer.postDelayed(() -> {
                if (splashOverlay != null && splashOverlay.getVisibility() == View.VISIBLE) {
                    splashOverlay.setVisibility(View.GONE);
                }
            }, 6500);

            if (savedInstanceState != null) {
                webView.restoreState(savedInstanceState);
            } else {
                webView.loadUrl(APP_URL);
            }
        } catch (Throwable t) {
            showFatalError(t);
        }
    }

    private void showFatalError(Throwable t) {
        try {
            ScrollView sv = new ScrollView(this);
            sv.setBackgroundColor(Color.parseColor("#070B1A"));
            LinearLayout box = new LinearLayout(this);
            box.setOrientation(LinearLayout.VERTICAL);
            box.setPadding(dp(20), dp(40), dp(20), dp(24));

            TextView h = new TextView(this);
            h.setText("Ludo Royal Startup Error");
            h.setTextSize(20f);
            h.setTypeface(Typeface.DEFAULT_BOLD);
            h.setTextColor(Color.parseColor("#F5C451"));
            box.addView(h);

            StringWriter sw = new StringWriter();
            t.printStackTrace(new PrintWriter(sw));
            TextView details = new TextView(this);
            details.setText(sw.toString());
            details.setTextSize(12f);
            details.setTextColor(Color.WHITE);
            details.setPadding(0, dp(12), 0, dp(16));
            box.addView(details);

            Button openBrowser = new Button(this);
            openBrowser.setText("Open Ludo Royal in Browser");
            openBrowser.setOnClickListener(v -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APP_URL)));
                } catch (Exception ignored) {
                }
            });
            box.addView(openBrowser);

            sv.addView(box);
            setContentView(sv);
        } catch (Throwable ignored) {
        }
    }

    private void configureWindowAndStatusBar() {
        try {
            Window window = getWindow();
            if (window == null) return;
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            window.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
            window.setStatusBarColor(Color.parseColor("#070B1A"));
            window.setNavigationBarColor(Color.parseColor("#070B1A"));
            window.setSoftInputMode(
                    WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
                            | WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN
            );

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                window.setDecorFitsSystemWindows(false);
                if (rootContainer != null) {
                    rootContainer.post(() -> {
                        try {
                            WindowInsetsController controller = window.getInsetsController();
                            if (controller != null) {
                                controller.setSystemBarsAppearance(
                                        0,
                                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                                );
                            }
                        } catch (Throwable ignored) {
                        }
                    });
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void buildLayout() {
        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(Color.parseColor("#070B1A"));
        rootContainer.setFitsSystemWindows(false);

        // Main WebView
        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#070B1A"));
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        rootContainer.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        // Top subtle gold loading progress bar
        loadingBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        loadingBar.setMax(100);
        loadingBar.setVisibility(View.GONE);
        FrameLayout.LayoutParams barParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(3),
                Gravity.TOP
        );
        rootContainer.addView(loadingBar, barParams);

        // Branded Royal Splash Overlay (8dp grid)
        splashOverlay = new LinearLayout(this);
        splashOverlay.setOrientation(LinearLayout.VERTICAL);
        splashOverlay.setGravity(Gravity.CENTER);
        splashOverlay.setBackgroundColor(Color.parseColor("#070B1A"));
        splashOverlay.setPadding(dp(24), dp(24), dp(24), dp(24));

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher);
        LinearLayout.LayoutParams logoParams = new LinearLayout.LayoutParams(dp(96), dp(96));
        logoParams.bottomMargin = dp(16);
        splashOverlay.addView(logo, logoParams);

        TextView title = new TextView(this);
        title.setText("LUDO ROYAL");
        title.setTextSize(28f);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(Color.parseColor("#F5C451"));
        title.setGravity(Gravity.CENTER);
        splashOverlay.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("Multiplayer Royal Arena");
        subtitle.setTextSize(14f);
        subtitle.setTextColor(Color.parseColor("#CBD5E1"));
        subtitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        subParams.topMargin = dp(8);
        subParams.bottomMargin = dp(24);
        splashOverlay.addView(subtitle, subParams);

        ProgressBar spinner = new ProgressBar(this);
        spinner.setIndeterminate(true);
        splashOverlay.addView(spinner);

        rootContainer.addView(splashOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        // Offline / Error Retry Overlay (48dp button, 16dp margins, high contrast)
        errorOverlay = new LinearLayout(this);
        errorOverlay.setOrientation(LinearLayout.VERTICAL);
        errorOverlay.setGravity(Gravity.CENTER);
        errorOverlay.setBackgroundColor(Color.parseColor("#070B1A"));
        errorOverlay.setPadding(dp(24), dp(24), dp(24), dp(24));
        errorOverlay.setVisibility(View.GONE);

        TextView errTitle = new TextView(this);
        errTitle.setText("Connection Lost");
        errTitle.setTextSize(22f);
        errTitle.setTypeface(Typeface.DEFAULT_BOLD);
        errTitle.setTextColor(Color.WHITE);
        errTitle.setGravity(Gravity.CENTER);
        errorOverlay.addView(errTitle);

        TextView errDesc = new TextView(this);
        errDesc.setText("Please check your internet connection and try again.");
        errDesc.setTextSize(14f);
        errDesc.setTextColor(Color.parseColor("#CBD5E1"));
        errDesc.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams errDescParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        errDescParams.topMargin = dp(8);
        errDescParams.bottomMargin = dp(24);
        errorOverlay.addView(errDesc, errDescParams);

        Button retryBtn = new Button(this);
        retryBtn.setText("Retry Connection");
        retryBtn.setAllCaps(false);
        retryBtn.setTextSize(16f);
        retryBtn.setTypeface(Typeface.DEFAULT_BOLD);
        retryBtn.setTextColor(Color.parseColor("#070B1A"));
        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(Color.parseColor("#F5C451"));
        btnBg.setCornerRadius(dp(12));
        retryBtn.setBackground(btnBg);
        retryBtn.setOnClickListener(v -> {
            errorOverlay.setVisibility(View.GONE);
            splashOverlay.setVisibility(View.VISIBLE);
            webView.reload();
        });
        LinearLayout.LayoutParams retryParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(48)
        );
        errorOverlay.addView(retryBtn, retryParams);

        Button offlineBtn = new Button(this);
        offlineBtn.setText("Play Offline Mode (No Internet)");
        offlineBtn.setAllCaps(false);
        offlineBtn.setTextSize(15f);
        offlineBtn.setTypeface(Typeface.DEFAULT_BOLD);
        offlineBtn.setTextColor(Color.WHITE);
        GradientDrawable offBg = new GradientDrawable();
        offBg.setColor(Color.parseColor("#1E293B"));
        offBg.setStroke(dp(1), Color.parseColor("#F5C451"));
        offBg.setCornerRadius(dp(12));
        offlineBtn.setBackground(offBg);
        offlineBtn.setOnClickListener(v -> {
            errorOverlay.setVisibility(View.GONE);
            webView.getSettings().setCacheMode(WebSettings.LOAD_CACHE_ELSE_NETWORK);
            webView.loadUrl(APP_URL + "/offline");
        });
        LinearLayout.LayoutParams offParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(48)
        );
        offParams.topMargin = dp(12);
        errorOverlay.addView(offlineBtn, offParams);

        rootContainer.addView(errorOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        // Floating Non-Intrusive Offline Reconnect Banner
        offlineBanner = new TextView(this);
        offlineBanner.setText("No Internet — Reconnecting...");
        offlineBanner.setTextSize(12f);
        offlineBanner.setTypeface(Typeface.DEFAULT_BOLD);
        offlineBanner.setTextColor(Color.WHITE);
        offlineBanner.setGravity(Gravity.CENTER);
        offlineBanner.setBackgroundColor(Color.parseColor("#DC2626"));
        offlineBanner.setPadding(dp(12), dp(6), dp(12), dp(6));
        offlineBanner.setVisibility(View.GONE);
        FrameLayout.LayoutParams bannerParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP
        );
        rootContainer.addView(offlineBanner, bannerParams);

        setContentView(rootContainer);
    }

    private void registerNetworkMonitor() {
        try {
            connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (connectivityManager == null) return;
            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    runOnUiThread(() -> {
                        if (offlineBanner != null) offlineBanner.setVisibility(View.GONE);
                        if (errorOverlay != null && errorOverlay.getVisibility() == View.VISIBLE && webView != null) {
                            errorOverlay.setVisibility(View.GONE);
                            webView.reload();
                        }
                    });
                }

                @Override
                public void onLost(Network network) {
                    runOnUiThread(() -> {
                        if (offlineBanner != null) offlineBanner.setVisibility(View.VISIBLE);
                    });
                }
            };
            connectivityManager.registerDefaultNetworkCallback(networkCallback);
        } catch (Exception ignored) {
        }
    }

    /**
     * Ensures the WebView ALWAYS respects system bars AND smoothly resizes up
     * when the soft keyboard opens on Android 7 through Android 15/16 (including ColorOS/MIUI).
     */
    private void setupKeyboardAndSystemInsets() {
        rootContainer.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets sysBars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                );
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                int bottom = Math.max(sysBars.bottom, ime.bottom);
                view.setPadding(sysBars.left, sysBars.top, sysBars.right, bottom);
                if (ime.bottom > 0) {
                    scrollFocusedInputIntoView();
                }
                return WindowInsets.CONSUMED;
            } else {
                int left = insets.getSystemWindowInsetLeft();
                int top = insets.getSystemWindowInsetTop();
                int right = insets.getSystemWindowInsetRight();
                int bottom = insets.getSystemWindowInsetBottom();
                view.setPadding(left, top, right, bottom);
                if (bottom > dp(120)) {
                    scrollFocusedInputIntoView();
                }
                return insets.consumeSystemWindowInsets();
            }
        });

        // Fallback listener for older OEM Android WebViews (API < 30)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            rootContainer.getViewTreeObserver().addOnGlobalLayoutListener(() -> {
                Rect visibleFrame = new Rect();
                rootContainer.getWindowVisibleDisplayFrame(visibleFrame);
                int screenHeight = rootContainer.getRootView().getHeight();
                int keypadHeight = screenHeight - visibleFrame.bottom;
                int desiredBottom = keypadHeight > screenHeight * 0.15 ? keypadHeight : 0;
                if (rootContainer.getPaddingBottom() != desiredBottom) {
                    rootContainer.setPadding(
                            rootContainer.getPaddingLeft(),
                            rootContainer.getPaddingTop(),
                            rootContainer.getPaddingRight(),
                            desiredBottom
                    );
                    if (desiredBottom > 0) {
                        scrollFocusedInputIntoView();
                    }
                }
            });
        }
    }

    private void scrollFocusedInputIntoView() {
        if (webView == null) return;
        webView.postDelayed(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "(function(){var el=document.activeElement;if(el && (el.tagName==='INPUT'||el.tagName==='TEXTAREA')){el.scrollIntoView({behavior:'smooth',block:'center'});}})();",
                        null
                );
            }
        }, 120);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        // Expose native Android Haptics, Share Sheet & Notification Bridge to Ludo Royal web app
        webView.addJavascriptInterface(new NativeBridge(), "LudoRoyalNative");
        ensureNotificationChannel();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";

                // Keep Ludo Royal app navigation inside WebView
                if (("https".equals(scheme) || "http".equals(scheme)) && ALLOWED_HOST.equals(host)) {
                    return false;
                }

                // Open UPI apps, WhatsApp share, tel, mailto, or external links natively
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                    startActivity(intent);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "No app found to open link", Toast.LENGTH_SHORT).show();
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageLoadedOnce = true;
                if (splashOverlay.getVisibility() == View.VISIBLE) {
                    splashOverlay.animate().alpha(0f).setDuration(240).withEndAction(() -> {
                        splashOverlay.setVisibility(View.GONE);
                        splashOverlay.setAlpha(1f);
                    }).start();
                }
                errorOverlay.setVisibility(View.GONE);
                loadingBar.setVisibility(View.GONE);
                CookieManager.getInstance().flush();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request != null && request.isForMainFrame()) {
                    splashOverlay.setVisibility(View.GONE);
                    errorOverlay.setVisibility(View.VISIBLE);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (pageLoadedOnce) {
                    loadingBar.setProgress(newProgress);
                    loadingBar.setVisibility(newProgress < 100 ? View.VISIBLE : View.GONE);
                }
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> handleWebPermissionRequest(request));
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingWebPermission == request) {
                    pendingWebPermission = null;
                }
            }
        });
    }

    private void handleWebPermissionRequest(PermissionRequest request) {
        if (request == null) return;

        // Only grant WebRTC permissions to our own Ludo Royal origin
        Uri origin = request.getOrigin();
        String originHost = origin != null && origin.getHost() != null ? origin.getHost().toLowerCase() : "";
        boolean trusted = ALLOWED_HOST.equals(originHost)
                || "localhost".equals(originHost)
                || "127.0.0.1".equals(originHost);

        if (!trusted) {
            request.deny();
            return;
        }

        String[] requested = request.getResources();
        List<String> audioResources = new ArrayList<>();
        boolean needsAudio = false;
        for (String res : requested) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                needsAudio = true;
                audioResources.add(res);
            }
        }

        if (!needsAudio) {
            request.deny();
            return;
        }

        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            request.grant(audioResources.toArray(new String[0]));
        } else {
            // Cancel any stale pending request before prompting user
            if (pendingWebPermission != null) {
                try {
                    pendingWebPermission.deny();
                } catch (Exception ignored) {
                }
            }
            pendingWebPermission = request;
            requestPermissions(
                    new String[]{Manifest.permission.RECORD_AUDIO},
                    REQ_AUDIO_PERMISSION
            );
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_AUDIO_PERMISSION && pendingWebPermission != null) {
            PermissionRequest req = pendingWebPermission;
            pendingWebPermission = null;

            boolean granted = grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;

            if (granted) {
                try {
                    req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                } catch (Exception ignored) {
                }
            } else {
                try {
                    req.deny();
                } catch (Exception ignored) {
                }
                Toast.makeText(
                        this,
                        "Microphone permission denied. Enable Mic in App Settings for Live Voice Chat.",
                        Toast.LENGTH_LONG
                ).show();
            }
        }
    }

    private void checkForAppUpdates() {
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(APP_URL + "/api/app-version");
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(4000);
                conn.setReadTimeout(4000);
                conn.setRequestMethod("GET");
                if (conn.getResponseCode() != 200) return;

                BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
                br.close();

                JSONObject json = new JSONObject(sb.toString());
                int latestCode = json.optInt("versionCode", APP_VERSION_CODE);
                String latestName = json.optString("versionName", "");
                String changelog = json.optString("changelog", "New features & improvements available.");
                String downloadUrl = json.optString("downloadUrl", APP_URL);

                if (latestCode > APP_VERSION_CODE) {
                    runOnUiThread(() -> {
                        if (isFinishing()) return;
                        new AlertDialog.Builder(MainActivity.this)
                                .setTitle("Update Available (v" + latestName + ")")
                                .setMessage(changelog)
                                .setPositiveButton("Update Now", (d, w) -> {
                                    try {
                                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(downloadUrl)));
                                    } catch (Exception ignored) {
                                    }
                                })
                                .setNegativeButton("Later", null)
                                .show();
                    });
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    @Override
    public void onBackPressed() {
        String currentUrl = webView != null ? webView.getUrl() : null;
        if (currentUrl != null && currentUrl.contains("/game/")) {
            new AlertDialog.Builder(this)
                    .setTitle("Leave Active Match?")
                    .setMessage("Are you sure you want to go back? Your match will stay active until finished.")
                    .setPositiveButton("Leave", (d, w) -> {
                        if (webView != null && webView.canGoBack()) {
                            webView.goBack();
                        } else if (webView != null) {
                            webView.loadUrl(APP_URL);
                        }
                    })
                    .setNegativeButton("Stay in Match", null)
                    .show();
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBackPressMs < 2000) {
            super.onBackPressed();
        } else {
            lastBackPressMs = now;
            Toast.makeText(this, "Press back again to exit Ludo Royal", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (connectivityManager != null && networkCallback != null) {
            try {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            } catch (Exception ignored) {
            }
            networkCallback = null;
        }
        if (pendingWebPermission != null) {
            try {
                pendingWebPermission.deny();
            } catch (Exception ignored) {
            }
            pendingWebPermission = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null && nm.getNotificationChannel(NOTIF_CHANNEL_ID) == null) {
                    NotificationChannel ch = new NotificationChannel(
                            NOTIF_CHANNEL_ID,
                            "Ludo Royal Alerts",
                            NotificationManager.IMPORTANCE_HIGH
                    );
                    ch.setDescription("Match invites, friend messages & royal announcements");
                    nm.createNotificationChannel(ch);
                }
            } catch (Exception ignored) {
            }
        }
    }

    public class NativeBridge {
        @JavascriptInterface
        public void vibrate(int durationMs) {
            try {
                int ms = Math.max(8, Math.min(250, durationMs));
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(ms);
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void shareText(String title, String text) {
            runOnUiThread(() -> {
                try {
                    Intent sendIntent = new Intent(Intent.ACTION_SEND);
                    sendIntent.setType("text/plain");
                    sendIntent.putExtra(Intent.EXTRA_SUBJECT, title != null ? title : "Ludo Royal");
                    sendIntent.putExtra(Intent.EXTRA_TEXT, text != null ? text : APP_URL);
                    startActivity(Intent.createChooser(sendIntent, title != null ? title : "Share Ludo Royal"));
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void showNativeNotification(String title, String body) {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 33) {
                        if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIF_PERMISSION);
                            return;
                        }
                    }
                    ensureNotificationChannel();
                    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm == null) return;

                    Intent launchIntent = new Intent(MainActivity.this, MainActivity.class);
                    launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    PendingIntent pi = PendingIntent.getActivity(
                            MainActivity.this,
                            0,
                            launchIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    );

                    Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                            ? new Notification.Builder(MainActivity.this, NOTIF_CHANNEL_ID)
                            : new Notification.Builder(MainActivity.this);

                    Notification notif = builder
                            .setSmallIcon(R.mipmap.ic_launcher)
                            .setContentTitle(title != null ? title : "Ludo Royal")
                            .setContentText(body != null ? body : "New activity in Ludo Royal!")
                            .setAutoCancel(true)
                            .setContentIntent(pi)
                            .build();

                    nm.notify((int) (System.currentTimeMillis() % 100000), notif);
                } catch (Exception ignored) {
                }
            });
        }
    }
}
