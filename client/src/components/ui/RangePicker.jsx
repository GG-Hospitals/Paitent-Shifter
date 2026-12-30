import { useState } from 'react';
import { addDays, inputToIso, today } from '../../utils/format.js';
import { Segmented } from './index.jsx';

const PRESETS = [{ value: '0', label: 'Today' }, { value: '6', label: '7 days' }, { value: '29', label: '30 days' }, { value: 'custom', label: 'Custom' }];

/** Date range for a screen: `range` goes to the API, `picker` is the control. */
export function useRange(initial = '0') {
  const [preset, setPreset] = useState(initial);
  const [days, setDays] = useState({ from: addDays(today(), -6), to: today() });
  const custom = preset === 'custom';
  const range = custom
    ? { from: inputToIso(days.from), ...(days.to < today() && { to: inputToIso(addDays(days.to, 1)) }) }
    : { from: inputToIso(addDays(today(), -Number(preset))) };
  const change = (key) => (e) => e.target.value && setDays((d) => {
    const next = { ...d, [key]: e.target.value };
    return next.from > next.to ? { from: e.target.value, to: e.target.value } : next;
  });
  const picker = (
    <div className="range-picker">
      <Segmented label="Period" items={PRESETS} value={preset} onChange={setPreset} />
      {custom && <><input type="date" aria-label="From" value={days.from} max={today()} onChange={change('from')} /><span>to</span><input type="date" aria-label="To" value={days.to} max={today()} onChange={change('to')} /></>}
    </div>
  );
  return { range, picker };
}
