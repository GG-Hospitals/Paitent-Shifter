// Small building blocks shared by every screen.
import { ChevronLeft, ChevronRight, Inbox, LoaderCircle, TriangleAlert, X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { addDays, formatDay, today } from '../../utils/format.js';

export const Button = ({ variant = 'secondary', size, icon: Icon, busy, children, ...props }) => (
  <button type="button" className={`btn btn-${variant} ${size ? `btn-${size}` : ''}`} {...props} disabled={busy || props.disabled}>
    {busy ? <LoaderCircle size={16} className="spin" /> : Icon && <Icon size={16} aria-hidden />}
    {children}
  </button>
);
export const IconButton = ({ icon: Icon, label, tone = '', ...props }) => (
  <button type="button" className={`icon-btn ${tone}`} aria-label={label} title={label} {...props}><Icon size={17} aria-hidden /></button>
);

export const PageHeader = ({ title, children }) => (
  <header className="page-header"><h1>{title}</h1>{children && <div className="page-actions">{children}</div>}</header>
);
export const Card = ({ title, actions, className = '', children }) => (
  <section className={`card ${className}`}>
    {(title || actions) && <div className="card-head">{title && <h2>{title}</h2>}{actions}</div>}
    {children}
  </section>
);
export const Badge = ({ tone = 'neutral', children }) => <span className={`badge badge-${tone}`}>{children}</span>;

export const Tabs = ({ items, value, onChange, label = 'View' }) => (
  <div className="tabs" role="tablist" aria-label={label}>
    {items.map((item) => (
      <button key={item.value} type="button" role="tab" aria-selected={item.value === value} onClick={() => onChange(item.value)}>
        {item.label}{item.count !== undefined && <span className="tab-count">{item.count}</span>}
      </button>
    ))}
  </div>
);
export const Segmented = ({ items, value, onChange, label }) => (
  <div className="segmented" role="group" aria-label={label}>
    {items.map((item) => <button key={item.value} type="button" aria-pressed={item.value === value} onClick={() => onChange(item.value)}>{item.label}</button>)}
  </div>
);
export const CATEGORY_TABS = [{ value: 'patient', label: 'Patient transport' }, { value: 'generic', label: 'Generic transport' }];
export const PATIENT_TYPES = [{ value: '', label: 'All' }, { value: 'IP', label: 'Inpatient' }, { value: 'OP', label: 'Outpatient' }];

export function Field({ label, error, hint, required, children }) {
  const id = useId();
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}{required && <span className="required" aria-hidden> *</span>}</label>
      {children({ id, 'aria-invalid': Boolean(error) || undefined, 'aria-describedby': error || hint ? `${id}-note` : undefined })}
      {(error || hint) && <small id={`${id}-note`}>{error || hint}</small>}
    </div>
  );
}
export const Input = ({ label, error, hint, required, onChange, ...props }) => (
  <Field {...{ label, error, hint, required }}>{(aria) => <input {...aria} {...props} value={props.value ?? ''} onChange={(e) => onChange(e.target.value)} />}</Field>
);
export const TextArea = ({ label, error, hint, required, onChange, ...props }) => (
  <Field {...{ label, error, hint, required }}>{(aria) => <textarea rows={3} {...aria} {...props} value={props.value ?? ''} onChange={(e) => onChange(e.target.value)} />}</Field>
);
/** options: [{ value, label, group? }] */
export const Select = ({ label, error, hint, required, options, placeholder = 'Select', onChange, value, ...props }) => {
  const groups = [...new Set(options.map((o) => o.group))];
  const list = (items) => items.map((o) => <option key={o.value} value={o.value}>{o.label}</option>);
  return (
    <Field {...{ label, error, hint, required }}>
      {(aria) => (
        <select {...aria} {...props} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          {placeholder !== null && <option value="">{placeholder}</option>}
          {groups.map((g) => (g ? <optgroup key={g} label={g}>{list(options.filter((o) => o.group === g))}</optgroup> : list(options.filter((o) => !o.group))))}
        </select>
      )}
    </Field>
  );
};
export const Checkbox = ({ label, checked, onChange, ...props }) => (
  <label className="check"><input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} {...props} /> {label}</label>
);
export const Switch = ({ label, checked, onChange, disabled }) => (
  <label className="switch"><span>{label}</span><input type="checkbox" role="switch" checked={Boolean(checked)} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><i aria-hidden /></label>
);
export const toOptions = (rows, label = (r) => r.name) => rows.map((r) => ({ value: r.id, label: label(r) }));
export const areaOptions = (areas) => areas.map((a) => ({ value: a.id, label: a.name, group: a.place })).sort((a, b) => a.group.localeCompare(b.group));

