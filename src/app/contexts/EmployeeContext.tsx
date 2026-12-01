import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "./AuthContext";
import { importedEmployees } from "../data/importedEmployees";

export interface Employee {
  id: number;
  name: string;
  email: string;
  role: "employee" | "team_leader" | "hr_admin" | "super_admin";
  department: string;
  location?: string;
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
  employeeNo?: string;
  koreanName?: string;
  employmentType?: string;
  hourlyRate?: number;
  salary?: number;
  workLocationStartDate?: string;
  previousLocations?: string[];
  locationHistory?: Array<{ location: string; startDate: string; endDate?: string }>;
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

const offlineDemoEmployees: Employee[] = [
  { id: 1, name: "Dong Jin", email: "dj.ji@lsp.llc", role: "super_admin", department: "Executive", location: "All Locations", position: "CEO", hireDate: "2023-03-06", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "Leadership" },
  { id: 101, name: "Chicago Team Leader", email: "chicago.leader@lsp.llc", role: "team_leader", department: "Equipment", location: "Chicago Plant", position: "Team Leader", hireDate: "2024-01-10", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "A" },
  { id: 102, name: "Chicago Employee", email: "chicago.employee@lsp.llc", role: "employee", department: "Equipment", location: "Chicago Plant", position: "Equipment Technician", hireDate: "2024-04-15", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "A" },
  { id: 201, name: "PWSAZ Team Leader", email: "pwsaz.leader@lsp.llc", role: "team_leader", department: "Equipment", location: "PWSAZ", position: "Team Leader", hireDate: "2024-02-10", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "PWSAZ" },
  { id: 202, name: "PWSAZ Employee", email: "pwsaz.employee@lsp.llc", role: "employee", department: "Equipment", location: "PWSAZ", position: "Equipment Operator", hireDate: "2024-06-10", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "PWSAZ" },
  { id: 301, name: "ESLS Team Leader", email: "esls.leader@lsp.llc", role: "team_leader", department: "Vision", location: "ESLS", position: "Team Leader", hireDate: "2023-11-10", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "ESLS" },
  { id: 302, name: "ESLS Employee", email: "esls.employee@lsp.llc", role: "employee", department: "Vision", location: "ESLS", position: "Vision Specialist", hireDate: "2024-05-10", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "ESLS" },
  { id: 401, name: "ESMI Team Leader", email: "esmi.leader@lsp.llc", role: "team_leader", department: "Vision", location: "ESMI", position: "Team Leader", hireDate: "2024-01-15", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "ESMI" },
  { id: 402, name: "ESMI Employee", email: "esmi.employee@lsp.llc", role: "employee", department: "Vision", location: "ESMI", position: "Vision Technician", hireDate: "2024-07-15", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "ESMI" },
  { id: 501, name: "ESHD Team Leader", email: "eshd.leader@lsp.llc", role: "team_leader", department: "Administration", location: "ESHD", position: "Team Leader", hireDate: "2024-02-15", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "ESHD" },
  { id: 502, name: "ESHD Employee", email: "eshd.employee@lsp.llc", role: "employee", department: "Administration", location: "ESHD", position: "Administrative Staff", hireDate: "2024-08-15", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "ESHD" },
  { id: 601, name: "UC1 Team Leader", email: "uc1.leader@lsp.llc", role: "team_leader", department: "Equipment", location: "UC1", position: "Team Leader", hireDate: "2023-10-10", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "UC1" },
  { id: 602, name: "UC1 Employee", email: "uc1.employee@lsp.llc", role: "employee", department: "Equipment", location: "UC1", position: "Laser Technician", hireDate: "2024-09-10", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "UC1" },
  { id: 701, name: "UC2 Team Leader", email: "uc2.leader@lsp.llc", role: "team_leader", department: "Vision", location: "UC2", position: "Team Leader", hireDate: "2023-12-10", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "UC2" },
  { id: 702, name: "UC2 Employee", email: "uc2.employee@lsp.llc", role: "employee", department: "Vision", location: "UC2", position: "Vision Specialist", hireDate: "2024-10-10", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "UC2" },
  { id: 801, name: "R&D Team Leader", email: "rd.leader@lsp.llc", role: "team_leader", department: "R&D", location: "R&D", position: "Team Leader", hireDate: "2023-09-10", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "R&D" },
  { id: 802, name: "R&D Employee", email: "rd.employee@lsp.llc", role: "employee", department: "R&D", location: "R&D", position: "R&D Engineer", hireDate: "2024-11-10", status: "active", ptoBalance: 15, sickLeaveBalance: 7, team: "R&D" },
];

const allOfflineEmployees: Employee[] = (() => {
  const existingByEmail = new Map(offlineDemoEmployees.map((employee) => [employee.email.toLowerCase(), employee]));
  for (const employee of importedEmployees) {
    const email = employee.email.toLowerCase();
    if (!existingByEmail.has(email)) existingByEmail.set(email, employee);
  }
  return Array.from(existingByEmail.values());
})();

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
  const normalizedLocation = normalizeText(row.location ?? row.adp_location ?? row.site ?? undefined) || undefined;
  const normalizedTeam = normalizeTeamValue(row.team ?? row.subteam ?? undefined);
  const normalizedLeaderGroup = row.leader_group ?? deriveLeaderGroup(normalizedDepartment);

