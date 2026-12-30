import { useState } from 'react';
import { ArrowRight, BellRing, Eye, EyeOff, Lock, Mail, SprayCan, Truck } from 'lucide-react';
import { APP_NAME } from '../../config/app.js';
import { useAuth } from '../../context/AuthContext.jsx';

const FEATURES = [
  { icon: Truck, text: 'Patient and generic transport' },
  { icon: SprayCan, text: 'Room cleaning checklists' },
  { icon: BellRing, text: 'Live delay alerts' },
];
const JOURNEY = ['Booked', 'Assigned', 'At pickup', 'On the way', 'Completed'];

export default function Login() {
  const { login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(form.email, form.password);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <main className="login">
      <section className="login-side" aria-hidden>
        <span className="orb orb-a" /><span className="orb orb-b" /><span className="orb orb-c" /><img className="login-scene" src="/patient-shifter.svg" alt="" />
        <div className="brand"><img src="/favicon.svg" alt="" width="40" height="40" /> {APP_NAME}</div>
        <div className="login-hero">
          <h2>Every patient moved safely, tracked from booking to completion.</h2>
          <p>One desk for the porters, the wards and the people who get patients where they need to be.</p>
          <ul className="login-features">{FEATURES.map(({ icon: Icon, text }) => <li key={text}><Icon size={18} /> {text}</li>)}</ul>
        </div>
        <ol className="login-journey">{JOURNEY.map((step) => <li key={step}>{step}</li>)}</ol>
      </section>
      <section className="login-pane">
        <form className="login-card" onSubmit={submit}>
          <img className="login-logo" src="/favicon.svg" alt="" width="52" height="52" />
          <div><h1>Welcome back</h1><p className="muted">Sign in to {APP_NAME} to continue.</p></div>
          <div className="field icon-field">
            <label htmlFor="login-email">Email</label>
            <div className="input-wrap"><Mail size={18} /><input id="login-email" type="email" autoComplete="username" autoFocus required placeholder="you@hospital.org" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          </div>
          <div className="field icon-field">
            <label htmlFor="login-password">Password</label>
            <div className="input-wrap">
              <Lock size={18} />
              <input id="login-password" type={show ? 'text' : 'password'} autoComplete="current-password" required placeholder="Enter your password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <button type="button" className="reveal" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary login-submit" disabled={busy}>{busy ? 'Signing in…' : <>Sign in <ArrowRight size={18} /></>}</button>
        </form>
      </section>
    </main>
  );
}
