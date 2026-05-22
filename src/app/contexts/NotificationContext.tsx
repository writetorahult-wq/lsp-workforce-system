import { createContext, useContext, useState, ReactNode, useCallback, useEffect } from "react";
import { supabase } from "../../lib/supabase";

export interface Notification {
  id: number;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "error" | "pto_request";
  timestamp: Date;
  read: boolean;
  actionUrl?: string;
  employeeName?: string;
  employeeDepartment?: string;
  ptoRequestId?: number;
  targetRoles?: string[]; // Which roles should see this notification
  targetEmployeeId?: number; // Which specific employee should see this
}

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  addNotification: (notification: Omit<Notification, "id" | "timestamp" | "read">) => void;
  markAsRead: (id: number) => void;
  markAllAsRead: () => void;
  clearNotification: (id: number) => void;
  clearAllNotifications: () => void;
  getUnreadNotifications: () => Notification[];
  getNotificationsForUser: (userRole: string, employeeId: number, department?: string) => Notification[];
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    let isMounted = true;

    const fetchNotifications = async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select(
          "id, title, message, type, timestamp, read, action_url, employee_name, employee_department, pto_request_id, target_roles, target_employee_id"
        )
        .order("timestamp", { ascending: false });

      if (error) {
        console.warn("[Supabase] Could not fetch notifications:", error.message);
        return;
      }

      if (isMounted && data) {
        setNotifications(
          data.map((n: any) => ({
            id: n.id,
            title: n.title,
            message: n.message,
            type: n.type,
            timestamp: new Date(n.timestamp),
            read: !!n.read,
            actionUrl: n.action_url ?? undefined,
            employeeName: n.employee_name ?? undefined,
            employeeDepartment: n.employee_department ?? undefined,
            ptoRequestId: n.pto_request_id ?? undefined,
            targetRoles: n.target_roles ?? undefined,
            targetEmployeeId: n.target_employee_id ?? undefined,
          }))
        );
      }
    };

    fetchNotifications();

    const channel = supabase
      .channel("public:notifications")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        async () => {
          await fetchNotifications();
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      try {
        void supabase.removeChannel(channel);
      } catch {}
    };
  }, []);

  const unreadCount = notifications.filter(n => !n.read).length;

  const addNotification = useCallback(async (notification: Omit<Notification, "id" | "timestamp" | "read">) => {
    try {
      const payload: any = {
        title: notification.title,
        message: notification.message,
        type: notification.type,
        timestamp: new Date().toISOString(),
        read: false,
        action_url: notification.actionUrl ?? null,
        employee_name: notification.employeeName ?? null,
        employee_department: notification.employeeDepartment ?? null,
        pto_request_id: notification.ptoRequestId ?? null,
        target_roles: notification.targetRoles ?? null,
        target_employee_id: notification.targetEmployeeId ?? null,
      };

      const { data, error } = await supabase.from("notifications").insert(payload).select().maybeSingle();
      if (error) {
        console.warn("[Supabase] Could not insert notification:", error.message);
        // fallback to local notifications
        const newNotification: Notification = {
          ...notification,
          id: Date.now(),
          timestamp: new Date(),
          read: false,
        };
        setNotifications((prev) => [newNotification, ...prev]);
        return;
      }

      if (data) {
        const created: Notification = {
          id: data.id,
          title: data.title,
          message: data.message,
          type: data.type,
          timestamp: new Date(data.timestamp),
          read: !!data.read,
          actionUrl: data.action_url ?? undefined,
          employeeName: data.employee_name ?? undefined,
          employeeDepartment: data.employee_department ?? undefined,
          ptoRequestId: data.pto_request_id ?? undefined,
          targetRoles: data.target_roles ?? undefined,
          targetEmployeeId: data.target_employee_id ?? undefined,
        };
        setNotifications((prev) => [created, ...prev]);

        // After persisting, attempt to trigger server-side delivery webhook
        (async () => {
          try {
            // If notification targets a single employee, try to fetch contact info
            let targetEmail: string | undefined = undefined;
            let targetPhone: string | undefined = undefined;
            if (created.targetEmployeeId) {
              try {
                const { data: emp } = await supabase.from('employees').select('email, phone_number').eq('id', created.targetEmployeeId).maybeSingle();
                if (emp) {
                  targetEmail = emp.email ?? undefined;
                  targetPhone = emp.phone_number ?? undefined;
                }
              } catch (e) {}
            }

            const body = {
              title: created.title,
              message: created.message,
              type: created.type,
              targetEmployeeEmail: targetEmail,
              targetEmployeePhone: targetPhone,
              channels: [ ...(targetEmail ? ['email'] : []), ...(targetPhone ? ['sms'] : []) ]
            };

            const verifierUrl = import.meta.env.VITE_COMPANY_NETWORK_VERIFIER_URL || 'http://localhost:4000/api/notify';
            await fetch(verifierUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            }).catch(() => {});
          } catch (e) {
            // ignore delivery errors — UI should not fail because of delivery
          }
        })();
      }

      // Play notification sound (client-side)
      try {
        const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIGGS57OahURALTqTj8LVgGgU2jdXyy3krBSF1xu/glEILElyx6OyrVhQJQ5zd8sFuIQUpfs7y3Ik3CBhluuvmnlARC0uj4/C1YBoFN4/X8s15KwUic8Xv4JJCC');
        audio.volume = 0.3;
        audio.play().catch(() => {});
      } catch (e) {}
    } catch (err) {
      console.error("[Notification] addNotification error:", err);
    }
  }, []);

  const markAsRead = useCallback(async (id: number) => {
    try {
      await supabase.from("notifications").update({ read: true }).eq("id", id);
    } catch (err) {
      console.warn("[Supabase] Could not mark notification read:", err);
    }

    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      await supabase.from("notifications").update({ read: true }).neq("read", true);
    } catch (err) {
      console.warn("[Supabase] Could not mark all notifications read:", err);
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const clearNotification = useCallback(async (id: number) => {
    try {
      await supabase.from("notifications").delete().eq("id", id);
    } catch (err) {
      console.warn("[Supabase] Could not delete notification:", err);
    }
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const clearAllNotifications = useCallback(async () => {
    try {
      await supabase.from("notifications").delete().neq("id", 0);
    } catch (err) {
      console.warn("[Supabase] Could not clear notifications:", err);
    }
    setNotifications([]);
  }, []);

  const getUnreadNotifications = useCallback(() => {
    return notifications.filter((n) => !n.read);
  }, [notifications]);

  const getNotificationsForUser = useCallback(
    (userRole: string, employeeId: number, department?: string) => {
      return notifications.filter((notification) => {
        if (notification.targetEmployeeId !== undefined) {
          return notification.targetEmployeeId === employeeId;
        }

        if (notification.targetRoles && notification.targetRoles.length > 0) {
          if (!notification.targetRoles.includes(userRole)) return false;
          if (userRole === "team_leader" && notification.employeeDepartment) return notification.employeeDepartment === department;
          return true;
        }

        return true;
      });
    },
    [notifications]
  );

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        addNotification,
        markAsRead,
        markAllAsRead,
        clearNotification,
        clearAllNotifications,
        getUnreadNotifications,
        getNotificationsForUser,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error("useNotifications must be used within a NotificationProvider");
  }
  return context;
}
