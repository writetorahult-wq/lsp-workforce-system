import { useState, useEffect, useMemo } from "react";
import { Clock, Play, Square, CheckCircle, AlertCircle, Edit2, Save, Send, FileSpreadsheet, Wifi, WifiOff } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useTimesheets } from "../contexts/TimesheetContext";
import { useCompanyNetwork } from "../hooks/useCompanyNetwork";

export function TimesheetManagement() {
  const { user } = useAuth();
  const [isClockedIn, setIsClockedIn] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editableHours, setEditableHours] = useState<{ [key: string]: number }>({});
  const [showExportModal, setShowExportModal] = useState(false);
  const [currentWeek, setCurrentWeek] = useState<any[]>([]);
  const [now, setNow] = useState(Date.now());
  const [isClockingInOut, setIsClockingInOut] = useState(false);
  const [clockInOutMessage, setClockInOutMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Network connectivity check
  const { isOnCompanyNetwork, networkInfo, isChecking: networkChecking, ipAddress, ssid } = useCompanyNetwork();
  const requireCompanyNetwork = import.meta.env.VITE_REQUIRE_COMPANY_NETWORK_FOR_CLOCKIN === "true";
  const allowRemoteClockIn = !requireCompanyNetwork;

  const handleEditHours = (date: string, newHours: number) => {
    setEditableHours({ ...editableHours, [date]: newHours });
  };

  const handleSaveTimesheet = () => {
    // Apply edited hours to the current week
    const updatedWeek = currentWeek.map((day) => {
      if (editableHours[day.date] !== undefined) {
        return { ...day, hours: editableHours[day.date], status: "pending" };
      }
      return day;
    });
    setCurrentWeek(updatedWeek);
    setIsEditing(false);
    setEditableHours({});
    // In real app, this would submit to backend for team leader approval
  };

  const canEdit = user?.role === "employee";
  const isTeamLeader = user?.role === "team_leader";

  const approvedTimesheets = currentWeek.filter(day => day.status === "approved");
  const hasApprovedTimesheets = approvedTimesheets.length > 0;

  const handleClockInOut = async () => {
    if (!user) {
      setClockInOutMessage({
        text: `Cannot clock ${isClockedIn ? 'out' : 'in'}: User not authenticated`,
        type: 'error'
      });
      setTimeout(() => setClockInOutMessage(null), 4000);
      return;
    }

    if (!allowRemoteClockIn && !isOnCompanyNetwork) {
      setClockInOutMessage({
        text: `Cannot clock ${isClockedIn ? 'out' : 'in'}: Not connected to company network (People-ESS)`,
        type: 'error'
      });
      setTimeout(() => setClockInOutMessage(null), 4000);
      return;
    }

    setIsClockingInOut(true);
    try {
      if (isClockedIn) {
        await clockOut(user.id);
        setClockInOutMessage({ text: '✓ Successfully clocked out', type: 'success' });
        setIsClockedIn(false);
      } else {
        await clockIn(user.id);
        setClockInOutMessage({ text: '✓ Successfully clocked in', type: 'success' });
        setIsClockedIn(true);
      }
      await fetchTimesheets(user.id);
      // Auto-dismiss success message
      setTimeout(() => setClockInOutMessage(null), 3000);
    } catch (error) {
      console.error('Clock in/out error:', error);
      setClockInOutMessage({
        text: `Error: Failed to clock ${isClockedIn ? 'out' : 'in'}. Please try again.`,
        type: 'error'
      });
      setTimeout(() => setClockInOutMessage(null), 4000);
    } finally {
      setIsClockingInOut(false);
    }
  };

  const handleExportToHR = () => {
    // In real app, this would send data to backend/HR system
    setShowExportModal(true);
    setTimeout(() => setShowExportModal(false), 3000);
  };

  const { timesheets, clockIn, clockOut, getOpenEntry, fetchTimesheets } = useTimesheets();
  const [recentEntries, setRecentEntries] = useState<any[]>([]);

  const userTimesheets = useMemo(() => {
    if (!user) return [];
    return timesheets.filter(t => t.employeeId === user.id).sort((a, b) => new Date(b.clockIn).getTime() - new Date(a.clockIn).getTime());
  }, [timesheets, user]);

  const openEntry = user ? getOpenEntry(user.id) : undefined;

  useEffect(() => {
    if (!user) return;
    // Refresh timesheets for current user
    void fetchTimesheets(user.id);
  }, [user, fetchTimesheets]);

  useEffect(() => {
    const timer = openEntry ? window.setInterval(() => setNow(Date.now()), 1000) : undefined;
    return () => {
      if (timer) window.clearInterval(timer);
    };
  }, [openEntry]);

  useEffect(() => {
    if (!user) return;

    const weekStart = new Date();
    const offset = (weekStart.getDay() + 6) % 7;
    weekStart.setDate(weekStart.getDate() - offset);
    weekStart.setHours(0, 0, 0, 0);

    const currentWeekEntries = userTimesheets.filter((entry) => {
      const entryDate = new Date(entry.clockIn);
      return entryDate >= weekStart && entryDate <= new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);
    });

    const weekDates = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(weekStart);
      date.setDate(date.getDate() + index);
      return date;
    });

    setCurrentWeek(
      weekDates.map((date) => {
        const dateKey = date.toLocaleDateString();
        const dayTotalMinutes = currentWeekEntries
          .filter((entry) => new Date(entry.clockIn).toLocaleDateString() === dateKey)
          .reduce((sum, entry) => sum + (entry.durationMinutes ?? 0), 0);

        return {
          day: date.toLocaleDateString(undefined, { weekday: "short" }),
          date: date.toLocaleDateString(),
          hours: Number((dayTotalMinutes / 60).toFixed(2)),
          status: dayTotalMinutes > 0 ? "approved" : "pending",
        };
      })
    );
  }, [userTimesheets, user]);

  useEffect(() => {
    if (!user) return;
    const open = getOpenEntry(user.id);
    setIsClockedIn(!!open);
    const entries = userTimesheets.slice(0, 10).map((e) => ({
      date: e.clockIn ? new Date(e.clockIn).toLocaleDateString() : "-",
      clockIn: e.clockIn ? new Date(e.clockIn).toLocaleTimeString() : "-",
      clockOut: e.clockOut ? new Date(e.clockOut).toLocaleTimeString() : "-",
      break: "-",
      total: e.clockOut
        ? `${((e.durationMinutes ?? 0) / 60).toFixed(2)} hrs`
        : openEntry && openEntry.id === e.id
        ? `${Math.floor((now - new Date(e.clockIn).getTime()) / 3600000)}:${Math.floor(((now - new Date(e.clockIn).getTime()) % 3600000) / 60000)
            .toString()
            .padStart(2, "0")} hrs`
        : "-",
      status: e.clockOut ? "approved" : "pending",
    }));
    setRecentEntries(entries);
  }, [userTimesheets, user, getOpenEntry, openEntry, now]);

  const elapsedTime = openEntry
    ? `${Math.floor((now - new Date(openEntry.clockIn).getTime()) / 3600000)}:${Math.floor(((now - new Date(openEntry.clockIn).getTime()) % 3600000) / 60000)
        .toString()
        .padStart(2, "0")}`
    : "0:00";

  const weekSummary = useMemo(() => {
    const nowDate = new Date();
    const offset = (nowDate.getDay() + 6) % 7;
    const weekStart = new Date(nowDate);
    weekStart.setDate(nowDate.getDate() - offset);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);

    const currentWeekMinutes = userTimesheets.reduce((sum, entry) => {
      const entryDate = new Date(entry.clockIn);
      if (entryDate >= weekStart && entryDate <= weekEnd) {
        return sum + (entry.durationMinutes ?? 0);
      }
      return sum;
    }, 0);

    const totalHours = currentWeekMinutes / 60;
    const overtimeHours = Math.max(0, totalHours - 40);
    const regularHours = Math.max(0, Math.min(totalHours, 40));

    return {
      regular: Number(regularHours.toFixed(2)),
      overtime: Number(overtimeHours.toFixed(2)),
      total: Number(totalHours.toFixed(2)),
      target: 40,
    };
  }, [userTimesheets]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Timesheet Management</h1>
          <p className="text-gray-600 mt-1">
            {isTeamLeader ? "Review and approve team timesheets" : "Track your hours and manage your timesheet"}
          </p>
          {canEdit && (
            <p className="text-sm text-gray-500 mt-1">
              You can modify your hours - changes require team leader approval
            </p>
          )}
          {isTeamLeader && (
            <p className="text-sm text-gray-500 mt-1">
              Export approved timesheets to HR for payroll processing
            </p>
          )}
        </div>
        {canEdit && !isEditing && (
          <button
            onClick={() => setIsEditing(true)}
            className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/30"
          >
            <Edit2 className="w-5 h-5" />
            Edit Timesheet
          </button>
        )}
        {canEdit && isEditing && (
          <div className="flex gap-3">
            <button
              onClick={() => {
                setIsEditing(false);
                setEditableHours({});
              }}
              className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveTimesheet}
              className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-colors shadow-lg shadow-green-600/30"
            >
              <Save className="w-5 h-5" />
              Save & Submit for Approval
            </button>
          </div>
        )}
        {isTeamLeader && hasApprovedTimesheets && (
          <button
            onClick={handleExportToHR}
            className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-colors shadow-lg shadow-green-600/30"
          >
            <FileSpreadsheet className="w-5 h-5" />
            Export to HR for Payroll
          </button>
        )}
      </div>

      {/* Network Status Banner */}
      <div className={`rounded-xl p-4 flex items-start gap-3 ${
        isOnCompanyNetwork 
          ? 'bg-green-50 border border-green-200' 
          : 'bg-red-50 border border-red-200'
      }`}>
        {isOnCompanyNetwork ? (
          <>
            <Wifi className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-green-900">Connected to Company Network</h3>
              <p className="text-sm text-green-700 mt-0.5">{networkInfo}</p>
              {ipAddress && <p className="text-xs text-green-600 mt-1">IP Address: {ipAddress}</p>}
            </div>
          </>
        ) : (
          <>
            <WifiOff className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-red-900">Not Connected to Company Network</h3>
              <p className="text-sm text-red-700 mt-0.5">
                {networkChecking ? 'Checking network...' : networkInfo}
              </p>
              {requireCompanyNetwork ? (
                <p className="text-xs text-red-600 mt-1">⚠ Clock in/out is disabled until you connect to People-ESS network (192.168.206.x)</p>
              ) : (
                <p className="text-xs text-yellow-600 mt-1">Remote clock in/out is enabled. Network status is informational only.</p>
              )}
            </div>
          </>
        )}
      </div>

      {/* Clock In/Out Message */}
      {clockInOutMessage && (
        <div className={`rounded-xl p-4 flex items-start gap-3 ${
          clockInOutMessage.type === 'success'
            ? 'bg-green-50 border border-green-200'
            : clockInOutMessage.type === 'info'
            ? 'bg-blue-50 border border-blue-200'
            : 'bg-red-50 border border-red-200'
        }`}>
          {clockInOutMessage.type === 'success' && (
            <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
          )}
          {clockInOutMessage.type === 'error' && (
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          )}
          {clockInOutMessage.type === 'info' && (
            <Clock className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
          )}
          <div>
            <p className={`text-sm font-semibold ${
              clockInOutMessage.type === 'success'
                ? 'text-green-900'
                : clockInOutMessage.type === 'info'
                ? 'text-blue-900'
                : 'text-red-900'
            }`}>
              {clockInOutMessage.text}
            </p>
          </div>
        </div>
      )}

      {/* Clock In/Out Card */}
      <div className="bg-gradient-to-br from-blue-600 to-blue-700 rounded-xl p-6 text-white">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h2 className="text-2xl font-bold mb-2">Current Status</h2>
            <p className="text-blue-100">
              {isClockedIn ? "✓ You are currently clocked in" : "✗ You are currently clocked out"}
            </p>
            {isClockedIn && (
              <p className="text-blue-100 mt-2">Time elapsed: {elapsedTime}</p>
            )}
          </div>
          <button
            onClick={handleClockInOut}
            disabled={(!allowRemoteClockIn && !isOnCompanyNetwork) || isClockingInOut || networkChecking}
            className={`flex items-center gap-3 px-8 py-4 rounded-xl font-semibold transition-all shadow-lg ${
              isClockedIn
                ? (!allowRemoteClockIn && !isOnCompanyNetwork)
                  ? "bg-gray-400 cursor-not-allowed opacity-60"
                  : "bg-red-500 hover:bg-red-600 active:bg-red-700"
                : (!allowRemoteClockIn && !isOnCompanyNetwork)
                ? "bg-gray-400 cursor-not-allowed opacity-60"
                : "bg-white text-blue-600 hover:bg-blue-50 active:bg-blue-100"
            }`}
            title={!allowRemoteClockIn && !isOnCompanyNetwork ? "Connect to People-ESS network to clock in/out" : ""}
          >
            {isClockingInOut ? (
              <>
                <Clock className="w-6 h-6 animate-spin" />
                {isClockedIn ? "Clocking Out..." : "Clocking In..."}
              </>
            ) : isClockedIn ? (
              <>
                <Square className="w-6 h-6" />
                Clock Out
              </>
            ) : (
              <>
                <Play className="w-6 h-6" />
                Clock In
              </>
            )}
          </button>
        </div>
      </div>

      {/* Edit Mode Banner */}
      {isEditing && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold text-yellow-900 mb-1">Editing Mode Active</h3>
            <p className="text-sm text-yellow-700">
              You can now modify your hours. Click on any hours field to edit. Changes will be sent to your team leader for approval.
              Approved hours cannot be edited.
            </p>
          </div>
        </div>
      )}

      {/* Week Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <Clock className="w-5 h-5 text-blue-600" />
            <h3 className="font-semibold text-gray-700">Total Hours</h3>
          </div>
          <p className="text-3xl font-bold text-gray-900">{weekSummary.total}</p>
          <p className="text-sm text-gray-500 mt-1">This week</p>
        </div>

        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <CheckCircle className="w-5 h-5 text-green-600" />
            <h3 className="font-semibold text-gray-700">Regular</h3>
          </div>
          <p className="text-3xl font-bold text-gray-900">{weekSummary.regular}</p>
          <p className="text-sm text-gray-500 mt-1">Standard hours</p>
        </div>

        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <AlertCircle className="w-5 h-5 text-purple-600" />
            <h3 className="font-semibold text-gray-700">Overtime</h3>
          </div>
          <p className="text-3xl font-bold text-gray-900">{weekSummary.overtime}</p>
          <p className="text-sm text-gray-500 mt-1">Extra hours</p>
        </div>

        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <Clock className="w-5 h-5 text-orange-600" />
            <h3 className="font-semibold text-gray-700">Remaining</h3>
          </div>
          <p className="text-3xl font-bold text-gray-900">{weekSummary.target - weekSummary.total}</p>
          <p className="text-sm text-gray-500 mt-1">To reach target</p>
        </div>
      </div>

      {/* Weekly Timesheet */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-900">This Week</h2>
          <p className="text-sm text-gray-500 mt-1">May 5 - May 11, 2026</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Day
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Date
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Hours
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {currentWeek.map((entry) => {
                const isApproved = entry.status === "approved";
                const canEditThisRow = isEditing && !isApproved;
                const displayHours = editableHours[entry.date] !== undefined
                  ? editableHours[entry.date]
                  : entry.hours;

                return (
                  <tr key={entry.day} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900">
                      {entry.day}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      {entry.date}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {canEditThisRow ? (
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="24"
                          value={displayHours}
                          onChange={(e) => handleEditHours(entry.date, parseFloat(e.target.value) || 0)}
                          className="w-20 px-3 py-2 border-2 border-blue-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-blue-50"
                        />
                      ) : (
                        <span>{entry.hours} hrs</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                          entry.status === "approved"
                            ? "bg-green-100 text-green-700"
                            : entry.status === "pending"
                            ? "bg-yellow-100 text-yellow-700"
                            : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {entry.status === "approved" && <CheckCircle className="w-3 h-3" />}
                        {entry.status === "pending" && <Clock className="w-3 h-3" />}
                        {entry.status === "approved"
                          ? "Approved"
                          : entry.status === "pending"
                          ? "Pending Approval"
                          : "Not Worked"}
                      </span>
                      {isApproved && isEditing && (
                        <p className="text-xs text-gray-500 mt-1">Cannot edit approved hours</p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Entries */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-900">Recent Entries</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Date
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Clock In
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Clock Out
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Break
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Total
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {recentEntries.map((entry, idx) => (
                <tr key={idx} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {entry.date}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {entry.clockIn}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {entry.clockOut}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {entry.break}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {entry.total}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                        entry.status === "approved"
                          ? "bg-green-100 text-green-700"
                          : "bg-yellow-100 text-yellow-700"
                      }`}
                    >
                      {entry.status === "approved" ? (
                        <CheckCircle className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      {entry.status === "approved" ? "Approved" : "Pending"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Export Success Modal */}
      {showExportModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 animate-in fade-in">
            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-8 h-8 text-green-600" />
              </div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">Export Successful!</h2>
              <p className="text-gray-600 mb-4">
                {approvedTimesheets.length} approved timesheet{approvedTimesheets.length !== 1 ? 's' : ''} sent to HR for payroll processing.
              </p>
              <button
                onClick={() => setShowExportModal(false)}
                className="px-6 py-3 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
