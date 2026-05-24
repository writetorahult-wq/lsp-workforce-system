import { RouterProvider } from "react-router-dom";
import { router } from "./routes";

import { AuthProvider } from "./contexts/AuthContext";
import { PTOProvider } from "./contexts/PTOContext";
import { PreferredScheduleProvider } from "./contexts/PreferredScheduleContext";
import { NotificationProvider } from "./contexts/NotificationContext";
import { EmployeeProvider } from "./contexts/EmployeeContext";
import { TimesheetProvider } from "./contexts/TimesheetContext";
import { ToastProvider } from "./contexts/ToastContext";
import { BulletinProvider } from "./contexts/BulletinContext";

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <NotificationProvider>
          <PTOProvider>
            <PreferredScheduleProvider>
              <EmployeeProvider>
                <TimesheetProvider>
                  <BulletinProvider>
                    <RouterProvider router={router} />
                  </BulletinProvider>
                </TimesheetProvider>
              </EmployeeProvider>
            </PreferredScheduleProvider>
          </PTOProvider>
        </NotificationProvider>
      </ToastProvider>
    </AuthProvider>
  );
}