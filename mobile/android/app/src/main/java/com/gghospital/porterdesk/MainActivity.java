package com.gghospital.porterdesk;

import android.os.Bundle;
import android.webkit.CookieManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WifiScanPlugin.class);
        registerPlugin(AlertPlugin.class);
        super.onCreate(savedInstanceState);
    }

    // Write the sign-in cookie to disk whenever the app leaves the screen, so it survives the app being killed.
    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    public void onStop() {
        super.onStop();
        CookieManager.getInstance().flush();
    }
}
