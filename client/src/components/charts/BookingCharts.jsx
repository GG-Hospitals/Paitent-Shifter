import { COLORS, TimeBars, TimeLines } from './index.jsx';

const SERIES = [['ip', 'Inpatient', 'totalIp'], ['op', 'Outpatient', 'totalOp'], ['generic', 'Generic', 'totalGeneric']];

/** Bookings per 15 minutes, and the running total underneath on the same clock. */
export function BookingCharts({ data, category }) {
  const shown = SERIES.filter(([key]) => !category || (category === 'generic') === (key === 'generic'));
  return (
    <>
      <h3>Booked every 15 minutes</h3>
      <TimeBars data={data} series={shown.map(([key, name]) => ({ key, name, color: COLORS[key] }))} height={190} />
      <h3>Running total</h3>
      <TimeLines data={data} series={[...(shown.length > 1 ? [{ key: 'total', name: 'All', color: '#1b2b2b', dash: '5 4' }] : []), ...shown.map(([key, name, total]) => ({ key: total, name, color: COLORS[key] }))]} height={200} />
    </>
  );
}
