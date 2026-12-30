import { useState } from 'react';
import { api } from '../../api/client.js';
import { CrewState } from '../../components/CrewState.jsx';
import { Button, Card, Empty, Input, Loadable, Segmented, Table } from '../../components/ui/index.jsx';
import { POLL_MS } from '../../config/app.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useApi } from '../../hooks/useApi.js';
import { formatDateTime } from '../../utils/format.js';

/** Everyone on (or off) duty, optionally grouped by home location. */
export function CrewList({ grouped }) {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [duty, setDuty] = useState('on');
  const { run, busy } = useAction();
  const query = useApi('/crew', { search, onDuty: duty === 'on' }, { poll: POLL_MS });
  const change = async (person) => {
    const start = person.state === 'off_duty';
    await run(() => (start ? api.post(`/crew/${person.id}/duty`) : api.delete(`/crew/${person.id}/duty`)), `${person.name} is ${start ? 'on' : 'off'} duty`);
    query.reload();
  };
  const columns = [
    { key: 'name', label: 'Name', render: (r) => <>{r.name}<small className="sub">{r.code}</small></> },
    ...(grouped ? [] : [{ key: 'home', label: 'Home location', render: (r) => <>{r.home}<small className="sub">{r.home_place}</small></> }]),
    { key: 'does', label: 'Handles', render: (r) => [r.handles_patient && 'Patient', r.handles_generic && 'Generic'].filter(Boolean).join(', ') },
    ...(can('crew:phone') ? [{ key: 'mobile', label: 'Mobile', render: (r) => (r.mobile ? <a href={`tel:${r.mobile.replaceAll(' ', '')}`}>{r.mobile}</a> : '–') }] : []),
    { key: 'state', label: 'State', render: (r) => <><CrewState state={r.state} />{r.trip_id && <small className="sub">Trip {r.trip_id}</small>}</> },
    { key: 'login_at', label: 'On duty since', render: (r) => formatDateTime(r.login_at) },
    ...(can('crew:manage') ? [{ key: 'action', label: '', align: 'num', render: (r) => <Button size="sm" disabled={busy || r.state === 'on_trip'} title={r.state === 'on_trip' ? 'Finish the trip first' : undefined} onClick={() => change(r)}>{r.state === 'off_duty' ? 'Start duty' : 'End duty'}</Button> }] : []),
  ];
  const rowsOf = (d) => (duty === 'on' ? d : d.filter((c) => c.state === 'off_duty'));
  return (
    <div className="stack">
      <div className="toolbar"><Segmented label="Duty" items={[{ value: 'on', label: 'On duty' }, { value: 'off', label: 'Off duty' }]} value={duty} onChange={setDuty} /><Input label="Name or code" type="search" value={search} onChange={setSearch} /></div>
      <Loadable query={query} isEmpty={(d) => !rowsOf(d).length} empty={<Empty title="Nobody matches" />}>
        {(d) => (grouped ? <div className="stack">{[...Map.groupBy(rowsOf(d), (c) => c.home)].map(([home, list]) => <Card key={home} title={`${home} (${list.length})`} className="flush"><Table columns={columns} rows={list} /></Card>)}</div> : <div className="card flush"><Table columns={columns} rows={rowsOf(d)} /></div>)}
      </Loadable>
    </div>
  );
}
