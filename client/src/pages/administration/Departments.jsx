import { CrudScreen } from '../../components/crud/CrudScreen.jsx';

export default function Departments() {
  return <CrudScreen resource="departments" privilege="departments" title="Departments" noun="department" columns={[{ key: 'name', label: 'Name', sort: 'name' }]} fields={[{ key: 'name', label: 'Name', required: true }]} />;
}
