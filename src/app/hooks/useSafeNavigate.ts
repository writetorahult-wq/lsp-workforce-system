import { useNavigate as useNavigateRouter } from "react-router";
import { useCallback } from "react";

/**
 * Safe wrapper around useNavigate that handles cases where the component
 * might not be inside a Router context
 */
export function useSafeNavigate() {
  let navigate;
  try {
    // Try to use the router navigation
    navigate = useNavigateRouter();
  } catch {
    // If not in a router context, provide a fallback
    navigate = (to: any) => {
      if (typeof to === "number") {
        // Handle back/forward
        window.history.go(to);
      } else if (typeof to === "string") {
        // Handle string routes
        window.location.href = to;
      }
    };
  }

  return useCallback((to: any) => {
    if (navigate) {
      navigate(to);
    }
  }, [navigate]);
}
