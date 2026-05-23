import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "./AuthContext";

export interface Employee {
  id: number;
  name: string;
  email: string;
  role: "employee" | "team_leader" | "hr_admin";
  department: string;
  position: string;
  phoneNumber?: string;
  hireDate: string;
  status: "active" | "inactive";
  ptoBalance: number;
  sickLeaveBalance: number;
  address?: string;
  team?: string;
  subteam?: string;
  leaderGroup?: string;
  emergencyContact?: {
    name: string;
    phone: string;
    relationship: string;
  };
}

interface EmployeeContextType {
  employees: Employee[];
  allEmployees: Employee[];
  addEmployee: (employee: Omit<Employee, "id">) => Promise<void>;
  updateEmployee: (id: number, employee: Partial<Employee>) => Promise<void>;
  deleteEmployee: (id: number) => Promise<void>;
  getEmployeeById: (id: number) => Employee | undefined;
  getEmployeesByDepartment: (department: string) => Employee[];
  searchEmployees: (query: string) => Employee[];
  reloadEmployees: () => Promise<void>;
  loadError?: string | null;
}

const EmployeeContext = createContext<EmployeeContextType | undefined>(undefined);

const initialEmployees: Employee[] = [];

const deriveLeaderGroup = (department?: string) => {
  if (!department) return undefined;

  const normalized = department.toLowerCase().replace(/_/g, " ").replace(/\s+/g, " ");

  if (normalized.startsWith("maintenance")) {
    return "maintenance_lead";
  }

  switch (normalized) {
    case "vision":
      return "vision_lead";
    case "r&d":
    case "rnd":
      return "rnd_lead";
    case "hr admin":
      return "hr_admin_lead";
    default:
      return `${normalized.replace(/\s+/g, "_")}_lead`;
  }
};

const normalizeEmployee = (row: any): Employee => {
  let emergencyContact = undefined;

  if (typeof row.emergency_contact === "string") {
    try {
      emergencyContact = JSON.parse(row.emergency_contact);
    } catch {
      emergencyContact = undefined;
    }
  } else if (typeof row.emergency_contact === "object" && row.emergency_contact !== null) {
    emergencyContact = row.emergency_contact;
  }

  const normalizeText = (value?: string) =>
    value?.toString().trim().replace(/_/g, " ").replace(/\s+/g, " ") || "";

  const normalizeDepartmentName = (value?: string) => {
    const cleaned = normalizeText(value).toLowerCase();
    if (!cleaned) return "";

    if (cleaned === "maintanence a") return "Maintenance A";
    if (cleaned === "maintanence b") return "Maintenance B";
    if (cleaned === "maintanence") return "Maintenance";
    if (cleaned === "hr admin" || cleaned === "hr_admin") return "HR Admin";
    if (cleaned === "r&d" || cleaned === "rnd") return "R&D";

    return cleaned
      .split(" ")
      .map((word) =>
        word === "a" || word === "b"
          ? word.toUpperCase()
          : word === "r&d"
          ? "R&D"
          : word.charAt(0).toUpperCase() + word.slice(1)
      )
      .join(" ");
  };

  const normalizeTeamValue = (value?: string) => {
    const cleaned = normalizeText(value).toLowerCase();
    if (!cleaned) return undefined;

    if (cleaned === "a" || cleaned === "b") return cleaned.toUpperCase();
    if (cleaned === "team lead") return "Team Lead";
    if (cleaned === "hr admin" || cleaned === "hr_admin") return "HR Admin";
    if (cleaned === "r&d" || cleaned === "rnd") return "R&D";

    return cleaned
      .split(" ")
      .map((word) =>
        word === "r&d"
          ? "R&D"
          : word === "a" || word === "b"
          ? word.toUpperCase()
          : word.charAt(0).toUpperCase() + word.slice(1)
      )
      .join(" ");
  };

  const normalizedDepartment = normalizeDepartmentName(row.department) || "Operations";
  const normalizedTeam = normalizeTeamValue(row.team ?? row.subteam ?? undefined);
  const normalizedLeaderGroup = row.leader_group ?? deriveLeaderGroup(normalizedDepartment);

  return {
    id: row.id,
    name: row.name || row.email,
    email: row.email,
    role: row.role || "employee",
    department: normalizedDepartment,
    position: row.position || (row.role === "hr_admin" ? "HR Administrator" : row.role === "team_leader" ? "Team Leader" : "Employee"),
    phoneNumber: row.phone_number ?? undefined,
    hireDate: row.hire_date ? row.hire_date.toString().slice(0, 10) : new Date().toISOString().split("T")[0],
    status: row.status === "inactive" ? "inactive" : "active",
    ptoBalance: row.pto_balance ?? 15,
    sickLeaveBalance: row.sick_leave_balance ?? 7,
    address: row.address ?? undefined,
    team: normalizedTeam,
    subteam: normalizedTeam,
    leaderGroup: normalizedLeaderGroup,
    emergencyContact,
  };
};

