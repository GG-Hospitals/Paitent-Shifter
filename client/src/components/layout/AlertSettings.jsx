import { useEffect, useState } from 'react';
import { useToast } from '../../context/ToastContext.jsx';
import { LEVELS, loadAlertSettings, saveAlertSettings } from '../../utils/alertSettings.js';
import { allowBackground, batteryUnrestricted, isApp, notify, permission, syncBackground } from '../../utils/deviceAlerts.js';
import { Button, Drawer, Select, Switch } from '../ui/index.jsx';

export function AlertSettings({ onClose }) {
  const toast = useToast();
  const [prefs, setPrefs] = useState(loadAlertSettings);
  const [allowed, setAllowed] = useState('unknown');
  const [unrestricted, setUnrestricted] = useState(true);
  const set = (key) => (value) => setPrefs((p) => ({ ...p, [key]: value }));
  useEffect(() => { permission().then(setAllowed); if (isApp) batteryUnrestricted().then(setUnrestricted); }, []);

  const enableOnPhone = async () => { setAllowed(await permission(true)); };
  const keepAwake = async () => { await allowBackground(); setTimeout(() => batteryUnrestricted().then(setUnrestricted), 4000); };
  const save = () => { saveAlertSettings(prefs); syncBackground(prefs); toast.success('Alert settings saved'); onClose(); };
  const test = async () => {
    const state = await permission(true);
    setAllowed(state);
    if (state !== 'granted') return toast.error('Allow notifications for Patient Shifter in your phone settings first');
    await notify([{ id: 1_999_999_999, title: 'Test alert', body: 'Delay alerts will look like this.' }], prefs);
  };

  return (
    <Drawer title="Alert settings" onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary">Save</Button></>}>
      {allowed !== 'granted' && (
        <div className="notice">{allowed === 'denied' ? `Notifications are blocked. Turn them on for Patient Shifter in ${isApp ? 'your phone settings' : 'the browser site settings'}.` : 'Allow notifications so delay alerts can reach you.'}
          {allowed !== 'denied' && <> <Button size="sm" onClick={enableOnPhone}>Allow notifications</Button></>}</div>
      )}
      <Switch label="Show alerts for delays and escalations" checked={prefs.enabled} onChange={set('enabled')} />
      <fieldset className="alert-group" disabled={!prefs.enabled}>
        <legend>Which transports</legend>
        <Switch label="Patient transport" checked={prefs.patient} onChange={set('patient')} />
        <Switch label="Generic transport" checked={prefs.generic} onChange={set('generic')} />
      </fieldset>
      <Select label="Alert me for" placeholder={null} value={prefs.minLevel} options={LEVELS} onChange={(v) => set('minLevel')(Number(v))} disabled={!prefs.enabled} />
      <fieldset className="alert-group" disabled={!prefs.enabled}>
        <legend>How</legend>
        <Switch label="Sound" checked={prefs.sound} onChange={set('sound')} />
        <Switch label="Vibration" checked={prefs.vibrate} onChange={set('vibrate')} />
        <Switch label="Banner inside the app" checked={prefs.banner} onChange={set('banner')} />
      </fieldset>
      <Button onClick={test}>Send a test alert</Button>
      {isApp && !unrestricted && prefs.enabled && (
        <div className="notice">Android may put Patient Shifter to sleep when the screen is off, which would delay alerts. <Button size="sm" onClick={keepAwake}>Keep alerts running</Button></div>
      )}
      {isApp && <p className="muted">Alerts keep arriving after you close the app, while you stay signed in. A small "Watching for delay alerts" notice stays in the notification shade to show this. Sign out to stop them. Sound and vibration changes apply to alerts sent after you save.</p>}
    </Drawer>
  );
}
