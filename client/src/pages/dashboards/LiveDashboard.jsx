import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, CATEGORY_TABS, Card, Empty, Loadable, PageHeader, Tabs } from '../../components/ui/index.jsx';
import { POLL_MS } from '../../config/app.js';
import { useApi } from '../../hooks/useApi.js';
import { formatDuration, formatTime } from '../../utils/format.js';

const CREW = [['total', 'On duty'], ['available', 'Available'], ['on_trip', 'On a trip'], ['on_break', 'On break']];
const BOOKINGS = [['all', 'Raised'], ['pending', 'Pending'], ['in_progress', 'In progress'], ['completed', 'Completed'], ['cancelled', 'Cancelled'], ['postponed', 'Postponed']];
const TIMES = [['assignment', 'To assign'], ['acceptance', 'To accept'], ['transport', 'On the move'], ['endToEnd', 'Start to finish']];

export default function LiveDashboard() {
  const [category, setCategory] = useState('patient');
  const query = useApi('/dashboard/live', { category }, { poll: POLL_MS });
  return (
    <>
      <PageHeader title="Live dashboard" />
      <Tabs items={CATEGORY_TABS} value={category} onChange={setCategory} />
      <Loadable query={query}>
        {(d) => (
          <div className="stack">
            <div className="tiles">{CREW.map(([key, label]) => <div className="tile" key={key}><span>{label}</span><strong>{d.crew[key]}</strong></div>)}</div>
            <Card title="Bookings today"><ol className="flow">{BOOKINGS.map(([key, label]) => <li key={key} className={`flow-${key}`}><strong>{d.counts[key]}</strong><span>{label}</span></li>)}</ol></Card>
            <div className="grid two">
              <Card title="Average times today"><dl className="facts big">{TIMES.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{formatDuration(d.averages[key])}</dd></div>)}</dl></Card>
              <Card title="Open delay alerts" actions={<Link to="/notifications">See all</Link>}>
                {d.alerts.length ? <ul className="alerts">{d.alerts.map((a) => <li key={a.id}><span>{a.message}<small>Trip {a.trip_id}, {formatTime(a.created_at)}</small></span><Badge tone={a.level ? 'critical' : 'warning'}>{a.level ? `Level ${a.level}` : 'Past ETA'}</Badge></li>)}</ul> : <Empty title="No open alerts" />}
              </Card>
            </div>
          </div>
        )}
      </Loadable>
    </>
  );
}
