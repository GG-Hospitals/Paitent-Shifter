import { useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLookups } from '../../context/LookupContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useForm } from '../../hooks/useForm.js';
import { inputToIso } from '../../utils/format.js';
import { Button, Checkbox, Drawer, Input, Segmented, Select, TextArea, areaOptions, toOptions } from '../ui/index.jsx';

export function BookTripDrawer({ category, maxTransporters, onClose, onBooked }) {
  const patient = category === 'patient';
  const { user } = useAuth();
  const { areas, equipmentTypes, tasks, reasons } = useLookups();
  const toast = useToast();
  const [later, setLater] = useState(false);
  const form = useForm({ patient_type: 'IP', patient_name: '', uhid: '', generic_task_id: '', origin_area_id: user.area_id ?? '', destination_area_id: '', equipment_type_id: '', transporters_needed: 1, emergency_reason_id: '', appointment_at: '', notes: '' });
  const places = areaOptions(areas.filter((a) => a[`allow_${category}`]));
  const chooseTask = (id) => {
    const task = tasks.find((t) => String(t.id) === id);
    form.set('generic_task_id', id);
    form.set('equipment_type_id', task?.equipment_type_id ?? '');
  };
  const save = () => form.submit(async (values) => {
    const trip = await api.post('/trips', { ...values, category, appointment_at: later ? inputToIso(values.appointment_at) : null });
    toast.success(`Trip ${trip.id} booked`);
    onBooked();
  });
  return (
    <Drawer title={patient ? 'Book patient transport' : 'Book generic transport'} onClose={onClose} onSubmit={save} footer={<><Button onClick={onClose}>Close</Button><Button type="submit" variant="primary" busy={form.busy}>Book trip</Button></>}>
      {patient ? (
        <>
          <Segmented label="Patient type" items={[{ value: 'IP', label: 'Inpatient' }, { value: 'OP', label: 'Outpatient' }]} value={form.values.patient_type} onChange={(v) => form.set('patient_type', v)} />
          <div className="form-row"><Input label="Patient name" required maxLength={120} {...form.bind('patient_name')} /><Input label="UHID" maxLength={40} {...form.bind('uhid')} /></div>
        </>
      ) : <Select label="Task" required options={toOptions(tasks)} {...form.bind('generic_task_id')} onChange={chooseTask} />}
      <Select label="Pickup" required options={places} {...form.bind('origin_area_id')} />
      <Select label="Destination" required options={places} {...form.bind('destination_area_id')} />
      <div className="form-row">
        <Select label="Equipment" placeholder="None" options={toOptions(equipmentTypes.filter((e) => !patient || e.for_patients))} {...form.bind('equipment_type_id')} />
        <Select label="Transporters" placeholder={null} options={Array.from({ length: maxTransporters }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} {...form.bind('transporters_needed')} />
      </div>
      <Select label="Emergency" placeholder="Not an emergency" options={toOptions(reasons.filter((r) => r.kind === 'emergency'))} {...form.bind('emergency_reason_id')} />
      <Checkbox label="Book for a later time" checked={later} onChange={setLater} />
      {later && <Input label="Appointment" type="datetime-local" required {...form.bind('appointment_at')} />}
      <TextArea label="Notes" maxLength={500} {...form.bind('notes')} />
    </Drawer>
  );
}
