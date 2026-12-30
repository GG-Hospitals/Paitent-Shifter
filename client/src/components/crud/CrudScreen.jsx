import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLookups } from '../../context/LookupContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useApi } from '../../hooks/useApi.js';
import { useForm } from '../../hooks/useForm.js';
import { Button, Checkbox, ConfirmDialog, Drawer, Empty, IconButton, Input, Loadable, PageHeader, Pagination, Select, Table, TextArea } from '../ui/index.jsx';

const resolve = (value, ...args) => (typeof value === 'function' ? value(...args) : value);
const blank = (f) => f.initial ?? (f.type === 'checkbox' ? false : '');

function FormField({ field, form, lookups, row }) {
  const { key, label, type = 'text', required, hint, maxLength, min, max } = field;
  const props = { label, required, hint: resolve(hint, row), ...form.bind(key) };
  if (type === 'checkbox') return <Checkbox label={label} checked={form.values[key]} onChange={(v) => form.set(key, v)} />;
  if (type === 'textarea') return <TextArea {...props} maxLength={maxLength} />;
  if (type === 'custom') return field.render({ form, error: props.error });
  if (type === 'select') {
    const change = (v) => { form.set(key, v); field.clears?.forEach((k) => form.set(k, '')); };
    return <Select {...props} options={field.options(lookups, form.values, row)} placeholder={field.placeholder} onChange={change} />;
  }
  return <Input {...props} type={type} maxLength={maxLength} min={min} max={max} autoComplete={type === 'password' ? 'new-password' : 'off'} />;
}

function RecordDrawer({ resource, noun, fields, row, onClose, onSaved }) {
  const lookups = useLookups();
  const toast = useToast();
  const shown = fields.filter((f) => !f.createOnly || !row);
  const form = useForm(Object.fromEntries(shown.map((f) => [f.key, row ? row[f.key] ?? blank(f) : blank(f)])));
  const save = () => form.submit(async (values) => {
    await (row ? api.put(`/admin/${resource}/${row.id}`, values) : api.post(`/admin/${resource}`, values));
    toast.success(`Saved ${noun}`);
    onSaved();
  });
  return (
    <Drawer title={`${row ? 'Edit' : 'New'} ${noun}`} onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Close</Button><Button type="submit" variant="primary" busy={form.busy}>Save {noun}</Button></>}>
      {shown.map((f) => <FormField key={f.key} field={f} form={form} lookups={lookups} row={row} />)}
    </Drawer>
  );
}

/**
 * List with search, filters, sorting, paging, and create / edit / delete forms.
 * columns: see Table. fields: [{ key, label, type, options(lookups, values), required, hint, initial, clears }]
 * filters: [{ key, label, options(lookups, filters) }]
 */
export function CrudScreen({ resource, privilege, title, noun, columns, fields = [], filters = [], fixed = {}, embedded, readOnly, deletePrivilege, children }) {
  const { can } = useAuth();
  const lookups = useLookups();
  const [params, setParams] = useState({ search: '', page: 1 });
  const [sort, setSort] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const { run, busy } = useAction();
  const query = useApi(`/admin/${resource}`, { ...params, ...fixed, sort: sort?.key, order: sort?.order });
  const mayEdit = !readOnly && can(`${privilege}:edit`);
  const mayDelete = !readOnly && can(deletePrivilege ?? `${privilege}:delete`);
  const change = (key, clears = []) => (value) => setParams((p) => ({ ...p, ...Object.fromEntries(clears.map((k) => [k, ''])), [key]: value, page: 1 }));
  const refresh = () => { query.reload(); lookups.reload(); };
  const nameOf = (r) => r.name ?? r.code ?? `${r.origin} to ${r.destination}`;
  const allColumns = mayEdit || mayDelete ? [...columns, { key: 'actions', label: '', align: 'num', render: (r) => (
    <span className="row-actions">{mayEdit && <IconButton icon={Pencil} label={`Edit ${nameOf(r)}`} onClick={() => setEditing({ row: r })} />}{mayDelete && <IconButton icon={Trash2} tone="danger" label={`Delete ${nameOf(r)}`} onClick={() => setDeleting(r)} />}</span>) }] : columns;
  const create = mayEdit && <Button variant="primary" icon={Plus} onClick={() => setEditing({ row: null })}>New {noun}</Button>;
  const filtered = params.search || filters.some((f) => params[f.key]);
  return (
    <>
      {embedded ? <div className="section-head"><h2>{title}</h2>{create}</div> : <PageHeader title={title}>{create}</PageHeader>}
      {children}
      {!embedded && <div className="toolbar"><Input label="Search" type="search" value={params.search} onChange={change('search')} />{filters.map((f) => <Select key={f.key} label={f.label} placeholder="All" options={f.options(lookups, params)} value={params[f.key]} onChange={change(f.key, f.clears)} />)}</div>}
      <div className="card flush"><Loadable query={query}>
        {(d) => <><Table columns={allColumns} rows={d.rows} sort={sort} onSort={setSort} empty={<Empty title={filtered ? 'Nothing matches' : `No ${title.toLowerCase()} yet`} />} /><Pagination page={d.page} size={d.size} total={d.total} onChange={(page) => setParams((p) => ({ ...p, page }))} /></>}
      </Loadable></div>
      {editing && <RecordDrawer resource={resource} noun={noun} fields={fields} row={editing.row} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
      {deleting && <ConfirmDialog title={`Delete ${nameOf(deleting)}?`} message="This cannot be undone." confirmLabel="Delete" busy={busy} onClose={() => setDeleting(null)} onConfirm={async () => { await run(() => api.delete(`/admin/${resource}/${deleting.id}`), `Deleted ${nameOf(deleting)}`); setDeleting(null); refresh(); }} />}
    </>
  );
}
