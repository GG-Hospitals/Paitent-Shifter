import { useState } from 'react';
import { api } from '../../api/client.js';
import { Badge, Button, CATEGORY_TABS, Empty, Loadable, PageHeader, Segmented, Table, Tabs } from '../../components/ui/index.jsx';
import { useRange } from '../../components/ui/RangePicker.jsx';
import { POLL_MS } from '../../config/app.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useApi } from '../../hooks/useApi.js';
import { formatDateTime } from '../../utils/format.js';

function Acknowledge({ row, onDone }) {
  const [remarks, setRemarks] = useState('');
  const { run, busy } = useAction();
  const save = async (e) => {
    e.preventDefault();
    if (await run(() => api.post(`/notifications/${row.id}/acknowledge`, { remarks }), 'Alert acknowledged')) onDone();
  };
  return <form className="inline-form" onSubmit={save}><input aria-label={`Remarks for trip ${row.trip_id}`} placeholder="Remarks" maxLength={300} value={remarks} onChange={(e) => setRemarks(e.target.value)} /><Button type="submit" variant="primary" size="sm" busy={busy}>Acknowledge</Button></form>;
}

export default function Movements() {
  const { can } = useAuth();
  const [category, setCategory] = useState('patient');
  const [state, setState] = useState('open');
  const { range, picker } = useRange();
  const query = useApi('/notifications', { category, state, ...range }, { poll: POLL_MS });
  const columns = [
    { key: 'trip_id', label: 'Trip' },
    { key: 'message', label: 'Alert', render: (r) => <>{r.message}<small className="sub">{r.origin} to {r.destination}</small></> },
    { key: 'level', label: 'Level', render: (r) => <><Badge tone={r.level ? 'critical' : 'warning'}>{r.level ? `Level ${r.level}` : 'Past ETA'}</Badge>{r.escalated_to && <small className="sub">For {r.escalated_to}</small>}</> },
    { key: 'created_at', label: 'Raised', render: (r) => formatDateTime(r.created_at) },
    { key: 'ack', label: 'Acknowledgement', render: (r) => (r.acknowledged_at ? <>{r.acknowledged_by ?? 'Deleted user'}, {formatDateTime(r.acknowledged_at)}{r.remarks && <small className="sub">{r.remarks}</small>}</> : can('notifications:acknowledge') ? <Acknowledge row={r} onDone={query.reload} /> : 'Waiting') },
  ];
  return (
    <>
      <PageHeader title="Movement alerts">{picker}</PageHeader>
      <div className="toolbar"><Tabs items={CATEGORY_TABS} value={category} onChange={setCategory} /><Segmented label="State" items={[{ value: 'open', label: 'Open' }, { value: 'done', label: 'Acknowledged' }, { value: '', label: 'All' }]} value={state} onChange={setState} /></div>
      <div className="card flush"><Loadable query={query} isEmpty={(d) => !d.length} empty={<Empty title="No alerts">Trips are within their targets for this period.</Empty>}>{(rows) => <Table columns={columns} rows={rows} />}</Loadable></div>
    </>
  );
}
