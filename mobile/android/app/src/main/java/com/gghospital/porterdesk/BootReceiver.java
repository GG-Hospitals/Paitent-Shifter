package com.gghospital.porterdesk;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Starts the alert service again after the phone restarts or the app is updated. */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (context.getSharedPreferences(AlertService.PREFS, Context.MODE_PRIVATE).getBoolean("enabled", false)) AlertService.start(context);
    }
}
