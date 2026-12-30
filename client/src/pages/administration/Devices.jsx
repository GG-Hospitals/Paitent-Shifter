import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { Badge, areaOptions } from '../../components/ui/index.jsx';

const STATUSES = [{ value: 'online', label: 'Online' }, { value: 'offline', label: 'Offline' }];

export default function Devices() {
  return (
    <CrudScreen
      resource="devices" privilege="devices" title="Devices" noun="device"
      filters={[{ key: 'status', label: 'Status', options: () => STATUSES }]}
      columns={[{ key: 'name', label: 'Name', sort: 'name' }, { key: 'code', label: 'Code', sort: 'code' }, { key: 'model', label: 'Model' }, { key: 'area', label: 'Area' }, { key: 'status', label: 'Status', sort: 'status', render: (r) => <Badge tone={r.status === 'online' ? 'good' : 'neutral'}>{r.status === 'online' ? 'Online' : 'Offline'}</Badge> }]}
      fields={[{ key: 'name', label: 'Name', required: true }, { key: 'code', label: 'Code', required: true }, { key: 'model', label: 'Model' }, { key: 'area_id', label: 'Area', type: 'select', placeholder: 'Not placed', options: (l) => areaOptions(l.areas) }, { key: 'status', label: 'Status', type: 'select', placeholder: null, initial: 'offline', options: () => STATUSES }]}
    />
  );
}
