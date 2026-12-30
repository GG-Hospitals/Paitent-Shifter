import { Navigate } from 'react-router-dom';
import { Empty, Loadable } from '../../components/ui/index.jsx';
import { useApi } from '../../hooks/useApi.js';

// There is no overview page: /reports opens the first report.
export default function Reports() {
  const query = useApi('/reports');
  return <Loadable query={query} isEmpty={(list) => !list.length} empty={<Empty title="No reports available" />}>{(list) => <Navigate to={`/reports/${list[0].key}`} replace />}</Loadable>;
}
