import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { formatDuration, today } from '../utils/format.js';
import { Card, Empty, Loadable, PageHeader } from './ui/index.jsx';

const SHOWN = 6;
const show = { duration: formatDuration, number: (v) => v, rating: (v) => `${v} / 5` };

export function AchieverBoards({ kind, title }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const query = useApi(`/achievers/${kind}`, { month });
  return (
    <>
      <PageHeader title={title}><label className="inline-field">Month <input type="month" value={month} max={today().slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label></PageHeader>
      <Loadable query={query}>
        {(boards) => <div className="grid two">{boards.map((b) => (
          <Card key={b.key} title={b.title}>{b.places.length ? <ol className="places">{b.places.map((p) => (
            <li key={p.value}><strong>{show[b.unit](p.value)}</strong><span>{p.names.slice(0, SHOWN).join(', ')}{p.names.length > SHOWN && ` and ${p.names.length - SHOWN} more`}</span></li>))}</ol> : <Empty title="No results this month" />}</Card>))}</div>}
      </Loadable>
    </>
  );
}
