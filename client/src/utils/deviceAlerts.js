// Phone notifications. Inside the Android app they come from the system; in a browser they fall back to the Notification API.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { registerPlugin } from '@capacitor/core';

// Native background service (Android app only): keeps watching for delay alerts after the app is closed.
const AlertService = registerPlugin('AlertService');

export const isApp = Capacitor.isNativePlatform();

export async function permission(request = false) {
  if (isApp) {
    const state = (await LocalNotifications.checkPermissions()).display;
    if (state === 'granted' || !request) return state;
    return (await LocalNotifications.requestPermissions()).display;
  }
  if (!('Notification' in window)) return 'denied';
  if (Notification.permission === 'default' && request) return Notification.requestPermission();
  return Notification.permission;
}

const channelFor = async ({ sound, vibrate }) => {
  const id = `delays-${sound ? 's' : 'q'}${vibrate ? 'v' : 'n'}`;
  await LocalNotifications.createChannel({ id, name: 'Delay alerts', description: 'Delays and escalations on transports', importance: sound ? 5 : 3, vibration: vibrate, visibility: 1, lights: true, lightColor: '#F0B35A' });
  return id;
};

/** items: [{ id, title, body }] */
export async function notify(items, prefs) {
  if (!items.length || (await permission()) !== 'granted') return;
  if (isApp) {
    const channelId = await channelFor(prefs);
    await LocalNotifications.schedule({ notifications: items.map((n) => ({ id: n.id, title: n.title, body: n.body, channelId, smallIcon: 'ic_stat_icon_config_sample', schedule: { at: new Date(Date.now() + 300), allowWhileIdle: true } })) });
    return;
  }
  items.forEach((n) => new Notification(n.title, { body: n.body, tag: `pd-${n.id}` }));
}

/** Hands the saved alert settings to the background service, or stops it. Returns true when the service is in charge of phone notifications. */
export async function syncBackground(prefs, signedIn = true) {
  if (!isApp) return false;
  try {
    await AlertService.sync({ ...prefs, enabled: Boolean(prefs.enabled && signedIn), base: window.location.origin });
    return Boolean(prefs.enabled && signedIn);
  } catch { return false; }
}
export const stopBackground = () => (isApp ? AlertService.stop().catch(() => {}) : Promise.resolve());
export const batteryUnrestricted = async () => { try { return (await AlertService.batteryStatus()).unrestricted; } catch { return true; } };
export const allowBackground = () => AlertService.allowBackground().catch(() => {});
