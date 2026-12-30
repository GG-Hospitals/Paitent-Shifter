import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { formatDateTime, titleCase } from '../../utils/format.js';

export default function ConsentRecords() {
  return (
    <CrudScreen
      readOnly resource="consents" privilege="consents" title="Consent records" noun="record"
      filters={[{ key: 'subject_type', label: 'Type', options: () => [{ value: 'user', label: 'User' }, { value: 'transporter', label: 'Transporter' }] }]}
      columns={[{ key: 'subject_name', label: 'Name', sort: 'subject_name' }, { key: 'subject_type', label: 'Type', render: (r) => titleCase(r.subject_type) }, { key: 'policy_version', label: 'Policy version', align: 'num' }, { key: 'consented_at', label: 'Consented', sort: 'consented_at', render: (r) => formatDateTime(r.consented_at) }]}
    />
  );
}
