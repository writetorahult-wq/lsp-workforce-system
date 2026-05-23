import { createContext, useContext, useState, ReactNode, useEffect, useCallback } from "react";
import { supabase } from "../../lib/supabase";

export interface PreferredScheduleRequest {
  id: number;
  employeeId: number;
  employeeEmail: string;
  employeeName: string;
  employeeDepartment: string;
  recurringDaysOff: string[];
  unavailableDays: string[];
  preferredShift: "any" | "day" | "night";
  notes: string;
  startDate: string;
  endDate?: string;
  status: "pending" | "approved" | "rejected";
  submittedDate: string;
  approvedBy?: string;
  approvedDate?: string;
  rejectionReason?: string;
}

export interface PreferenceOverride {
  id: number;
  employeeId: number;
  preferenceId: number;
  scheduleDate: string;
  overrideReason: string;
  createdAt: string;
}

interface PreferredScheduleContextType {
  preferredScheduleRequests: PreferredScheduleRequest[];
  preferenceOverrides: PreferenceOverride[];
  addPreferredScheduleRequest: (request: Omit<PreferredScheduleRequest, "id" | "submittedDate" | "status" | "approvedBy" | "approvedDate" | "rejectionReason">) => void;
  approvePreferredScheduleRequest: (id: number, approvedBy: string) => void;
  rejectPreferredScheduleRequest: (id: number, rejectionReason: string, rejectedBy: string) => void;
  recordPreferenceOverride: (override: Omit<PreferenceOverride, "id" | "createdAt">) => void;
  getEmployeePreferences: (employeeId: number) => PreferredScheduleRequest[];
  getActivePreferences: () => PreferredScheduleRequest[];
}

const PreferredScheduleContext = createContext<PreferredScheduleContextType | undefined>(undefined);

