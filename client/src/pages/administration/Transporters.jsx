import { CrudScreen } from '../../components/crud/CrudScreen.jsx';
import { Badge, areaOptions, toOptions } from '../../components/ui/index.jsx';

const GENDERS = [{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'other', label: 'Other' }];
const homes = (lookups) => areaOptions(lookups.areas.filter((a) => a.is_pool));

export default function Transporters() {
  return (
    <CrudScreen
      resource="transporters" privilege="transporters" title="Transporters" noun="transporter"
      filters={[{ key: 'home_area_id', label: 'Home location', options: homes }, { key: 'gender', label: 'Gender', options: () => GENDERS }, { key: 'active', label: 'Status', options: () => [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] }]}
      columns={[
        { key: 'code', label: 'Code', sort: 'code' }, { key: 'name', label: 'Name', sort: 'name' }, { key: 'home', label: 'Home location', sort: 'home', render: (r) => <>{r.home}<small className="sub">{r.home_place}</small></> },
        { key: 'handles', label: 'Handles', render: (r) => [r.handles_patient && 'Patient', r.handles_generic && 'Generic'].filter(Boolean).join(', ') }, { key: 'mobile', label: 'Mobile' }, { key: 'tag', label: 'Tag' },
        { key: 'active', label: 'Status', render: (r) => <Badge tone={r.active ? 'good' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge> },
      ]}
      fields={[
        { key: 'code', label: 'Code', required: true }, { key: 'name', label: 'Name', required: true }, { key: 'gender', label: 'Gender', type: 'select', required: true, options: () => GENDERS },
        { key: 'home_area_id', label: 'Home location', type: 'select', required: true, options: homes }, { key: 'department_id', label: 'Department', type: 'select', placeholder: 'None', options: (l) => toOptions(l.departments) },
        { key: 'tag_id', label: 'Tag', type: 'select', placeholder: 'None', options: (l, _values, row) => toOptions(l.tags.filter((t) => !t.transporter_id || t.transporter_id === row?.id)) }, { key: 'mobile', label: 'Mobile number', type: 'tel' },
        { key: 'handles_patient', label: 'Patient transport', type: 'checkbox', initial: true }, { key: 'handles_generic', label: 'Generic transport', type: 'checkbox', initial: true }, { key: 'active', label: 'Active', type: 'checkbox', initial: true },
      ]}
    />
  );
}
