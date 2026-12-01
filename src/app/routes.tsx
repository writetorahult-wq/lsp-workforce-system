import { createBrowserRouter, Navigate, useParams } from "react-router-dom";
import { RootLayout } from "./components/RootLayout";
import { LoginPage } from "./components/LoginPage";
import { EmployeeDashboard } from "./components/EmployeeDashboard";
import { EmployeeScheduleView } from "./components/EmployeeScheduleView";
import { SchedulingPage } from "./components/SchedulingPage";
import { AutoSchedulingPage } from "./components/AutoSchedulingPage";
import { ScheduleGridView } from "./components/ScheduleGridView";
import { PTOManagement } from "./components/PTOManagement";
import { TimesheetManagement } from "./components/TimesheetManagement";
import { AttendanceDashboard } from "./components/AttendanceDashboard";
import { PayrollDashboard } from "./components/PayrollDashboard";
import { HRAdminDashboard } from "./components/HRAdminDashboard";
import { ADPIntegrationSettingsPage } from "./components/ADPIntegrationSettingsPage";
import { BulletinPage } from "./components/BulletinPage";
import { ManagerDashboard } from "./components/ManagerDashboard";
import { EmployeeManagementPage } from "./components/EmployeeManagementPage";
import { NotFound } from "./components/NotFound";
import { SignupPage } from "./components/SignupPage";
import { TestPage } from "./components/TestPage";
import { InteractionTestPage } from "./components/InteractionTestPage";
import { HelpPage } from "./components/HelpPage";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { useAuth } from "./contexts/AuthContext";
import type { UserRole } from "./contexts/AuthContext";
import { TimesheetMonitor } from "./components/TimesheetMonitor";
import { TimesheetReviewPage } from "./components/TimesheetReviewPage";
import { locationToSlug, slugToLocation } from "./lib/locations";

function LoginRoute() {
  const { user } = useAuth();

  if (user) {
    if (user.role === "super_admin" || user.role === "hr_admin") {
      return <Navigate to="/hr-admin" replace />;
    }
    const slug = locationToSlug(user.location);
    return <Navigate to={slug ? `/location/${slug}` : "/"} replace />;
  }

  return <LoginPage />;
}

function ProtectedScheduling() {
  return <ProtectedRoute element={SchedulingPage} allowedRoles={["team_leader", "hr_admin", "super_admin"]} />;
}

function ProtectedAutoScheduling() {
  return <ProtectedRoute element={AutoSchedulingPage} allowedRoles={["team_leader", "hr_admin", "super_admin"]} />;
}

function ProtectedGridView() {
  return <ProtectedRoute element={ScheduleGridView} allowedRoles={["team_leader", "hr_admin", "super_admin"]} />;
}

function ProtectedAttendance() {
  return <ProtectedRoute element={AttendanceDashboard} allowedRoles={["team_leader", "hr_admin", "super_admin"]} />;
}

function ProtectedPayroll() {
  return <ProtectedRoute element={PayrollDashboard} allowedRoles={["hr_admin", "super_admin"]} />;
}

function ProtectedHRAdmin() {
  return <ProtectedRoute element={HRAdminDashboard} allowedRoles={["hr_admin", "super_admin"]} />;
}

function ProtectedManager() {
  return <ProtectedRoute element={ManagerDashboard} allowedRoles={["team_leader"]} />;
}

function ProtectedEmployeeManagement() {
  return <ProtectedRoute element={EmployeeManagementPage} allowedRoles={["hr_admin"]} />;
}

function ProtectedTimesheetMonitor() {
  return <ProtectedRoute element={TimesheetReviewPage} allowedRoles={["team_leader", "hr_admin", "super_admin"]} />;
}

function ProtectedAdpSettings() {
  return <ProtectedRoute element={ADPIntegrationSettingsPage} allowedRoles={["hr_admin"]} />;
}

function ProtectedBulletins() {
  return <ProtectedRoute element={BulletinPage} allowedRoles={["employee", "team_leader", "hr_admin"]} />;
}

function ProtectedSignup() {
  return <ProtectedRoute element={SignupPage} allowedRoles={["hr_admin"]} />;
}

function RoleBasedDashboard() {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role === "hr_admin") {
    return <HRAdminDashboard />;
  }

  if (user.role === "team_leader") {
    return <ManagerDashboard />;
  }

  return <EmployeeDashboard />;
}

function LocationDashboard() {
  const { locationSlug } = useParams();
  const { user } = useAuth();

  if (!user) return <Navigate to="/login" replace />;

  const location = slugToLocation(locationSlug || "");
  if (!location) return <Navigate to="/" replace />;

  if (user.role !== "super_admin" && user.role !== "hr_admin") {
    const assignedSlug = locationToSlug(user.location);
    if (assignedSlug && assignedSlug !== location.slug) {
      return <Navigate to={`/location/${assignedSlug}`} replace />;
    }
  }

  return <RoleBasedDashboard />;
}

export const router = createBrowserRouter([
  {
    path: "/login",
    Component: LoginRoute,
  },
  {
    path: "/",
    Component: RootLayout,
    children: [
      {
        index: true,
        element: <RoleBasedDashboard />,
      },
      {
        path: "test",
        Component: TestPage,
      },
      {
        path: "interaction-test",
        Component: InteractionTestPage,
      },
      {
        path: "my-schedule",
        Component: EmployeeScheduleView,
      },
      {
        path: "scheduling",
        Component: ProtectedScheduling,
      },
      {
        path: "auto-scheduling",
        Component: ProtectedAutoScheduling,
      },
      {
        path: "schedule-grid",
        Component: ProtectedGridView,
      },
      {
        path: "pto",
        Component: PTOManagement,
      },
      {
        path: "timesheet",
        Component: TimesheetManagement,
      },
      {
        path: "attendance",
        Component: ProtectedAttendance,
      },
      {
        path: "payroll",
        Component: ProtectedPayroll,
      },
      {
        path: "timesheet-monitor",
        Component: ProtectedTimesheetMonitor,
      },
      {
        path: "hr-admin",
        Component: ProtectedHRAdmin,
      },
      {
        path: "manager",
        Component: ProtectedManager,
      },
      {
        path: "employees",
        Component: ProtectedEmployeeManagement,
      },
      {
        path: "adp-settings",
        Component: ProtectedAdpSettings,
      },
      {
        path: "bulletins",
        Component: ProtectedBulletins,
      },
      {
        path: "signup",
        Component: ProtectedSignup,
      },
      {
        path: "location/:locationSlug",
        element: <LocationDashboard />,
      },
      {
        path: "help",
        Component: HelpPage,
      },
      {
        path: "*",
        Component: NotFound,
      },
    ],
  },
]);
