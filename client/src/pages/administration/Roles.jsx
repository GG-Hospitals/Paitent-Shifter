import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api/client.js';
import { Badge, Button, Card, ConfirmDialog, Drawer, Input, Loadable, PageHeader } from '../../components/ui/index.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLookups } from '../../context/LookupContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useApi } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { formatDateTime, titleCase } from '../../utils/format.js';

function RoleDrawer({ role, groups, onClose, onSaved }) {
  const { user } = useAuth();
  const toast = useToast();
  const form = useForm({ name: role?.name ?? '', privileges: role?.privileges ?? [] });
  const chosen = form.values.privileges;
  const toggle = (key) => form.set('privileges', chosen.includes(key) ? chosen.filter((p) => p !== key) : [...chosen, key]);
  const save = () => form.submit(async (v) => { const saved = await (role?.id ? api.put(`/admin/roles/${role.id}`, v) : api.post('/admin/roles', v)); toast.success('Role saved'); onSaved(saved.id); });
  return (
    <Drawer title={role?.id ? 'Edit role' : 'New role'} onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Close</Button><Button type="submit" variant="primary" busy={form.busy}>Save role</Button></>}>
      <Input label="Name" required maxLength={100} {...form.bind('name')} />
      <p className="muted">You can only grant permissions you hold yourself.</p>
      {groups.map((g) => <fieldset key={g.group} className="privileges"><legend>{g.group}</legend>{g.modules.map((m) => <div key={m.key}><span>{m.label}</span><div>{m.actions.map((a) => { const key = `${m.key}:${a}`; return <label key={a}><input type="checkbox" checked={chosen.includes(key)} disabled={!user.privileges.includes(key)} onChange={() => toggle(key)} /> {titleCase(a)}</label>; })}</div></div>)}</fieldset>)}
    </Drawer>
  );
}

export default function Roles() {
  const { can } = useAuth();
  const lookups = useLookups();
  const roles = useApi('/admin/roles', { size: 100 });
  const groups = useApi('/privileges');
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { run, busy } = useAction();
  const role = roles.data?.rows.find((r) => r.id === selected) ?? roles.data?.rows[0];
  const refresh = () => { roles.reload(); lookups.reload(); };
  return (
    <>
      <PageHeader title="Roles">{can('roles:edit') && <Button variant="primary" icon={Plus} onClick={() => setEditing({})}>New role</Button>}</PageHeader>
      <Loadable query={roles}>
        {(d) => <Loadable query={groups}>{(list) => (
          <div className="split">
            <nav className="card role-list" aria-label="Roles">{d.rows.map((r) => <button key={r.id} type="button" aria-current={r.id === role.id} onClick={() => setSelected(r.id)}>{r.name}</button>)}</nav>
            <Card title={role.name} actions={<span className="row-actions">
              {can('roles:edit') && <><Button size="sm" icon={Pencil} onClick={() => setEditing(role)}>Edit</Button><Button size="sm" icon={Copy} onClick={() => setEditing({ name: `Copy of ${role.name}`, privileges: role.privileges })}>Copy</Button></>}
              {can('roles:delete') && <Button size="sm" variant="danger-quiet" icon={Trash2} onClick={() => setDeleting(true)}>Delete</Button>}</span>}>
              <p className="muted">Updated {formatDateTime(role.updated_at)} by {role.updated_by ?? 'unknown'}</p>
              {list.map((g) => { const held = g.modules.filter((m) => m.actions.some((a) => role.privileges.includes(`${m.key}:${a}`))); return held.length > 0 && <section key={g.group} className="held"><h3>{g.group}</h3>{held.map((m) => <div key={m.key}><span>{m.label}</span><div>{m.actions.filter((a) => role.privileges.includes(`${m.key}:${a}`)).map((a) => <Badge key={a}>{titleCase(a)}</Badge>)}</div></div>)}</section>; })}
            </Card>
          </div>)}</Loadable>}
      </Loadable>
      {editing && groups.data && <RoleDrawer role={editing} groups={groups.data} onClose={() => setEditing(null)} onSaved={(id) => { setEditing(null); setSelected(id); refresh(); }} />}
      {deleting && <ConfirmDialog title={`Delete ${role.name}?`} message="Users must be moved to another role first." confirmLabel="Delete" busy={busy} onClose={() => setDeleting(false)} onConfirm={async () => { await run(() => api.delete(`/admin/roles/${role.id}`), 'Role deleted'); setDeleting(false); refresh(); }} />}
    </>
  );
}
