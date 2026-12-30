import { Download } from 'lucide-react';
import { useState } from 'react';
import { withQuery } from '../../api/client.js';
import { Badge, Button, Card, Drawer, Empty, Loadable, PageHeader, Table } from '../../components/ui/index.jsx';
import { useRange } from '../../components/ui/RangePicker.jsx';
import { useApi } from '../../hooks/useApi.js';
import { formatDate, formatTime } from '../../utils/format.js';

function Detail({ id, onClose }) {
  const query = useApi(`/cleaning/checks/${id}`);
  return (
    <Drawer title="Cleaning checklist" onClose={onClose}>
      <Loadable query={query}>{(d) => (
        <>
          <p><strong>Room {d.room}</strong><span className="sub muted">{d.cleaner}, {formatDate(d.submitted_at)} {formatTime(d.submitted_at)}</span></p>
          <ul className="checklist">{d.items.map((i, n) => <li key={n}><span>{i.done ? '✓' : '✗'} {i.label}</span>{i.remarks && <small>{i.remarks}</small>}</li>)}</ul>
          {d.notes && <p className="muted">Notes: {d.notes}</p>}
        </>
      )}</Loadable>
    </Drawer>
  );
}

export default function CleaningRecords() {
  const { range, picker } = useRange();
  const query = useApi('/cleaning/checks', range);
  const [open, setOpen] = useState(null);
  const columns = [
    { key: 'when', label: 'Submitted', render: (r) => `${formatDate(r.submitted_at)} ${formatTime(r.submitted_at)}` },
    { key: 'room', label: 'Room', render: (r) => <><strong>{r.room}</strong><small className="sub">{r.place}</small></> },
    { key: 'cleaner', label: 'Cleaner' },
    { key: 'result', label: 'Items done', render: (r) => <Badge tone={r.done === r.total ? 'good' : 'warning'}>{r.done} of {r.total}</Badge> },
    { key: 'view', label: '', render: (r) => <Button size="sm" onClick={() => setOpen(r.id)}>View</Button> },
  ];
  return (
    <>
      <PageHeader title="Cleaning checklists"><a className="btn" download href={`/api${withQuery('/reports/cleaning-checklists', { ...range, format: 'csv' })}`}><Download size={16} aria-hidden /> Download CSV</a></PageHeader>
      <div className="toolbar">{picker}</div>
      <Loadable query={query} isEmpty={(d) => !d.length} empty={<Empty title="No checklists in this period" />}>
        {(rows) => <Card className="flush"><Table columns={columns} rows={rows} /></Card>}
      </Loadable>
      {open && <Detail id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
