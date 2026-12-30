import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { Badge } from '../../components/ui/index.jsx';

const STATUSES = [{ value: 'in_use', label: 'In use', tone: 'good' }, { value: 'spare', label: 'Spare', tone: 'neutral' }, { value: 'faulty', label: 'Faulty', tone: 'critical' }];
const status = (value) => STATUSES.find((s) => s.value === value);

export default function Tags() {
  return (
    <CrudScreen
      resource="tags" privilege="tags" title="Tags" noun="tag"
      filters={[{ key: 'status', label: 'Status', options: () => STATUSES }]}
      columns={[{ key: 'code', label: 'Tag code', sort: 'code' }, { key: 'mac_id', label: 'MAC ID' }, { key: 'battery', label: 'Battery', sort: 'battery', align: 'num', render: (r) => (r.battery === null ? '–' : `${r.battery}%`) }, { key: 'model', label: 'Model' }, { key: 'assigned_to', label: 'Worn by' }, { key: 'status', label: 'Status', sort: 'status', render: (r) => <Badge tone={status(r.status).tone}>{status(r.status).label}</Badge> }]}
      fields={[{ key: 'code', label: 'Tag code', required: true }, { key: 'mac_id', label: 'MAC ID', required: true }, { key: 'model', label: 'Model' }, { key: 'battery', label: 'Battery (%)', type: 'number', min: 0, max: 100 }, { key: 'status', label: 'Status', type: 'select', placeholder: null, initial: 'spare', options: () => STATUSES }]}
    />
  );
}
