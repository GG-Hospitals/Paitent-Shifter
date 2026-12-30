// Live QR scanning. Only the camera is ever read: there is no way to pick a picture from the gallery.
// In the Android app the camera preview is drawn behind the page by the app itself (bundled ML Kit), so no Google scanner screen appears.
import { Capacitor } from '@capacitor/core';
import { BarcodeFormat, BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';

export const inApp = Capacitor.isNativePlatform();
export const cameraAvailable = inApp || Boolean(window.isSecureContext && navigator.mediaDevices?.getUserMedia);

const ACTIVE = 'barcode-scanning-active';

/** Starts the in-app camera. Calls onCode once with the QR text. Returns a function that stops the camera. */
export async function startAppScan(onCode, onError) {
  let permission = (await BarcodeScanner.checkPermissions()).camera;
  if (permission !== 'granted') permission = (await BarcodeScanner.requestPermissions()).camera;
  if (permission !== 'granted') throw new Error('Camera access was denied. Turn it on for Patient Shifter in your phone settings');

  let done = false;
  let handle;
  const stop = async () => {
    if (done) return;
    done = true;
    document.documentElement.classList.remove(ACTIVE);
    await handle?.remove().catch(() => {});
    await BarcodeScanner.stopScan().catch(() => {});
  };
  handle = await BarcodeScanner.addListener('barcodesScanned', (event) => {
    const value = event.barcodes?.[0]?.rawValue;
    if (!value || done) return;
    stop().then(() => onCode(value));
  });
  try {
    document.documentElement.classList.add(ACTIVE);
    await BarcodeScanner.startScan({ formats: [BarcodeFormat.QrCode], lensFacing: 'BACK' });
  } catch (error) {
    await stop();
    onError(error?.message || 'Could not start the camera');
  }
  return stop;
}
