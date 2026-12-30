import jsQR from 'jsqr';
import { useEffect, useRef, useState } from 'react';

/** Live camera view for browsers. Reads frames straight from the camera; no file or image input. */
export function LiveCamera({ onCode, onError }) {
  const video = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream;
    let frame;
    let stopped = false;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const look = () => {
      const v = video.current;
      if (stopped || !v) return;
      if (v.readyState === v.HAVE_ENOUGH_DATA) {
        canvas.width = v.videoWidth; canvas.height = v.videoHeight;
        context.drawImage(v, 0, 0);
        const image = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
        if (code?.data) { stopped = true; onCode(code.data); return; }
      }
      frame = requestAnimationFrame(look);
    };
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s; video.current.srcObject = s;
        return video.current.play().then(() => { setReady(true); look(); });
      })
      .catch((e) => onError(e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow the camera for this site and try again' : 'Could not start the camera'));
    return () => { stopped = true; cancelAnimationFrame(frame); stream?.getTracks().forEach((t) => t.stop()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="camera">
      <video ref={video} muted playsInline aria-label="Camera view" />
      <div className="camera-frame" aria-hidden />
      {!ready && <p className="camera-note">Starting camera…</p>}
    </div>
  );
}
