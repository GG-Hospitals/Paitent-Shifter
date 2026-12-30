import { Download } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { withQuery } from '../../api/client.js';
import { Card, Empty, Loadable, PageHeader, Table } from '../../components/ui/index.jsx';
import { useRange } from '../../components/ui/RangePicker.jsx';
import { useApi } from '../../hooks/useApi.js';

/** One report on a full page. */
export default function Report() {
  const { key } = useParams();
  const list = useApi('/reports');
  const report = list.data?.find((r) => r.key === key);
  const { range, picker } = useRange();
  const params = report?.noDates ? {} : range;
  const query = useApi(report ? `/reports/${key}` : null, params);
  return (
    <>
      <PageHeader title={report ? `${report.group}: ${report.title}` : 'Report'}>
        {report && <a className="btn btn-primary" download href={`/api${withQuery(`/reports/${key}`, { ...params, format: 'csv' })}`}><Download size={16} aria-hidden /> Download CSV</a>}
      </PageHeader>
      <Loadable query={list} isEmpty={(rows) => !rows.find((r) => r.key === key)} empty={<Empty title="Report not found" />}>
        {() => (
          <>
            {!report.noDates && <div className="toolbar">{picker}</div>}
            <Loadable query={query} isEmpty={(d) => !d.rows.length} empty={<Empty title="Nothing in this period" />}>
              {(d) => <Card className="flush" title={d.total > d.rows.length ? `First ${d.rows.length} of ${d.total} rows` : `${d.total} rows`}><Table columns={d.columns} rows={d.rows} rowKey={(_, i) => i} /></Card>}
            </Loadable>
          </>
        )}
      </Loadable>
    </>
  );
}
