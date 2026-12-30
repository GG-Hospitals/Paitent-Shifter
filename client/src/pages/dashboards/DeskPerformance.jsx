import { useState } from 'react';
import { CATEGORY_TABS, Card, Loadable, PATIENT_TYPES, PageHeader, Segmented, Select, Tabs, areaOptions } from '../../components/ui/index.jsx';
import { useRange } from '../../components/ui/RangePicker.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLookups } from '../../context/LookupContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { formatDuration } from '../../utils/format.js';

const Facts = ({ rows }) => <dl className="facts">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;

export default function DeskPerformance() {
  const { user } = useAuth();
  const { areas } = useLookups();
  const [category, setCategory] = useState('patient');
  const [patientType, setPatientType] = useState('');
  const [area, setArea] = useState(user.area_id ?? '');
  const { range, picker } = useRange('6');
  const options = areaOptions(areas.filter((a) => !a.is_pool));
  const areaId = area || options[0]?.value;
  const query = useApi(areaId ? '/dashboard/desk' : null, { areaId, category, ...(category === 'patient' && { patientType }), ...range });
  const stars = (v) => (v === null ? 'Not rated' : `${v} out of 5`);
  return (
    <>
      <PageHeader title="Desk performance">{picker}</PageHeader>
      <div className="toolbar"><Select label="Area" options={options} placeholder={null} value={areaId} onChange={setArea} /><Tabs items={CATEGORY_TABS} value={category} onChange={setCategory} />{category === 'patient' && <Segmented label="Patient type" items={PATIENT_TYPES} value={patientType} onChange={setPatientType} />}</div>
      <Loadable query={query}>
        {(d) => <div className="grid three">
          <Card title="Trips from this desk"><Facts rows={[['Booked', d.trips.booked], ['Cancelled', d.trips.cancelled], ['Postponed', d.trips.postponed]]} /></Card>
          <Card title="Average wait"><Facts rows={[['At pickup', formatDuration(d.waiting.origin)], ['At destination', formatDuration(d.waiting.destination)]]} /></Card>
          <Card title="Ratings"><Facts rows={[['As pickup', stars(d.ratings.origin)], ['As destination', stars(d.ratings.destination)]]} /></Card>
        </div>}
      </Loadable>
    </>
  );
}
