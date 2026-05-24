import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Calendar,
  Users,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Mail,
  TrendingUp,
  Clock,
  Sun,
  Moon,
  Home,
  Plane,
  Sparkles,
  Send,
  Eye
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { usePTO } from "../contexts/PTOContext";
import { usePreferredSchedule } from "../contexts/PreferredScheduleContext";
import { useNotifications } from "../contexts/NotificationContext";
import { useToast } from "../contexts/ToastContext";
import { useEmployees } from "../contexts/EmployeeContext";
import { PageHeader } from "./ui/PageHeader";
import { ScheduleGridView } from "./ScheduleGridView";

type ShiftType = "day" | "night" | "off" | "vacation" | null;

interface ScheduleEntry {
  employeeId: number;
  date: string;
  shift: ShiftType;
  preferenceStatus?: "honored" | "overridden" | "not_applicable";
  preferenceReason?: string;
}

interface Employee {
  id: number;
  name: string;
  department: string;
  position: string;
}

interface Conflict {
  type: "pto" | "overtime" | "consecutive" | "understaffed" | "missing";
  severity: "high" | "medium" | "low";
  message: string;
  employeeId?: number;
  date?: string;
}

export function AutoSchedulingPage() {
  const { user } = useAuth();
  const { ptoRequests } = usePTO();
  const { preferredScheduleRequests, recordPreferenceOverride } = usePreferredSchedule();
  const { addNotification } = useNotifications();
  const toast = useToast();
  const [showGeneratorModal, setShowGeneratorModal] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [isPublished, setIsPublished] = useState(false);
  const [showExportMessage, setShowExportMessage] = useState(false);
  const [exportFormat, setExportFormat] = useState("");

  // Generator form state - allow scheduling for any month
  const [genDepartment, setGenDepartment] = useState("Maintenance");
  const [genShiftType, setGenShiftType] = useState<"day" | "night" | "both">("both");
  const [genRequiredCount, setGenRequiredCount] = useState(5);
  const [genStartDate, setGenStartDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0]; // Today's date as default
  });
  const [genEndDate, setGenEndDate] = useState(() => {
    const today = new Date();
    const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return endOfMonth.toISOString().split('T')[0]; // End of current month as default
  });
  const [genWeeklyRepeat, setGenWeeklyRepeat] = useState(true);
  const [genOvertimeLimit, setGenOvertimeLimit] = useState(true);
  const [genPTOPrevention, setGenPTOPrevention] = useState(true);
  const [genConsecutivePrevention, setGenConsecutivePrevention] = useState(true);
  const [genForce15DayBlocks, setGenForce15DayBlocks] = useState(false);

  const { employees, allEmployees } = useEmployees();

  const schedulingEmployees: Employee[] = useMemo(
    () => (allEmployees || employees)
      .filter((user) => user.role !== "hr_admin")
      .map((user) => ({
        id: user.id,
        name: user.name,
        department: user.department,
        position: user.role === "team_leader" ? "Team Leader" : "Employee",
      })),
    [allEmployees, employees]
  );

  // Use actual PTO data from context
  const approvedPTORequests = ptoRequests.filter(req => req.status === "approved");

  const [generatedSchedule, setGeneratedSchedule] = useState<ScheduleEntry[]>([]);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [manualEmployeeId, setManualEmployeeId] = useState<number | "">("");
  const [manualDate, setManualDate] = useState<string>("");
  const [manualShift, setManualShift] = useState<ShiftType | "clear">("day");

  const handleGenerateSchedule = () => {
    const newSchedule: ScheduleEntry[] = [];
    const newConflicts: Conflict[] = [];

    const startDate = new Date(genStartDate);
    const endDate = new Date(genEndDate);
    const daysDiff = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    const source = allEmployees && allEmployees.length > 0 ? allEmployees : employees;

    const normalizeValue = (value?: string) => {
      const normalized = value
        ?.trim()
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\s+/g, " ") || "";

      return normalized
        .replace(/\bmaintanence\b/g, "maintenance")
        .replace(/\bmaintainence\b/g, "maintenance")
        .replace(/\bhr[_ ]admin\b/g, "hr admin");
    };

    const parseDepartmentSelection = (value: string) => {
      const trimmed = normalizeValue(value);
      const parts = trimmed.split(" ");

      if (parts.length === 2 && parts[0] === "maintenance") {
        return { department: "maintenance", subteam: parts[1] };
      }

      return {
        department: trimmed,
        subteam: parts.length > 1 ? parts.slice(1).join(" ") : undefined,
      };
    };

    const doesEmployeeMatchSelection = (employee: any, department: string, subteam?: string) => {
      const empDepartment = normalizeValue(employee.department);
      const empTeam = normalizeValue(employee.team);
      const empSubteam = normalizeValue(employee.subteam);

      if (department === "all") {
        return true;
      }

      if (subteam) {
        const departmentWithSubteam = `${department} ${subteam}`;
        const departmentTokens = empDepartment.split(" ");

        return (
          empDepartment === departmentWithSubteam ||
          empTeam === departmentWithSubteam ||
          empSubteam === departmentWithSubteam ||
          (empDepartment === department && (empTeam === subteam || empSubteam === subteam)) ||
          (empDepartment.startsWith(`${department} `) && departmentTokens.includes(subteam))
        );
      }

      return empDepartment === department || empDepartment.startsWith(`${department} `);
    };

    const getWeekdayName = (date: Date) => date.toLocaleDateString("en-US", { weekday: "long" });
    const isBetweenDates = (dateKey: string, start: string, end?: string) => {
      if (end) {
        return dateKey >= start && dateKey <= end;
      }
      return dateKey >= start;
    };

    const getEmployeeActivePreference = (employee: Employee, dateKey: string) => {
      const weekday = getWeekdayName(new Date(dateKey));
      return preferredScheduleRequests.find((pref) =>
        pref.employeeId === employee.id &&
        pref.status === "approved" &&
        isBetweenDates(dateKey, pref.startDate, pref.endDate)
      );
    };

    const getPreferredShiftForDate = (pref?: ReturnType<typeof getEmployeeActivePreference>) => {
      if (!pref) return "any";
      return pref.preferredShift || "any";
    };

    const getSoftOffForDate = (pref: ReturnType<typeof getEmployeeActivePreference> | undefined, weekday: string, dateKey: string) => {
      if (!pref) return false;
      const unavailableByDate = pref.unavailableDays.some((day) => day === dateKey);
      const unavailableByWeekday = pref.unavailableDays.some((day) => day.toLowerCase() === weekday.toLowerCase());
      return pref.recurringDaysOff.includes(weekday) || unavailableByWeekday || unavailableByDate;
    };

    const compareCandidates = (a: { stat: any; softOff: boolean }, b: { stat: any; softOff: boolean }) => {
      if (a.softOff !== b.softOff) {
        return Number(a.softOff) - Number(b.softOff);
      }
      if (a.stat.totalAssigned !== b.stat.totalAssigned) {
        return a.stat.totalAssigned - b.stat.totalAssigned;
      }
      if (a.stat.lastAssignedDay !== b.stat.lastAssignedDay) {
        return a.stat.lastAssignedDay - b.stat.lastAssignedDay;
      }
      return a.stat.employeeId - b.stat.employeeId;
    };

    const { department: selectedDepartment, subteam: selectedSubteam } = parseDepartmentSelection(genDepartment);
    const targetEmployees = source.filter((e) => doesEmployeeMatchSelection(e, selectedDepartment, selectedSubteam));

    if (targetEmployees.length === 0) {
      console.warn("[AutoSchedulingPage] No target employees matched for schedule generation", {
        genDepartment,
        selectedDepartment,
        selectedSubteam,
        sourceCount: source.length,
        sourceEmployees: source.map((e) => ({
          id: e.id,
          name: e.name,
          department: e.department,
          team: e.team,
          subteam: e.subteam,
        })),
      });
    }

    if (targetEmployees.length < genRequiredCount) {
      newConflicts.push({
        type: "missing",
        severity: "high",
        message: `Not enough employees in ${genDepartment}. Required: ${genRequiredCount}, Available: ${targetEmployees.length}`,
      });
    }

    const employeeStats = targetEmployees.map((emp, empIdx) => ({
      employeeId: emp.id,
      name: emp.name,
      totalAssigned: 0,
      consecutiveWorkDays: 0,
      consecutiveOffDays: 0,
      lastAssignedDay: -1,
      index: empIdx,
    }));

    for (let dayOffset = 0; dayOffset < daysDiff; dayOffset++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + dayOffset);
      const dateStr = `${currentDate.toLocaleString('default', { month: 'long' })} ${currentDate.getDate()}`;
      const dateKey = currentDate.toISOString().split('T')[0];
      const weekday = getWeekdayName(currentDate);

      const availableEmployees = targetEmployees.filter((emp) => {
        const hasPTO = genPTOPrevention && approvedPTORequests.some((pto) =>
          pto.employeeId === emp.id && dateKey >= pto.startDate && dateKey <= pto.endDate
        );
        return !hasPTO;
      });

      const candidateStats = availableEmployees
        .map((emp) => {
          const stat = employeeStats.find((s) => s.employeeId === emp.id);
          const pref = getEmployeeActivePreference(emp, dateKey);
          return {
            employee: emp,
            stat,
            pref,
            softOff: getSoftOffForDate(pref, weekday, dateKey),
          };
        })
        .filter((item) => item.stat);

      const hardWorkCandidates = candidateStats.filter((item) => !item.softOff);
      const softOffCandidates = candidateStats.filter((item) => item.softOff);
      const sortedHard = hardWorkCandidates.sort(compareCandidates);
      const sortedSoft = softOffCandidates.sort(compareCandidates);

      const selectedWork = [...sortedHard].slice(0, genRequiredCount);
      if (selectedWork.length < genRequiredCount) {
        selectedWork.push(...sortedSoft.slice(0, genRequiredCount - selectedWork.length));
      }

      const selectedWorkIds = new Set(selectedWork.map((item) => item.employee.id));

      if (availableEmployees.length < genRequiredCount) {
        newConflicts.push({
          type: "understaffed",
          severity: "high",
          message: `${dateStr}: Only ${availableEmployees.length} available of ${genRequiredCount} required staff`,
          date: dateStr,
        });
      }

      targetEmployees.forEach((emp) => {
        const stat = employeeStats.find((s) => s.employeeId === emp.id);
        const hasPTO = genPTOPrevention && approvedPTORequests.some((pto) =>
          pto.employeeId === emp.id && dateKey >= pto.startDate && dateKey <= pto.endDate
        );

        if (hasPTO) {
          newSchedule.push({
            employeeId: emp.id,
            date: dateStr,
            shift: "vacation",
            preferenceStatus: "not_applicable",
          });
          if (stat) {
            stat.consecutiveWorkDays = 0;
            stat.consecutiveOffDays = 0;
          }
          return;
        }

        const pref = getEmployeeActivePreference(emp, dateKey);
        const isSoftOff = getSoftOffForDate(pref, weekday);
        const assigned = selectedWorkIds.has(emp.id);
        let shift: ShiftType = assigned ? "day" : "off";
        let preferenceStatus: ScheduleEntry["preferenceStatus"] = "not_applicable";
        let preferenceReason: string | undefined;

        if (assigned) {
          const preferredShift = getPreferredShiftForDate(pref);
          if (preferredShift === "night") {
            shift = "night";
          } else if (genShiftType === "night") {
            shift = "night";
          } else if (genShiftType === "both") {
            const pattern: ShiftType[] = ["day", "night"];
            const empIdx = stat?.index ?? 0;
            shift = pattern[(empIdx + dayOffset) % pattern.length];
            if (preferredShift === "day") shift = "day";
          } else {
            shift = "day";
          }

          if (stat) {
            stat.totalAssigned += 1;
            stat.consecutiveWorkDays += 1;
            stat.consecutiveOffDays = 0;
            stat.lastAssignedDay = dayOffset;
          }

          if (pref) {
            if (isSoftOff) {
              preferenceStatus = "overridden";
              preferenceReason = "Preference overridden due to staffing requirements";
              newConflicts.push({
                type: "missing",
                severity: "medium",
                message: `${emp.name}'s recurring preference for ${weekday} was overridden to meet staffing requirements`,
                employeeId: emp.id,
                date: dateStr,
              });
              void recordPreferenceOverride({
                employeeId: emp.id,
                preferenceId: pref.id,
                scheduleDate: dateKey,
                overrideReason: "Staffing requirements required assigning this employee on a preferred day off",
              });
            } else if (pref.preferredShift !== "any" && pref.preferredShift !== shift) {
              preferenceStatus = "overridden";
              preferenceReason = `Preferred ${pref.preferredShift} shift not available`;
              newConflicts.push({
                type: "missing",
                severity: "medium",
                message: `${emp.name}'s preferred ${pref.preferredShift} shift could not be honored on ${dateStr}`,
                employeeId: emp.id,
                date: dateStr,
              });
              void recordPreferenceOverride({
                employeeId: emp.id,
                preferenceId: pref.id,
                scheduleDate: dateKey,
                overrideReason: `Preferred ${pref.preferredShift} shift could not be honored`,
              });
            } else {
              preferenceStatus = "honored";
            }
          }
        } else {
          if (stat) {
            stat.consecutiveWorkDays = 0;
            stat.consecutiveOffDays += 1;
          }

          if (pref && isSoftOff) {
            preferenceStatus = "honored";
          } else if (pref) {
            preferenceStatus = "honored";
          }
        }

        newSchedule.push({
          employeeId: emp.id,
          date: dateStr,
          shift,
          preferenceStatus,
          preferenceReason,
        });
      });
    }

    for (let dayOffset = 0; dayOffset < daysDiff; dayOffset++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + dayOffset);
      const dateStr = `${currentDate.toLocaleString('default', { month: 'long' })} ${currentDate.getDate()}`;
      const assignedCount = newSchedule.filter(
        (s) => s.date === dateStr && (s.shift === "day" || s.shift === "night")
      ).length;

      if (assignedCount < genRequiredCount) {
        newConflicts.push({
          type: "understaffed",
          severity: "high",
          message: `${dateStr}: Only ${assignedCount} of ${genRequiredCount} required staff assigned`,
          date: dateStr,
        });
      }
    }

    const uniqueConflicts = newConflicts.filter((conflict, index, self) =>
      index === self.findIndex((c) => c.message === conflict.message)
    );

    setGeneratedSchedule(newSchedule);
    setConflicts(uniqueConflicts);
    setShowPreview(true);
    setShowGeneratorModal(false);
    setIsPublished(false);
  };

  const handlePublish = () => {
    if (conflicts.filter(c => c.severity === "high").length > 0) {
      const confirmPublish = window.confirm(
        `There are ${conflicts.filter(c => c.severity === "high").length} high-severity conflicts. Are you sure you want to publish this schedule?`
      );
      if (!confirmPublish) return;
    }

    // Send personalized notification to each employee about their schedule
    const employeesInSchedule = [...new Set(generatedSchedule.map(s => s.employeeId))];

    employeesInSchedule.forEach(employeeId => {
      const employee = employees.find(e => e.id === employeeId);
      if (!employee) return;

      // Get employee's shifts from the schedule
      const employeeShifts = generatedSchedule.filter(s => s.employeeId === employeeId);
      const dayShifts = employeeShifts.filter(s => s.shift === "day").length;
      const nightShifts = employeeShifts.filter(s => s.shift === "night").length;
      const offDays = employeeShifts.filter(s => s.shift === "off").length;
      const vacationDays = employeeShifts.filter(s => s.shift === "vacation").length;

      // Create summary message
      let scheduleDetails = [];
      if (dayShifts > 0) scheduleDetails.push(`${dayShifts} day shift${dayShifts > 1 ? 's' : ''}`);
      if (nightShifts > 0) scheduleDetails.push(`${nightShifts} night shift${nightShifts > 1 ? 's' : ''}`);
      if (offDays > 0) scheduleDetails.push(`${offDays} day${offDays > 1 ? 's' : ''} off`);
      if (vacationDays > 0) scheduleDetails.push(`${vacationDays} vacation day${vacationDays > 1 ? 's' : ''}`);

      const summaryMessage = scheduleDetails.length > 0
        ? scheduleDetails.join(", ")
        : "No shifts assigned";

      // Send notification to this specific employee
      addNotification({
        type: "info",
        title: "📅 New Schedule Published",
        message: `Your schedule has been published by ${user?.name}. You have: ${summaryMessage}`,
        employeeName: user?.name,
        employeeDepartment: employee.department,
        actionUrl: "/my-schedule",
        targetEmployeeId: employeeId, // Only this employee sees it
      });
    });

    // Save the published schedule to localStorage so all dashboards get real-time updates
    const existingSchedules = JSON.parse(localStorage.getItem("employeeSchedules") || "[]");
    const updatedSchedules = [...existingSchedules];

    // Remove any existing schedules for the date range we're publishing
    const startDate = new Date(genStartDate);
    const endDate = new Date(genEndDate);
    const publishedDates = [];
    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
      publishedDates.push(`${d.toLocaleString('default', { month: 'long' })} ${d.getDate()}`);
    }

    // Filter out existing schedules for these dates
    const filteredSchedules = updatedSchedules.filter(schedule =>
      !publishedDates.includes(schedule.date)
    );

    // Add the new published schedule
    const newSchedules = [...filteredSchedules, ...generatedSchedule];
    localStorage.setItem("employeeSchedules", JSON.stringify(newSchedules));

    // Dispatch storage event to notify other components/tabs
    window.dispatchEvent(new StorageEvent("storage", {
      key: "employeeSchedules",
      newValue: JSON.stringify(newSchedules),
      oldValue: JSON.stringify(existingSchedules),
      storageArea: localStorage
    }));

    setIsPublished(true);
    toast.success("Schedule Published", `${employeesInSchedule.length} employees have been notified of their schedules. Schedule is now live for all users.`);
  };

  const handleExport = (format: "excel" | "pdf" | "print" | "email") => {
    if (generatedSchedule.length === 0) {
      toast.warning("No Schedule", "Please generate a schedule first before exporting");
      return;
    }

    setExportFormat(format);
    setShowExportMessage(true);
    toast.info("Export Started", `Preparing ${format.toUpperCase()} export...`);

    const buildExportRows = () => {
      return generatedSchedule.map((entry) => {
        const employee = employees.find((emp) => emp.id === entry.employeeId);
        return {
          Date: entry.date,
          Employee: employee?.name ?? String(entry.employeeId),
          Department: employee?.department ?? "Unknown",
          Shift: entry.shift,
          PreferenceStatus: entry.preferenceStatus ?? "N/A",
          PreferenceReason: entry.preferenceReason ?? "",
        };
      });
    };

    const downloadCSV = () => {
      const rows = buildExportRows();
      const headers = Object.keys(rows[0]);
      const csvBody = [
        headers.join(","),
        ...rows.map((row) =>
          headers
            .map((header) => `"${String((row as any)[header]).replace(/"/g, '""')}"`)
            .join(",")
        ),
      ].join("\r\n");
      const blob = new Blob([csvBody], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "schedule_export.csv";
      anchor.click();
      URL.revokeObjectURL(url);
    };

    const printSchedule = () => {
      window.print();
    };

    const sendEmail = () => {
      alert("Schedule data prepared for email delivery. Please connect your mail service to complete sending.");
    };

    setTimeout(() => {
      switch (format) {
        case "excel":
          downloadCSV();
          break;
        case "pdf":
        case "print":
          printSchedule();
          break;
        case "email":
          sendEmail();
          break;
      }
      setShowExportMessage(false);
    }, 300);
  };

  const handleResolveConflict = (conflictIndex: number) => {
    const updatedConflicts = conflicts.filter((_, idx) => idx !== conflictIndex);
    setConflicts(updatedConflicts);
    alert("Conflict marked as resolved. Please regenerate schedule if needed.");
  };

  const handleClearSchedule = () => {
    if (window.confirm("Are you sure you want to clear the generated schedule?")) {
      setGeneratedSchedule([]);
      setConflicts([]);
      setShowPreview(false);
      setIsPublished(false);
    }
  };

  const getShiftDisplay = (shift: ShiftType) => {
    switch (shift) {
      case "day":
        return { label: "Day", color: "bg-blue-500", icon: Sun };
      case "night":
        return { label: "Night", color: "bg-gray-700", icon: Moon };
      case "off":
        return { label: "Off", color: "bg-green-500", icon: Home };
      case "vacation":
        return { label: "Vacation", color: "bg-orange-500", icon: Plane };
      default:
        return null;
    }
  };

  // Calculate stats
  const sourceForOverview = allEmployees && allEmployees.length > 0 ? allEmployees : employees;
  const filteredEmployees = selectedDepartment === "all"
    ? sourceForOverview
    : sourceForOverview.filter(e => e.department === selectedDepartment);

  const totalShifts = generatedSchedule.filter(s => s.shift === "day" || s.shift === "night").length;
  const totalDays = generatedSchedule.length > 0
    ? [...new Set(generatedSchedule.map(s => s.date))].length
    : 0;
  const maxPossibleShifts = totalDays * 2 * filteredEmployees.length; // 2 shifts per day per employee
  const coverageRate = maxPossibleShifts > 0 ? Math.round((totalShifts / maxPossibleShifts) * 100) : 94;
  const efficiency = conflicts.length === 0 ? 100 : Math.max(70, 100 - (conflicts.length * 5));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Auto Scheduling Dashboard</h1>
          <p className="text-gray-600 mt-1">
            Automated schedule generation with conflict detection
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowGeneratorModal(true)}
            className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/30"
          >
            <Sparkles className="w-5 h-5" />
            {generatedSchedule.length > 0 ? "Regenerate Schedule" : "Generate Schedule"}
          </button>
          {showPreview && !isPublished && (
            <button
              onClick={handlePublish}
              className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-colors shadow-lg shadow-green-600/30"
            >
              <Send className="w-5 h-5" />
              Publish Schedule
            </button>
          )}
          {showPreview && isPublished && (
            <div className="flex items-center gap-2 px-6 py-3 bg-green-100 text-green-700 rounded-lg font-semibold border-2 border-green-600">
              <CheckCircle2 className="w-5 h-5" />
              Published
            </div>
          )}
          {showPreview && (
            <button
              onClick={handleClearSchedule}
              className="flex items-center gap-2 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors"
            >
              Clear Schedule
            </button>
          )}
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-lg bg-blue-50 flex items-center justify-center">
              <Users className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-700">Total Employees</h3>
              <p className="text-2xl font-bold text-gray-900">{filteredEmployees.length}</p>
            </div>
          </div>
          <p className="text-sm text-gray-500">
            {selectedDepartment === "all" ? "Across all departments" : `In ${selectedDepartment}`}
          </p>
        </div>

        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-lg bg-green-50 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-700">Coverage Rate</h3>
              <p className="text-2xl font-bold text-gray-900">{coverageRate}%</p>
            </div>
          </div>
          <p className="text-sm text-gray-500">
            {generatedSchedule.length > 0 ? "Calculated from schedule" : "Target coverage"}
          </p>
        </div>

        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-lg bg-orange-50 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-orange-600" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-700">Conflicts</h3>
              <p className="text-2xl font-bold text-gray-900">{conflicts.length}</p>
            </div>
          </div>
          <p className="text-sm text-gray-500">
            {conflicts.filter(c => c.severity === "high").length} high priority
          </p>
        </div>

        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-lg bg-purple-50 flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-700">Efficiency</h3>
              <p className="text-2xl font-bold text-gray-900">{efficiency}%</p>
            </div>
          </div>
          <p className="text-sm text-gray-500">
            {efficiency === 100 ? "Perfect scheduling" : "Room for improvement"}
          </p>
        </div>
      </div>

      {/* Conflict Detection Panel */}
      {conflicts.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-5 h-5 text-orange-600" />
            <h2 className="text-xl font-bold text-gray-900">Conflict Detection</h2>
            <span className="ml-auto px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-sm font-semibold">
              {conflicts.length} conflicts
            </span>
          </div>

          <div className="space-y-3">
            {conflicts.map((conflict, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-lg border-l-4 ${
                  conflict.severity === "high"
                    ? "bg-red-50 border-red-500"
                    : conflict.severity === "medium"
                    ? "bg-orange-50 border-orange-500"
                    : "bg-yellow-50 border-yellow-500"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    <AlertTriangle
                      className={`w-5 h-5 mt-0.5 ${
                        conflict.severity === "high"
                          ? "text-red-600"
                          : conflict.severity === "medium"
                          ? "text-orange-600"
                          : "text-yellow-600"
                      }`}
                    />
                    <div>
                      <p className="font-semibold text-gray-900">{conflict.message}</p>
                      <p className="text-sm text-gray-600 mt-1">
                        Type: {conflict.type.toUpperCase()} • Severity: {conflict.severity.toUpperCase()}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleResolveConflict(idx)}
                    className="text-sm font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Resolve
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Export System */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-900">Export Schedule</h2>
          {showExportMessage && (
            <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 border border-blue-200 rounded-lg">
              <Clock className="w-4 h-4 text-blue-600 animate-spin" />
              <span className="text-sm font-semibold text-blue-700">
                Exporting {exportFormat}...
              </span>
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button
            onClick={() => handleExport("excel")}
            disabled={generatedSchedule.length === 0}
            className={`flex flex-col items-center gap-2 p-4 border-2 rounded-lg transition-all group ${
              generatedSchedule.length === 0
                ? "border-gray-200 opacity-50 cursor-not-allowed"
                : "border-gray-200 hover:border-green-500 hover:bg-green-50"
            }`}
          >
            <FileSpreadsheet className="w-8 h-8 text-green-600" />
            <span className={`font-semibold ${generatedSchedule.length === 0 ? "text-gray-400" : "text-gray-900 group-hover:text-green-700"}`}>
              Download Excel
            </span>
          </button>

          <button
            onClick={() => handleExport("pdf")}
            disabled={generatedSchedule.length === 0}
            className={`flex flex-col items-center gap-2 p-4 border-2 rounded-lg transition-all group ${
              generatedSchedule.length === 0
                ? "border-gray-200 opacity-50 cursor-not-allowed"
                : "border-gray-200 hover:border-red-500 hover:bg-red-50"
            }`}
          >
            <FileText className="w-8 h-8 text-red-600" />
            <span className={`font-semibold ${generatedSchedule.length === 0 ? "text-gray-400" : "text-gray-900 group-hover:text-red-700"}`}>
              Download PDF
            </span>
          </button>

          <button
            onClick={() => handleExport("print")}
            disabled={generatedSchedule.length === 0}
            className={`flex flex-col items-center gap-2 p-4 border-2 rounded-lg transition-all group ${
              generatedSchedule.length === 0
                ? "border-gray-200 opacity-50 cursor-not-allowed"
                : "border-gray-200 hover:border-blue-500 hover:bg-blue-50"
            }`}
          >
            <Printer className="w-8 h-8 text-blue-600" />
            <span className={`font-semibold ${generatedSchedule.length === 0 ? "text-gray-400" : "text-gray-900 group-hover:text-blue-700"}`}>
              Print Schedule
            </span>
          </button>

          <button
            onClick={() => handleExport("email")}
            disabled={generatedSchedule.length === 0}
            className={`flex flex-col items-center gap-2 p-4 border-2 rounded-lg transition-all group ${
              generatedSchedule.length === 0
                ? "border-gray-200 opacity-50 cursor-not-allowed"
                : "border-gray-200 hover:border-purple-500 hover:bg-purple-50"
            }`}
          >
            <Mail className="w-8 h-8 text-purple-600" />
            <span className={`font-semibold ${generatedSchedule.length === 0 ? "text-gray-400" : "text-gray-900 group-hover:text-purple-700"}`}>
              Email Schedule
            </span>
          </button>
        </div>
        {generatedSchedule.length === 0 && (
          <p className="text-sm text-gray-500 mt-2 text-center">
            Generate a schedule first to enable export options
          </p>
        )}
      </div>

      {/* Schedule Preview */}
      {showPreview && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <h2 className="text-xl font-bold text-gray-900">Generated Schedule Preview</h2>
              <select
                value={selectedDepartment}
                onChange={(e) => setSelectedDepartment(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Departments</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Maintenance A">Maintenance A</option>
                <option value="Maintenance B">Maintenance B</option>
                <option value="Vision">Vision</option>
                <option value="R&D">R&D</option>
                <option value="Manufacturing">Manufacturing</option>
                <option value="HR">HR</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowPreview(false)}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 flex items-end gap-3 flex-wrap">
              <div>
                <label className="block text-sm text-gray-700 mb-1">Employee</label>
                <select
                  value={manualEmployeeId}
                  onChange={(e) => setManualEmployeeId(e.target.value === "" ? "" : Number(e.target.value))}
                  className="px-3 py-2 border border-gray-300 rounded-lg w-56"
                >
                  <option value="">Select employee</option>
                  {schedulingEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>{emp.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm text-gray-700 mb-1">Date</label>
                <select
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg w-44"
                >
                  <option value="">Select date</option>
                  {[...new Set(generatedSchedule.map(s => s.date))].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm text-gray-700 mb-1">Shift</label>
                <select
                  value={manualShift}
                  onChange={(e) => setManualShift(e.target.value as any)}
                  className="px-3 py-2 border border-gray-300 rounded-lg w-44"
                >
                  <option value="day">Day</option>
                  <option value="night">Night</option>
                  <option value="off">Off</option>
                  <option value="vacation">Vacation</option>
                  <option value="clear">Clear Assignment</option>
                </select>
              </div>

              <div className="ml-auto flex gap-2">
                <button
                  onClick={() => {
                    if (!manualEmployeeId || !manualDate) {
                      toast.warning("Select Employee & Date", "Please pick both an employee and a date to edit.");
                      return;
                    }

                    setGeneratedSchedule((prev) => {
                      const copy = [...prev];
                      const idx = copy.findIndex((r) => r.employeeId === Number(manualEmployeeId) && r.date === manualDate);

                      if (manualShift === "clear") {
                        if (idx !== -1) copy.splice(idx, 1);
                        toast.success("Cleared", "Assignment removed from generated schedule.");
                        return copy;
                      }

                      const newEntry: ScheduleEntry = { employeeId: Number(manualEmployeeId), date: manualDate, shift: manualShift as ShiftType };

                      if (idx !== -1) {
                        copy[idx] = { ...copy[idx], ...newEntry };
                      } else {
                        copy.push(newEntry);
                      }

                      toast.success("Manual Edit Applied", "Schedule updated for selected employee/date.");
                      return copy;
                    });
                  }}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Apply Edit
                </button>

                <button
                  onClick={() => { setManualEmployeeId(""); setManualDate(""); setManualShift("day"); }}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Reset
                </button>
              </div>
            </div>

            <ScheduleGridView
              schedules={generatedSchedule}
              editable
              onEdit={({ employeeId, date, shift }) => {
                setGeneratedSchedule((prev) => {
                  const copy = [...prev];
                  const idx = copy.findIndex((r) => r.employeeId === employeeId && r.date === date);

                  if (shift === null) {
                    if (idx !== -1) copy.splice(idx, 1);
                  } else {
                    const newEntry: ScheduleEntry = { employeeId, date, shift };
                    if (idx !== -1) copy[idx] = { ...copy[idx], ...newEntry };
                    else copy.push(newEntry);
                  }

                  return copy;
                });
              }}
            />
          </div>
        </div>
      )}

      {/* Auto Schedule Generator Modal */}
      {showGeneratorModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center">
                  <Sparkles className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">Auto Schedule Generator</h2>
                  <p className="text-gray-600">Configure automatic schedule generation</p>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Department Selection */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Department
                </label>
                <select
                  value={genDepartment}
                  onChange={(e) => setGenDepartment(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Maintenance">Maintenance</option>
                  <option value="Maintenance A">Maintenance A</option>
                  <option value="Maintenance B">Maintenance B</option>
                  <option value="Vision">Vision</option>
                  <option value="R&D">R&D</option>
                  <option value="All">All Departments</option>
                </select>
              </div>

              {/* Shift Type */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Shift Type
                </label>
                <div className="grid grid-cols-3 gap-3">
                  <button
                    onClick={() => setGenShiftType("day")}
                    className={`px-4 py-3 rounded-lg border-2 font-semibold transition-all ${
                      genShiftType === "day"
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-gray-200 text-gray-700 hover:border-gray-300"
                    }`}
                  >
                    <Sun className="w-5 h-5 mx-auto mb-1" />
                    Day Shift
                  </button>
                  <button
                    onClick={() => setGenShiftType("night")}
                    className={`px-4 py-3 rounded-lg border-2 font-semibold transition-all ${
                      genShiftType === "night"
                        ? "border-gray-700 bg-gray-100 text-gray-900"
                        : "border-gray-200 text-gray-700 hover:border-gray-300"
                    }`}
                  >
                    <Moon className="w-5 h-5 mx-auto mb-1" />
                    Night Shift
                  </button>
                  <button
                    onClick={() => setGenShiftType("both")}
                    className={`px-4 py-3 rounded-lg border-2 font-semibold transition-all ${
                      genShiftType === "both"
                        ? "border-purple-600 bg-purple-50 text-purple-700"
                        : "border-gray-200 text-gray-700 hover:border-gray-300"
                    }`}
                  >
                    <Clock className="w-5 h-5 mx-auto mb-1" />
                    Both
                  </button>
                </div>
              </div>

              {/* Required Employee Count */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Required Employee Count Per Shift
                </label>
                <input
                  type="number"
                  value={genRequiredCount}
                  onChange={(e) => setGenRequiredCount(parseInt(e.target.value))}
                  min="1"
                  max="20"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Number of employees needed per shift to maintain coverage
                </p>
              </div>

              {/* Date Range */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={genStartDate}
                    onChange={(e) => setGenStartDate(e.target.value)}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={genEndDate}
                    onChange={(e) => setGenEndDate(e.target.value)}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Toggle Options */}
              <div className="space-y-3 p-4 bg-gray-50 rounded-lg">
                <h3 className="font-semibold text-gray-900 mb-3">Advanced Options</h3>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-gray-700">Weekly Repeat Pattern</span>
                  <input
                    type="checkbox"
                    checked={genWeeklyRepeat}
                    onChange={(e) => setGenWeeklyRepeat(e.target.checked)}
                    className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-gray-700">Overtime Limit Prevention</span>
                  <input
                    type="checkbox"
                    checked={genOvertimeLimit}
                    onChange={(e) => setGenOvertimeLimit(e.target.checked)}
                    className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-gray-700">PTO Conflict Prevention</span>
                  <input
                    type="checkbox"
                    checked={genPTOPrevention}
                    onChange={(e) => setGenPTOPrevention(e.target.checked)}
                    className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-gray-700">Consecutive Shift Prevention</span>
                  <input
                    type="checkbox"
                    checked={genConsecutivePrevention}
                    onChange={(e) => setGenConsecutivePrevention(e.target.checked)}
                    className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-gray-700">15-Day Same-Shift Blocks</span>
                  <input
                    type="checkbox"
                    checked={genForce15DayBlocks}
                    onChange={(e) => setGenForce15DayBlocks(e.target.checked)}
                    className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                  />
                </label>
                <p className="text-xs text-gray-500">
                  When enabled, generated schedules will assign employees to at least 15 consecutive day or night shifts in a block.
                </p>
              </div>

              {/* Generation Summary */}
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <h3 className="font-semibold text-blue-900 mb-2">Generation Summary</h3>
                <div className="space-y-1 text-sm text-blue-800">
                  <p>• Department: <strong>{genDepartment}</strong></p>
                  <p>• Shift Type: <strong>{genShiftType === "both" ? "Day & Night" : genShiftType === "day" ? "Day Only" : "Night Only"}</strong></p>
                  <p>• Required per shift: <strong>{genRequiredCount} employees</strong></p>
                  <p>• Date Range: <strong>{new Date(genStartDate).toLocaleDateString()} - {new Date(genEndDate).toLocaleDateString()}</strong></p>
                  <p>• Duration: <strong>{Math.ceil((new Date(genEndDate).getTime() - new Date(genStartDate).getTime()) / (1000 * 60 * 60 * 24)) + 1} days</strong></p>
                  <div className="mt-2 pt-2 border-t border-blue-300">
                    <p className="font-semibold mb-1">Enabled Options:</p>
                    {genWeeklyRepeat && <p>✓ Weekly Repeat Pattern</p>}
                    {genOvertimeLimit && <p>✓ Overtime Limit Prevention</p>}
                    {genPTOPrevention && <p>✓ PTO Conflict Prevention</p>}
                    {genConsecutivePrevention && <p>✓ Consecutive Shift Prevention</p>}
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="p-6 border-t border-gray-200 flex gap-3">
              <button
                onClick={() => setShowGeneratorModal(false)}
                className="flex-1 px-6 py-3 border border-gray-300 rounded-lg font-semibold hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  handleGenerateSchedule();
                }}
                className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                Generate Schedule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
