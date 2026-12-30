import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatTime } from '../../utils/format.js';
import { Empty } from '../ui/index.jsx';

// Colours belong to a thing, not a position, so filters never repaint a series.
export const COLORS = {
  ip: '#257de0', op: '#f47230', generic: '#00b894',
  available: '#008a17', on_trip: '#257de0', on_break: '#f2a600', off_duty: '#b9c0bf', demand: '#6a4ce2', shortage: '#ec4647',
  pending: '#f2a600', in_progress: '#257de0', completed: '#008a17', cancelled: '#ec4647', postponed: '#6a4ce2',
};
const axis = { stroke: '#c9d0ce', tick: { fill: '#5a6867', fontSize: 12 }, tickLine: false };
const grid = <CartesianGrid vertical={false} stroke="#e6eae8" />;
const tooltip = { contentStyle: { borderRadius: 8, border: '1px solid #d9dfdd', fontSize: 13 }, itemStyle: { color: '#1b2b2b', padding: 0 }, isAnimationActive: false };
const legend = <Legend itemSorter={null} iconType="square" iconSize={10} formatter={(text) => <span className="legend-text">{text}</span>} />;
const time = { dataKey: 'at', tickFormatter: formatTime, minTickGap: 48, ...axis };

/** Stacked bars over the day. series: [{ key, name, color }] */
export const TimeBars = ({ data, series, height = 220 }) => (
  <ResponsiveContainer width="100%" height={height}>
    <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barCategoryGap={1}>
      {grid}<XAxis {...time} /><YAxis {...axis} axisLine={false} allowDecimals={false} />
      <Tooltip {...tooltip} labelFormatter={formatTime} cursor={{ fill: '#eef2f0' }} />{legend}
      {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} stackId="a" stroke="#fff" strokeWidth={0.5} isAnimationActive={false} />)}
    </BarChart>
  </ResponsiveContainer>
);
export const TimeLines = ({ data, series, height = 220 }) => (
  <ResponsiveContainer width="100%" height={height}>
    <LineChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
      {grid}<XAxis {...time} /><YAxis {...axis} axisLine={false} allowDecimals={false} />
      <Tooltip {...tooltip} labelFormatter={formatTime} />{series.length > 1 && legend}
      {series.map((s) => <Line key={s.key} dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} strokeDasharray={s.dash} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />)}
    </LineChart>
  </ResponsiveContainer>
);
export const TimeAreas = ({ data, series, height = 300 }) => (
  <ResponsiveContainer width="100%" height={height}>
    <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
      {grid}<XAxis {...time} /><YAxis {...axis} axisLine={false} allowDecimals={false} />
      <Tooltip {...tooltip} labelFormatter={formatTime} />{legend}
      {series.map((s) => <Area key={s.key} type="stepAfter" dataKey={s.key} name={s.name} stackId="a" stroke={s.color} strokeWidth={0} fill={s.color} fillOpacity={0.9} isAnimationActive={false} />)}
    </AreaChart>
  </ResponsiveContainer>
);
/** Horizontal stacked bars. series: [{ key, name, color }], one row per item. */
export const CategoryBars = ({ data, series, height }) => (
  <ResponsiveContainer width="100%" height={height ?? 70 + data.length * 34}>
    <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }} barSize={14}>
      <CartesianGrid horizontal={false} stroke="#e6eae8" /><XAxis type="number" {...axis} allowDecimals={false} /><YAxis type="category" dataKey="name" width={130} {...axis} axisLine={false} />
      <Tooltip {...tooltip} cursor={{ fill: '#eef2f0' }} />{series.length > 1 && legend}
      {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} stackId="a" stroke="#fff" strokeWidth={1} isAnimationActive={false} />)}
    </BarChart>
  </ResponsiveContainer>
);
/** Ring with the total inside and a legend that also lists the numbers. */
export function Donut({ items, centre = 'Total' }) {
  const total = items.reduce((n, i) => n + i.value, 0);
  if (!total) return <Empty title="No data yet today" />;
  return (
    <div className="donut">
      <div className="donut-ring">
        <ResponsiveContainer width="100%" height={170}>
          <PieChart>
            <Tooltip {...tooltip} />
            <Pie data={items.filter((i) => i.value)} dataKey="value" nameKey="name" innerRadius={54} outerRadius={78} stroke="#fff" strokeWidth={2} startAngle={90} endAngle={-270} isAnimationActive={false}>
              {items.filter((i) => i.value).map((i) => <Cell key={i.name} fill={i.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-centre"><strong>{total}</strong><span>{centre}</span></div>
      </div>
      <ul>{items.map((i) => <li key={i.name}><i style={{ background: i.color }} />{i.name}<b>{i.value}</b></li>)}</ul>
    </div>
  );
}
