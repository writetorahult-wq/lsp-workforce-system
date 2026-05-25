import React, { useMemo, useState } from 'react';
import { useTimesheets } from '../contexts/TimesheetContext';
import { useEmployees } from '../contexts/EmployeeContext';
import { FileText, Download, ChevronLeft, ChevronRight } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';

function minutesToHoursMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}:${m.toString().padStart(2, '0')}`;
}

export const TimesheetMonitor: React.FC = () => {
  const { timesheets, fetchTimesheets } = useTimesheets();
  const { employees } = useEmployees();
  const toast = useToast();

  const [monthOffset, setMonthOffset] = useState(0); // 0 = current month
  const [viewMode, setViewMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const viewMonth = useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + monthOffset);
    d.setDate(1);
    return d;
  }, [monthOffset]);

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();

  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const dateArray = useMemo(() => {
    const arr: Date[] = [];
    for (let d = 1; d <= daysInMonth; d++) arr.push(new Date(year, month, d));
    return arr;
  }, [year, month, daysInMonth]);

  // build lookup: employeeId -> dateStr -> totalMinutes
  const perEmployeeDay = useMemo(() => {
    const map: Record<number, Record<string, number>> = {};
    timesheets.forEach((t) => {
      const emp = t.employeeId;
      const dt = new Date(t.clockIn);
      const key = `${dt.getFullYear()}-${(dt.getMonth()+1).toString().padStart(2,'0')}-${dt.getDate().toString().padStart(2,'0')}`;
      const mins = t.durationMinutes ?? 0;
      // Only include entries in the current month
      const entryDate = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
      if (entryDate.getFullYear() !== year || entryDate.getMonth() !== month) return;

      map[emp] = map[emp] ?? {};
      map[emp][key] = (map[emp][key] ?? 0) + mins;
    });
    return map;
  }, [timesheets, year, month]);

  const rows = useMemo(() => {
    return employees
      .filter((e) => e.role !== 'hr_admin')
      .map((emp) => {
        const dayTotals = dateArray.map((d) => {
          const key = `${d.getFullYear()}-${(d.getMonth()+1).toString().padStart(2,'0')}-${d.getDate().toString().padStart(2,'0')}`;
          const mins = perEmployeeDay[emp.id]?.[key] ?? 0;
          return mins;
        });

        const weeklySums: number[] = [];
        // compute weekly sums starting Monday-Sunday
        let weekSum = 0;
        dateArray.forEach((d, idx) => {
          weekSum += dayTotals[idx];
          if (d.getDay() === 6 || idx === dateArray.length - 1) {
            weeklySums.push(weekSum);
            weekSum = 0;
          }
        });

        const totalMinutes = dayTotals.reduce((a,b) => a + b, 0);
        const overtimeMinutes = dayTotals.reduce((acc, mins) => acc + Math.max(0, mins - 8*60), 0);
        const workingDays = dayTotals.filter(m => m > 0).length;

        return {
          employee: emp,
          dayTotals,
          weeklySums,
          totalMinutes,
          overtimeMinutes,
          workingDays,
        };
      });
  }, [employees, dateArray, perEmployeeDay]);

  const handleExport = () => {
    const headers = ['Employee', ...dateArray.map(d => `${d.getDate()}/${d.getMonth()+1}`), 'Overtime (hrs)', 'Working Days'];
    const rowsCsv = rows.map(r => {
      const row = [r.employee.name, ...r.dayTotals.map(m => minutesToHoursMinutes(m)), (r.overtimeMinutes/60).toFixed(2), String(r.workingDays)];
      return row.map(c => `"${String(c).replace(/"/g,'""')}"`).join(',');
    });
    const csv = [headers.join(','), ...rowsCsv].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timesheet-${year}-${(month+1).toString().padStart(2,'0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported', 'Timesheet CSV exported');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold flex items-center gap-3"><FileText className="w-6 h-6"/> Timesheet Monitor</h1>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button onClick={() => setMonthOffset(m => m-1)} className="px-3 py-2 border rounded"><ChevronLeft/></button>
          <div className="px-4 py-2 bg-gray-50 rounded">{viewMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}</div>
          <button onClick={() => setMonthOffset(m => m+1)} className="px-3 py-2 border rounded"><ChevronRight/></button>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={() => setViewMode('daily')} className={`px-3 py-2 rounded ${viewMode === 'daily' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>Daily</button>
          <button onClick={() => setViewMode('weekly')} className={`px-3 py-2 rounded ${viewMode === 'weekly' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>Weekly</button>
          <button onClick={() => setViewMode('monthly')} className={`px-3 py-2 rounded ${viewMode === 'monthly' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>Monthly</button>
          <button onClick={handleExport} className="px-4 py-2 bg-green-600 text-white rounded flex items-center gap-2"><Download/> Export CSV</button>
        </div>
      </div>
    </div>

      <div className="bg-white rounded-lg border overflow-auto">
        {viewMode === 'daily' && (
          <table className="w-full text-sm border-collapse">
            <thead className="bg-gray-50 sticky top-0">
              <tr>
                <th className="px-4 py-2 sticky left-0 bg-gray-50">#</th>
                <th className="px-4 py-2 sticky left-12 bg-gray-50">Name</th>
                {dateArray.map(d => (
                  <th key={d.toISOString()} className="px-2 py-2 text-center min-w-[48px]">{d.getDate()}</th>
                ))}
                <th className="px-4 py-2 text-center">Overtime (hrs)</th>
                <th className="px-4 py-2 text-center">Working Days</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={r.employee.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                  <td className="px-4 py-2">{idx+1}</td>
                  <td className="px-4 py-2">{r.employee.name}</td>
                  {r.dayTotals.map((m, i) => (
                    <td key={i} className="px-2 py-2 text-center">{m>0 ? minutesToHoursMinutes(m) : '-'}</td>
                  ))}
                  <td className="px-4 py-2 text-center font-semibold">{(r.overtimeMinutes/60).toFixed(2)}</td>
                  <td className="px-4 py-2 text-center font-semibold">{r.workingDays}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {viewMode === 'weekly' && (
          <table className="w-full text-sm border-collapse">
            <thead className="bg-gray-50 sticky top-0">
              <tr>
                <th className="px-4 py-2">#</th>
                <th className="px-4 py-2">Name</th>
                {rows[0]?.weeklySums.map((_, idx) => (
                  <th key={idx} className="px-4 py-2 text-center">Week {idx + 1}</th>
                ))}
                <th className="px-4 py-2 text-center">Monthly Total</th>
                <th className="px-4 py-2 text-center">Overtime (hrs)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={r.employee.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                  <td className="px-4 py-2">{idx+1}</td>
                  <td className="px-4 py-2">{r.employee.name}</td>
                  {r.weeklySums.map((minutes, j) => (
                    <td key={j} className="px-4 py-2 text-center">{minutesToHoursMinutes(minutes)}</td>
                  ))}
                  <td className="px-4 py-2 text-center font-semibold">{minutesToHoursMinutes(r.totalMinutes)}</td>
                  <td className="px-4 py-2 text-center font-semibold">{(r.overtimeMinutes/60).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {viewMode === 'monthly' && (
          <table className="w-full text-sm border-collapse">
            <thead className="bg-gray-50 sticky top-0">
              <tr>
                <th className="px-4 py-2">#</th>
                <th className="px-4 py-2">Name</th>
                <th className="px-4 py-2 text-center">Total Hours</th>
                <th className="px-4 py-2 text-center">Overtime (hrs)</th>
                <th className="px-4 py-2 text-center">Working Days</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={r.employee.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                  <td className="px-4 py-2">{idx+1}</td>
                  <td className="px-4 py-2">{r.employee.name}</td>
                  <td className="px-4 py-2 text-center font-semibold">{minutesToHoursMinutes(r.totalMinutes)}</td>
                  <td className="px-4 py-2 text-center font-semibold">{(r.overtimeMinutes/60).toFixed(2)}</td>
                  <td className="px-4 py-2 text-center font-semibold">{r.workingDays}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
