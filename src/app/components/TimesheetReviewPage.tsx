import { useMemo, useState } from "react";
import { CheckCircle, Clock, Edit2, Save, Send, MapPin } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useEmployees } from "../contexts/EmployeeContext";
import { useTimesheets } from "../contexts/TimesheetContext";
import { useToast } from "../contexts/ToastContext";

interface DraftRow {
  clockIn: string;
  clockOut: string;
}

export function TimesheetReviewPage() {
  const { user } = useAuth();
  const { employees } = useEmployees();
  const { timesheets, updateEntry, submitToHr, approveEntry } = useTimesheets();
  const toast = useToast();
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<DraftRow>({ clockIn: "", clockOut: "" });
  const [selectedLocation, setSelectedLocation] = useState("all");

  const visibleEmployees = useMemo(() => {
    if (user?.role === "hr_admin" || (user?.role as string) === "super_admin") {
      return employees.filter((employee) => employee.role === "employee" || employee.role === "team_leader");
    }
    const leaderLocation = user?.location;
    const leaderDepartment = user?.department;
    return employees.filter((employee) =>
      employee.role === "employee" &&
      ((leaderLocation && employee.location === leaderLocation) ||
        (leaderDepartment && employee.department === leaderDepartment))
    );
  }, [employees, user]);

  const visibleIds = useMemo(() => new Set(visibleEmployees.map((employee) => employee.id)), [visibleEmployees]);
  const locationOptions = useMemo(() => Array.from(new Set(visibleEmployees.map((employee) => employee.location).filter(Boolean))).sort(), [visibleEmployees]);

  const rows = useMemo(() => timesheets
    .filter((entry) => entry.clockOut && visibleIds.has(entry.employeeId))
    .filter((entry) => {
      if (user?.role === "team_leader") return true;
      return entry.status === "submitted_to_hr" || entry.status === "hr_approved";
    })
    .filter((entry) => {
      if (selectedLocation === "all") return true;
      const employee = visibleEmployees.find((person) => person.id === entry.employeeId);
      return employee?.location === selectedLocation;
    })
    .sort((a, b) => new Date(b.clockIn).getTime() - new Date(a.clockIn).getTime()), [timesheets, visibleIds, visibleEmployees, selectedLocation, user?.role]);

  const employeeName = (employeeId: number) => visibleEmployees.find((employee) => employee.id === employeeId)?.name ?? `Employee ${employeeId}`;
  const employeeLocation = (employeeId: number) => visibleEmployees.find((employee) => employee.id === employeeId)?.location || "Location not assigned";

  const startEditing = (entryId: number, clockIn: string, clockOut: string) => {
    setEditing(entryId);
    setDraft({ clockIn: new Date(clockIn).toISOString().slice(0, 16), clockOut: new Date(clockOut).toISOString().slice(0, 16) });
  };

  const saveEdit = async (entryId: number) => {
    if (!draft.clockIn || !draft.clockOut) return;
    const clockIn = new Date(draft.clockIn).toISOString();
    const clockOut = new Date(draft.clockOut).toISOString();
    if (new Date(clockOut).getTime() <= new Date(clockIn).getTime()) {
      toast.error("Invalid time", "Clock out must be after clock in.");
      return;
    }
    try {
      await updateEntry(entryId, clockIn, clockOut, user?.name);
      setEditing(null);
      toast.success("Timesheet saved", "The time was updated and approved for HR submission.");
    } catch (error: any) {
      toast.error("Update failed", error?.message || "Unable to save the timesheet.");
    }
  };

  const submitPending = async () => {
    const ids = rows.filter((entry) => entry.status === "team_approved").map((entry) => entry.id);
    if (!ids.length) {
      toast.info("Nothing to submit", "Approve or edit a timesheet first.");
      return;
    }
    try {
      await submitToHr(ids, user?.name || "Team Leader");
      toast.success("Submitted to HR", `${ids.length} timesheet entry/entries submitted.`);
    } catch (error: any) {
      toast.error("Submission failed", error?.message || "Unable to submit to HR.");
    }
  };

  const approveAsHr = async (entryId: number) => {
    try {
      await approveEntry(entryId, user?.name || "HR");
      toast.success("Approved", "The timesheet was approved by HR.");
    } catch (error: any) {
      toast.error("Approval failed", error?.message || "Unable to approve the timesheet.");
    }
  };

  const approveSubmittedForLocation = async () => {
    const ids = rows.filter((entry) => entry.status === "submitted_to_hr").map((entry) => entry.id);
    if (!ids.length) {
      toast.info("Nothing to approve", "No submitted timesheets are waiting for HR approval.");
      return;
    }
    try {
      for (const entryId of ids) await approveEntry(entryId, user?.name || "HR");
      toast.success("Timesheets approved", `${ids.length} entry/entries approved${selectedLocation === "all" ? "" : ` for ${selectedLocation}`}.`);
    } catch (error: any) {
      toast.error("Approval failed", error?.message || "Unable to approve timesheets.");
    }
  };

  const statusLabel = (status: string) => ({
    pending: "Pending team review",
    team_approved: "Team approved",
    submitted_to_hr: "Submitted to HR",
    hr_approved: "Approved by HR",
    rejected: "Rejected",
  }[status] || status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Timesheet Review</h1>
          <p className="mt-1 text-gray-600">Review employee clock-in and clock-out times.</p>
        </div>
        {user?.role === "team_leader" && (
          <button onClick={submitPending} className="flex items-center gap-2 rounded-lg bg-green-600 px-5 py-3 font-semibold text-white hover:bg-green-700">
            <Send className="h-5 w-5" /> Submit approved entries to HR
          </button>
        )}
      </div>

      {(user?.role === "hr_admin" || (user?.role as string) === "super_admin") && (
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4">
          <div className="min-w-[220px]">
            <label htmlFor="timesheet-location" className="mb-2 block text-sm font-semibold text-gray-700">Location</label>
            <select id="timesheet-location" value={selectedLocation} onChange={(event) => setSelectedLocation(event.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2">
              <option value="all">All Locations</option>
              {locationOptions.map((location) => <option key={location} value={location as string}>{location as string}</option>)}
            </select>
          </div>
          <button onClick={approveSubmittedForLocation} className="flex items-center gap-2 rounded-lg bg-green-600 px-5 py-3 font-semibold text-white hover:bg-green-700">
            <CheckCircle className="h-5 w-5" /> Approve Submitted Timesheets
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full">
          <thead className="border-b bg-gray-50">
            <tr>
              <th className="px-5 py-4 text-left text-xs font-semibold uppercase text-gray-600">Employee</th>
              <th className="px-5 py-4 text-left text-xs font-semibold uppercase text-gray-600">Clock In</th>
              <th className="px-5 py-4 text-left text-xs font-semibold uppercase text-gray-600">Clock Out</th>
              <th className="px-5 py-4 text-left text-xs font-semibold uppercase text-gray-600">Total</th>
              <th className="px-5 py-4 text-left text-xs font-semibold uppercase text-gray-600">Status</th>
              <th className="px-5 py-4 text-left text-xs font-semibold uppercase text-gray-600">Action</th>
              <th className="px-5 py-4 text-left text-xs font-semibold uppercase text-gray-600">Location</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {rows.map((entry) => (
              <tr key={entry.id} className="hover:bg-gray-50">
                <td className="px-5 py-4 font-medium text-gray-900">{employeeName(entry.employeeId)}</td>
                <td className="px-5 py-4">
                  {editing === entry.id ? <input type="datetime-local" value={draft.clockIn} onChange={(event) => setDraft((current) => ({ ...current, clockIn: event.target.value }))} className="rounded border px-2 py-1" /> : new Date(entry.clockIn).toLocaleString()}
                </td>
                <td className="px-5 py-4">
                  {editing === entry.id ? <input type="datetime-local" value={draft.clockOut} onChange={(event) => setDraft((current) => ({ ...current, clockOut: event.target.value }))} className="rounded border px-2 py-1" /> : new Date(entry.clockOut!).toLocaleString()}
                </td>
                <td className="px-5 py-4 font-medium">{(((entry.durationMinutes ?? 0) / 60)).toFixed(2)} hrs</td>
                <td className="px-5 py-4">
                  <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${entry.status === "hr_approved" ? "bg-green-100 text-green-700" : entry.status === "submitted_to_hr" ? "bg-blue-100 text-blue-700" : entry.status === "team_approved" ? "bg-indigo-100 text-indigo-700" : "bg-yellow-100 text-yellow-700"}`}>
                    {entry.status === "hr_approved" ? <CheckCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />} {statusLabel(entry.status)}
                  </span>
                </td>
                <td className="px-5 py-4">
                  {editing === entry.id ? (
                    <button onClick={() => saveEdit(entry.id)} className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white"><Save className="h-4 w-4" /> Save & approve</button>
                  ) : user?.role === "team_leader" && entry.status === "pending" ? (
                    <button onClick={() => startEditing(entry.id, entry.clockIn, entry.clockOut!)} className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold hover:bg-gray-50"><Edit2 className="h-4 w-4" /> Edit</button>
                  ) : user?.role === "hr_admin" && entry.status === "submitted_to_hr" ? (
                    <button onClick={() => approveAsHr(entry.id)} className="rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white"><CheckCircle className="mr-1 inline h-4 w-4" /> Approve</button>
                  ) : <span className="text-sm text-gray-400">—</span>}
                </td>
                <td className="px-5 py-4 text-sm text-gray-700"><span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4 text-gray-400" />{employeeLocation(entry.employeeId)}</span></td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={8} className="px-5 py-10 text-center text-gray-500">No completed time entries found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
