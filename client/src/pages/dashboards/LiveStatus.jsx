import { useState } from 'react';
import { BookingCharts } from '../../components/charts/BookingCharts.jsx';
import { COLORS, CategoryBars, Donut } from '../../components/charts/index.jsx';
import { CATEGORY_TABS, Card, Loadable, PageHeader, Tabs } from '../../components/ui/index.jsx';
import { POLL_MS } from '../../config/app.js';
import { useApi } from '../../hooks/useApi.js';

const STATES = [['available', 'Available'], ['on_trip', 'On a trip'], ['on_break', 'On break']];
const STATUSES = [['pending', 'Pending'], ['in_progress', 'In progress'], ['completed', 'Completed'], ['cancelled', 'Cancelled'], ['postponed', 'Postponed']];

export default function LiveStatus() {
  const [category, setCategory] = useState('');
  const bookings = useApi('/dashboard/bookings', { category }, { poll: POLL_MS * 4 });
  const status = useApi('/dashboard/status', { category }, { poll: POLL_MS });
  return (
    <>
      <PageHeader title="Live status" />
      <Tabs items={[{ value: '', label: 'All' }, ...CATEGORY_TABS]} value={category} onChange={setCategory} />
      <div className="stack">
        <Card title="Bookings today"><Loadable query={bookings}>{(d) => <BookingCharts data={d} category={category} />}</Loadable></Card>
        <Loadable query={status}>
          {(d) => (
            <div className="grid three">
              <Card title="Transporters now"><Donut centre="transporters" items={[...STATES, ['off_duty', 'Off duty']].map(([key, name]) => ({ name, value: d.transporters[key], color: COLORS[key] }))} /></Card>
              <Card title="By home location"><CategoryBars data={d.pools} series={STATES.map(([key, name]) => ({ key, name, color: COLORS[key] }))} height={260} />
                {d.pools.filter((p) => p.available < p.min_available).map((p) => <p className="muted" key={p.id}>{p.name} is below its minimum of {p.min_available} available</p>)}</Card>
              <Card title="Trips today"><Donut centre="trips" items={STATUSES.map(([key, name]) => ({ name, value: d.counts[key], color: COLORS[key] }))} /></Card>
            </div>
          )}
        </Loadable>
      </div>
    </>
  );
}
