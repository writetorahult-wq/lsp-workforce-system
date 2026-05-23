import { RouterProvider } from "react-router-dom";
import { router } from "./routes";

import { AuthProvider } from "./contexts/AuthContext";
import { PTOProvider } from "./contexts/PTOContext";
import { PreferredScheduleProvider } from "./contexts/PreferredScheduleContext";
import { NotificationProvider } from "./contexts/NotificationContext";
import { EmployeeProvider } from "./contexts/EmployeeContext";
import { TimesheetProvider } from "./contexts/TimesheetContext";
import { ToastProvider } from "./contexts/ToastContext";

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <NotificationProvider>
          <PTOProvider>
            <PreferredScheduleProvider>
              <EmployeeProvider>
                <TimesheetProvider>
                  <RouterProvider router={router} />
                </TimesheetProvider>
              </EmployeeProvider>
            </PreferredScheduleProvider>
          </PTOProvider>
        </NotificationProvider>
      </ToastProvider>
    </AuthProvider>
  );
}