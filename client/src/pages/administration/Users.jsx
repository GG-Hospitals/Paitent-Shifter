import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { Badge, areaOptions, toOptions } from '../../components/ui/index.jsx';

const roles = (lookups) => toOptions(lookups.roles);
const departments = (lookups) => toOptions(lookups.departments);

export default function Users() {
  return (
    <CrudScreen
      resource="users" privilege="users" title="Users" noun="user"
      filters={[{ key: 'role_id', label: 'Role', options: roles }, { key: 'department_id', label: 'Department', options: departments }]}
      columns={[{ key: 'name', label: 'Name', sort: 'name' }, { key: 'email', label: 'Email', sort: 'email' }, { key: 'role', label: 'Role', sort: 'role' }, { key: 'area', label: 'Desk area' }, { key: 'contact', label: 'Contact' }, { key: 'active', label: 'Status', render: (r) => <Badge tone={r.active ? 'good' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge> }]}
      fields={[
        { key: 'name', label: 'Name', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }, { key: 'role_id', label: 'Role', type: 'select', required: true, options: roles }, { key: 'department_id', label: 'Department', type: 'select', placeholder: 'None', options: departments },
        { key: 'area_id', label: 'Desk area', type: 'select', placeholder: 'All areas', options: (l) => areaOptions(l.areas.filter((a) => !a.is_pool)), hint: 'With a desk area, the user sees only trips from and to that area' }, { key: 'contact', label: 'Contact number', type: 'tel' },
        { key: 'password', label: 'Password', type: 'password', hint: (row) => (row ? 'Leave empty to keep the current password' : 'At least 6 characters') }, { key: 'active', label: 'Active', type: 'checkbox', initial: true },
      ]}
    />
  );
}
