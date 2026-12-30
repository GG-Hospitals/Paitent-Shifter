import { Link } from 'react-router-dom';
import { Badge, Card, Empty, Loadable, PageHeader } from '../../components/ui/index.jsx';
import { useApi } from '../../hooks/useApi.js';

export default function Infrastructure() {
  const query = useApi('/infrastructure');
  return (
    <>
      <PageHeader title="Infrastructure"><Link to="/admin/buildings">Buildings</Link><Link to="/admin/floors">Floors</Link><Link to="/admin/areas">Areas</Link></PageHeader>
      <Card>
        <Loadable query={query} isEmpty={(d) => !d.length} empty={<Empty title="No buildings yet" />}>
          {(buildings) => <div className="tree">{buildings.map((b) => (
            <details key={b.id}><summary>{b.name} <small>{b.floors.length} floors</small></summary>{b.floors.map((f) => (
              <details key={f.id}><summary>{f.name} <small>{f.areas.length} areas</small></summary><ul>{f.areas.map((a) => <li key={a.id}>{a.name} <small>{a.code}</small>{Boolean(a.is_pool) && <Badge tone="info">Home location</Badge>}</li>)}</ul></details>))}</details>))}</div>}
        </Loadable>
      </Card>
    </>
  );
}
