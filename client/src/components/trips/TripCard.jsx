import { ArrowRight, Ban, CalendarClock, Play, Route, StickyNote, Timer, UserPlus } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAction } from '../../hooks/useAction.js';
import { formatDateTime, formatTime } from '../../utils/format.js';
import { Badge, Button, IconButton } from '../ui/index.jsx';
import { STATUS_TONE, allowed, nextStage, stagesFor, statusLabel } from './tripStages.js';

const Rating = ({ label, value, onRate }) => (
  <div className="stars" role="group" aria-label={label}><span>{label}</span>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" disabled={!onRate} aria-label={`${n} of 5`} aria-pressed={value === n} className={n <= (value ?? 0) ? 'on' : ''} onClick={() => onRate(n)}>★</button>)}</div>
);

export const distanceText = (m) => (m == null ? null : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);
const minutesBetween = (a, b) => Math.max(1, Math.round((new Date(b) - new Date(a)) / 60000));

/** Expected distance and time for the trip, then how long it really took once it has started. */
function Travel({ trip }) {
  const distance = distanceText(trip.route_distance_m);
  if (!distance && !trip.route_minutes) return null;
  const due = trip.started_at && trip.route_minutes ? new Date(new Date(trip.started_at).getTime() + trip.route_minutes * 60000) : null;
  const took = trip.started_at && trip.arrived_at ? minutesBetween(trip.started_at, trip.arrived_at) : null;
  return (
    <p className="trip-travel">
      {distance && <span><Route size={15} aria-hidden /> Distance {trip.distance_estimated ? 'about ' : ''}<strong>{distance}</strong></span>}
      {trip.route_minutes && <span><Timer size={15} aria-hidden /> Expected <strong>{trip.route_minutes} min</strong></span>}
      {trip.started_at && !trip.arrived_at && <span>Started {formatTime(trip.started_at)}{due && <>, due by <strong>{formatTime(due)}</strong></>}</span>}
      {took != null && <span className={trip.route_minutes && took > trip.route_minutes ? 'late' : ''}>Took <strong>{took} min</strong></span>}
    </p>
  );
}

/** One trip: who, where, progress so far, and the actions its status allows. */
export function TripCard({ trip, onChange, onOpen }) {
  const { can } = useAuth();
  const { run, busy } = useAction();
  const may = (action) => can(`${trip.category}_trips:${action}`);
  const next = nextStage(trip);
  const send = async (path, body, message) => { await run(() => api.post(`/trips/${trip.id}/${path}`, body), message); onChange(); };
  return (
    <article className="trip">
      <div className="trip-main">
        <div><strong>Trip {trip.id}</strong><Badge tone={STATUS_TONE[trip.status] ?? 'info'}>{statusLabel(trip)}</Badge>{trip.emergency_reason && <Badge tone="critical">{trip.emergency_reason}</Badge>}</div>
        <div><strong>{trip.category === 'patient' ? trip.patient_name : trip.task}</strong><small>{[trip.patient_type === 'IP' ? 'Inpatient' : trip.patient_type === 'OP' ? 'Outpatient' : null, trip.uhid, trip.equipment ?? 'No equipment'].filter(Boolean).join(' · ')}</small></div>
        <div className="trip-route"><span><strong>{trip.origin}</strong><small>{trip.origin_place}</small></span><ArrowRight size={16} aria-label="to" /><span><strong>{trip.destination}</strong><small>{trip.destination_place}</small></span></div>
        <div>{trip.transporters.length ? trip.transporters.map((c) => <span key={c.id} className="trip-person">{c.name}{c.mobile && <a href={`tel:${c.mobile.replaceAll(' ', '')}`}>{c.mobile}</a>}</span>) : <small>Not assigned{trip.transporters_needed > 1 && `, needs ${trip.transporters_needed}`}</small>}</div>
      </div>
      <Travel trip={trip} />
      <ol className="trip-progress">{stagesFor(trip).map((s) => <li key={s.status} className={trip[s.column] ? 'done' : ''}><i aria-hidden /><span>{s.label}</span><time>{trip[s.column] ? formatTime(trip[s.column]) : ''}</time></li>)}</ol>
      {(trip.notes || trip.reason || trip.appointment_at) && <p className="trip-notes">{[trip.appointment_at && `${trip.status === 'postponed' ? 'Postponed to' : 'Appointment'} ${formatDateTime(trip.appointment_at)}`, trip.reason && `Reason: ${trip.reason}`, trip.notes].filter(Boolean).join('. ')}</p>}
      <footer>
        {next && may('update') && <Button size="sm" variant="primary" busy={busy} onClick={() => send('advance', { from: trip.status }, next.status === 'in_transit' ? `Trip ${trip.id} is on the way${[distanceText(trip.route_distance_m) && `, ${trip.distance_estimated ? 'about ' : ''}${distanceText(trip.route_distance_m)}`, trip.route_minutes && `expected ${trip.route_minutes} min`].filter(Boolean).join(', ')}` : `Trip ${trip.id}: ${next.label.toLowerCase()}`)}>{next.action}</Button>}
        {allowed.assign(trip) && may('assign') && <Button size="sm" icon={UserPlus} onClick={() => onOpen('assign', trip)}>{trip.transporters.length ? 'Reassign' : 'Assign'}</Button>}
        {trip.status === 'postponed' && may('postpone') && <Button size="sm" icon={Play} busy={busy} onClick={() => send('resume', {}, `Trip ${trip.id} is back in the queue`)}>Resume now</Button>}
        {allowed.postpone(trip) && may('postpone') && <Button size="sm" icon={CalendarClock} onClick={() => onOpen('postpone', trip)}>Postpone</Button>}
        {allowed.cancel(trip) && may('cancel') && <Button size="sm" variant="danger-quiet" icon={Ban} onClick={() => onOpen('cancel', trip)}>Cancel trip</Button>}
        {trip.status === 'completed' && <><Rating label="Pickup desk" value={trip.rating_origin} onRate={may('update') ? (rating) => send('rating', { side: 'origin', rating }, 'Rating saved') : null} /><Rating label="Destination desk" value={trip.rating_destination} onRate={may('update') ? (rating) => send('rating', { side: 'destination', rating }, 'Rating saved') : null} /></>}
        {may('update') && <span className="push"><IconButton icon={StickyNote} label={`Notes for trip ${trip.id}`} onClick={() => onOpen('notes', trip)} /></span>}
      </footer>
    </article>
  );
}
