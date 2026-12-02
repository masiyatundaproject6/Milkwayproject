package com.masiyatunda.milkyway;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.WebView;
import android.content.Intent;
import android.net.Uri;

import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MilkyWayNativePlugin.class);
        super.onCreate(savedInstanceState);

        // Ask for camera and microphone at launch so WebView getUserMedia is not denied during LIVE.
        String[] needed = {Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO};
        java.util.List<String> missing = new java.util.ArrayList<>();
        for (String permission : needed) {
            if (ContextCompat.checkSelfPermission(this, permission) != PackageManager.PERMISSION_GRANTED) {
                missing.add(permission);
            }
        }
        if (!missing.isEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toArray(new String[0]), 7001);
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                Bridge bridge = getBridge();
                WebView webView = bridge == null ? null : bridge.getWebView();
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    finish();
                }
            }
        });
    }

    @Override
    public void onNewIntent(Intent intent) {
        setIntent(intent);
        super.onNewIntent(intent);
        Uri uri = intent == null ? null : intent.getData();
        if (!isOAuthCallback(uri)) return;

        Bridge bridge = getBridge();
        WebView webView = bridge == null ? null : bridge.getWebView();
        if (webView == null) return;
        String detail = JSONObject.quote(uri.toString());
        webView.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('mw:oauth-callback',{detail:" + detail + "}))",
            null
        );
        intent.setData(null);
        setIntent(intent);
    }

    private boolean isOAuthCallback(Uri uri) {
        return uri != null
            && "com.masiyatunda.milkyway".equals(uri.getScheme())
            && "auth".equals(uri.getHost())
            && "/callback".equals(uri.getPath());
    }
}
