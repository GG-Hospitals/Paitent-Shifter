import { useState } from 'react';
import { COLORS, CategoryBars, Donut } from '../../components/charts/index.jsx';
import { Card, Loadable, PageHeader, Table, Tabs } from '../../components/ui/index.jsx';
import { useRange } from '../../components/ui/RangePicker.jsx';
import { POLL_MS } from '../../config/app.js';
import { useApi } from '../../hooks/useApi.js';

function Availability() {
  const query = useApi('/dashboard/equipment', {}, { poll: POLL_MS });
  return (
    <Loadable query={query}>
      {(rows) => <div className="grid two">{rows.map((r) => <Card key={r.id} title={r.name}><Donut centre="in service" items={[{ name: 'Available', value: r.available, color: COLORS.available }, { name: 'On a trip', value: r.on_trip, color: COLORS.on_trip }, { name: 'Reserved for waiting trips', value: r.total - r.available - r.on_trip, color: COLORS.demand }]} />
        {r.shortage > 0 && <p className="form-error">Short by {r.shortage}</p>}</Card>)}</div>}
    </Loadable>
  );
}
function Utilisation() {
  const { range, picker } = useRange('6');
  const query = useApi('/dashboard/equipment/utilization', range);
  return (
    <div className="stack"><div className="toolbar">{picker}</div>
      <Loadable query={query}>
        {(rows) => <div className="grid two"><Card title="Completed trips"><CategoryBars data={rows} series={[{ key: 'trips', name: 'Trips', color: COLORS.on_trip }]} /></Card>
          <Card title="Time in use"><Table rowKey={(r) => r.name} rows={rows} columns={[{ key: 'name', label: 'Equipment' }, { key: 'trips', label: 'Trips', align: 'num' }, { key: 'hours', label: 'Hours in use', align: 'num' }]} /></Card></div>}
      </Loadable></div>
  );
}
export default function EquipmentDashboard() {
  const [tab, setTab] = useState('availability');
  return (
    <><PageHeader title="Equipment" /><Tabs items={[{ value: 'availability', label: 'Availability' }, { value: 'utilization', label: 'Utilization' }]} value={tab} onChange={setTab} />{tab === 'availability' ? <Availability /> : <Utilisation />}</>
  );
}