  return {
    id: row.id,
    name: row.name || row.email,
    email: row.email,
    role: row.role || "employee",
    department: normalizedDepartment,
    location: normalizedLocation,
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
    employeeNo: row.employee_no ?? undefined,
    koreanName: row.korean_name ?? undefined,
    employmentType: row.employment_type ?? undefined,
    hourlyRate: row.hourly_rate != null ? Number(row.hourly_rate) : undefined,
    salary: row.salary != null ? Number(row.salary) : undefined,
    workLocationStartDate: row.work_location_start_date ?? row.location_start_date ?? row.hire_date?.toString().slice(0, 10) ?? undefined,
    previousLocations: Array.isArray(row.previous_locations) ? row.previous_locations : undefined,
    locationHistory: Array.isArray(row.location_history)
      ? row.location_history.map((history: any) => ({
          location: history.location,
          startDate: history.startDate ?? history.start_date,
          endDate: history.endDate ?? history.end_date,
        }))
      : undefined,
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
      setEmployees([]);
      setAllEmployees([]);
      return;
    }

    setAllEmployees(allOfflineEmployees);

    if (user.role === "hr_admin" || (user.role as string) === "super_admin") {
      setEmployees(allOfflineEmployees);
    } else {
      const location = normalizeWorkbookLocation(user.location);
      setEmployees(allOfflineEmployees.filter((employee) => {
        const employeeLocation = normalizeWorkbookLocation(employee.location);
        return employeeLocation === location;
      }));
    }

    /* Supabase employee fetch suspended for workbook/demo mode.
    try {
      const { data, error } = await supabase.from("employees").select("*");
      console.log("[Employees] Fetched:", data);
      console.log("[Employees] Error:", error);

      if (error) {
        console.warn("[Supabase] Could not fetch employees:", error.message);
        if (user.role === "hr_admin" || (user.role as string) === "super_admin") {
          setAllEmployees(offlineDemoEmployees);
          setEmployees(offlineDemoEmployees);
        } else {
          setAllEmployees(offlineDemoEmployees);
          setEmployees(offlineDemoEmployees.filter((employee) => employee.location === user.location));
        }
        setLoadError(null);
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
        const location = currentEmployeeRow?.location || user.location;
        console.log("[Employees] Current leader_group:", leaderGroup, "location:", location);
        visibleEmployees = data.filter((e: any) => {
          if (location && e.location && e.location === location) return true;
          if (leaderGroup && e.leader_group === leaderGroup) return true;
          return e.department === user.department;
        });
      } else {
        visibleEmployees = data.filter((e: any) => e.email === user.email);
      }

      console.log("[Employees] Filtered visible employees:", visibleEmployees);
      setEmployees(visibleEmployees.map(normalizeEmployee));
    } catch (err: any) {
      console.error("[Supabase] fetchEmployees error:", err);
      if (user.role === "hr_admin" || (user.role as string) === "super_admin") {
        setAllEmployees(offlineDemoEmployees);
        setEmployees(offlineDemoEmployees);
      } else {
        setAllEmployees(offlineDemoEmployees);
        setEmployees(offlineDemoEmployees.filter((employee) => employee.location === user.location));
      }
      setLoadError(null);
    }
    */
  }, [user]);

  useEffect(() => {
    void fetchEmployees();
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
      location: employee.location,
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
      location_history: employee.locationHistory ?? [],
      previous_locations: (employee.locationHistory ?? []).map((history) => history.location).filter(Boolean),
    }).select("id, name, email, role, department, location, position, team, leader_group, phone_number, hire_date, status, pto_balance, sick_leave_balance, address, emergency_contact, employee_no, korean_name, employment_type, hourly_rate, salary, work_location_start_date, location_history, previous_locations").single();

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
      location: updatedData.location,
      team: normalizedTeam,
      leader_group: updatedData.leaderGroup ?? deriveLeaderGroup(normalizedDepartment || updatedData.department),
      phone_number: updatedData.phoneNumber,
      hire_date: updatedData.hireDate,
      pto_balance: updatedData.ptoBalance,
      sick_leave_balance: updatedData.sickLeaveBalance,
      emergency_contact: updatedData.emergencyContact,
      location_history: updatedData.locationHistory ?? [],
      previous_locations: (updatedData.locationHistory ?? []).map((history) => history.location).filter(Boolean),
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

const normalizeWorkbookLocation = (location?: string) => {
  const value = (location || "").trim().toLowerCase();
  if (!value || value.includes("all location") || value === "pwsil") return "CHICAGO";
  if (value.includes("chicago") || value === "chicago plant") return "CHICAGO";
  if (value === "r&d" || value === "r d" || value === "rd" || value === "rnd") return "R&D";
  return value.toUpperCase();
};
