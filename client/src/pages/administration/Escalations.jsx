import { useState } from 'react';
import { api } from '../../api/client.js';
import { Button, CATEGORY_TABS, Card, Loadable, PageHeader, Select, Tabs, toOptions } from '../../components/ui/index.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLookups } from '../../context/LookupContext.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useApi } from '../../hooks/useApi.js';

const LIMITS = [['eta', 'ETA'], ['esc1', 'Level 1 (timeout)'], ['esc2', 'Level 2'], ['esc3', 'Level 3']];

function Editor({ category, data, onSaved }) {
  const { can } = useAuth();
  const { roles } = useLookups();
  const [stages, setStages] = useState(data.stages);
  const [matrix, setMatrix] = useState([1, 2, 3].map((level) => ({ level, role_id: data.matrix.find((m) => m.level === level)?.role_id ?? '' })));
  const { run, busy } = useAction();
  const locked = !can('rules:edit');
  const set = (stage, key, value) => setStages((list) => list.map((s) => (s.stage === stage ? { ...s, [key]: value } : s)));
  const save = async (e) => { e.preventDefault(); if (await run(() => api.put(`/sla/${category}`, { stages, matrix }), 'Escalation rules saved')) onSaved(); };
  return (
    <form className="stack" onSubmit={save}>
      <Card title="Minutes allowed for each stage">
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Minutes allowed"><table>
          <thead><tr><th>Stage</th>{LIMITS.map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead>
          <tbody>{stages.map((s) => <tr key={s.stage}><td>{s.label}</td>{LIMITS.map(([key, label]) => <td key={key}><input className="compact" type="number" min="1" max="1440" required aria-label={`${s.label}, ${label}`} disabled={locked} value={s[key] ?? ''} onChange={(e) => set(s.stage, key, e.target.value)} /></td>)}</tr>)}</tbody>
        </table></div>
      </Card>
      <Card title="Who each level is for"><div className="form-row">{matrix.map((m) => <Select key={m.level} label={`Level ${m.level}`} placeholder="Nobody" options={toOptions(roles)} disabled={locked} value={m.role_id} onChange={(role_id) => setMatrix((list) => list.map((x) => (x.level === m.level ? { ...x, role_id } : x)))} />)}</div>
        <p className="muted">The role is shown beside the alert. Email and SMS are not sent.</p></Card>
      {!locked && <div><Button type="submit" variant="primary" busy={busy}>Save rules</Button></div>}
    </form>
  );
}

export default function Escalations() {
  const [category, setCategory] = useState('patient');
  const query = useApi(`/sla/${category}`);
  return (
    <><PageHeader title="Escalations" /><Tabs items={CATEGORY_TABS} value={category} onChange={setCategory} />
      {query.loading ? null : <Loadable query={query}>{(d) => <Editor key={category} category={category} data={d} onSaved={query.reload} />}</Loadable>}</>
  );
}
