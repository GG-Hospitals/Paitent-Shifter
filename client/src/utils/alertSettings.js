// Alert preferences, kept on this device.
const KEY = 'porterdesk.alerts';
export const DEFAULT_ALERTS = { enabled: true, patient: true, generic: true, minLevel: 0, sound: true, vibrate: true, banner: true };
export const LEVELS = [{ value: 0, label: 'Every delay (past ETA and above)' }, { value: 1, label: 'Escalation level 1 and above' }, { value: 2, label: 'Escalation level 2 and above' }, { value: 3, label: 'Escalation level 3 only' }];
export const levelName = (level) => (level === 0 ? 'Past ETA' : `Escalation level ${level}`);

export const loadAlertSettings = () => {
  try { return { ...DEFAULT_ALERTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...DEFAULT_ALERTS }; }
};
export const saveAlertSettings = (settings) => { localStorage.setItem(KEY, JSON.stringify(settings)); window.dispatchEvent(new Event('porterdesk:alerts')); };

const SEEN = 'porterdesk.alerts.seen';
export const loadSeen = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN) ?? '[]')); } catch { return new Set(); } };
export const saveSeen = (set) => localStorage.setItem(SEEN, JSON.stringify([...set].slice(-500)));