export function EmployeeProvider({ children }: { children: ReactNode }) {
  const [employees, setEmployees] = useState<Employee[]>(initialEmployees);
  const [allEmployees, setAllEmployees] = useState<Employee[]>(initialEmployees);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { user } = useAuth();

  const fetchEmployees = useCallback(async () => {
    setLoadError(null);

    if (!user) {
      console.log("[Employees] No authenticated user yet; clearing employee list.");
      setEmployees([]);
      return;
    }

    try {
      const { data, error } = await supabase.from("employees").select("*");
      console.log("[Employees] Fetched:", data);
      console.log("[Employees] Error:", error);

      if (error) {
        console.warn("[Supabase] Could not fetch employees:", error.message);
        setLoadError(error.message ?? "Failed to fetch employees");
        setEmployees([]);
        return;
      }

      if (!data) {
        console.warn("[Employees] No employee rows returned from supabase.");
        setEmployees([]);
        return;
      }

      const currentRowResult = await supabase
        .from("employees")
        .select("*")
        .eq("email", user.email)
        .maybeSingle();

      const currentEmployeeRow = currentRowResult.data;
      console.log("[Employees] Current logged-in employee row:", currentEmployeeRow, "error:", currentRowResult.error);

      if (currentRowResult.error) {
        console.warn("[Supabase] Could not fetch current employee record:", currentRowResult.error.message);
      }

      let visibleEmployees: any[] = [];
      const normalizedAll = data.map(normalizeEmployee);

      // always set full list
      setAllEmployees(normalizedAll);

      if (user.role === "hr_admin") {
        visibleEmployees = data;
      } else if (user.role === "team_leader") {
        const leaderGroup = currentEmployeeRow?.leader_group;
        console.log("[Employees] Current leader_group:", leaderGroup);
        visibleEmployees = data.filter((e: any) => e.leader_group === leaderGroup);
      } else {
        visibleEmployees = data.filter((e: any) => e.email === user.email);
      }

      console.log("[Employees] Filtered visible employees:", visibleEmployees);
      setEmployees(visibleEmployees.map(normalizeEmployee));
    } catch (err: any) {
      console.error("[Supabase] fetchEmployees error:", err);
      setLoadError(err?.message ?? String(err));
      setEmployees([]);
    }
  }, [user]);

  useEffect(() => {
    void fetchEmployees();

    const channel = supabase
      .channel("employees")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "employees" },
        (payload) => {
          console.log("[Employees] Realtime event received:", payload);
          void fetchEmployees();
        }
      )
      .subscribe();

    return () => {
      try {
        void supabase.removeChannel(channel);
      } catch (err) {
        console.warn("[Employees] Failed to remove realtime channel:", err);
      }
    };
  }, [fetchEmployees]);

  const reloadEmployees = useCallback(async () => {
    await fetchEmployees();
  }, [fetchEmployees]);

  // expose add/update/delete to maintain both lists

  const addEmployee = useCallback(async (employee: Omit<Employee, "id">) => {
    const normalizeText = (value?: string) =>
      value?.toString().trim().replace(/_/g, " ").replace(/\s+/g, " ") || "";

    const normalizeDepartmentName = (value?: string) => {
      const cleaned = normalizeText(value).toLowerCase();
      if (!cleaned) return "";

      if (cleaned === "maintanence a") return "Maintenance A";
      if (cleaned === "maintanence b") return "Maintenance B";
      if (cleaned === "maintanence") return "Maintenance";
      if (cleaned === "hr admin" || cleaned === "hr_admin") return "HR Admin";
      if (cleaned === "r&d" || cleaned === "rnd") return "R&D";

      return cleaned
        .split(" ")
        .map((word) =>
          word === "a" || word === "b"
            ? word.toUpperCase()
            : word === "r&d"
            ? "R&D"
            : word.charAt(0).toUpperCase() + word.slice(1)
        )
        .join(" ");
    };

    const normalizeTeamValue = (value?: string) => {
      const cleaned = normalizeText(value).toLowerCase();
      if (!cleaned) return undefined;

      if (cleaned === "a" || cleaned === "b") return cleaned.toUpperCase();
      if (cleaned === "team lead") return "Team Lead";
      if (cleaned === "hr admin" || cleaned === "hr_admin") return "HR Admin";
      if (cleaned === "r&d" || cleaned === "rnd") return "R&D";

      return cleaned
        .split(" ")
        .map((word) =>
          word === "r&d"
            ? "R&D"
            : word === "a" || word === "b"
            ? word.toUpperCase()
            : word.charAt(0).toUpperCase() + word.slice(1)
        )
        .join(" ");
    };

    const normalizedDepartment = normalizeDepartmentName(employee.department) || employee.department;
    const normalizedTeam = normalizeTeamValue(employee.subteam ?? employee.team);

    const { data, error } = await supabase.from("employees").insert({
      name: employee.name,
      email: employee.email,
      role: employee.role,
      department: normalizedDepartment,
      position: employee.position,
      team: normalizedTeam,
      leader_group: employee.leaderGroup ?? deriveLeaderGroup(normalizedDepartment),
      phone_number: employee.phoneNumber,
      hire_date: employee.hireDate,
      status: employee.status,
      pto_balance: employee.ptoBalance,
      sick_leave_balance: employee.sickLeaveBalance,
      address: employee.address,
      emergency_contact: employee.emergencyContact,
    }).select("id, name, email, role, department, position, team, leader_group, phone_number, hire_date, status, pto_balance, sick_leave_balance, address, emergency_contact").single();

    if (error) {
      console.warn("[Supabase] Could not add employee:", error.message);
      setLoadError(error.message ?? "Failed to add employee");
      return;
    }

    if (data) {
      const normalized = normalizeEmployee(data);
      setAllEmployees((prev) => [...prev, normalized]);
      setEmployees((prev) => [...prev, normalized]);
    }
  }, []);

  const updateEmployee = useCallback(async (id: number, updatedData: Partial<Employee>) => {
    const normalizeText = (value?: string) =>
      value?.toString().trim().replace(/_/g, " ").replace(/\s+/g, " ") || "";

    const normalizeDepartmentName = (value?: string) => {
      const cleaned = normalizeText(value).toLowerCase();
      if (!cleaned) return "";

      if (cleaned === "maintanence a") return "Maintenance A";
      if (cleaned === "maintanence b") return "Maintenance B";
      if (cleaned === "maintanence") return "Maintenance";
      if (cleaned === "hr admin" || cleaned === "hr_admin") return "HR Admin";
      if (cleaned === "r&d" || cleaned === "rnd") return "R&D";

      return cleaned
        .split(" ")
        .map((word) =>
          word === "a" || word === "b"
            ? word.toUpperCase()
            : word === "r&d"
            ? "R&D"
            : word.charAt(0).toUpperCase() + word.slice(1)
        )
        .join(" ");
    };

    const normalizeTeamValue = (value?: string) => {
      const cleaned = normalizeText(value).toLowerCase();
      if (!cleaned) return undefined;

      if (cleaned === "a" || cleaned === "b") return cleaned.toUpperCase();
      if (cleaned === "team lead") return "Team Lead";
      if (cleaned === "hr admin" || cleaned === "hr_admin") return "HR Admin";
      if (cleaned === "r&d" || cleaned === "rnd") return "R&D";

      return cleaned
        .split(" ")
        .map((word) =>
          word === "r&d"
            ? "R&D"
            : word === "a" || word === "b"
            ? word.toUpperCase()
            : word.charAt(0).toUpperCase() + word.slice(1)
        )
        .join(" ");
    };

    const normalizedDepartment = normalizeDepartmentName(updatedData.department ?? undefined);
    const normalizedTeam = normalizeTeamValue(updatedData.subteam ?? updatedData.team);

    const payload: any = {
      ...updatedData,
      department: normalizedDepartment || updatedData.department,
      team: normalizedTeam,
      leader_group: updatedData.leaderGroup ?? deriveLeaderGroup(normalizedDepartment || updatedData.department),
      phone_number: updatedData.phoneNumber,
      hire_date: updatedData.hireDate,
      pto_balance: updatedData.ptoBalance,
      sick_leave_balance: updatedData.sickLeaveBalance,
      emergency_contact: updatedData.emergencyContact,
    };

    delete payload.phoneNumber;
    delete payload.hireDate;
    delete payload.ptoBalance;
    delete payload.sickLeaveBalance;
    delete payload.subteam;
    delete payload.leaderGroup;

    const { error } = await supabase.from("employees").update(payload).eq("id", id);

    if (error) {
      console.warn("[Supabase] Could not update employee:", error.message);
    }

    setAllEmployees((prev) => prev.map((emp) => (emp.id === id ? { ...emp, ...updatedData } : emp)));
    setEmployees((prev) => prev.map((emp) => (emp.id === id ? { ...emp, ...updatedData } : emp)));
  }, []);

  const deleteEmployee = useCallback(async (id: number) => {
    const { error } = await supabase.from("employees").delete().eq("id", id);

    if (error) {
      console.warn("[Supabase] Could not delete employee:", error.message);
    }

    setAllEmployees((prev) => prev.filter((emp) => emp.id !== id));
    setEmployees((prev) => prev.filter((emp) => emp.id !== id));
  }, []);

  const getEmployeeById = useCallback(
    (id: number) => {
      return employees.find((emp) => emp.id === id);
    },
    [employees]
  );

  const getEmployeesByDepartment = useCallback(
    (department: string) => {
      return employees.filter((emp) => emp.department === department);
    },
    [employees]
  );

  const searchEmployees = useCallback(
    (query: string) => {
      const lowerQuery = query.toLowerCase();
      return employees.filter(
        (emp) =>
          emp.name.toLowerCase().includes(lowerQuery) ||
          emp.email.toLowerCase().includes(lowerQuery) ||
          emp.department.toLowerCase().includes(lowerQuery) ||
          emp.position.toLowerCase().includes(lowerQuery)
      );
    },
    [employees]
  );

  return (
    <EmployeeContext.Provider
      value={{
        employees,
        allEmployees,
        addEmployee,
        updateEmployee,
        deleteEmployee,
        getEmployeeById,
        getEmployeesByDepartment,
        searchEmployees,
        reloadEmployees,
        loadError,
      }}
    >
      {children}
    </EmployeeContext.Provider>
  );
}

export function useEmployees() {
  const context = useContext(EmployeeContext);
  if (!context) {
    throw new Error("useEmployees must be used within EmployeeProvider");
  }
  return context;
}
