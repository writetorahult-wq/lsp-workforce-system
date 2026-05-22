import { createContext, useContext, useState, ReactNode, useCallback, useEffect } from "react";
import { supabase } from "../../lib/supabase";

export interface TimesheetEntry {
  id: number;
  employeeId: number;
  clockIn: string; // ISO
  clockOut?: string; // ISO
  durationMinutes?: number;
  note?: string;
  createdAt?: string;
}

interface TimesheetContextType {
  timesheets: TimesheetEntry[];
  clockIn: (employeeId: number, note?: string) => Promise<void>;
  clockOut: (employeeId: number) => Promise<void>;
  fetchTimesheets: (employeeId?: number) => Promise<void>;
  getOpenEntry: (employeeId: number) => TimesheetEntry | undefined;
}

const TimesheetContext = createContext<TimesheetContextType | undefined>(undefined);

export function TimesheetProvider({ children }: { children: ReactNode }) {
  const [timesheets, setTimesheets] = useState<TimesheetEntry[]>([]);

  useEffect(() => {
    let isMounted = true;

    const fetchTimesheets = async () => {
      const { data, error } = await supabase
        .from("timesheets")
        .select("id, employee_id, clock_in, clock_out, duration_minutes, note, created_at")
        .order("created_at", { ascending: false });

      if (error) {
        console.warn("[Supabase] Could not fetch timesheets:", error.message);
        return;
      }

      if (isMounted && data) {
        setTimesheets(
          data.map((r: any) => ({
            id: r.id,
            employeeId: r.employee_id,
            clockIn: r.clock_in,
            clockOut: r.clock_out ?? undefined,
            durationMinutes: r.duration_minutes ?? undefined,
            note: r.note ?? undefined,
            createdAt: r.created_at ?? undefined,
          }))
        );
      }
    };

    fetchTimesheets();

    const channel = supabase
      .channel("public:timesheets")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "timesheets" },
        async () => {
          await fetchTimesheets();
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

  const fetchTimesheets = useCallback(async (employeeId?: number) => {
    try {
      let query = supabase.from("timesheets").select("id, employee_id, clock_in, clock_out, duration_minutes, note, created_at").order("created_at", { ascending: false });
      if (employeeId) query = query.eq("employee_id", employeeId);
      const { data, error } = await query;
      if (error) {
        console.warn("[Supabase] Could not fetch timesheets:", error.message);
        return;
      }
      if (data) {
        setTimesheets(
          data.map((r: any) => ({
            id: r.id,
            employeeId: r.employee_id,
            clockIn: r.clock_in,
            clockOut: r.clock_out ?? undefined,
            durationMinutes: r.duration_minutes ?? undefined,
            note: r.note ?? undefined,
            createdAt: r.created_at ?? undefined,
          }))
        );
      }
    } catch (err) {
      console.error("[Timesheet] fetchTimesheets error:", err);
    }
  }, []);

  const clockIn = useCallback(async (employeeId: number, note?: string) => {
    try {
      const now = new Date().toISOString();
      const payload = {
        employee_id: employeeId,
        clock_in: now,
        note: note ?? null,
      };
      const { data, error } = await supabase.from("timesheets").insert(payload).select().maybeSingle();
      if (error) {
        console.warn("[Supabase] Could not clock in:", error.message);
        return;
      }
      if (data) {
        setTimesheets((prev) => [
          {
            id: data.id,
            employeeId: data.employee_id,
            clockIn: data.clock_in,
            clockOut: data.clock_out ?? undefined,
            durationMinutes: data.duration_minutes ?? undefined,
            note: data.note ?? undefined,
            createdAt: data.created_at ?? undefined,
          },
          ...prev,
        ]);
      }
    } catch (err) {
      console.error("[Timesheet] clockIn error:", err);
    }
  }, []);

  const clockOut = useCallback(async (employeeId: number) => {
    try {
      // Find latest open entry
      const open = timesheets.find((t) => t.employeeId === employeeId && !t.clockOut);
      if (!open) {
        console.warn("[Timesheet] No open timesheet entry to clock out");
        return;
      }

      const now = new Date().toISOString();
      const clockInDate = new Date(open.clockIn);
      const durationMinutes = Math.max(0, Math.round((new Date(now).getTime() - clockInDate.getTime()) / 60000));

      const payload: any = {
        clock_out: now,
        duration_minutes: durationMinutes,
      };

      const { error } = await supabase.from("timesheets").update(payload).eq("id", open.id);
      if (error) {
        console.warn("[Supabase] Could not clock out:", error.message);
      }

      setTimesheets((prev) => prev.map((t) => (t.id === open.id ? { ...t, clockOut: now, durationMinutes } : t)));
    } catch (err) {
      console.error("[Timesheet] clockOut error:", err);
    }
  }, [timesheets]);

  const getOpenEntry = useCallback((employeeId: number) => {
    return timesheets.find((t) => t.employeeId === employeeId && !t.clockOut);
  }, [timesheets]);

  return (
    <TimesheetContext.Provider
      value={{ timesheets, clockIn, clockOut, fetchTimesheets, getOpenEntry }}
    >
      {children}
    </TimesheetContext.Provider>
  );
}

export function useTimesheets() {
  const context = useContext(TimesheetContext);
  if (context === undefined) {
    throw new Error("useTimesheets must be used within a TimesheetProvider");
  }
  return context;
}
