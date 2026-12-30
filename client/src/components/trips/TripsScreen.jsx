import { Filter, Plus } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api/client.js';
import { POLL_MS } from '../../config/app.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLookups } from '../../context/LookupContext.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useApi } from '../../hooks/useApi.js';
import { Button, Empty, Input, Loadable, PATIENT_TYPES, PageHeader, Pagination, Segmented, Select, Switch, Tabs, areaOptions, toOptions } from '../ui/index.jsx';
import { useRange } from '../ui/RangePicker.jsx';
import { BookTripDrawer } from './BookTripDrawer.jsx';
import { TripActionDrawer } from './TripActionDrawers.jsx';
import { TripCard } from './TripCard.jsx';

const GROUPS = [['', 'All', 'all'], ['pending', 'Pending', 'pending'], ['in_progress', 'In progress', 'in_progress'], ['completed', 'Completed', 'completed'], ['cancelled', 'Cancelled', 'cancelled'], ['postponed', 'Postponed', 'postponed']];
const NO_FILTERS = { search: '', originAreaId: '', destinationAreaId: '', transporterId: '', equipmentTypeId: '', patientType: '', taskId: '' };

/** Trip list used for both patient and generic transport. */
export function TripsScreen({ category, title }) {
  const patient = category === 'patient';
  const { user, can } = useAuth();
  const lookups = useLookups();
  const [view, setView] = useState('requested');
  const [group, setGroup] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [drawer, setDrawer] = useState(null);
  const { range, picker } = useRange();
  const { run, busy } = useAction();
  const query = useApi('/trips', { category, view, group, page, ...filters, ...range }, { poll: POLL_MS });
  const filter = (key) => ({ value: filters[key], onChange: (v) => { setFilters((f) => ({ ...f, [key]: v })); setPage(1); } });
  const active = Object.values(filters).filter(Boolean).length;
  const { data } = query;
  const places = areaOptions(lookups.areas.filter((a) => a[`allow_${category}`]));
  const finish = () => { setDrawer(null); query.reload(); };

  return (
    <>
      <PageHeader title={title}>
        {data && can('booking_control:update') && <Switch label="Trip booking" checked={data.bookingEnabled} disabled={busy} onChange={async (enabled) => { await run(() => api.put(`/trips/booking/${category}`, { enabled }), enabled ? 'Booking is on' : 'Booking is off'); query.reload(); }} />}
        {can(`${category}_trips:book`) && <Button variant="primary" icon={Plus} disabled={!data?.bookingEnabled} onClick={() => setDrawer({ action: 'book' })}>Book trip</Button>}
      </PageHeader>
      {data && !data.bookingEnabled && <p className="notice">Trip booking is switched off. Trips already booked carry on as normal.</p>}
      <div className="toolbar">
        {user.area_id && <Segmented label="Direction" items={[{ value: 'requested', label: 'Requested' }, { value: 'incoming', label: 'Incoming' }]} value={view} onChange={(v) => { setView(v); setPage(1); }} />}
        {picker}
        <Button icon={Filter} aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>Filters{active ? ` (${active})` : ''}</Button>
      </div>
      {showFilters && (
        <div className="card filters">
          <Input label={patient ? 'Trip, patient or UHID' : 'Trip number'} type="search" {...filter('search')} />
          {patient ? <Select label="Patient type" placeholder={null} options={PATIENT_TYPES} {...filter('patientType')} /> : <Select label="Task" placeholder="All" options={toOptions(lookups.tasks)} {...filter('taskId')} />}
          {(!user.area_id || view === 'incoming') && <Select label="Pickup" placeholder="All" options={places} {...filter('originAreaId')} />}
          {(!user.area_id || view === 'requested') && <Select label="Destination" placeholder="All" options={places} {...filter('destinationAreaId')} />}
          <Select label="Transporter" placeholder="All" options={toOptions(lookups.transporters)} {...filter('transporterId')} />
          <Select label="Equipment" placeholder="All" options={toOptions(lookups.equipmentTypes)} {...filter('equipmentTypeId')} />
          <Button onClick={() => { setFilters(NO_FILTERS); setPage(1); }} disabled={!active}>Clear</Button>
        </div>
      )}
      <Tabs label="Status" items={GROUPS.map(([value, label, key]) => ({ value, label, count: data?.counts[key] }))} value={group} onChange={(v) => { setGroup(v); setPage(1); }} />
      <Loadable query={query} isEmpty={(d) => !d.rows.length} empty={<Empty title="No trips found">Change the period, status or filters to see more.</Empty>}>
        {(d) => <><div className="trips">{d.rows.map((trip) => <TripCard key={trip.id} trip={trip} onChange={query.reload} onOpen={(action, t) => setDrawer({ action, trip: t })} />)}</div><Pagination page={d.page} size={d.size} total={d.total} onChange={setPage} /></>}
      </Loadable>
      {drawer?.action === 'book' && <BookTripDrawer category={category} maxTransporters={data.maxTransporters} onClose={() => setDrawer(null)} onBooked={finish} />}
      {drawer?.trip && <TripActionDrawer action={drawer.action} trip={drawer.trip} maxTransporters={data.maxTransporters} onClose={() => setDrawer(null)} onDone={finish} />}
    </>
  );
}
