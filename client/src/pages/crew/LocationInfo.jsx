import { useState } from 'react';
import { CrewState } from '../../components/CrewState.jsx';
import { Empty, Loadable, PageHeader, Table, Tabs } from '../../components/ui/index.jsx';
import { POLL_MS } from '../../config/app.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useApi } from '../../hooks/useApi.js';

// Shows recorded home areas. Live positions need a tracking feed, which is not part of this project.
export default function LocationInfo() {
  const { can } = useAuth();
  const [tab, setTab] = useState('crew');
  const crew = useApi(tab === 'crew' ? '/crew' : null, {}, { poll: POLL_MS });
  const equipment = useApi(tab === 'equipment' ? '/admin/equipment' : null, { size: 100 });
  return (
    <>
      <PageHeader title="Location info" />
      <Tabs items={[{ value: 'crew', label: 'Transporters' }, ...(can('equipment:view') ? [{ value: 'equipment', label: 'Equipment' }] : [])]} value={tab} onChange={setTab} />
      <p className="notice">Live tracking is not connected. This list shows each home location, not where people or equipment are right now.</p>
      <div className="card flush">
        {tab === 'crew' ? <Loadable query={crew} isEmpty={(d) => !d.length} empty={<Empty title="Nobody is on duty" />}>{(d) => <Table rows={d} columns={[{ key: 'name', label: 'Name' }, { key: 'home', label: 'Home location' }, { key: 'home_place', label: 'Floor' }, { key: 'state', label: 'State', render: (r) => <CrewState state={r.state} /> }]} />}</Loadable>
          : <Loadable query={equipment}>{(d) => <Table rows={d.rows} columns={[{ key: 'code', label: 'Code' }, { key: 'type', label: 'Type' }, { key: 'area', label: 'Home location' }]} />}</Loadable>}
      </div>
    </>
  );
}
