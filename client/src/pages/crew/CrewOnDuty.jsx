import { useState } from 'react';
import { Card, Loadable, PageHeader, Tabs } from '../../components/ui/index.jsx';
import { POLL_MS } from '../../config/app.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { CrewList } from './CrewList.jsx';
import { ShiftManagement } from './ShiftManagement.jsx';

function Overview() {
  const query = useApi('/crew/overview', {}, { poll: POLL_MS });
  return (
    <Loadable query={query}>
      {(d) => <div className="stack">{[['total', 'Everyone on duty'], ['patient', 'Can do patient transport'], ['generic', 'Can do generic transport']].map(([key, title]) => (
        <Card key={key} title={title}><div className="tiles plain">{[['total', 'On duty'], ['available', 'Available'], ['on_trip', 'On a trip'], ['on_break', 'On break']].map(([k, label]) => <div className="tile" key={k}><span>{label}</span><strong>{d[key][k]}</strong></div>)}</div></Card>))}</div>}
    </Loadable>
  );
}

export default function CrewOnDuty() {
  const { can } = useAuth();
  const [tab, setTab] = useState('overview');
  const tabs = [{ value: 'overview', label: 'Overview' }, { value: 'all', label: 'All crew' }, { value: 'home', label: 'By home location' }, ...(can('shifts:view') ? [{ value: 'shifts', label: 'Shift management' }] : [])];
  return (
    <>
      <PageHeader title="Crew on duty" />
      <Tabs items={tabs} value={tab} onChange={setTab} />
      {tab === 'overview' && <Overview />}
      {tab === 'all' && <CrewList />}
      {tab === 'home' && <CrewList grouped />}
      {tab === 'shifts' && <ShiftManagement />}
    </>
  );
}
