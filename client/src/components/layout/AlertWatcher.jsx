import { useEffect, useRef } from 'react';
import { api } from '../../api/client.js';
import { POLL_MS } from '../../config/app.js';
import { useToast } from '../../context/ToastContext.jsx';
import { levelName, loadAlertSettings, loadSeen, saveSeen } from '../../utils/alertSettings.js';
import { isApp, notify, permission, syncBackground } from '../../utils/deviceAlerts.js';
import { formatTime } from '../../utils/format.js';

/** Watches for new delay alerts and shows them as phone notifications and banners, following the saved settings. */
export function AlertWatcher() {
  const toast = useToast();
  const seen = useRef(loadSeen());
  const native = useRef(false);
  const ready = useRef(!isApp); // on the phone, wait until the notification permission has been answered

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (!ready.current) return;
      const prefs = loadAlertSettings();
      if (isApp) native.current = await syncBackground(prefs);
      if (!prefs.enabled) return;
      const categories = ['patient', 'generic'].filter((c) => prefs[c]);
      try {
        const lists = await Promise.all(categories.map((category) => api.get('/notifications', { category, state: 'open' }).then((rows) => rows.map((r) => ({ ...r, category })))));
        if (stopped) return;
        const fresh = lists.flat().filter((n) => !seen.current.has(n.id) && n.level >= prefs.minLevel);
        lists.flat().forEach((n) => seen.current.add(n.id));
        saveSeen(seen.current);
        if (!fresh.length) return;
        const shown = fresh.slice(0, 3).map((n) => ({ id: n.id, title: `${levelName(n.level)}: ${n.message}`, body: `Trip ${n.trip_id}, ${n.origin} to ${n.destination}, raised ${formatTime(n.created_at)}` }));
        if (fresh.length > 3) shown.push({ id: 2_000_000_000, title: `${fresh.length - 3} more delay alert${fresh.length - 3 === 1 ? '' : 's'}`, body: 'Open Notifications to review them.' });
        if (!native.current) await notify(shown, prefs); // the background service posts phone notifications when it is running
        if (prefs.banner) toast.error(fresh.length === 1 ? shown[0].title : `${fresh.length} new delay alerts`);
      } catch { /* a missed poll is retried on the next tick */ }
    };
    // Android 13+ keeps notifications off until the app asks, so ask as soon as someone is signed in.
    const start = async () => {
      if (isApp && loadAlertSettings().enabled) {
        const state = await permission(true);
        if (state !== 'granted' && !stopped) toast.error('Notifications are turned off for Patient Shifter. Turn them on in your phone: Settings, Apps, Patient Shifter, Notifications.');
      }
      ready.current = true;
      if (!stopped) check();
    };
    start();
    const timer = setInterval(check, POLL_MS);
    const onChange = () => check();
    window.addEventListener('porterdesk:alerts', onChange);
    return () => { stopped = true; clearInterval(timer); window.removeEventListener('porterdesk:alerts', onChange); };
  }, [toast]);
  return null;
}
