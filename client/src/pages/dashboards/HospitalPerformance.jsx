import { useState } from 'react';
import { PerformanceView } from '../../components/PerformanceView.jsx';
import { CATEGORY_TABS, Loadable, PATIENT_TYPES, PageHeader, Segmented, Tabs } from '../../components/ui/index.jsx';
import { useRange } from '../../components/ui/RangePicker.jsx';
import { useApi } from '../../hooks/useApi.js';

export default function HospitalPerformance() {
  const [category, setCategory] = useState('patient');
  const [patientType, setPatientType] = useState('');
  const { range, picker } = useRange();
  const query = useApi('/dashboard/performance', { category, ...(category === 'patient' && { patientType }), ...range });
  return (
    <>
      <PageHeader title="Hospital performance">{picker}</PageHeader>
      <div className="toolbar"><Tabs items={CATEGORY_TABS} value={category} onChange={setCategory} />{category === 'patient' && <Segmented label="Patient type" items={PATIENT_TYPES} value={patientType} onChange={setPatientType} />}</div>
      <Loadable query={query}>{(d) => <PerformanceView data={d} />}</Loadable>
    </>
  );
}
