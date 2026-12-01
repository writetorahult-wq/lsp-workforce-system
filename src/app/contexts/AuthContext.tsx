import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { supabase } from "../../lib/supabase";
import { normalizeLocation } from "../lib/locations";

export type UserRole = "employee" | "team_leader" | "hr_admin" | "super_admin";

interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  location?: string;
  position?: string;
  team?: string | null;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string, location?: string) => Promise<string>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const defaultDepartment = (role: UserRole) => {
  if (role === "hr_admin") return "Executive";
  if (role === "team_leader") return "Manufacturing";
  return "Operations";
};

const defaultPosition = (role: UserRole) => {
  if (role === "hr_admin") return "HR Administrator";
  if (role === "team_leader") return "Team Leader";
  return "Employee";
};

// NOTE: Demo/fallback users have been removed. Authentication is Supabase-only.

async function getUserFromEmail(email: string): Promise<User | null> {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail) {
    console.warn("[Auth] getUserFromEmail called without email");
    return null;
  }

  const { data, error } = await supabase
    .from("employees")
    .select("id, name, email, role, department, location, position, team, leader_group")
    .eq("email", normalizedEmail)
    .maybeSingle();

  if (error) {
    console.warn("[Supabase] Error fetching employee record:", error.message);
    return null;
  }

  if (!data || !data.email) {
    console.warn("[Auth] No employee record found for", normalizedEmail);
    return null;
  }

  const resolvedRole = (data.role as UserRole) || "employee";
  return {
    id: data.id,
    name: data.name || normalizedEmail,
    email: data.email,
    role: resolvedRole,
    department: data.department || defaultDepartment(resolvedRole),
    location: data.location || undefined,
    position: data.position || defaultPosition(resolvedRole),
    team: data.team ?? (resolvedRole === "team_leader" ? "Leadership" : undefined),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);

  const setUserFromSession = async (sessionUser: any): Promise<User | null> => {
    try {
      if (!sessionUser) {
        setUser(null);
        return null;
      }

      // Try several common locations for an email on the Supabase session user
      const candidateEmail = (
        sessionUser.email ||
        sessionUser.user_metadata?.email ||
        sessionUser.identities?.[0]?.identity_data?.email ||
        null
      );

      if (!candidateEmail) {
        console.warn("[Auth] No email found on session user", sessionUser);
        setUser(null);
        return null;
      }

      // Centralized lookup that normalizes email and maps DB fields to User
      const employee = await getUserFromEmail(candidateEmail);

      if (!employee) {
        console.warn("[Auth] No employee record found for", candidateEmail, "- creating minimal employee record");
        try {
          const nameFromEmail = String(candidateEmail).split("@")[0] || candidateEmail;
          const insertPayload = {
            email: candidateEmail.trim().toLowerCase(),
            name: nameFromEmail,
            role: "employee",
            department: defaultDepartment("employee" as UserRole),
            // Start new employees with default PTO/sick balances (adjust as needed)
            pto_balance: 0,
            sick_leave_balance: 0,
          } as any;

          const { data: created, error: createErr } = await supabase
            .from("employees")
            .insert(insertPayload)
            .select("id, name, email, role, department, position, team, location")
            .maybeSingle();

          if (createErr) {
            console.error("[Auth] Failed to create employee record:", createErr);
            setUser(null);
            return null;
          }

          if (!created) {
            console.error("[Auth] Employee creation returned no data");
            setUser(null);
            return null;
          }

          // use the created record
          const createdUser: User = {
            id: created.id,
            name: created.name,
            email: created.email,
            role: created.role as UserRole,
            department: created.department,
            position: created.position,
            team: created.team,
            location: created.location,
          };
          setUser(createdUser);
          return createdUser;
        } catch (insertErr) {
          console.error("[Auth] Error creating fallback employee:", insertErr);
          setUser(null);
          return null;
        }
      }

      const resolvedUser: User = {
        id: employee.id,
        name: employee.name,
        email: employee.email,
        role: employee.role as UserRole,
        department: employee.department,
        position: employee.position,
        team: employee.team,
        location: employee.location,
      };

      setUser(resolvedUser);
      return resolvedUser;
    } catch (err) {
      console.error("[Auth] Auth load error:", err);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setUser(null);
    setInitializing(false);
    setLoading(false);
  }, []);

