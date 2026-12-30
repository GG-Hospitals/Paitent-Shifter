package com.gghospital.porterdesk;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.CookieManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the web app start or stop the background alert service and hand it the saved alert settings. */
@CapacitorPlugin(name = "AlertService")
public class AlertPlugin extends Plugin {

    @PluginMethod
    public void sync(PluginCall call) {
        Context c = getContext();
        SharedPreferences.Editor e = c.getSharedPreferences(AlertService.PREFS, Context.MODE_PRIVATE).edit();
        e.putBoolean("enabled", call.getBoolean("enabled", false));
        e.putBoolean("patient", call.getBoolean("patient", true));
        e.putBoolean("generic", call.getBoolean("generic", true));
        e.putInt("minLevel", call.getInt("minLevel", 0));
        e.putBoolean("sound", call.getBoolean("sound", true));
        e.putBoolean("vibrate", call.getBoolean("vibrate", true));
        e.putString("base", call.getString("base", ""));
        e.apply();
        CookieManager.getInstance().flush();
        if (call.getBoolean("enabled", false)) AlertService.start(c); else AlertService.stop(c);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context c = getContext();
        c.getSharedPreferences(AlertService.PREFS, Context.MODE_PRIVATE).edit().putBoolean("enabled", false).apply();
        AlertService.stop(c);
        call.resolve();
    }

    @PluginMethod
    public void batteryStatus(PluginCall call) {
        JSObject r = new JSObject();
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        r.put("unrestricted", Build.VERSION.SDK_INT < 23 || pm.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        call.resolve(r);
    }

    /** Asks Android to stop putting the app to sleep, so alerts keep arriving with the screen off. */
    @PluginMethod
    public void allowBackground(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception e) {
            Intent i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        }
        call.resolve();
    }
}
