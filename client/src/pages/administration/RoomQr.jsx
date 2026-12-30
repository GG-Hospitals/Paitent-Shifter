import QRCode from 'qrcode';
import { MapPin, Printer, QrCode } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { Badge, Button, Card, Drawer, Loadable, PageHeader, Table } from '../../components/ui/index.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useApi } from '../../hooks/useApi.js';
import { currentPosition } from '../../utils/position.js';

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function QrSheet({ room, onClose, onChanged }) {
  const { run, busy } = useAction();
  const [svg, setSvg] = useState('');
  useEffect(() => { QRCode.toString(room.payload, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', width: 320 }).then(setSvg); }, [room.payload]);
  const print = () => {
    const w = window.open('', '_blank', 'width=520,height=700');
    if (!w) return;
    w.document.write(`<!doctype html><title>Room ${esc(room.name)} QR</title><style>body{font-family:system-ui,sans-serif;text-align:center;padding:32px}h1{font-size:48px;margin:0 0 4px}p{margin:0 0 20px;color:#444}svg{width:360px;height:360px}small{display:block;margin-top:12px;color:#666}</style><h1>${esc(room.name)}</h1><p>${esc(room.place)}</p>${svg}<small>Scan with the Patient Shifter app to record the cleaning checklist</small>`);
    w.document.close(); w.focus(); w.print();
  };
  const regenerate = async () => { if (await run(async () => { onChanged(await api.post(`/cleaning/rooms/${room.id}/qr`)); }, 'New QR code created. Print it and replace the old one')) onClose(); };
  return (
    <Drawer title={`Room ${room.name}`} onClose={onClose} footer={<><Button busy={busy} onClick={regenerate}>Create a new code</Button><Button variant="primary" icon={Printer} onClick={print}>Print</Button></>}>
      <p className="muted">{room.place}</p>
      <div className="qr-box" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="muted">Creating a new code makes the old printed one stop working.</p>
    </Drawer>
  );
}

export default function RoomQr() {
  const query = useApi('/cleaning/rooms');
  const toast = useToast();
  const [open, setOpen] = useState(null);
  const [search, setSearch] = useState('');
  const [working, setWorking] = useState(null); // { id, what, step } for the one room being changed
  const [report, setReport] = useState(null); // what the last location save recorded

  const create = async (room) => {
    setWorking({ id: room.id, what: 'qr', step: 'Creating…' });
    try { const made = await api.post(`/cleaning/rooms/${room.id}/qr`); query.reload?.(); setOpen(made); } catch (error) { toast.error(error.message); } finally { setWorking(null); }
  };
  const saveLocation = async (room) => {
    setReport(null);
    setWorking({ id: room.id, what: 'location', step: 'Reading GPS…' });
    try {
      const position = await currentPosition({ seconds: 14, wanted: 8 });
      setWorking((w) => w && { ...w, step: 'Saving…' });
      await api.put(`/cleaning/rooms/${room.id}/location`, position);
      setReport({ room: room.name, accuracy: Math.round(position.accuracy) });
      query.reload?.();
    } catch (error) { toast.error(error.message); } finally { setWorking(null); }
  };
  const idle = !working;
  const columns = [
    { key: 'name', label: 'Room', render: (r) => <><strong>{r.name}</strong><small className="sub">{r.place}</small></> },
    { key: 'code', label: 'Code' },
    { key: 'qr', label: 'QR code', render: (r) => (r.payload ? <Badge tone="good">Created</Badge> : <Badge>Not created</Badge>) },
    { key: 'loc', label: 'Location', render: (r) => (r.location_set_at ? <Badge tone="good">GPS</Badge> : <Badge tone="warning">Not set</Badge>) },
    { key: 'act', label: '', align: 'num', render: (r) => <div className="row-actions"><Button size="sm" busy={working?.id === r.id && working.what === 'location'} disabled={!idle && working.id !== r.id} icon={MapPin} onClick={() => saveLocation(r)}>{working?.id === r.id && working.what === 'location' ? working.step : r.location_set_at ? 'Update location' : 'Set location here'}</Button>{r.payload ? <Button size="sm" icon={QrCode} disabled={!idle} onClick={() => setOpen(r)}>View / print</Button> : <Button size="sm" variant="primary" busy={working?.id === r.id && working.what === 'qr'} disabled={!idle && working.id !== r.id} icon={QrCode} onClick={() => create(r)}>Create QR</Button>}</div> },
  ];
  return (
    <>
      <PageHeader title="Room QR codes" />
      <p className="muted" style={{ marginBottom: 14 }}>For each room: create its QR, then stand inside the room with the Patient Shifter app and tap "Set location here". A scan is accepted only when the phone is at that room.</p>
      {working?.what === 'location' && <div className="notice" role="status"><strong>Stand still inside the room.</strong> {working.step} This takes up to 15 seconds.</div>}
      {report && (
        <div className="notice done" role="status">
          <strong>Room {report.room} saved.</strong>{' '}
          GPS accuracy ±{report.accuracy} m{report.accuracy > 12 ? ' (fair, move near a window and update for better)' : ' (good)'}.{' '}
          {' '}<button type="button" className="btn btn-sm" onClick={() => setReport(null)}>Dismiss</button>
        </div>
      )}
      <div className="toolbar"><div className="field"><label htmlFor="qs">Search rooms</label><input id="qs" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Room name or code" /></div></div>
      <Loadable query={query}>{(rows) => <Card className="flush room-table"><Table columns={columns} rows={rows.filter((r) => `${r.name} ${r.code} ${r.place}`.toLowerCase().includes(search.toLowerCase()))} /></Card>}</Loadable>
      {open && <QrSheet room={open} onClose={() => setOpen(null)} onChanged={(made) => { query.reload?.(); setOpen(made); }} />}
    </>
  );
}
