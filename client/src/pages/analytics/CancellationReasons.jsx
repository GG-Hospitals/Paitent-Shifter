import { useState } from 'react';
import { Badge, Button, Card, Empty, Loadable, PageHeader } from '../../components/ui/index.jsx';
import { useRange } from '../../components/ui/RangePicker.jsx';
import { useApi } from '../../hooks/useApi.js';
import { titleCase } from '../../utils/format.js';

export default function CancellationReasons() {
  const { range, picker } = useRange('6');
  const query = useApi('/analytics/cancellations', range);
  const [open, setOpen] = useState(null);
  return (
    <>
      <PageHeader title="Cancellation reasons">{picker}</PageHeader>
      <Card className="flush">
        <Loadable query={query} isEmpty={(d) => !d.length} empty={<Empty title="No cancellations in this period" />}>
          {(rows) => (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Cancellations by area"><table>
              <thead><tr><th>Pickup area</th><th>Part of</th><th className="num">By desk</th><th className="num">By transporter</th><th className="num">Total</th><th /></tr></thead>
              <tbody>{[...rows].sort((a, b) => b.total - a.total).flatMap((r) => [
                <tr key={r.id}><td>{r.name}<small className="sub">{r.place}</small></td><td>{r.parent ?? '–'}</td><td className="num">{r.desk}</td><td className="num">{r.transporter}</td><td className="num"><b>{r.total}</b></td><td className="num"><Button size="sm" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? 'Hide reasons' : 'Show reasons'}</Button></td></tr>,
                open === r.id && <tr key={`${r.id}-reasons`} className="detail"><td colSpan={6}><ul className="reasons">{r.reasons.map((x) => <li key={x.reason + x.closed_by}><span>{x.reason}</span><Badge>{titleCase(x.closed_by)}</Badge><b>{x.count}</b></li>)}</ul></td></tr>])}</tbody>
            </table></div>
          )}
        </Loadable>
      </Card>
    </>
  );
}
