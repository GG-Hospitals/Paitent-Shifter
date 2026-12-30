import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { Badge, areaOptions, toOptions } from '../../components/ui/index.jsx';

const buildings = (lookups) => toOptions(lookups.buildings);
const floors = (lookups, values) => toOptions(lookups.floors.filter((f) => !values.building_id || String(f.building_id) === String(values.building_id)));

export default function Areas() {
  return (
    <CrudScreen
      resource="areas" privilege="locations" title="Areas" noun="area"
      filters={[{ key: 'building_id', label: 'Building', options: buildings, clears: ['floor_id'] }, { key: 'floor_id', label: 'Floor', options: floors }]}
      columns={[
        { key: 'name', label: 'Name', sort: 'name' }, { key: 'code', label: 'Code', sort: 'code' }, { key: 'building', label: 'Building', sort: 'building' }, { key: 'floor', label: 'Floor', sort: 'floor' },
        { key: 'use', label: 'Used for', render: (r) => (r.is_pool ? <Badge tone="info">Home location</Badge> : [r.allow_patient && 'Patient', r.allow_generic && 'Generic'].filter(Boolean).join(', ') || '–') },
      ]}
      fields={[
        { key: 'building_id', label: 'Building', type: 'select', required: true, options: buildings, clears: ['floor_id'] },
        { key: 'floor_id', label: 'Floor', type: 'select', required: true, options: (lookups, values) => (values.building_id ? floors(lookups, values) : []) },
        { key: 'name', label: 'Name', required: true }, { key: 'code', label: 'Code', required: true },
        { key: 'parent_area_id', label: 'Part of', type: 'select', placeholder: 'Not part of another area', options: (lookups, _values, row) => areaOptions(lookups.areas.filter((a) => a.id !== row?.id)) },
        { key: 'allow_patient', label: 'Patient transport', type: 'checkbox', initial: true }, { key: 'allow_generic', label: 'Generic transport', type: 'checkbox', initial: true }, { key: 'is_pool', label: 'Home location for transporters', type: 'checkbox' },
        { key: 'min_available', label: 'Minimum transporters available', type: 'number', min: 0, initial: 0, hint: 'Used for home locations' }, { key: 'notes', label: 'Notes', type: 'textarea', maxLength: 500 },
      ]}
    />
  );
}
