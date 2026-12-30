import { Capacitor, registerPlugin } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

const WifiScan = registerPlugin('WifiScan');

/** The most exact GPS reading in a few seconds, or throws a message that tells the person what to do. */
export async function currentPosition({ seconds = 8, wanted = 12 } = {}) {
  let status;
  try {
    status = await Geolocation.checkPermissions();
    if (status.location !== 'granted') status = await Geolocation.requestPermissions({ permissions: ['location'] });
  } catch { throw new Error('Could not use the phone location. Turn on location (GPS) and try again'); }
  if (status.location !== 'granted') throw new Error('Location access was denied. Allow location for Patient Shifter in your phone settings');
  return new Promise((resolve, reject) => {
    let best = null;
    let watch;
    const finish = () => {
      clearTimeout(timer);
      if (watch) Geolocation.clearWatch({ id: watch });
      if (best) resolve(best); else reject(new Error('Could not get your location. Turn on the phone location (GPS) and try again'));
    };
    const timer = setTimeout(finish, seconds * 1000);
    Geolocation.watchPosition({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }, (position) => {
      if (!position) return;
      const reading = { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy };
      if (!best || reading.accuracy < best.accuracy) best = reading;
      if (best.accuracy <= wanted) finish();
    }).then((id) => { watch = id; });
  });
}

/** Wi-Fi access points the phone can see (Android app only). Empty in a browser. */
export async function nearbyWifi() {
  if (!Capacitor.isNativePlatform()) return [];
  try { return (await WifiScan.scan()).accessPoints ?? []; } catch (error) { throw new Error(error.message || 'Could not read nearby Wi-Fi'); }
}
