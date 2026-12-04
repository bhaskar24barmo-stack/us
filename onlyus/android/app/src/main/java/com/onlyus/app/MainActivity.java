package com.onlyus.app;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        handleNotificationIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleNotificationIntent(intent);
    }

    private void handleNotificationIntent(Intent intent) {
        if (intent != null && intent.hasExtra("route")) {
            String rawRoute = intent.getStringExtra("route");
            if (rawRoute != null && !rawRoute.isEmpty() && this.bridge != null && this.bridge.getWebView() != null) {
                final String route = "/chat".equals(rawRoute) ? "/chats" : rawRoute;
                this.bridge.getWebView().post(() -> {
                    this.bridge.getWebView().evaluateJavascript(
                        "if (window.location.pathname !== '" + route + "') { window.history.pushState({}, '', '" + route + "'); window.dispatchEvent(new PopStateEvent('popstate')); }",
                        null
                    );
                });
            }
        }
    }
}
