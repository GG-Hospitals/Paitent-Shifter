import { CrudScreen } from '../../components/crud/CrudScreen.jsx';

export default function Buildings() {
  return (
    <CrudScreen
      resource="buildings" privilege="locations" title="Buildings" noun="building"
      columns={[{ key: 'name', label: 'Name', sort: 'name' }, { key: 'code', label: 'Code', sort: 'code' }, { key: 'created_by', label: 'Created by' }, { key: 'updated_by', label: 'Updated by' }]}
      fields={[{ key: 'name', label: 'Name', required: true }, { key: 'code', label: 'Code', required: true }]}
    />
  );
}
