package com.gghospital.porterdesk;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.webkit.CookieManager;
import androidx.core.app.NotificationManagerCompat;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Keeps watching the server for delay alerts after the app has been closed.
 * It reuses the session the app signed in with and follows the alert settings saved in the app.
 */
public class AlertService extends Service {
    static final String PREFS = "ps_alerts";
    static final String SEEN = "ps_alerts_seen";
    private static final String WATCH_CHANNEL = "watching";
    private static final long POLL_MS = 15_000;
    private static final int WATCH_ID = 1;

    private HandlerThread thread;
    private Handler handler;
    private boolean expiredShown = false;
    private final Runnable poll = new Runnable() {
        @Override public void run() {
            try { check(); } catch (Exception ignored) { /* retried on the next tick */ }
            if (handler != null) handler.postDelayed(this, POLL_MS);
        }
    };

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        thread = new HandlerThread("alert-poll");
        thread.start();
        handler = new Handler(thread.getLooper());
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!p.getBoolean("enabled", false) || p.getString("base", "").isEmpty()) { stopSelf(); return START_NOT_STICKY; }
        startForegroundCompat();
        expiredShown = false;
        handler.removeCallbacks(poll);
        handler.post(poll);
        return START_STICKY;
    }

    @Override public void onDestroy() {
        if (handler != null) handler.removeCallbacksAndMessages(null);
        if (thread != null) thread.quitSafely();
        super.onDestroy();
    }

    /** The user swiped the app away: keep going. */
    @Override public void onTaskRemoved(Intent rootIntent) {
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (p.getBoolean("enabled", false)) start(this);
        super.onTaskRemoved(rootIntent);
    }

    static void start(Context c) {
        Intent i = new Intent(c, AlertService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception ignored) { /* Android may refuse a start from the background; the next app open retries */ }
    }

    static void stop(Context c) { c.stopService(new Intent(c, AlertService.class)); }

    private void startForegroundCompat() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(WATCH_CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(WATCH_CHANNEL, "Watching for delay alerts", NotificationManager.IMPORTANCE_MIN);
            ch.setDescription("Shows that Patient Shifter is checking for delays in the background");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, WATCH_CHANNEL) : new Notification.Builder(this);
        b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle("Patient Shifter").setContentText("Watching for delay alerts")
            .setContentIntent(openApp(0)).setOngoing(true);
        if (Build.VERSION.SDK_INT >= 34) startForeground(WATCH_ID, b.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(WATCH_ID, b.build());
    }

    private PendingIntent openApp(int code) {
        Intent i = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getActivity(this, code, i, f);
    }

    private JSONArray get(String base, String path, String cookie) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(base + path).openConnection();
        c.setConnectTimeout(8000); c.setReadTimeout(8000);
        c.setRequestProperty("Cookie", cookie); c.setRequestProperty("Accept", "application/json");
        int code = c.getResponseCode();
        if (code == 401 || code == 403) throw new SecurityException("signed out");
        if (code != 200) throw new Exception("http " + code);
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) { String l; while ((l = r.readLine()) != null) sb.append(l); }
        return new JSONArray(sb.toString());
    }

    private void check() throws Exception {
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!p.getBoolean("enabled", false)) { stopSelf(); return; }
        // Notifications are switched off: wait, so alerts are not marked as seen without ever being shown.
        if (!NotificationManagerCompat.from(this).areNotificationsEnabled()) return;
        String base = p.getString("base", "");
        String cookie = CookieManager.getInstance().getCookie(base);
        if (cookie == null || cookie.isEmpty()) { signedOut(); return; }
        SharedPreferences seenPrefs = getSharedPreferences(SEEN, MODE_PRIVATE);
        Set<String> seen = new HashSet<>(seenPrefs.getStringSet("ids", new HashSet<String>()));
        List<JSONObject> fresh = new ArrayList<>();
        String[] cats = { "patient", "generic" };
        try {
            for (String cat : cats) {
                if (!p.getBoolean(cat, true)) continue;
                JSONArray rows = get(base, "/api/notifications?category=" + cat + "&state=open", cookie);
                for (int i = 0; i < rows.length(); i++) {
                    JSONObject n = rows.getJSONObject(i);
                    String id = String.valueOf(n.getInt("id"));
                    if (seen.contains(id)) continue;
                    seen.add(id);
                    if (n.optInt("level", 0) >= p.getInt("minLevel", 0)) fresh.add(n);
                }
            }
        } catch (SecurityException e) { signedOut(); return; }
        expiredShown = false;
        if (seen.size() > 500) { List<String> l = new ArrayList<>(seen); seen = new HashSet<>(l.subList(l.size() - 500, l.size())); }
        seenPrefs.edit().putStringSet("ids", seen).apply();
        if (fresh.isEmpty()) return;
        int shown = Math.min(3, fresh.size());
        for (int i = 0; i < shown; i++) post(fresh.get(i), p);
        if (fresh.size() > 3) postText(2_000_000_000, (fresh.size() - 3) + " more delay alert" + (fresh.size() - 3 == 1 ? "" : "s"), "Open Notifications to review them.", p);
    }

    private void signedOut() {
        if (expiredShown) return;
        expiredShown = true;
        postText(2_000_000_001, "Sign in again to keep getting alerts", "Your Patient Shifter session has ended. Open the app and sign in.", getSharedPreferences(PREFS, MODE_PRIVATE));
    }

    private void post(JSONObject n, SharedPreferences p) throws Exception {
        int level = n.optInt("level", 0);
        String title = (level == 0 ? "Past ETA" : "Escalation level " + level) + ": " + n.optString("message");
        String body = "Trip " + n.optInt("trip_id") + ", " + n.optString("origin") + " to " + n.optString("destination") + ", raised " + time(n.optString("created_at"));
        postText(n.getInt("id"), title, body, p);
    }

    private String time(String iso) {
        try {
            SimpleDateFormat in = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            in.setTimeZone(TimeZone.getTimeZone("UTC"));
            Date d = in.parse(iso.length() >= 19 ? iso.substring(0, 19) : iso);
            return new SimpleDateFormat("HH:mm", Locale.getDefault()).format(d);
        } catch (Exception e) { return ""; }
    }

    private void postText(int id, String title, String body, SharedPreferences p) {
        boolean sound = p.getBoolean("sound", true), vibrate = p.getBoolean("vibrate", true);
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        String channel = "delay-" + (sound ? "s" : "q") + (vibrate ? "v" : "n");
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            if (nm.getNotificationChannel(channel) == null) {
                NotificationChannel ch = new NotificationChannel(channel, "Delay alerts", sound ? NotificationManager.IMPORTANCE_HIGH : NotificationManager.IMPORTANCE_DEFAULT);
                ch.enableVibration(vibrate); ch.enableLights(true); ch.setLightColor(0xFFF0B35A);
                if (vibrate) ch.setVibrationPattern(new long[] { 0, 400, 200, 400 });
                if (sound) { Uri u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION); ch.setSound(u, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build()); } else ch.setSound(null, null);
                nm.createNotificationChannel(ch);
            }
            b = new Notification.Builder(this, channel);
        } else {
            b = new Notification.Builder(this).setPriority(Notification.PRIORITY_HIGH);
            int d = 0; if (sound) d |= Notification.DEFAULT_SOUND; if (vibrate) d |= Notification.DEFAULT_VIBRATE;
            b.setDefaults(d);
        }
        b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle(title).setContentText(body).setStyle(new Notification.BigTextStyle().bigText(body))
            .setAutoCancel(true).setContentIntent(openApp(id)).setColor(0xFF0284C7);
        nm.notify(id, b.build());
    }
}
