import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Calendar,
  Clock,
  CheckCircle,
  AlertCircle,
  Bell,
  Sun,
  Moon,
  Play,
  Square,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useTimesheets } from "../contexts/TimesheetContext";
import { useToast } from "../contexts/ToastContext";
import { QuickActionsPanel } from "./QuickActionsPanel";

export function EmployeeDashboard() {
  const { user } = useAuth();
  const { timesheets, clockIn, clockOut, getOpenEntry, fetchTimesheets } = useTimesheets();
  const toast = useToast();
  const [isClockedIn, setIsClockedIn] = useState(false);
  const [now, setNow] = useState(Date.now());
  const currentShift = "day"; // day or night

  const userTimesheets = useMemo(
    () => (user ? timesheets.filter((t) => t.employeeId === user.id) : []),
    [timesheets, user]
  );

  const openEntry = user ? getOpenEntry(user.id) : undefined;
  const elapsedTime = openEntry
    ? `${Math.floor((now - new Date(openEntry.clockIn).getTime()) / 3600000)}:${Math.floor(((now - new Date(openEntry.clockIn).getTime()) % 3600000) / 60000)
        .toString()
        .padStart(2, "0")}`
    : "0:00";

  const currentTimeFormatted = useMemo(
    () => new Date(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
    [now]
  );

  const hoursThisWeek = useMemo(() => {
    if (!user) return 0;
    const nowDate = new Date();
    const offset = (nowDate.getDay() + 6) % 7;
    const weekStart = new Date(nowDate);
    weekStart.setDate(nowDate.getDate() - offset);
    weekStart.setHours(0, 0, 0, 0);

    return userTimesheets.reduce((sum, entry) => {
      const entryDate = new Date(entry.clockIn);
      if (entryDate >= weekStart && entryDate <= new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1)) {
        return sum + (entry.durationMinutes ?? 0) / 60;
      }
      return sum;
    }, 0);
  }, [user, userTimesheets]);

  useEffect(() => {
    if (!user) {
      setIsClockedIn(false);
      return;
    }
    const open = getOpenEntry(user.id);
    setIsClockedIn(!!open);
  }, [user, timesheets, getOpenEntry]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleClockAction = async () => {
    if (!user) {
      toast.error("Authentication Required", "Please sign in to clock in/out.");
      return;
    }

    try {
      if (isClockedIn) {
        await clockOut(user.id);
        setIsClockedIn(false);
        toast.success("Clocked Out", "Your shift has ended. Great work today!");
      } else {
        await clockIn(user.id);
        setIsClockedIn(true);
        toast.success("Clocked In", "Your shift has started. Have a productive day!");
      }
      await fetchTimesheets(user.id);
    } catch (error: any) {
      console.error("Dashboard clock action failed:", error);
      const detail = error?.message ? ` ${error.message}` : "";
      toast.error("Clock Error", `Unable to change your clock status.${detail}`);
    }
  };
  const summaryCards = [
    {
      label: "Hours This Week",
      value: `${hoursThisWeek.toFixed(1)} hrs`,
      note: "Based on your timesheet entries",
      icon: Clock,
      color: "green",
      link: "/timesheet",
    },
    {
      label: "Clock Status",
      value: isClockedIn ? "Clocked In" : "Clocked Out",
      note: isClockedIn ? "Shift in progress" : "No active shift",
      icon: CheckCircle,
      color: "blue",
      link: "/timesheet",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">
          Welcome back, {user?.name.split(" ")[0]}!
        </h1>
        <p className="text-gray-600 mt-1">LSP USA LLC - Chicago Plant</p>
        <p className="text-sm text-gray-500 capitalize">
          {user?.role.replace("_", " ")} - {user?.department}
        </p>
      </div>

      {/* Clock In/Out and Current Shift */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Clock In/Out Card */}
        <div className="bg-gradient-to-br from-blue-600 to-blue-700 rounded-xl p-6 text-white">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold mb-2">Clock In/Out</h2>
              <p className="text-blue-100">
                {isClockedIn ? "You are currently clocked in" : "Ready to start your shift?"}
              </p>
              {isClockedIn && (
                <p className="text-blue-100 mt-2 font-semibold">Time elapsed: {elapsedTime}</p>
              )}
            </div>
            <button
              onClick={handleClockAction}
              className={`flex items-center gap-3 px-6 py-4 rounded-xl font-semibold transition-all shadow-lg ${
                isClockedIn
                  ? "bg-red-500 hover:bg-red-600"
                  : "bg-white text-blue-600 hover:bg-blue-50"
              }`}
            >
              {isClockedIn ? (
                <>
                  <Square className="w-5 h-5" />
                  Clock Out
                </>
              ) : (
                <>
                  <Play className="w-5 h-5" />
                  Clock In
                </>
              )}
            </button>
          </div>
          <div className="bg-white/10 backdrop-blur-sm rounded-lg p-4 border border-white/20">
            <p className="text-sm text-blue-100 mb-1">Current Time</p>
            <p className="text-2xl font-bold">{currentTimeFormatted}</p>
          </div>
        </div>

        {/* Current Shift Card */}
        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Today's Shift</h2>
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className={`w-16 h-16 rounded-xl flex items-center justify-center ${
                currentShift === "day" ? "bg-blue-500" : "bg-gray-700"
              } text-white`}>
                {currentShift === "day" ? <Sun className="w-8 h-8" /> : <Moon className="w-8 h-8" />}
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">
                  {currentShift === "day" ? "Day Shift" : "Night Shift"}
                </p>
                <p className="text-gray-600">
                  {currentShift === "day" ? "8:00 AM - 8:00 PM" : "8:00 PM - 8:00 AM"}
                </p>
              </div>
            </div>
            <div className="pt-4 border-t border-gray-200 space-y-2">
              <div className="flex justify-between">
                <span className="text-gray-600">Next Shift:</span>
                <span className="font-semibold text-gray-900">Tomorrow - Day Shift</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Department:</span>
                <span className="font-semibold text-gray-900">{user?.department}</span>
              </div>
            </div>
            <Link
              to="/my-schedule"
              className="block w-full text-center px-4 py-2 bg-blue-50 text-blue-600 rounded-lg font-medium hover:bg-blue-100 transition-colors"
            >
              View Full Schedule
            </Link>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          const colorClasses = {
            blue: "bg-blue-50 text-blue-600",
            green: "bg-green-50 text-green-600",
          }[card.color];

          return (
            <Link
              key={card.label}
              to={card.link}
              className="bg-white rounded-xl p-6 border border-gray-200 hover:shadow-xl transition-all duration-300 hover:border-blue-300 hover:scale-105 cursor-pointer group"
            >
              <div className="flex items-start justify-between mb-4">
                <div className={`p-3 rounded-lg ${colorClasses}`}>
                  <Icon className="w-6 h-6" />
                </div>
              </div>
              <h3 className="text-2xl font-bold text-gray-900">{card.value}</h3>
              <p className="text-sm text-gray-600 mt-1">{card.label}</p>
              <p className="text-xs text-gray-500 mt-2">{card.note}</p>
            </Link>
          );
        })}
      </div>

      <QuickActionsPanel />
    </div>
  );
}