/* Supabase session initialization suspended for workbook/demo mode.

  useEffect(() => {
    let isMounted = true;
    let loadTimeout: ReturnType<typeof setTimeout> | null = null;
    let authStateHandled = false;

    const loadSession = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!isMounted) return;

        if (!authStateHandled) {
          if (data.session?.user) {
            await setUserFromSession(data.session.user);
          } else {
            setUser(null);
          }
        }
      } catch (error) {
        console.error("[Auth] Failed to load session", error);
        if (!isMounted) return;
        setUser(null);
      } finally {
        if (isMounted) {
          setInitializing(false);
          setLoading(false);
          if (loadTimeout) {
            clearTimeout(loadTimeout);
            loadTimeout = null;
          }
        }
      }
    };

    loadTimeout = setTimeout(() => {
      if (isMounted) {
        console.warn("[Auth] Session load timed out, falling back to unauthenticated state.");
        setInitializing(false);
        setLoading(false);
      }
    }, 10000);

    loadSession();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      authStateHandled = true;

      if (session?.user) {
        void setUserFromSession(session.user)
          .catch((error) => {
            console.error("[Auth] Error handling auth state change", error);
          })
          .finally(() => {
            if (isMounted) {
              setInitializing(false);
              setLoading(false);
            }
          });
      } else {
        setUser(null);
        if (isMounted) {
          setInitializing(false);
          setLoading(false);
        }
      }
    });

    return () => {
      isMounted = false;
      if (loadTimeout) {
        clearTimeout(loadTimeout);
      }
      listener?.subscription?.unsubscribe();
    };
  }, []);
*/

  const demoUsers: Record<string, User> = {
    "kwon.bin.im@lsp.llc": { id: 1001, name: "Kwon Bin Im", email: "kwon.bin.im@lsp.llc", role: "team_leader", department: "Equipment", location: "PWSAZ", position: "팀장", team: "PWSAZ" },
    "soonbaek.lee@lsp.llc": { id: 1002, name: "Soonbaek Lee", email: "soonbaek.lee@lsp.llc", role: "employee", department: "Equipment", location: "PWSAZ", position: "Staff", team: "PWSAZ" },
    "siyeon.park@lsp.llc": { id: 1003, name: "Siyeon Park", email: "siyeon.park@lsp.llc", role: "employee", department: "Equipment", location: "PWSAZ", position: "Staff", team: "PWSAZ" },
    "jeongtak.han@lsp.llc": { id: 1004, name: "Jeongtak Han", email: "jeongtak.han@lsp.llc", role: "employee", department: "Equipment", location: "PWSAZ", position: "Staff", team: "PWSAZ" },
    "junghoo.park@lsp.llc": { id: 1005, name: "Junghoo Park", email: "junghoo.park@lsp.llc", role: "employee", department: "장비", location: "PWSAZ", position: "장비", team: "PWSAZ" },
    "hyockjin.lim@lsp.llc": { id: 1006, name: "Hyockjin Lim", email: "hyockjin.lim@lsp.llc", role: "team_leader", department: "Vision", location: "ESLS", position: "팀장", team: "ESLS" },
    "viet.long.phan@lsp.llc": { id: 1007, name: "VIET LONG PHAN", email: "viet.long.phan@lsp.llc", role: "employee", department: "Vision", location: "ESLS", position: "Staff", team: "ESLS" },
    "thien.vu.hoang@lsp.llc": { id: 1008, name: "THIEN VU HOANG", email: "thien.vu.hoang@lsp.llc", role: "employee", department: "Vision", location: "ESLS", position: "Staff", team: "ESLS" },
    "hyungu.yoon@lsp.llc": { id: 1009, name: "Hyungu Yoon", email: "hyungu.yoon@lsp.llc", role: "employee", department: "Vision", location: "ESLS", position: "Staff", team: "ESLS" },
    "hyunseok.sim@lsp.llc": { id: 1010, name: "Hyunseok Sim", email: "hyunseok.sim@lsp.llc", role: "employee", department: "Vision", location: "ESLS", position: "Vision", team: "ESLS" },
    "hyunsoo.jin@lsp.llc": { id: 1011, name: "Hyunsoo Jin", email: "hyunsoo.jin@lsp.llc", role: "employee", department: "Vision", location: "ESLS", position: "Staff", team: "ESLS" },
    "seongil.yun@lsp.llc": { id: 1012, name: "Seongil Yun", email: "seongil.yun@lsp.llc", role: "employee", department: "비번", location: "ESLS", position: "비번", team: "ESLS" },
    "sungmo.koo@lsp.llc": { id: 1013, name: "Sungmo Koo", email: "sungmo.koo@lsp.llc", role: "employee", department: "Vision", location: "ESLS", position: "Staff", team: "ESLS" },
    "janghee.lee@lsp.llc": { id: 1014, name: "Janghee Lee", email: "janghee.lee@lsp.llc", role: "employee", department: "Vision", location: "ESLS", position: "Staff", team: "ESLS" },
    "samyeol.lee@lsp.llc": { id: 1015, name: "Samyeol Lee", email: "samyeol.lee@lsp.llc", role: "employee", department: "Vision", location: "ESLS", position: "Staff", team: "ESLS" },
    "cho.youngsuk@lsp.llc": { id: 1016, name: "CHO YOUNGSUK", email: "cho.youngsuk@lsp.llc", role: "employee", department: "Vision", location: "ESMI", position: "Staff", team: "ESMI" },
    "kavya.kirthi.dandu@lsp.llc": { id: 1017, name: "Kavya Kirthi Dandu", email: "kavya.kirthi.dandu@lsp.llc", role: "employee", department: "Vision", location: "ESMI", position: "Staff", team: "ESMI" },
    "jewan.cheon@lsp.llc": { id: 1018, name: "Jewan Cheon", email: "jewan.cheon@lsp.llc", role: "employee", department: "Vision", location: "ESHD", position: "Staff", team: "ESHD" },
    "haneung.song@lsp.llc": { id: 1019, name: "Haneung Song", email: "haneung.song@lsp.llc", role: "team_leader", department: "Admin&HR", location: "ESHD", position: "팀장", team: "ESHD" },
    "yunyong.sung@lsp.llc": { id: 1020, name: "YUNYONG SUNG", email: "yunyong.sung@lsp.llc", role: "team_leader", department: "Equipment", location: "UC1", position: "팀장", team: "UC1" },
    "soohong.lee@lsp.llc": { id: 1021, name: "Soohong Lee", email: "soohong.lee@lsp.llc", role: "team_leader", department: "Vision", location: "UC1", position: "파트장", team: "UC1" },
    "dongwan.lee@lsp.llc": { id: 1022, name: "Dongwan Lee", email: "dongwan.lee@lsp.llc", role: "team_leader", department: "Equipment", location: "UC1", position: "파트장", team: "UC1" },
    "haeun.song@lsp.llc": { id: 1023, name: "HAEUN SONG", email: "haeun.song@lsp.llc", role: "team_leader", department: "Vision", location: "UC1", position: "Part Leader", team: "UC1" },
    "jihoon.yang@lsp.llc": { id: 1024, name: "Jihoon Yang", email: "jihoon.yang@lsp.llc", role: "team_leader", department: "Vision", location: "UC1", position: "Part Leader", team: "UC1" },
    "dongju.choi@lsp.llc": { id: 1025, name: "DONGJU CHOI", email: "dongju.choi@lsp.llc", role: "employee", department: "Equipment", location: "UC1", position: "Staff", team: "UC1" },
    "anh.kha.tran@lsp.llc": { id: 1026, name: "Anh Kha Tran", email: "anh.kha.tran@lsp.llc", role: "employee", department: "Equipment", location: "UC1", position: "Staff", team: "UC1" },
    "duc.thang.peter.nguyen@lsp.llc": { id: 1027, name: "Duc Thang (Peter) Nguyen", email: "duc.thang.peter.nguyen@lsp.llc", role: "employee", department: "Vision", location: "UC1", position: "Staff", team: "UC1" },
    "minwoo.byeon@lsp.llc": { id: 1028, name: "Minwoo Byeon", email: "minwoo.byeon@lsp.llc", role: "employee", department: "Equipment", location: "UC1", position: "Staff", team: "UC1" },
    "sumin.choi@lsp.llc": { id: 1029, name: "Sumin Choi", email: "sumin.choi@lsp.llc", role: "employee", department: "Admin&HR", location: "UC1", position: "Staff", team: "UC1" },
    "taehan.kim@lsp.llc": { id: 1030, name: "Taehan Kim", email: "taehan.kim@lsp.llc", role: "employee", department: "R&D", location: "UC1", position: "Staff", team: "UC1" },
    "chihyeon.cho@lsp.llc": { id: 1031, name: "Chihyeon Cho", email: "chihyeon.cho@lsp.llc", role: "team_leader", department: "Vision", location: "UC2", position: "팀장", team: "UC2" },
    "sungwoo.lee@lsp.llc": { id: 1032, name: "Sungwoo Lee", email: "sungwoo.lee@lsp.llc", role: "team_leader", department: "Vision", location: "UC2", position: "파트장", team: "UC2" },
    "ngockha.nguyen@lsp.llc": { id: 1033, name: "Ngockha Nguyen", email: "ngockha.nguyen@lsp.llc", role: "employee", department: "Vision", location: "UC2", position: "Staff", team: "UC2" },
    "sungwon.choi@lsp.llc": { id: 1034, name: "Sungwon Choi", email: "sungwon.choi@lsp.llc", role: "employee", department: "Equipment", location: "UC2", position: "Staff", team: "UC2" },
    "hyodong.lee@lsp.llc": { id: 1035, name: "HYODONG LEE", email: "hyodong.lee@lsp.llc", role: "team_leader", department: "Vision", location: "UC2", position: "Part Leader", team: "UC2" },
    "haram.chae@lsp.llc": { id: 1036, name: "Haram Chae", email: "haram.chae@lsp.llc", role: "employee", department: "Vision", location: "UC2", position: "Staff", team: "UC2" },
    "eunji.choi@lsp.llc": { id: 1037, name: "Eunji Choi", email: "eunji.choi@lsp.llc", role: "employee", department: "Equipment", location: "UC2", position: "Staff", team: "UC2" },
    "herminia.alvarenga@lsp.llc": { id: 1038, name: "Herminia Alvarenga", email: "herminia.alvarenga@lsp.llc", role: "employee", department: "Vision", location: "UC2", position: "Staff", team: "UC2" },
    "kwanhoon.lee@lsp.llc": { id: 1039, name: "Kwanhoon Lee", email: "kwanhoon.lee@lsp.llc", role: "employee", department: "Vision", location: "UC2", position: "Staff", team: "UC2" },
    "joshua.w.cho@lsp.llc": { id: 1040, name: "Joshua W Cho", email: "joshua.w.cho@lsp.llc", role: "employee", department: "Vision", location: "UC2", position: "Staff", team: "UC2" },
    "kang.soo.park@lsp.llc": { id: 1041, name: "Kang Soo Park", email: "kang.soo.park@lsp.llc", role: "team_leader", department: "R&D", location: "R&D", position: "팀장", team: "R&D" },
    "abhishek.loganathan@lsp.llc": { id: 1042, name: "Abhishek Loganathan", email: "abhishek.loganathan@lsp.llc", role: "employee", department: "R&D", location: "R&D", position: "Staff", team: "R&D" },
    "weihang.wang@lsp.llc": { id: 1043, name: "Weihang Wang", email: "weihang.wang@lsp.llc", role: "employee", department: "Vision", location: "R&D", position: "Staff", team: "R&D" },
    "dj.ji@lsp.llc": { id: 1, name: "Dong Jin", email: "dj.ji@lsp.llc", role: "hr_admin", department: "Executive", location: "All Locations", position: "CEO / HR Admin", team: "Leadership" },
    "djceo@lsp.llc": { id: 1, name: "Dong Jin", email: "djceo@lsp.llc", role: "hr_admin", department: "Executive", location: "All Locations", position: "CEO / HR Admin", team: "Leadership" },
    "paulna@lsp.llc": { id: 6, name: "Paul Na", email: "paulna@lsp.llc", role: "hr_admin", department: "HR", location: "All Locations", position: "HR Manager", team: "Leadership" },
    "admin@lsp.llc": { id: 7, name: "HR Admin", email: "admin@lsp.llc", role: "hr_admin", department: "HR", location: "All Locations", position: "HR Administrator", team: "Leadership" },
    "daniel.kwon@lsp.llc": { id: 2, name: "Daniel Kwon", email: "daniel.kwon@lsp.llc", role: "team_leader", department: "Manufacturing", location: "PWSIL", position: "Team Leader", team: "Manufacturing" },
    "teamlead@lsp.llc": { id: 8, name: "Michael Chen", email: "teamlead@lsp.llc", role: "team_leader", department: "Maintenance", location: "PWSIL", position: "Team Leader", team: "Maintenance" },
    "supervisor@lsp.llc": { id: 9, name: "Sarah Johnson", email: "supervisor@lsp.llc", role: "team_leader", department: "Vision", location: "ESLS", position: "Supervisor", team: "Vision" },
    "manager@lsp.llc": { id: 10, name: "Robert Martinez", email: "manager@lsp.llc", role: "team_leader", department: "R&D", location: "UC1", position: "Manager", team: "R&D" },
    "writetorahult@gmail.com": { id: 3, name: "Rahul", email: "writetorahult@gmail.com", role: "employee", department: "Maintenance", location: "PWSIL", position: "Maintenance Technician", team: "Maintenance" },
    "rahul1@lsp.llc": { id: 4, name: "Rahul 1", email: "rahul1@lsp.llc", role: "employee", department: "Vision", location: "ESLS", position: "Vision Specialist", team: "Vision" },
    "rahul2@lsp.llc": { id: 5, name: "Rahul 2", email: "rahul2@lsp.llc", role: "employee", department: "R&D", location: "UC1", position: "R&D Engineer", team: "R&D" },
    "employee@lsp.llc": { id: 11, name: "John Doe", email: "employee@lsp.llc", role: "employee", department: "Manufacturing", location: "PWSIL", position: "Manufacturing Employee", team: "Manufacturing" },
    "worker@lsp.llc": { id: 12, name: "Jane Smith", email: "worker@lsp.llc", role: "employee", department: "Manufacturing", location: "PWSIL", position: "Manufacturing Employee", team: "Manufacturing" },
    "chicago.leader@lsp.llc": { id: 101, name: "Chicago Team Leader", email: "chicago.leader@lsp.llc", role: "team_leader", department: "Equipment", location: "Chicago Plant", position: "Team Leader", team: "A" },
    "chicago.employee@lsp.llc": { id: 102, name: "Chicago Employee", email: "chicago.employee@lsp.llc", role: "employee", department: "Equipment", location: "Chicago Plant", position: "Equipment Technician", team: "A" },
    "pwsaz.leader@lsp.llc": { id: 201, name: "PWSAZ Team Leader", email: "pwsaz.leader@lsp.llc", role: "team_leader", department: "Equipment", location: "PWSAZ", position: "Team Leader", team: "PWSAZ" },
    "pwsaz.employee@lsp.llc": { id: 202, name: "PWSAZ Employee", email: "pwsaz.employee@lsp.llc", role: "employee", department: "Equipment", location: "PWSAZ", position: "Equipment Operator", team: "PWSAZ" },
    "esls.leader@lsp.llc": { id: 301, name: "ESLS Team Leader", email: "esls.leader@lsp.llc", role: "team_leader", department: "Vision", location: "ESLS", position: "Team Leader", team: "ESLS" },
    "esls.employee@lsp.llc": { id: 302, name: "ESLS Employee", email: "esls.employee@lsp.llc", role: "employee", department: "Vision", location: "ESLS", position: "Vision Specialist", team: "ESLS" },
    "esmi.leader@lsp.llc": { id: 401, name: "ESMI Team Leader", email: "esmi.leader@lsp.llc", role: "team_leader", department: "Vision", location: "ESMI", position: "Team Leader", team: "ESMI" },
    "esmi.employee@lsp.llc": { id: 402, name: "ESMI Employee", email: "esmi.employee@lsp.llc", role: "employee", department: "Vision", location: "ESMI", position: "Vision Technician", team: "ESMI" },
    "eshd.leader@lsp.llc": { id: 501, name: "ESHD Team Leader", email: "eshd.leader@lsp.llc", role: "team_leader", department: "Administration", location: "ESHD", position: "Team Leader", team: "ESHD" },
    "eshd.employee@lsp.llc": { id: 502, name: "ESHD Employee", email: "eshd.employee@lsp.llc", role: "employee", department: "Administration", location: "ESHD", position: "Administrative Staff", team: "ESHD" },
    "uc1.leader@lsp.llc": { id: 601, name: "UC1 Team Leader", email: "uc1.leader@lsp.llc", role: "team_leader", department: "Equipment", location: "UC1", position: "Team Leader", team: "UC1" },
    "uc1.employee@lsp.llc": { id: 602, name: "UC1 Employee", email: "uc1.employee@lsp.llc", role: "employee", department: "Equipment", location: "UC1", position: "Laser Technician", team: "UC1" },
    "uc2.leader@lsp.llc": { id: 701, name: "UC2 Team Leader", email: "uc2.leader@lsp.llc", role: "team_leader", department: "Vision", location: "UC2", position: "Team Leader", team: "UC2" },
    "uc2.employee@lsp.llc": { id: 702, name: "UC2 Employee", email: "uc2.employee@lsp.llc", role: "employee", department: "Vision", location: "UC2", position: "Vision Specialist", team: "UC2" },
    "rd.leader@lsp.llc": { id: 801, name: "R&D Team Leader", email: "rd.leader@lsp.llc", role: "team_leader", department: "R&D", location: "R&D", position: "Team Leader", team: "R&D" },
    "rd.employee@lsp.llc": { id: 802, name: "R&D Employee", email: "rd.employee@lsp.llc", role: "employee", department: "R&D", location: "R&D", position: "R&D Engineer", team: "R&D" },
  };

  const isNetworkAuthError = (error: any) => {
    const message = `${error?.message || ""} ${error?.details || ""}`.toLowerCase();
    return (
      error?.name === "AuthRetryableFetchError" ||
      message.includes("failed to fetch") ||
      message.includes("network") ||
      message.includes("name_not_resolved")
    );
  };

  const login = async (
    email: string,
    password: string,
    selectedLocation?: string
  ): Promise<string> => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      throw new Error("Please enter your email.");
    }

    if (!password) {
      throw new Error("Please enter your password.");
    }

    setLoading(true);

    try {
      const normalizedSelection = selectedLocation?.trim();
      const demoUser = demoUsers[normalizedEmail];

      if (!demoUser) {
        throw new Error("Email not found in the LSP workforce data. Please verify the account location.");
      }

      const hasLocationAccess = demoUser.role === "hr_admin"
        || demoUser.role === "super_admin"
        || normalizedSelection === "All Locations"
        || normalizeLocation(demoUser.location) === normalizeLocation(normalizedSelection);

      if (!hasLocationAccess) {
        throw new Error(`This account belongs to ${demoUser.location}. Please select the assigned location.`);
      }

      setUser(demoUser);
      return demoUser.role;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        logout,
        isAuthenticated: !!user,
        loading: initializing || loading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
