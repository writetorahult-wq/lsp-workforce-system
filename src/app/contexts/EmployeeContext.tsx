import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react";
import { supabase } from "../../lib/supabase";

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
  emergencyContact?: {
    name: string;
    phone: string;
    relationship: string;
  };
}

interface EmployeeContextType {
  employees: Employee[];
  addEmployee: (employee: Omit<Employee, "id">) => Promise<void>;
  updateEmployee: (id: number, employee: Partial<Employee>) => Promise<void>;
  deleteEmployee: (id: number) => Promise<void>;
  getEmployeeById: (id: number) => Employee | undefined;
  getEmployeesByDepartment: (department: string) => Employee[];
  searchEmployees: (query: string) => Employee[];
}

const EmployeeContext = createContext<EmployeeContextType | undefined>(undefined);

const initialEmployees: Employee[] = [];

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

  return {
    id: row.id,
    name: row.name || row.email,
    email: row.email,
    role: row.role || "employee",
    department: row.department || "Operations",
    position: row.position || (row.role === "hr_admin" ? "HR Administrator" : row.role === "team_leader" ? "Team Leader" : "Employee"),
    phoneNumber: row.phone_number ?? undefined,
    hireDate: row.hire_date ? row.hire_date.toString().slice(0, 10) : new Date().toISOString().split("T")[0],
    status: row.status === "inactive" ? "inactive" : "active",
    ptoBalance: row.pto_balance ?? 15,
    sickLeaveBalance: row.sick_leave_balance ?? 7,
    address: row.address ?? undefined,
    team: row.team ?? undefined,
    emergencyContact,
  };
};

export function EmployeeProvider({ children }: { children: ReactNode }) {
  const [employees, setEmployees] = useState<Employee[]>(initialEmployees);

  useEffect(() => {
    const fetchEmployees = async () => {
      const { data, error } = await supabase
        .from("employees")
        .select(
          "id, name, email, role, department, position, team, phone_number, hire_date, status, pto_balance, sick_leave_balance, address, emergency_contact"
        );

      if (error) {
        console.warn("[Supabase] Could not fetch employees:", error.message);
        return;
      }

      if (data && data.length > 0) {
        setEmployees(data.map(normalizeEmployee));
      }
    };

    fetchEmployees();

    // Subscribe to realtime changes on the employees table and refetch on any change.
    // This ensures newly created employees (from Auth flow or other clients) appear in the UI.
    const channel = supabase
      .channel("public:employees")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "employees" },
        async (payload) => {
          try {
            // Refetch the employees list whenever a change occurs.
            await fetchEmployees();
          } catch (err) {
            console.warn("[Supabase] Error refetching employees on realtime event:", err);
          }
        }
      )
      .subscribe();

    return () => {
      // Cleanup realtime subscription
      try {
        void supabase.removeChannel(channel);
      } catch (err) {
        // ignore
      }
    };
  }, []);

  const addEmployee = useCallback(async (employee: Omit<Employee, "id">) => {
    const { data, error } = await supabase.from("employees").insert({
      name: employee.name,
      email: employee.email,
      role: employee.role,
      department: employee.department,
      position: employee.position,
      team: employee.team,
      phone_number: employee.phoneNumber,
      hire_date: employee.hireDate,
      status: employee.status,
      pto_balance: employee.ptoBalance,
      sick_leave_balance: employee.sickLeaveBalance,
      address: employee.address,
      emergency_contact: employee.emergencyContact,
    }).select("id, name, email, role, department, position, team, phone_number, hire_date, status, pto_balance, sick_leave_balance, address, emergency_contact").single();

    if (error) {
      console.warn("[Supabase] Could not add employee:", error.message);
      setEmployees((prev) => [
        ...prev,
        {
          ...employee,
          id: Math.max(...prev.map((e) => e.id), 0) + 1,
        },
      ]);
      return;
    }

    if (data) {
      setEmployees((prev) => [...prev, normalizeEmployee(data)]);
    }
  }, []);

  const updateEmployee = useCallback(async (id: number, updatedData: Partial<Employee>) => {
    const payload: any = {
      ...updatedData,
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

    const { error } = await supabase.from("employees").update(payload).eq("id", id);

    if (error) {
      console.warn("[Supabase] Could not update employee:", error.message);
    }

    setEmployees((prev) => prev.map((emp) => (emp.id === id ? { ...emp, ...updatedData } : emp)));
  }, []);

  const deleteEmployee = useCallback(async (id: number) => {
    const { error } = await supabase.from("employees").delete().eq("id", id);

    if (error) {
      console.warn("[Supabase] Could not delete employee:", error.message);
    }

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
        addEmployee,
        updateEmployee,
        deleteEmployee,
        getEmployeeById,
        getEmployeesByDepartment,
        searchEmployees,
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
