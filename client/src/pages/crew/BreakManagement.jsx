import { useState } from 'react';
import { api } from '../../api/client.js';
import { CrewState } from '../../components/CrewState.jsx';
import { Badge, Button, Empty, Loadable, PageHeader, Select, Table } from '../../components/ui/index.jsx';
import { useRange } from '../../components/ui/RangePicker.jsx';
import { POLL_MS } from '../../config/app.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useApi } from '../../hooks/useApi.js';
import { formatDateTime, formatDuration, formatTime } from '../../utils/format.js';

const STATUS = { requested: ['warning', 'Requested'], active: ['info', 'On break'], ended: ['neutral', 'Ended'], cancelled: ['critical', 'Cancelled'] };

export default function BreakManagement() {
  const { can } = useAuth();
  const { range, picker } = useRange();
  const [person, setPerson] = useState('');
  const { run, busy } = useAction();
  const query = useApi('/breaks', range, { poll: POLL_MS });
  const crew = useApi('/crew', {}, { poll: POLL_MS });
  const act = async (work, message) => { if (await run(work, message)) setPerson(''); query.reload(); crew.reload(); };
  const columns = [
    { key: 'name', label: 'Transporter', render: (r) => <>{r.name}<small className="sub">{r.home}</small></> },
    { key: 'state', label: 'Now', render: (r) => <CrewState state={r.state} /> },
    { key: 'requested_at', label: 'Requested', render: (r) => formatDateTime(r.requested_at) },
    { key: 'time', label: 'Break', render: (r) => (r.started_at ? `${formatTime(r.started_at)} to ${r.ended_at ? formatTime(r.ended_at) : 'now'}` : '–') },
    { key: 'seconds', label: 'Length', align: 'num', render: (r) => <span className={r.seconds > query.data.rules.minutesPerDay * 60 ? 'rating rating-critical' : ''}>{formatDuration(r.seconds)}</span> },
    { key: 'status', label: 'Status', render: (r) => <Badge tone={STATUS[r.status][0]}>{STATUS[r.status][1]}</Badge> },
    { key: 'action', label: '', align: 'num', render: (r) => (
      <span className="row-actions">
        {r.status === 'requested' && can('breaks:approve') && <Button size="sm" variant="primary" disabled={busy} onClick={() => act(() => api.post(`/breaks/${r.id}/approve`), 'Break started')}>Approve</Button>}
        {r.status === 'requested' && can('breaks:cancel') && <Button size="sm" disabled={busy} onClick={() => act(() => api.post(`/breaks/${r.id}/cancel`), 'Request cancelled')}>Decline</Button>}
        {r.status === 'active' && can('breaks:approve') && <Button size="sm" disabled={busy} onClick={() => act(() => api.post(`/breaks/${r.id}/end`), 'Break ended')}>End break</Button>}
      </span>) },
  ];
  return (
    <>
      <PageHeader title="Break management">{picker}</PageHeader>
      {can('breaks:approve') && <form className="toolbar" onSubmit={(e) => { e.preventDefault(); act(() => api.post('/breaks', { transporter_id: person }), 'Break recorded'); }}>
        <Select label="Add a break for" options={(crew.data ?? []).filter((c) => c.state !== 'on_break').map((c) => ({ value: c.id, label: c.name }))} placeholder="Choose someone on duty" value={person} onChange={setPerson} /><Button type="submit" variant="primary" disabled={!person} busy={busy}>Add break</Button></form>}
      <div className="card flush"><Loadable query={query} isEmpty={(d) => !d.rows.length} empty={<Empty title="No breaks in this period" />}>{(d) => <Table columns={columns} rows={d.rows} />}</Loadable></div>
      {query.data && <p className="muted">Each transporter gets {query.data.rules.perDay} breaks a day, {query.data.rules.minutesPerDay} minutes in total. {query.data.rules.autoApprove ? 'Requests start automatically when the person is free.' : 'Requests need approval.'}</p>}
    </>
  );
}
