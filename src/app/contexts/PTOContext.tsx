import { createContext, useContext, useState, ReactNode, useCallback, useEffect } from "react";
import { supabase } from "../../lib/supabase";

export interface PTORequest {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeDepartment: string;
  startDate: string;
  endDate: string;
  days: number;
  type: "Vacation" | "Personal" | "Sick Leave" | "Family Emergency";
  status: "pending" | "approved" | "rejected";
  submittedDate: string;
  reason: string;
  approvedBy?: string;
  approvedDate?: string;
  rejectionReason?: string;
}

interface PTOContextType {
  ptoRequests: PTORequest[];
  addPTORequest: (request: Omit<PTORequest, "id" | "submittedDate" | "status">) => void;
  approvePTORequest: (id: number, approvedBy: string) => void;
  rejectPTORequest: (id: number, rejectionReason: string, rejectedBy: string) => void;
  cancelPTORequest: (id: number) => void;
  getPendingRequestsCount: (role?: string, department?: string) => number;
  getPendingRequests: (role?: string, department?: string) => PTORequest[];
  getEmployeeRequests: (employeeId: number) => PTORequest[];
}

const PTOContext = createContext<PTOContextType | undefined>(undefined);

export function PTOProvider({ children }: { children: ReactNode }) {
  const [ptoRequests, setPTORequests] = useState<PTORequest[]>([]);

  // Load PTO requests from Supabase
  useEffect(() => {
    let isMounted = true;

    const fetchRequests = async () => {
      const { data, error } = await supabase
        .from("pto_requests")
        .select("id, employee_id, employee_name, employee_department, start_date, end_date, days, type, status, submitted_date, reason, approved_by, approved_date, rejection_reason");

      if (error) {
        console.warn("[Supabase] Could not fetch PTO requests:", error.message);
        return;
      }

      if (isMounted && data) {
        const normalized = data.map((r: any) => ({
          id: r.id,
          employeeId: r.employee_id,
          employeeName: r.employee_name,
          employeeDepartment: r.employee_department,
          startDate: r.start_date,
          endDate: r.end_date,
          days: r.days,
          type: r.type,
          status: r.status,
          submittedDate: r.submitted_date,
          reason: r.reason,
          approvedBy: r.approved_by ?? undefined,
          approvedDate: r.approved_date ?? undefined,
          rejectionReason: r.rejection_reason ?? undefined,
        } as PTORequest));
        setPTORequests(normalized);
      }
    };

    fetchRequests();

    const channel = supabase
      .channel("public:pto_requests")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pto_requests" },
        async () => {
          await fetchRequests();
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
  const addPTORequest = useCallback(async (request: Omit<PTORequest, "id" | "submittedDate" | "status">) => {
    try {
      const payload: any = {
        employee_id: request.employeeId,
        employee_name: request.employeeName,
        employee_department: request.employeeDepartment,
        start_date: request.startDate,
        end_date: request.endDate,
        days: request.days,
        type: request.type,
        reason: request.reason,
        status: "pending",
        submitted_date: new Date().toISOString().split("T")[0],
      };

      const { data, error } = await supabase
        .from("pto_requests")
        .insert(payload)
        .select()
        .maybeSingle();

      if (error) {
        console.warn("[Supabase] Could not add PTO request:", error.message);
        // Fallback local update
        const newRequest: PTORequest = {
          ...request,
          id: Date.now(),
          submittedDate: new Date().toISOString().split("T")[0],
          status: "pending",
        };
        setPTORequests((prev) => [...prev, newRequest]);
        return;
      }

      if (data) {
        setPTORequests((prev) => [
          ...prev,
          {
            id: data.id,
            employeeId: data.employee_id,
            employeeName: data.employee_name,
            employeeDepartment: data.employee_department,
            startDate: data.start_date,
            endDate: data.end_date,
            days: data.days,
            type: data.type,
            status: data.status,
            submittedDate: data.submitted_date,
            reason: data.reason,
          },
        ]);
      }
    } catch (err) {
      console.error("[PTO] addPTORequest error:", err);
    }
  }, []);

  const approvePTORequest = useCallback(async (id: number, approvedBy: string) => {
    try {
      const payload = {
        status: "approved",
        approved_by: approvedBy,
        approved_date: new Date().toISOString().split("T")[0],
      };
      const { error } = await supabase.from("pto_requests").update(payload).eq("id", id);
      if (error) {
        console.warn("[Supabase] Could not approve PTO request:", error.message);
      }

      setPTORequests((prev) =>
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
      console.error("[PTO] approvePTORequest error:", err);
    }
  }, []);

  const rejectPTORequest = useCallback(async (id: number, rejectionReason: string, rejectedBy: string) => {
    try {
      const payload = {
        status: "rejected",
        rejection_reason: rejectionReason,
        approved_by: rejectedBy,
        approved_date: new Date().toISOString().split("T")[0],
      };
      const { error } = await supabase.from("pto_requests").update(payload).eq("id", id);
      if (error) {
        console.warn("[Supabase] Could not reject PTO request:", error.message);
      }

      setPTORequests((prev) =>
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
      console.error("[PTO] rejectPTORequest error:", err);
    }
  }, []);

  const cancelPTORequest = useCallback((id: number) => {
    setPTORequests(prev => prev.filter((req) => req.id !== id));
  }, []);

  const getPendingRequestsCount = useCallback((role?: string, department?: string) => {
    let pending = ptoRequests.filter((req) => req.status === "pending");

    // Team leaders only see their department
    if (role === "team_leader" && department) {
      pending = pending.filter((req) => req.employeeDepartment === department);
    }

    return pending.length;
  }, [ptoRequests]);

  const getPendingRequests = useCallback((role?: string, department?: string) => {
    let pending = ptoRequests.filter((req) => req.status === "pending");

    // Team leaders only see their department
    if (role === "team_leader" && department) {
      pending = pending.filter((req) => req.employeeDepartment === department);
    }

    return pending;
  }, [ptoRequests]);

  const getEmployeeRequests = useCallback((employeeId: number) => {
    return ptoRequests.filter((req) => req.employeeId === employeeId);
  }, [ptoRequests]);

  return (
    <PTOContext.Provider
      value={{
        ptoRequests,
        addPTORequest,
        approvePTORequest,
        rejectPTORequest,
        cancelPTORequest,
        getPendingRequestsCount,
        getPendingRequests,
        getEmployeeRequests,
      }}
    >
      {children}
    </PTOContext.Provider>
  );
}

export function usePTO() {
  const context = useContext(PTOContext);
  if (context === undefined) {
    throw new Error("usePTO must be used within a PTOProvider");
  }
  return context;
}
