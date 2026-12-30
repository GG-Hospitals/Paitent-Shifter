import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { Badge, toOptions } from '../../components/ui/index.jsx';

const yesNo = (value) => (value ? 'Yes' : 'No');

export default function GenericTasks() {
  return (
    <CrudScreen
      resource="tasks" privilege="tasks" title="Generic tasks" noun="task"
      columns={[
        { key: 'name', label: 'Name', sort: 'name' }, { key: 'priority', label: 'Priority', sort: 'priority', render: (r) => <Badge tone={r.priority === 'high' ? 'critical' : 'neutral'}>{r.priority === 'high' ? 'High' : 'Normal'}</Badge> }, { key: 'weightage', label: 'Weightage', sort: 'weightage', align: 'num' },
        { key: 'equipment', label: 'Equipment' }, { key: 'auto_assign', label: 'Assigned automatically', render: (r) => yesNo(r.auto_assign) }, { key: 'enabled', label: 'Enabled', render: (r) => yesNo(r.enabled) },
      ]}
      fields={[
        { key: 'name', label: 'Name', required: true }, { key: 'priority', label: 'Priority', type: 'select', placeholder: null, initial: 'normal', options: () => [{ value: 'normal', label: 'Normal' }, { value: 'high', label: 'High' }] },
        { key: 'weightage', label: 'Weightage', type: 'number', min: 1, max: 10, initial: 1, hint: '1 to 10. Higher numbers are assigned sooner' }, { key: 'equipment_type_id', label: 'Equipment', type: 'select', placeholder: 'None', options: (l) => toOptions(l.equipmentTypes) },
        { key: 'auto_assign', label: 'Assign automatically', type: 'checkbox', initial: true }, { key: 'same_origin_destination', label: 'Pickup and destination can be the same', type: 'checkbox' }, { key: 'enabled', label: 'Enabled', type: 'checkbox', initial: true },
      ]}
    />
  );
}
