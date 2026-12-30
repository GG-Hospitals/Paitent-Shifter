import { formatDuration, hourLabel } from '../utils/format.js';
import { Card, Empty, Table } from './ui/index.jsx';

const Trip = ({ seconds, id }) => <span title={id ? `Trip ${id}` : undefined}>{formatDuration(seconds)}</span>;

const TAT = [
  { key: 'label', label: 'Stage' },
  { key: 'min', label: 'Fastest', align: 'num', render: (r) => <Trip seconds={r.min} id={r.minTrip} /> },
  { key: 'max', label: 'Slowest', align: 'num', render: (r) => <Trip seconds={r.max} id={r.maxTrip} /> },
  { key: 'avg', label: 'Average', align: 'num', render: (r) => <span className={`rating rating-${r.rating}`}>{formatDuration(r.avg)}</span> },
];
const BANDS = [
  { key: 'label', label: 'Stage' },
  { key: 'within', label: 'Within ETA', align: 'num', render: (r) => <><b>{r.within}</b><small className="sub">under {r.eta} min</small></> },
  { key: 'between', label: 'Late', align: 'num', render: (r) => <><b>{r.between}</b><small className="sub">{r.eta}–{r.timeout} min</small></> },
  { key: 'beyond', label: 'Timed out', align: 'num', render: (r) => <><b>{r.beyond}</b><small className="sub">over {r.timeout} min</small></> },
];
const HOURLY = [
  { key: 'hour', label: 'Hour', render: (r) => `${hourLabel(r.hour)}–${hourLabel((r.hour + 1) % 24)}` },
  { key: 'crew', label: 'Crew on duty', align: 'num', render: (r) => (r.minCrew === null ? '–' : r.minCrew === r.maxCrew ? r.minCrew : `${r.minCrew}–${r.maxCrew}`) },
  { key: 'trips', label: 'Trips', align: 'num' },
  { key: 'attend', label: 'Time to attend', align: 'num', render: (r) => formatDuration(r.attend) },
  { key: 'complete', label: 'Time to complete', align: 'num', render: (r) => formatDuration(r.complete) },
];

/** The tables shared by Hospital performance and Transporter performance. */
export function PerformanceView({ data }) {
  const byKey = (r) => r.key;
  return (
    <div className="grid two">
      <Card title="Turnaround time"><Table columns={TAT} rows={data.rows} rowKey={byKey} />
        <p className="key"><span className="rating rating-good">Within ETA</span><span className="rating rating-warning">Between ETA and timeout</span><span className="rating rating-critical">After timeout</span></p></Card>
      <Card title="Trips against target"><Table columns={BANDS} rows={data.rows} rowKey={byKey} /></Card>
      <Card title="Bookings"><dl className="facts"><div><dt>Completed</dt><dd>{data.bookings.completed}</dd></div><div><dt>In progress</dt><dd>{data.bookings.inProgress}</dd></div><div><dt>Cancelled</dt><dd>{data.bookings.cancelled}</dd></div></dl></Card>
      <Card title="Cancellations">
        {data.cancellations.length ? <><dl className="facts">{data.cancellations.map((c) => <div key={c.reason}><dt>{c.reason}</dt><dd>{c.count}</dd></div>)}</dl><p className="muted">Crew time lost: {formatDuration(data.secondsLost)}</p></> : <Empty title="No cancellations" />}
      </Card>
      {data.hourly && <Card title="Hour by hour" className="wide"><Table columns={HOURLY} rows={data.hourly} rowKey={(r) => r.hour} /></Card>}
      <p className="muted wide">Time to attend runs from when a trip is due until the transporter reaches pickup. Time to complete runs until the trip is finished.</p>
    </div>
  );
}
