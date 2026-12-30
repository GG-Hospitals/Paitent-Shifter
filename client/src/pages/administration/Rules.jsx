import { useState } from 'react';
import { api } from '../../api/client.js';
import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { Button, Card, Checkbox, Input, Loadable, PageHeader } from '../../components/ui/index.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { useToast } from '../../context/ToastContext.jsx';

// name -> title and [field, label, max]. Fields without a max are on/off.
const RULES = {
  automation: ['Automatic assignment', [['autoAssign', 'Assign trips automatically'], ['appointmentWindowMinutes', 'Queue appointments this many minutes early', 240]]],
  allotment: ['Priority weights', [['patient', 'Patient transport', 10], ['generic', 'Generic transport', 10], ['emergency', 'Emergency multiplier', 10]]],
  booking: ['Trip booking', [['patientEnabled', 'Patient booking is open'], ['genericEnabled', 'Generic booking is open'], ['allowSameFloor', 'Allow trips within one floor']]],
  transportersPerTrip: ['Transporters per trip', [['max', 'Most people on one trip', 6]]],
  breaks: ['Breaks', [['perDay', 'Breaks a day', 20], ['minutesPerDay', 'Minutes a day', 480], ['autoApprove', 'Start breaks without approval']]],
  shiftAlerts: ['Shift attendance', [['lateLoginMinutes', 'Late after (minutes)', 240], ['earlyLogoutMinutes', 'Early before (minutes)', 240]]],
};

function RuleCard({ name, values }) {
  const [title, fields] = RULES[name];
  const { can } = useAuth();
  const toast = useToast();
  const form = useForm(values);
  const [saved, setSaved] = useState(values);
  const locked = !can('rules:edit');
  const changed = fields.some(([key]) => String(form.values[key]) !== String(saved[key]));
  const save = (e) => { e.preventDefault(); form.submit(async (v) => { setSaved((await api.put(`/settings/${name}`, v))[name]); toast.success(`${title} saved`); }); };
  return (
    <Card title={title}><form className="rule" onSubmit={save}>
      {fields.map(([key, label, max]) => (max ? <Input key={key} label={label} type="number" min="0" max={max} disabled={locked} {...form.bind(key)} /> : <Checkbox key={key} label={label} disabled={locked} checked={form.values[key]} onChange={(v) => form.set(key, v)} />))}
      {!locked && <Button type="submit" size="sm" variant="primary" disabled={!changed} busy={form.busy}>Save</Button>}
    </form></Card>
  );
}

const REASONS = [['cancel', 'Cancellation reasons'], ['postpone', 'Postpone reasons'], ['emergency', 'Emergency reasons']];
const yesNo = (v) => (v ? 'Yes' : 'No');

export default function Rules() {
  const query = useApi('/settings');
  return (
    <><PageHeader title="Rules" />
      <Loadable query={query}>{(d) => <div className="grid three">{Object.keys(RULES).map((name) => <RuleCard key={name} name={name} values={d[name]} />)}</div>}</Loadable>
      {REASONS.map(([kind, title]) => (
        <CrudScreen key={kind} embedded resource="reasons" privilege="rules" deletePrivilege="rules:edit" title={title} noun="reason" fixed={{ kind, size: 100 }}
          columns={[{ key: 'name', label: 'Reason', sort: 'name' }, { key: 'for_desk', label: 'Desk', render: (r) => yesNo(r.for_desk) }, { key: 'for_transporter', label: 'Transporter', render: (r) => yesNo(r.for_transporter) }]}
          fields={[{ key: 'kind', type: 'custom', initial: kind, render: () => null }, { key: 'name', label: 'Reason', required: true }, { key: 'for_desk', label: 'Desks can choose it', type: 'checkbox', initial: true }, { key: 'for_transporter', label: 'Transporters can choose it', type: 'checkbox', initial: true }]} />))}</>
  );
}