export const Spinner = ({ label = 'Loading' }) => <div className="state" role="status"><LoaderCircle className="spin" size={22} /> <span>{label}</span></div>;
export const Empty = ({ title = 'Nothing to show', children }) => <div className="state"><Inbox size={26} aria-hidden /><strong>{title}</strong>{children && <span>{children}</span>}</div>;
export const ErrorState = ({ error, onRetry }) => (
  <div className="state" role="alert"><TriangleAlert size={26} aria-hidden /><strong>{error.message}</strong>{onRetry && <Button onClick={onRetry}>Try again</Button>}</div>
);
/** Shows loading, error or empty states, otherwise renders children(data). */
export function Loadable({ query, isEmpty, empty, children }) {
  if (!query.data) return query.error ? <ErrorState error={query.error} onRetry={query.reload} /> : <Spinner />;
  if (isEmpty?.(query.data)) return empty ?? <Empty />;
  return <div className={query.loading ? 'refreshing' : undefined}>{children(query.data)}</div>;
}

/** columns: [{ key, label, render?, sort?, align? }] */
export function Table({ columns, rows, rowKey = (r) => r.id, sort, onSort, empty }) {
  if (!rows.length) return empty ?? <Empty />;
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Table">
      <table>
        <thead>
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.sort && c.sort;
              return (
                <th key={c.key} className={c.align} aria-sort={active ? (sort.order === 'desc' ? 'descending' : 'ascending') : undefined}>
                  {c.sort && onSort ? <button type="button" onClick={() => onSort({ key: c.sort, order: active && sort.order === 'asc' ? 'desc' : 'asc' })}>{c.label}<span aria-hidden>{active ? (sort.order === 'desc' ? ' ↓' : ' ↑') : ''}</span></button> : c.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>{rows.map((row, i) => <tr key={rowKey(row, i)}>{columns.map((c) => <td key={c.key} className={c.align}>{c.render ? c.render(row) : row[c.key] ?? '–'}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
export function Pagination({ page, size, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (total <= size) return null;
  return (
    <nav className="pagination" aria-label="Pages">
      <span>{(page - 1) * size + 1}–{Math.min(total, page * size)} of {total}</span>
      <IconButton icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => onChange(page - 1)} />
      <IconButton icon={ChevronRight} label="Next page" disabled={page >= pages} onClick={() => onChange(page + 1)} />
    </nav>
  );
}

/** Side panel for forms. Uses <dialog>, so focus and Escape work natively. */
export function Drawer({ title, onClose, footer, onSubmit, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  const Body = onSubmit ? 'form' : 'div';
  return (
    <dialog ref={ref} className="drawer" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <Body className="drawer-body" noValidate={onSubmit ? true : undefined} onSubmit={onSubmit && ((e) => { e.preventDefault(); onSubmit(); })}>
        <header><h2>{title}</h2><IconButton icon={X} label="Close" onClick={onClose} /></header>
        <div className="drawer-content">{children}</div>
        {footer && <footer>{footer}</footer>}
      </Body>
    </dialog>
  );
}
export function ConfirmDialog({ title, message, confirmLabel, busy, onConfirm, onClose }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} className="confirm" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2>{title}</h2><p>{message}</p>
      <footer><Button onClick={onClose}>Keep it</Button><Button variant="danger" busy={busy} onClick={onConfirm}>{confirmLabel}</Button></footer>
    </dialog>
  );
}

export const DayPicker = ({ value, onChange }) => (
  <div className="day-picker">
    <IconButton icon={ChevronLeft} label="Previous day" onClick={() => onChange(addDays(value, -1))} />
    <label><span className="sr-only">Day</span><span aria-hidden>{formatDay(value)}</span><input type="date" value={value} max={today()} onChange={(e) => e.target.value && onChange(e.target.value)} /></label>
    <IconButton icon={ChevronRight} label="Next day" disabled={value >= today()} onClick={() => onChange(addDays(value, 1))} />
  </div>
);
