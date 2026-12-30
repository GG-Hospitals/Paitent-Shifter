import { useState } from 'react';
import { api } from '../../api/client.js';
import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { Badge, Button, DayPicker, Empty, Loadable, Segmented, Table } from '../../components/ui/index.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLookups } from '../../context/LookupContext.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useApi } from '../../hooks/useApi.js';
import { addDays, formatDateTime, formatDay, today } from '../../utils/format.js';

const FLAGS = { normal: ['neutral', 'Normal'], late: ['critical', 'Late login'], early: ['warning', 'Early logout'] };

function Sessions() {
  const [date, setDate] = useState(today());
  const query = useApi('/crew/sessions', { date });
  return (
    <div className="stack"><DayPicker value={date} onChange={setDate} />
      <div className="card flush"><Loadable query={query} isEmpty={(d) => !d.length} empty={<Empty title="No duty records for this day" />}>
        {(rows) => <Table rows={rows} columns={[{ key: 'name', label: 'Name', render: (r) => <>{r.name}<small className="sub">{r.code}</small></> }, { key: 'home', label: 'Home location' }, { key: 'shift', label: 'Shift', render: (r) => r.shift ?? 'Not rostered' },
          { key: 'login_at', label: 'Login', render: (r) => formatDateTime(r.login_at) }, { key: 'logout_at', label: 'Logout', render: (r) => (r.logout_at ? formatDateTime(r.logout_at) : 'On duty') }, { key: 'flag', label: 'Attendance', render: (r) => <Badge tone={FLAGS[r.flag][0]}>{FLAGS[r.flag][1]}</Badge> }]} />}
      </Loadable></div></div>
  );
}

function Roster() {
  const { can } = useAuth();
  const { shifts } = useLookups();
  const [from, setFrom] = useState(today());
  const query = useApi('/crew/roster', { from });
  const { run, busy } = useAction();
  const change = async (transporter_id, work_date, value) => { await run(() => api.put('/crew/roster', { transporter_id, work_date, shift_type_id: value ? Number(value) : null }), 'Roster updated'); query.reload(); };
  return (
    <div className="stack">
      <div className="toolbar"><Button onClick={() => setFrom(addDays(from, -7))}>Previous week</Button><Button onClick={() => setFrom(today())}>From today</Button><Button onClick={() => setFrom(addDays(from, 7))}>Next week</Button></div>
      <div className="card flush"><Loadable query={query}>
        {(d) => <Table rows={d.people} columns={[{ key: 'name', label: 'Name', render: (r) => <>{r.name}<small className="sub">{r.home}</small></> }, ...d.dates.map((date) => ({ key: date, label: formatDay(date), render: (r) => (
          <select className="compact" aria-label={`${r.name}, ${formatDay(date)}`} disabled={busy || !can('shifts:edit') || date < today()} value={r.shifts[date] ?? ''} onChange={(e) => change(r.id, date, e.target.value)}><option value="">Off</option>{shifts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>) }))]} />}
      </Loadable></div>
    </div>
  );
}

const ShiftTypes = () => (
  <CrudScreen embedded resource="shifts" privilege="shifts" title="Shifts" noun="shift" columns={[{ key: 'name', label: 'Name', sort: 'name' }, { key: 'start_time', label: 'Starts', sort: 'start_time' }, { key: 'end_time', label: 'Ends' }]}
    fields={[{ key: 'name', label: 'Name', required: true }, { key: 'start_time', label: 'Starts', type: 'time', required: true }, { key: 'end_time', label: 'Ends', type: 'time', required: true, hint: 'An earlier time than the start means the next morning' }]} />
);

export function ShiftManagement() {
  const [tab, setTab] = useState('sessions');
  return (
    <div className="stack">
      <Segmented label="Shift management" items={[{ value: 'sessions', label: 'Attendance' }, { value: 'roster', label: 'Roster' }, { value: 'types', label: 'Shifts' }]} value={tab} onChange={setTab} />
      {tab === 'sessions' ? <Sessions /> : tab === 'roster' ? <Roster /> : <ShiftTypes />}
    </div>
  );
}
