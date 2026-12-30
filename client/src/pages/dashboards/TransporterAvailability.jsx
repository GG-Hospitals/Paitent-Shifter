import { useState } from 'react';
import { COLORS, TimeAreas, TimeLines } from '../../components/charts/index.jsx';
import { Card, DayPicker, Empty, Loadable, PageHeader, Select, toOptions } from '../../components/ui/index.jsx';
import { useLookups } from '../../context/LookupContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { today } from '../../utils/format.js';

export default function TransporterAvailability() {
  const { areas } = useLookups();
  const [date, setDate] = useState(today());
  const [homeAreaId, setHome] = useState('');
  const query = useApi('/dashboard/availability', { date, homeAreaId });
  return (
    <>
      <PageHeader title="Transporter availability"><DayPicker value={date} onChange={setDate} /></PageHeader>
      <div className="toolbar"><Select label="Home location" placeholder="All locations" options={toOptions(areas.filter((a) => a.is_pool))} value={homeAreaId} onChange={setHome} /></div>
      <Loadable query={query} isEmpty={(d) => !d.length} empty={<Empty title="No crew records for this day" />}>
        {(d) => (
          <div className="stack">
            <Card title="Crew on duty"><TimeAreas data={d} series={[{ key: 'onTrip', name: 'On a trip', color: COLORS.on_trip }, { key: 'onBreak', name: 'On break', color: COLORS.on_break }, { key: 'available', name: 'Available', color: COLORS.available }]} /></Card>
            <Card title="Trips booked so far, whole hospital"><TimeLines data={d} series={[{ key: 'booked', name: 'Trips booked', color: COLORS.demand }]} /></Card>
          </div>
        )}
      </Loadable>
    </>
  );
}
