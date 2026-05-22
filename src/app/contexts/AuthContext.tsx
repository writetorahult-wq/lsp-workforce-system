import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { supabase } from "../../lib/supabase";

export type UserRole = "employee" | "team_leader" | "hr_admin";

interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  position?: string;
  team?: string | null;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<string>;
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
    .select("id, name, email, role, department, position, team")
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
            .select("id, name, email, role, department, position, team")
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

  const login = async (
    email: string,
    password: string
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
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error) {
        throw error;
      }

      const sessUser = data?.session?.user || data?.user;
      if (sessUser) {
        const resolved = await setUserFromSession(sessUser);
        if (!resolved) {
          // If there's no matching employee record, treat as login failure
          throw new Error("No employee record found for this account.");
        }
        return resolved.role || "employee";
      }

      throw new Error("Authentication failed: no session returned.");
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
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
