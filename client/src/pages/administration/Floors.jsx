import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { toOptions } from '../../components/ui/index.jsx';

const buildings = (lookups) => toOptions(lookups.buildings);

export default function Floors() {
  return (
    <CrudScreen
      resource="floors" privilege="locations" title="Floors" noun="floor"
      filters={[{ key: 'building_id', label: 'Building', options: buildings }]}
      columns={[{ key: 'name', label: 'Name', sort: 'name' }, { key: 'code', label: 'Code', sort: 'code' }, { key: 'building', label: 'Building', sort: 'building' }, { key: 'created_by', label: 'Created by' }, { key: 'updated_by', label: 'Updated by' }]}
      fields={[{ key: 'building_id', label: 'Building', type: 'select', required: true, options: buildings }, { key: 'name', label: 'Name', required: true }, { key: 'code', label: 'Code', required: true }]}
    />
  );
}
