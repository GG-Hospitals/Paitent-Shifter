import { useState } from 'react';
import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { Badge, Tabs, areaOptions, toOptions } from '../../components/ui/index.jsx';

const CONDITIONS = [{ value: 'in_service', label: 'In service', tone: 'good' }, { value: 'maintenance', label: 'Under maintenance', tone: 'warning' }, { value: 'out_of_service', label: 'Out of service', tone: 'critical' }];
const types = (lookups) => toOptions(lookups.equipmentTypes);

export default function Equipment() {
  const [tab, setTab] = useState('items');
  const tabs = <Tabs items={[{ value: 'items', label: 'Equipment' }, { value: 'types', label: 'Types' }]} value={tab} onChange={setTab} />;
  if (tab === 'types') {
    return (
      <CrudScreen key="types" resource="equipment-types" privilege="equipment" title="Equipment types" noun="type"
        columns={[{ key: 'name', label: 'Name', sort: 'name' }, { key: 'for_patients', label: 'Carries patients', render: (r) => (r.for_patients ? 'Yes' : 'No') }]} fields={[{ key: 'name', label: 'Name', required: true }, { key: 'for_patients', label: 'Carries patients', type: 'checkbox' }]}>{tabs}</CrudScreen>
    );
  }
  return (
    <CrudScreen
      key="items" resource="equipment" privilege="equipment" title="Equipment" noun="item"
      filters={[{ key: 'type_id', label: 'Type', options: types }, { key: 'condition', label: 'Condition', options: () => CONDITIONS }]}
      columns={[{ key: 'code', label: 'Code', sort: 'code' }, { key: 'type', label: 'Type', sort: 'type' }, { key: 'area', label: 'Home location' }, { key: 'condition', label: 'Condition', sort: 'condition', render: (r) => { const c = CONDITIONS.find((x) => x.value === r.condition); return <Badge tone={c.tone}>{c.label}</Badge>; } }]}
      fields={[{ key: 'code', label: 'Code', required: true }, { key: 'type_id', label: 'Type', type: 'select', required: true, options: types }, { key: 'area_id', label: 'Home location', type: 'select', placeholder: 'None', options: (l) => areaOptions(l.areas) }, { key: 'condition', label: 'Condition', type: 'select', placeholder: null, initial: 'in_service', options: () => CONDITIONS }]}
    >{tabs}</CrudScreen>
  );
}
