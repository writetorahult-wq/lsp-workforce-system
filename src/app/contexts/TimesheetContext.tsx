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
  status: "pending" | "team_approved" | "submitted_to_hr" | "hr_approved" | "rejected";
  reviewedBy?: string;
  reviewedAt?: string;
  submittedAt?: string;
}

interface TimesheetContextType {
  timesheets: TimesheetEntry[];
  clockIn: (employeeId: number, note?: string) => Promise<void>;
  clockOut: (employeeId: number) => Promise<void>;
  fetchTimesheets: (employeeId?: number) => Promise<void>;
  getOpenEntry: (employeeId: number) => TimesheetEntry | undefined;
  updateEntry: (entryId: number, clockIn: string, clockOut: string, reviewerName?: string) => Promise<void>;
  approveEntry: (entryId: number, reviewerName: string) => Promise<void>;
  submitToHr: (entryIds: number[], submitterName: string) => Promise<void>;
}

const TimesheetContext = createContext<TimesheetContextType | undefined>(undefined);

const LOCAL_TIMESHEET_KEY = "lsp_timesheets";

const readLocalTimesheets = (): TimesheetEntry[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_TIMESHEET_KEY) || "[]");
  } catch {
    return [];
  }
};

const writeLocalTimesheets = (entries: TimesheetEntry[]) => {
  localStorage.setItem(LOCAL_TIMESHEET_KEY, JSON.stringify(entries));
};

