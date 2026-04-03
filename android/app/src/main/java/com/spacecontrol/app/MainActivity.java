package com.spacecontrol.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

public class MainActivity extends Activity {

    private WebView webView;
    private LinearLayout serverInputLayout;
    private EditText serverInput;
    private Button connectButton;
    private TextView errorText;

    // BURAYA DEPLOY EDILEN SUNUCU ADRESINI YAZ
    // Ornek: "https://spacecontrol-xxxx.onrender.com"
    // Bos birakirsan kullanicidan ister
    private static final String DEFAULT_SERVER = "https://spacecontrol.onrender.com";

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Fullscreen
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_FULLSCREEN,
            WindowManager.LayoutParams.FLAG_FULLSCREEN
        );
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        // Status bar
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().setStatusBarColor(Color.parseColor("#0a0a1a"));
            getWindow().setNavigationBarColor(Color.parseColor("#0a0a1a"));
        }

        // Immersive mode
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        );

        // Main layout
        LinearLayout mainLayout = new LinearLayout(this);
        mainLayout.setOrientation(LinearLayout.VERTICAL);
        mainLayout.setBackgroundColor(Color.parseColor("#0a0a1a"));
        mainLayout.setGravity(android.view.Gravity.CENTER);

        // Server input screen
        serverInputLayout = new LinearLayout(this);
        serverInputLayout.setOrientation(LinearLayout.VERTICAL);
        serverInputLayout.setGravity(android.view.Gravity.CENTER);
        serverInputLayout.setPadding(80, 0, 80, 0);

        // Title
        TextView title = new TextView(this);
        title.setText("SpaceControl");
        title.setTextColor(Color.parseColor("#00d4ff"));
        title.setTextSize(28);
        title.setGravity(android.view.Gravity.CENTER);
        title.setPadding(0, 0, 0, 20);
        serverInputLayout.addView(title);

        // Subtitle
        TextView subtitle = new TextView(this);
        subtitle.setText("Sunucu adresini gir:");
        subtitle.setTextColor(Color.parseColor("#7777aa"));
        subtitle.setTextSize(14);
        subtitle.setGravity(android.view.Gravity.CENTER);
        subtitle.setPadding(0, 0, 0, 20);
        serverInputLayout.addView(subtitle);

        // Input field
        serverInput = new EditText(this);
        serverInput.setHint("ornek: 192.168.1.100:3000");
        serverInput.setTextColor(Color.WHITE);
        serverInput.setHintTextColor(Color.parseColor("#444466"));
        serverInput.setBackgroundColor(Color.parseColor("#111133"));
        serverInput.setPadding(40, 30, 40, 30);
        serverInput.setTextSize(16);
        serverInput.setGravity(android.view.Gravity.CENTER);
        serverInput.setSingleLine(true);

        // Load saved server
        String saved = getSharedPreferences("sc", MODE_PRIVATE).getString("server", "");
        if (!saved.isEmpty()) serverInput.setText(saved);

        serverInputLayout.addView(serverInput);

        // Connect button
        connectButton = new Button(this);
        connectButton.setText("BAGLAN");
        connectButton.setTextColor(Color.WHITE);
        connectButton.setBackgroundColor(Color.parseColor("#00aad4"));
        connectButton.setPadding(40, 25, 40, 25);
        connectButton.setTextSize(16);

        LinearLayout.LayoutParams btnParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        btnParams.setMargins(0, 30, 0, 0);
        connectButton.setLayoutParams(btnParams);

        connectButton.setOnClickListener(v -> connectToServer());
        serverInputLayout.addView(connectButton);

        // Error text
        errorText = new TextView(this);
        errorText.setTextColor(Color.parseColor("#ff4444"));
        errorText.setTextSize(12);
        errorText.setGravity(android.view.Gravity.CENTER);
        errorText.setPadding(0, 15, 0, 0);
        serverInputLayout.addView(errorText);

        // Hint
        TextView hint = new TextView(this);
        hint.setText("IP adresini bilgisayarindaki\nSpaceControl ekranindan ogrenebilirsin");
        hint.setTextColor(Color.parseColor("#555577"));
        hint.setTextSize(11);
        hint.setGravity(android.view.Gravity.CENTER);
        hint.setPadding(0, 40, 0, 0);
        serverInputLayout.addView(hint);

        mainLayout.addView(serverInputLayout);

        // WebView (hidden initially)
        webView = new WebView(this);
        webView.setVisibility(View.GONE);
        webView.setBackgroundColor(Color.parseColor("#0a0a1a"));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                runOnUiThread(() -> {
                    webView.setVisibility(View.GONE);
                    serverInputLayout.setVisibility(View.VISIBLE);
                    errorText.setText("Baglanti hatasi: " + description);
                });
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                webView.setVisibility(View.VISIBLE);
                serverInputLayout.setVisibility(View.GONE);
            }
        });

        webView.setWebChromeClient(new WebChromeClient());

        LinearLayout.LayoutParams webParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.MATCH_PARENT
        );
        mainLayout.addView(webView, webParams);

        setContentView(mainLayout);

        // Auto-connect if default server is set
        if (!DEFAULT_SERVER.isEmpty()) {
            serverInput.setText(DEFAULT_SERVER);
            connectToServer();
        }
    }

    private void connectToServer() {
        String server = serverInput.getText().toString().trim();
        if (server.isEmpty()) {
            errorText.setText("Sunucu adresi girin!");
            return;
        }

        // Add protocol if missing
        if (!server.startsWith("http://") && !server.startsWith("https://")) {
            // If it looks like a local IP, use http
            if (server.matches("^\\d+\\.\\d+\\.\\d+\\.\\d+.*")) {
                server = "http://" + server;
            } else {
                server = "https://" + server;
            }
        }

        // Save server address
        getSharedPreferences("sc", MODE_PRIVATE).edit()
            .putString("server", serverInput.getText().toString().trim())
            .apply();

        String url = server + "/controller";
        errorText.setText("Baglaniyor...");
        connectButton.setEnabled(false);

        webView.loadUrl(url);

        // Re-enable button after timeout
        webView.postDelayed(() -> connectButton.setEnabled(true), 5000);
    }

    @Override
    public void onBackPressed() {
        if (webView.getVisibility() == View.VISIBLE) {
            // Go back to server input
            webView.setVisibility(View.GONE);
            serverInputLayout.setVisibility(View.VISIBLE);
            webView.loadUrl("about:blank");
            errorText.setText("");
        } else {
            super.onBackPressed();
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            );
        }
    }
}
