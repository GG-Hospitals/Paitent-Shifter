import { useState } from 'react';
import { BookingCharts } from '../../components/charts/BookingCharts.jsx';
import { Card, DayPicker, Loadable, PageHeader } from '../../components/ui/index.jsx';
import { useApi } from '../../hooks/useApi.js';
import { today } from '../../utils/format.js';

const Pattern = ({ date, category, title }) => {
  const query = useApi('/dashboard/bookings', { date, category });
  return <Card title={title}><Loadable query={query}>{(d) => <BookingCharts data={d} category={category} />}</Loadable></Card>;
};
export default function BookingPattern() {
  const [date, setDate] = useState(today());
  return (
    <><PageHeader title="Booking pattern"><DayPicker value={date} onChange={setDate} /></PageHeader>
      <div className="stack"><Pattern date={date} category="patient" title="Patient transport" /><Pattern date={date} category="generic" title="Generic transport" /></div></>
  );
}