export function PreferredScheduleProvider({ children }: { children: ReactNode }) {
  const [preferredScheduleRequests, setPreferredScheduleRequests] = useState<PreferredScheduleRequest[]>([]);
  const [preferenceOverrides, setPreferenceOverrides] = useState<PreferenceOverride[]>([]);

  useEffect(() => {
    let isMounted = true;

    const fetchPreferences = async () => {
      const { data, error } = await supabase
        .from("recurring_preferences")
        .select(
          "id, employee_id, employee_email, employee_name, employee_department, recurring_days_off, unavailable_days, preferred_shift, notes, start_date, end_date, status, submitted_date, approved_by, approved_date, rejection_reason"
        );

      if (error) {
        console.warn("[Supabase] Could not fetch recurring preferences:", error.message);
        return;
      }

      if (isMounted && data) {
        const normalized = data.map((row: any) => ({
          id: row.id,
          employeeId: row.employee_id,
          employeeEmail: row.employee_email,
          employeeName: row.employee_name,
          employeeDepartment: row.employee_department,
          recurringDaysOff: row.recurring_days_off ?? [],
          unavailableDays: row.unavailable_days ?? [],
          preferredShift: row.preferred_shift ?? "any",
          notes: row.notes ?? "",
          startDate: row.start_date,
          endDate: row.end_date ?? undefined,
          status: row.status,
          submittedDate: row.submitted_date,
          approvedBy: row.approved_by ?? undefined,
          approvedDate: row.approved_date ?? undefined,
          rejectionReason: row.rejection_reason ?? undefined,
        } as PreferredScheduleRequest));

        setPreferredScheduleRequests(normalized);
      }
    };

    const fetchOverrides = async () => {
      const { data, error } = await supabase
        .from("preference_overrides")
        .select("id, employee_id, preference_id, schedule_date, override_reason, created_at");

      if (error) {
        console.warn("[Supabase] Could not fetch preference overrides:", error.message);
        return;
      }

      if (isMounted && data) {
        const normalized = data.map((row: any) => ({
          id: row.id,
          employeeId: row.employee_id,
          preferenceId: row.preference_id,
          scheduleDate: row.schedule_date,
          overrideReason: row.override_reason,
          createdAt: row.created_at,
        } as PreferenceOverride));

        setPreferenceOverrides(normalized);
      }
    };

    fetchPreferences();
    fetchOverrides();

    const preferenceChannel = supabase
      .channel("public:recurring_preferences")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "recurring_preferences" },
        async () => {
          await fetchPreferences();
        }
      )
      .subscribe();

    const overrideChannel = supabase
      .channel("public:preference_overrides")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "preference_overrides" },
        async () => {
          await fetchOverrides();
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      try {
        void supabase.removeChannel(preferenceChannel);
        void supabase.removeChannel(overrideChannel);
      } catch {
        // ignore
      }
    };
  }, []);

  const addPreferredScheduleRequest = useCallback(
    async (request: Omit<PreferredScheduleRequest, "id" | "submittedDate" | "status" | "approvedBy" | "approvedDate" | "rejectionReason">) => {
      try {
        const payload: any = {
          employee_id: request.employeeId,
          employee_email: request.employeeEmail,
          employee_name: request.employeeName,
          employee_department: request.employeeDepartment,
          recurring_days_off: request.recurringDaysOff,
          unavailable_days: request.unavailableDays,
          preferred_shift: request.preferredShift,
          notes: request.notes,
          start_date: request.startDate,
          end_date: request.endDate ?? null,
          status: "pending",
          submitted_date: new Date().toISOString().split("T")[0],
        };

        const { data, error } = await supabase
          .from("recurring_preferences")
          .insert(payload)
          .select()
          .maybeSingle();

        if (error) {
          console.warn("[Supabase] Could not add recurring preference request:", error.message);
          return;
        }

        if (data) {
          setPreferredScheduleRequests((prev) => [
            ...prev,
            {
              id: data.id,
              employeeId: data.employee_id,
              employeeEmail: data.employee_email,
              employeeName: data.employee_name,
              employeeDepartment: data.employee_department,
              recurringDaysOff: data.recurring_days_off ?? [],
              unavailableDays: data.unavailable_days ?? [],
              preferredShift: data.preferred_shift ?? "any",
              notes: data.notes ?? "",
              startDate: data.start_date,
              endDate: data.end_date ?? undefined,
              status: data.status,
              submittedDate: data.submitted_date,
            },
          ]);
        }
      } catch (err) {
        console.error("[PreferredSchedule] addPreferredScheduleRequest error:", err);
      }
    },
    []
  );

  const approvePreferredScheduleRequest = useCallback(async (id: number, approvedBy: string) => {
    try {
      const payload = {
        status: "approved",
        approved_by: approvedBy,
        approved_date: new Date().toISOString().split("T")[0],
      };
      const { error } = await supabase.from("recurring_preferences").update(payload).eq("id", id);
      if (error) {
        console.warn("[Supabase] Could not approve recurring preference request:", error.message);
      }

      setPreferredScheduleRequests((prev) =>
        prev.map((req) =>
          req.id === id
            ? {
                ...req,
                status: "approved",
                approvedBy,
                approvedDate: payload.approved_date,
              }
            : req
        )
      );
    } catch (err) {
      console.error("[PreferredSchedule] approvePreferredScheduleRequest error:", err);
    }
  }, []);

  const rejectPreferredScheduleRequest = useCallback(async (id: number, rejectionReason: string, rejectedBy: string) => {
    try {
      const payload = {
        status: "rejected",
        rejection_reason: rejectionReason,
        approved_by: rejectedBy,
        approved_date: new Date().toISOString().split("T")[0],
      };
      const { error } = await supabase.from("recurring_preferences").update(payload).eq("id", id);
      if (error) {
        console.warn("[Supabase] Could not reject recurring preference request:", error.message);
      }

      setPreferredScheduleRequests((prev) =>
        prev.map((req) =>
          req.id === id
            ? {
                ...req,
                status: "rejected",
                rejectionReason,
                approvedBy: rejectedBy,
                approvedDate: payload.approved_date,
              }
            : req
        )
      );
    } catch (err) {
      console.error("[PreferredSchedule] rejectPreferredScheduleRequest error:", err);
    }
  }, []);

  const recordPreferenceOverride = useCallback(async (override: Omit<PreferenceOverride, "id" | "createdAt">) => {
    try {
      const payload = {
        employee_id: override.employeeId,
        preference_id: override.preferenceId,
        schedule_date: override.scheduleDate,
        override_reason: override.overrideReason,
      };
      const { data, error } = await supabase
        .from("preference_overrides")
        .insert(payload)
        .select()
        .maybeSingle();

      if (error) {
        console.warn("[Supabase] Could not record preference override:", error.message);
        return;
      }

      if (data) {
        setPreferenceOverrides((prev) => [
          ...prev,
          {
            id: data.id,
            employeeId: data.employee_id,
            preferenceId: data.preference_id,
            scheduleDate: data.schedule_date,
            overrideReason: data.override_reason,
            createdAt: data.created_at,
          },
        ]);
      }
    } catch (err) {
      console.error("[PreferredSchedule] recordPreferenceOverride error:", err);
    }
  }, []);

  const getEmployeePreferences = useCallback(
    (employeeId: number) => {
      return preferredScheduleRequests.filter((req) => req.employeeId === employeeId);
    },
    [preferredScheduleRequests]
  );

  const getActivePreferences = useCallback(
    () => preferredScheduleRequests.filter((req) => req.status === "approved"),
    [preferredScheduleRequests]
  );

  return (
    <PreferredScheduleContext.Provider
      value={{
        preferredScheduleRequests,
        preferenceOverrides,
        addPreferredScheduleRequest,
        approvePreferredScheduleRequest,
        rejectPreferredScheduleRequest,
        recordPreferenceOverride,
        getEmployeePreferences,
        getActivePreferences,
      }}
    >
      {children}
    </PreferredScheduleContext.Provider>
  );
}

export function usePreferredSchedule() {
  const context = useContext(PreferredScheduleContext);
  if (!context) {
    throw new Error("usePreferredSchedule must be used within a PreferredScheduleProvider");
  }
  return context;
}
