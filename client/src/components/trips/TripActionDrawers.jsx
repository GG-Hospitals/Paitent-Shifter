import { useState } from 'react';
import { api } from '../../api/client.js';
import { useLookups } from '../../context/LookupContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useApi } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { inputToIso } from '../../utils/format.js';
import { Badge, Button, Drawer, Empty, Input, Loadable, Select, TextArea, toOptions } from '../ui/index.jsx';

function AssignDrawer({ trip, maxTransporters, onClose, onDone }) {
  const crew = useApi('/crew', { category: trip.category });
  const [chosen, setChosen] = useState(trip.transporters.map((t) => t.id));
  const { run, busy } = useAction();
  const toggle = (id) => setChosen((list) => (list.includes(id) ? list.filter((x) => x !== id) : maxTransporters === 1 ? [id] : [...list, id].slice(-maxTransporters)));
  const save = async () => { if (await run(() => api.post(`/trips/${trip.id}/assign`, { transporter_ids: chosen }), `Trip ${trip.id} assigned`)) onDone(); else crew.reload(); };
  return (
    <Drawer title={`Assign trip ${trip.id}`} onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Close</Button><Button type="submit" variant="primary" busy={busy} disabled={!chosen.length}>Assign {chosen.length || ''}</Button></>}>
      <p className="muted">{trip.origin} to {trip.destination}. Choose up to {maxTransporters}.</p>
      <Loadable query={crew} isEmpty={(d) => !d.length} empty={<Empty title="Nobody is on duty" />}>
        {(list) => <ul className="picker">{[...list].sort((a, b) => (b.state === 'available') - (a.state === 'available')).map((c) => {
          const free = c.state === 'available' || c.trip_id === trip.id;
          return <li key={c.id}><label className={free ? '' : 'disabled'}><input type="checkbox" checked={chosen.includes(c.id)} disabled={!free} onChange={() => toggle(c.id)} /><span><strong>{c.name}</strong><small>{c.home}</small></span><Badge tone={c.state === 'available' ? 'good' : 'neutral'}>{{ available: 'Available', on_trip: c.trip_id === trip.id ? 'On this trip' : `On trip ${c.trip_id}`, on_break: 'On break' }[c.state]}</Badge></label></li>;
        })}</ul>}
      </Loadable>
    </Drawer>
  );
}

function CloseDrawer({ trip, kind, onClose, onDone }) {
  const { reasons } = useLookups();
  const toast = useToast();
  const postpone = kind === 'postpone';
  const form = useForm({ reason_id: '', until: '' });
  const save = () => form.submit(async (v) => {
    await api.post(`/trips/${trip.id}/${kind}`, { reason_id: v.reason_id, ...(postpone && { until: inputToIso(v.until) || null }) });
    toast.success(`Trip ${trip.id} ${postpone ? 'postponed' : 'cancelled'}`);
    onDone();
  });
  return (
    <Drawer title={`${postpone ? 'Postpone' : 'Cancel'} trip ${trip.id}`} onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Go back</Button><Button type="submit" variant={postpone ? 'primary' : 'danger'} busy={form.busy}>{postpone ? 'Postpone trip' : 'Cancel trip'}</Button></>}>
      <Select label="Reason" required options={toOptions(reasons.filter((r) => r.kind === kind && r.for_desk))} {...form.bind('reason_id')} />
      {postpone && <Input label="New time" type="datetime-local" required hint="The trip returns to the queue shortly before this time" {...form.bind('until')} />}
    </Drawer>
  );
}

function NotesDrawer({ trip, onClose, onDone }) {
  const toast = useToast();
  const form = useForm({ notes: trip.notes ?? '' });
  const save = () => form.submit(async (v) => { await api.put(`/trips/${trip.id}/notes`, v); toast.success('Notes saved'); onDone(); });
  return <Drawer title={`Notes for trip ${trip.id}`} onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Close</Button><Button type="submit" variant="primary" busy={form.busy}>Save notes</Button></>}><TextArea label="Notes" rows={6} maxLength={500} {...form.bind('notes')} /></Drawer>;
}

export const TripActionDrawer = ({ action, ...props }) =>
  action === 'assign' ? <AssignDrawer {...props} /> : action === 'notes' ? <NotesDrawer {...props} /> : <CloseDrawer kind={action} {...props} />;
