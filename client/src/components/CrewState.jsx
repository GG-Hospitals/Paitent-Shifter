import { Badge } from './ui/index.jsx';

const STATES = { available: ['good', 'Available'], on_trip: ['info', 'On a trip'], on_break: ['warning', 'On break'], off_duty: ['neutral', 'Off duty'] };
export const CrewState = ({ state }) => <Badge tone={STATES[state][0]}>{STATES[state][1]}</Badge>;
