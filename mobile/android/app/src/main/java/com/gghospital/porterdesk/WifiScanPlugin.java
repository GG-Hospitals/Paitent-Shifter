package com.gghospital.porterdesk;

import android.Manifest;
import android.content.Context;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.List;

/** Lists the Wi-Fi access points the phone can see. Used to confirm which floor and room a scan was made in. */
@CapacitorPlugin(
    name = "WifiScan",
    permissions = { @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION }) }
)
public class WifiScanPlugin extends Plugin {

    @PluginMethod
    public void scan(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "locationCallback");
            return;
        }
        read(call);
    }

    @PermissionCallback
    private void locationCallback(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) read(call);
        else call.reject("Location permission is needed to see nearby Wi-Fi");
    }

    @SuppressWarnings("deprecation")
    private void read(PluginCall call) {
        WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (wifi == null || !wifi.isWifiEnabled()) {
            call.reject("Wi-Fi is off. Turn it on and try again");
            return;
        }
        try { wifi.startScan(); } catch (SecurityException ignored) { }
        // A fresh scan takes a few seconds. If Android refuses (too many scans), the last results are used.
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            try {
                List<ScanResult> results = wifi.getScanResults();
                JSArray list = new JSArray();
                for (ScanResult r : results) {
                    if (r.BSSID == null) continue;
                    JSObject item = new JSObject();
                    item.put("bssid", r.BSSID);
                    item.put("rssi", r.level);
                    list.put(item);
                }
                JSObject out = new JSObject();
                out.put("accessPoints", list);
                call.resolve(out);
            } catch (SecurityException e) {
                call.reject("Location permission is needed to see nearby Wi-Fi");
            }
        }, 3500);
    }
}