export function TimesheetProvider({ children }: { children: ReactNode }) {
  const [timesheets, setTimesheets] = useState<TimesheetEntry[]>(() => readLocalTimesheets());

  useEffect(() => {
    let isMounted = true;

    const fetchTimesheets = async () => {
      const { data, error } = await supabase
        .from("timesheets")
        .select("id, employee_id, clock_in, clock_out, duration_minutes, note, created_at, status, reviewed_by, reviewed_at, submitted_at")
        .order("created_at", { ascending: false });

      if (error) {
        console.warn("[Supabase] Could not fetch timesheets:", error.message);
        setTimesheets(readLocalTimesheets());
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
            status: r.status || "pending",
            reviewedBy: r.reviewed_by ?? undefined,
            reviewedAt: r.reviewed_at ?? undefined,
            submittedAt: r.submitted_at ?? undefined,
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
      let query = supabase.from("timesheets").select("id, employee_id, clock_in, clock_out, duration_minutes, note, created_at, status, reviewed_by, reviewed_at, submitted_at").order("created_at", { ascending: false });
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
            status: r.status || "pending",
            reviewedBy: r.reviewed_by ?? undefined,
            reviewedAt: r.reviewed_at ?? undefined,
            submittedAt: r.submitted_at ?? undefined,
          }))
        );
      }
    } catch (err) {
      console.error("[Timesheet] fetchTimesheets error:", err);
    }
  }, []);

  const clockIn = useCallback(async (employeeId: number, note?: string) => {
    const now = new Date().toISOString();
    const payload = {
      employee_id: employeeId,
      clock_in: now,
      note: note ?? null,
      status: "pending",
    };

    try {
      const { data, error } = await supabase.from("timesheets").insert(payload).select().maybeSingle();
      if (error) throw new Error(error.message);
      if (data) {
        const entry: TimesheetEntry = {
          id: data.id,
          employeeId: data.employee_id,
          clockIn: data.clock_in,
          clockOut: data.clock_out ?? undefined,
          durationMinutes: data.duration_minutes ?? undefined,
          note: data.note ?? undefined,
          createdAt: data.created_at ?? undefined,
          status: data.status || "pending",
          reviewedBy: data.reviewed_by ?? undefined,
          reviewedAt: data.reviewed_at ?? undefined,
          submittedAt: data.submitted_at ?? undefined,
        };
        setTimesheets((prev) => {
          const next: TimesheetEntry[] = [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 500);
          writeLocalTimesheets(next);
          return next;
        });
      }
    } catch (err) {
      console.warn("[Timesheet] Supabase unavailable; using local clock-in:", err);
      const entry: TimesheetEntry = {
        id: Date.now(),
        employeeId,
        clockIn: now,
        durationMinutes: undefined,
        note,
        createdAt: now,
        status: "pending",
      };
      setTimesheets((prev) => {
        const next: TimesheetEntry[] = [entry, ...prev.filter((item) => item.employeeId === employeeId && item.clockOut)].slice(0, 500);
        writeLocalTimesheets(next);
        return next;
      });
    }
  }, []);

  const clockOut = useCallback(async (employeeId: number) => {
    const open = timesheets.find((t) => t.employeeId === employeeId && !t.clockOut);
    if (!open) {
      console.warn("[Timesheet] No open timesheet entry to clock out");
      return;
    }

    const now = new Date().toISOString();
    const clockInDate = new Date(open.clockIn);
    const durationMinutes = Math.max(0, Math.round((new Date(now).getTime() - clockInDate.getTime()) / 60000));

    try {
      const payload: any = {
        clock_out: now,
        duration_minutes: durationMinutes,
        status: "pending",
      };

      if (open.id > 1000000000000) {
        throw new Error("Local entry - save locally");
      }

      const { error } = await supabase.from("timesheets").update(payload).eq("id", open.id);
      if (error) throw new Error(error.message);

      setTimesheets((prev): TimesheetEntry[] => {
        const next = prev.map((entry): TimesheetEntry => {
          if (entry.id !== open.id) return entry;
          return { ...entry, clockOut: now, durationMinutes, status: "pending", submittedAt: undefined };
        });
        writeLocalTimesheets(next);
        return next;
      });
    } catch (err) {
      console.warn("[Timesheet] Supabase unavailable; clocking out locally:", err);
      setTimesheets((prev) => {
        const next: TimesheetEntry[] = prev.map((t): TimesheetEntry => {
          if (t.id !== open.id) return t;
          return { ...t, clockOut: now, durationMinutes, status: "pending", submittedAt: undefined };
        });
        writeLocalTimesheets(next);
        return next;
      });
    }
  }, [timesheets]);

  const getOpenEntry = useCallback((employeeId: number) => {
    return timesheets.find((t) => t.employeeId === employeeId && !t.clockOut);
  }, [timesheets]);

  const updateEntry = useCallback(
    async (entryId: number, clockIn: string, clockOut: string, reviewerName?: string) => {
      try {
        const payload: any = {
          clock_in: clockIn,
          clock_out: clockOut,
          duration_minutes: Math.max(0, Math.round((new Date(clockOut).getTime() - new Date(clockIn).getTime()) / 60000)),
          status: "team_approved",
          reviewed_by: reviewerName ?? null,
          reviewed_at: new Date().toISOString(),
        };

        const { error } = await supabase.from("timesheets").update(payload).eq("id", entryId);
        if (error) {
          console.warn("[Supabase] Could not update timesheet entry:", error.message);
          throw new Error(error.message);
        } else {
          setTimesheets((prev) => prev.map((t) => (t.id === entryId ? {
            ...t,
            clockIn,
            clockOut,
            durationMinutes: payload.duration_minutes,
            status: "team_approved",
            reviewedBy: reviewerName,
            reviewedAt: payload.reviewed_at,
          } : t)));
        }
      } catch (err) {
        console.error("[Timesheet] updateEntry error:", err);
      }
    },
    [supabase]
  );

  const approveEntry = useCallback(
    async (entryId: number, reviewerName: string) => {
      try {
        const payload = {
          status: "hr_approved",
          reviewed_by: reviewerName,
          reviewed_at: new Date().toISOString(),
        };

        const { error } = await supabase.from("timesheets").update(payload).eq("id", entryId);
        if (error) {
          console.warn("[Supabase] Could not approve timesheet entry:", error.message);
          throw new Error(error.message);
        } else {
          setTimesheets((prev) => prev.map((t) => (t.id === entryId ? { ...t, status: "hr_approved", reviewedBy: reviewerName, reviewedAt: payload.reviewed_at } : t)));
        }
      } catch (err) {
        console.error("[Timesheet] approveEntry error:", err);
      }
    },
    [supabase]
  );

  const submitToHr = useCallback(
    async (entryIds: number[], submitterName: string) => {
      try {
        const { error } = await supabase
          .from("timesheets")
          .update({ status: "submitted_to_hr", submitted_at: new Date().toISOString() })
          .in("id", entryIds);

        if (error) {
          console.warn("[Supabase] Could not submit timesheet entries to HR:", error.message);
          throw new Error(error.message);
        } else {
          const submittedAt = new Date().toISOString();
          setTimesheets((prev) =>
            prev.map((t) => (entryIds.includes(t.id) ? { ...t, status: "submitted_to_hr", submittedAt } : t))
          );
        }
      } catch (err) {
        console.error("[Timesheet] submitToHr error:", err);
      }
    },
    [supabase]
  );

  return (
    <TimesheetContext.Provider
      value={{ timesheets, clockIn, clockOut, fetchTimesheets, getOpenEntry, updateEntry, approveEntry, submitToHr }}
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
