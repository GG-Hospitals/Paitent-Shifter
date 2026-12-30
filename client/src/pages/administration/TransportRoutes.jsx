import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { Badge, areaOptions } from '../../components/ui/index.jsx';

const places = (lookups) => areaOptions(lookups.areas.filter((a) => !a.is_pool));

export default function TransportRoutes() {
  return (
    <CrudScreen
      resource="routes" privilege="routes" title="Routes" noun="route"
      filters={[{ key: 'enabled', label: 'Status', options: () => [{ value: 'true', label: 'Enabled' }, { value: 'false', label: 'Disabled' }] }]}
      columns={[{ key: 'origin', label: 'From', sort: 'origin' }, { key: 'destination', label: 'To', sort: 'destination' }, { key: 'minutes', label: 'Minutes', sort: 'minutes', align: 'num' }, { key: 'distance_m', label: 'Distance', align: 'num', render: (r) => (r.distance_m ? `${r.distance_m} m` : '-') }, { key: 'instructions', label: 'Directions' }, { key: 'enabled', label: 'Status', render: (r) => <Badge tone={r.enabled ? 'good' : 'neutral'}>{r.enabled ? 'Enabled' : 'Disabled'}</Badge> }]}
      fields={[{ key: 'origin_area_id', label: 'From', type: 'select', required: true, options: places }, { key: 'destination_area_id', label: 'To', type: 'select', required: true, options: places }, { key: 'minutes', label: 'Expected minutes', type: 'number', min: 1, required: true }, { key: 'distance_m', label: 'Distance in metres', type: 'number', min: 1 }, { key: 'instructions', label: 'Directions', type: 'textarea', maxLength: 500 }, { key: 'enabled', label: 'Enabled', type: 'checkbox', initial: true }]}
    />
  );
}
