import { useState } from 'react';
import { PerformanceView } from '../../components/PerformanceView.jsx';
import { CATEGORY_TABS, Empty, Loadable, PATIENT_TYPES, PageHeader, Segmented, Select, Tabs } from '../../components/ui/index.jsx';
import { useRange } from '../../components/ui/RangePicker.jsx';
import { useApi } from '../../hooks/useApi.js';

export default function TransporterPerformance() {
  const [duty, setDuty] = useState('on');
  const [person, setPerson] = useState('');
  const [category, setCategory] = useState('patient');
  const [patientType, setPatientType] = useState('');
  const { range, picker } = useRange('6');
  const crew = useApi('/crew', { onDuty: false });
  const options = (crew.data ?? []).filter((c) => (duty === 'on') === (c.state !== 'off_duty')).map((c) => ({ value: c.id, label: `${c.name} (${c.code})` }));
  const chosen = options.some((o) => String(o.value) === String(person)) ? person : options[0]?.value;
  const query = useApi(chosen ? '/dashboard/performance' : null, { category, transporterId: chosen, ...(category === 'patient' && { patientType }), ...range });
  return (
    <>
      <PageHeader title="Transporter performance">{picker}</PageHeader>
      <div className="toolbar">
        <Segmented label="Duty" items={[{ value: 'on', label: 'On duty' }, { value: 'off', label: 'Off duty' }]} value={duty} onChange={setDuty} />
        <Select label="Transporter" options={options} placeholder={null} value={chosen} onChange={setPerson} />
        <Tabs items={CATEGORY_TABS} value={category} onChange={setCategory} />
        {category === 'patient' && <Segmented label="Patient type" items={PATIENT_TYPES} value={patientType} onChange={setPatientType} />}
      </div>
      {crew.data && !chosen ? <Empty title={duty === 'on' ? 'Nobody is on duty' : 'Everyone is on duty'} /> : <Loadable query={query}>{(d) => <PerformanceView data={d} />}</Loadable>}
    </>
  );
}
