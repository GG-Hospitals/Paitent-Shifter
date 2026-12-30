import { X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { startAppScan } from '../../utils/liveScan.js';

/** The app's own scanning screen: the phone camera shows behind this overlay. */
export function AppScanner({ onCode, onCancel, onError }) {
  useEffect(() => {
    let stop;
    let gone = false;
    startAppScan(onCode, onError).then((fn) => { stop = fn; if (gone) fn?.(); }).catch((e) => onError(e.message));
    return () => { gone = true; stop?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="scan-overlay" role="dialog" aria-label="Scan room QR code">
      <div className="scan-overlay-bar"><strong>Scan room QR</strong><button type="button" className="btn" onClick={onCancel}><X size={16} aria-hidden /> Cancel</button></div>
      <div className="scan-overlay-frame" aria-hidden />
      <p className="scan-overlay-hint">Point the camera at the QR code on the room door</p>
    </div>,
    document.body,
  );
}
