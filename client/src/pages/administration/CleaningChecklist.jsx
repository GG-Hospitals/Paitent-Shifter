import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { Button, Card, IconButton, Loadable, PageHeader } from '../../components/ui/index.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useApi } from '../../hooks/useApi.js';

export default function CleaningChecklist() {
  const query = useApi('/cleaning/items');
  const { run, busy } = useAction();
  const [labels, setLabels] = useState(null);
  useEffect(() => { if (query.data) setLabels(query.data.map((i) => i.label)); }, [query.data]);
  const change = (i, v) => setLabels((l) => l.map((x, n) => (n === i ? v : x)));
  const move = (i, d) => setLabels((l) => { const c = [...l]; [c[i], c[i + d]] = [c[i + d], c[i]]; return c; });
  const clean = (labels ?? []).map((l) => l.trim()).filter(Boolean);
  return (
    <>
      <PageHeader title="Cleaning checklist"><Button variant="primary" busy={busy} disabled={!clean.length} onClick={() => run(() => api.put('/cleaning/items', { labels: clean }), 'Checklist saved')}>Save checklist</Button></PageHeader>
      <p className="muted" style={{ marginBottom: 14 }}>These items appear for every room after a QR scan. Past records keep the wording they were saved with.</p>
      <Loadable query={query}>{() => labels && (
        <Card>
          <ol className="checklist-edit">
            {labels.map((l, i) => (
              <li key={i}>
                <input aria-label={`Item ${i + 1}`} value={l} maxLength={200} onChange={(e) => change(i, e.target.value)} />
                <IconButton icon={ArrowUp} label="Move up" disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton icon={ArrowDown} label="Move down" disabled={i === labels.length - 1} onClick={() => move(i, 1)} />
                <IconButton icon={Trash2} tone="danger" label="Remove" disabled={labels.length === 1} onClick={() => setLabels(labels.filter((_, n) => n !== i))} />
              </li>
            ))}
          </ol>
          <Button icon={Plus} onClick={() => setLabels([...labels, ''])}>Add item</Button>
        </Card>
      )}</Loadable>
    </>
  );
}
