import { CircleCheck, QrCode } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api/client.js';
import { LiveCamera } from '../../components/layout/LiveCamera.jsx';
import { Button, Card, PageHeader } from '../../components/ui/index.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useToast } from '../../context/ToastContext.jsx';
import { AppScanner } from '../../components/layout/AppScanner.jsx';
import { cameraAvailable, inApp } from '../../utils/liveScan.js';
import { currentPosition } from '../../utils/position.js';

export default function ScanRoom() {
  const toast = useToast();
  const { run, busy } = useAction();
  const [phase, setPhase] = useState('idle'); // idle | camera | form | done
  const [session, setSession] = useState(null);
  const [answers, setAnswers] = useState({});
  const [notes, setNotes] = useState('');

  const open = async (payload) => {
    try {
      toast.success('Checking you are at the room…');
      const position = await currentPosition();
      const data = await api.post('/cleaning/scan', { payload, position });
      setSession(data);
      setAnswers(Object.fromEntries(data.items.map((i) => [i.id, { done: false, remarks: '' }])));
      setNotes('');
      setPhase('form');
    } catch (error) { toast.error(error.message); setPhase('idle'); }
  };
  const start = () => setPhase('camera');
  const set = (id, patch) => setAnswers((a) => ({ ...a, [id]: { ...a[id], ...patch } }));
  const all = session && session.items.every((i) => answers[i.id]?.done);
  const submit = async () => {
    const ok = await run(() => api.post('/cleaning/checks', { ticket: session.ticket, notes: notes || null, items: session.items.map((i) => ({ id: i.id, done: answers[i.id].done, remarks: answers[i.id].remarks || null })) }), 'Checklist saved');
    if (ok) setPhase('done');
  };

  return (
    <>
      <PageHeader title="Scan room QR" />
      {phase === 'idle' && (
        <Card>
          <div className="scan-start">
            <QrCode size={44} aria-hidden />
            <h2>Scan the QR code on the room door</h2>
            <p className="muted">The camera must be pointed at the code. Photos and saved images cannot be used.</p>
            {cameraAvailable
              ? <Button variant="primary" icon={QrCode} onClick={start}>Open camera</Button>
              : <p className="notice">The camera needs a secure (https) address in the browser. Open Patient Shifter from the Android app, or ask your administrator to turn on https.</p>}
          </div>
        </Card>
      )}
      {phase === 'camera' && inApp && <AppScanner onCode={open} onCancel={() => setPhase('idle')} onError={(m) => { toast.error(m); setPhase('idle'); }} />}
      {phase === 'camera' && !inApp && (
        <Card title="Point the camera at the room QR code" actions={<Button size="sm" onClick={() => setPhase('idle')}>Cancel</Button>}>
          <LiveCamera onCode={open} onError={(m) => { toast.error(m); setPhase('idle'); }} />
        </Card>
      )}
      {phase === 'form' && session && (
        <Card title={`Room ${session.room.name}`} actions={<span className="muted">{session.room.place}</span>}>
          <ul className="checklist">
            {session.items.map((i) => (
              <li key={i.id}>
                <label className="check"><input type="checkbox" checked={answers[i.id].done} onChange={(e) => set(i.id, { done: e.target.checked })} /> {i.label}</label>
                {!answers[i.id].done && <input aria-label={`Remarks for ${i.label}`} placeholder="Remarks (if not done)" maxLength={300} value={answers[i.id].remarks} onChange={(e) => set(i.id, { remarks: e.target.value })} />}
              </li>
            ))}
          </ul>
          <div className="field"><label htmlFor="notes">Notes</label><textarea id="notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <div className="page-actions" style={{ marginTop: 16 }}>
            <Button variant="primary" busy={busy} onClick={submit}>{all ? 'Save checklist' : 'Save with items not done'}</Button>
            <Button onClick={() => setPhase('idle')}>Cancel</Button>
          </div>
        </Card>
      )}
      {phase === 'done' && (
        <Card><div className="scan-start"><CircleCheck size={44} aria-hidden /><h2>Checklist saved for room {session.room.name}</h2>
          <Button variant="primary" icon={QrCode} onClick={() => { setPhase('idle'); setSession(null); }}>Scan next room</Button></div></Card>
      )}
    </>
  );
}
