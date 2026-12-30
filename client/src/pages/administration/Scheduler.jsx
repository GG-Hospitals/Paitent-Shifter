import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { Badge, areaOptions, toOptions } from '../../components/ui/index.jsx';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const places = (lookups) => areaOptions(lookups.areas.filter((a) => a.allow_generic));
const tasks = (lookups) => toOptions(lookups.tasks);

function DayField({ form, error }) {
  const chosen = String(form.values.days || '').split(',').filter(Boolean);
  const toggle = (day) => form.set('days', (chosen.includes(day) ? chosen.filter((d) => d !== day) : [...chosen, day]).sort().join(','));
  return (
    <fieldset className={`days ${error ? 'has-error' : ''}`}><legend>Repeats on</legend>{DAYS.map((name, i) => <label key={name}><input type="checkbox" checked={chosen.includes(String(i))} onChange={() => toggle(String(i))} /> {name}</label>)}{error && <small>{error}</small>}</fieldset>
  );
}

export default function Scheduler() {
  return (
    <CrudScreen
      resource="schedules" privilege="schedules" title="Scheduled trips" noun="schedule"
      filters={[{ key: 'generic_task_id', label: 'Task', options: tasks }]}
      columns={[
        { key: 'name', label: 'Name', sort: 'name' }, { key: 'task', label: 'Task' }, { key: 'route', label: 'Route', render: (r) => `${r.origin} to ${r.destination}` }, { key: 'run_time', label: 'Time', sort: 'run_time' },
        { key: 'days', label: 'Days', render: (r) => (r.days.split(',').length === 7 ? 'Every day' : r.days.split(',').map((d) => DAYS[d]).join(', ')) }, { key: 'enabled', label: 'Status', render: (r) => <Badge tone={r.enabled ? 'good' : 'neutral'}>{r.enabled ? 'Enabled' : 'Paused'}</Badge> },
      ]}
      fields={[
        { key: 'name', label: 'Name', required: true }, { key: 'generic_task_id', label: 'Task', type: 'select', required: true, options: tasks }, { key: 'origin_area_id', label: 'Pickup', type: 'select', required: true, options: places }, { key: 'destination_area_id', label: 'Destination', type: 'select', required: true, options: places },
        { key: 'run_time', label: 'Time', type: 'time', required: true }, { key: 'days', type: 'custom', initial: '0,1,2,3,4,5,6', render: DayField }, { key: 'enabled', label: 'Enabled', type: 'checkbox', initial: true },
      ]}
    />
  );
}
