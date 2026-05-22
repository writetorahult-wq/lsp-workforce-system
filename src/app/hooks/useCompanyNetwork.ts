import { useState, useEffect } from "react";

// Network status type
export interface NetworkStatus {
  isOnCompanyNetwork: boolean;
  networkInfo: string;
  isChecking: boolean;
  ssid?: string;
  ipAddress?: string;
}

// Company network detection (People-ESS network: 192.168.206.0/24)
// Checks IP ranges and company domain
export function useCompanyNetwork() {
  const [isOnCompanyNetwork, setIsOnCompanyNetwork] = useState(false);
  const [networkInfo, setNetworkInfo] = useState<string>("");
  const [isChecking, setIsChecking] = useState(true);
  const [ipAddress, setIpAddress] = useState<string>("");
  const [ssid, setSsid] = useState<string>("");

  useEffect(() => {
    const checkNetwork = async () => {
      setIsChecking(true);
      try {
        const hostname = window.location.hostname;

        // Quick allowlist: localhost and configured company domain(s)
        const allowedDomains = (import.meta.env.VITE_COMPANY_DOMAINS || "").split(",").map((s: string) => s.trim()).filter(Boolean);
        const allowedIpPrefixes = (import.meta.env.VITE_COMPANY_IP_PREFIXES || "").split(",").map((s: string) => s.trim()).filter(Boolean);
        const companyHealthUrl = import.meta.env.VITE_COMPANY_HEALTH_URL || "";
        const companySsid = import.meta.env.VITE_COMPANY_NETWORK_SSID || "People-ESS";

        if (hostname === "localhost" || allowedDomains.some((d: string) => hostname.endsWith(d))) {
          setIsOnCompanyNetwork(true);
          setNetworkInfo("✓ Local / Company Domain");
          setSsid("localhost");
          return;
        }

        // Prefer server-side verifier if configured (more reliable for internal IP detection)
        const verifier = import.meta.env.VITE_COMPANY_NETWORK_VERIFIER_URL || 'http://localhost:4000/api/verify-ip';
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 2000);
          const resp = await fetch(verifier, { 
            method: 'POST', 
            signal: controller.signal, 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({}) 
          });
          clearTimeout(timeout);
          if (resp.ok) {
            const json = await resp.json();
            if (json.ip) {
              setIpAddress(json.ip);
            }
            if (json.inside) {
              setIsOnCompanyNetwork(true);
              setSsid(companySsid);
              setNetworkInfo(`✓ Connected to ${companySsid} (IP: ${json.ip})`);
              console.log("[Network] Connected to company network (People-ESS):", json);
              return;
            }
          }
        } catch (err) {
          console.log("[Network] Verifier unreachable, continuing with fallback checks...", err);
        }

        // Try fetching a company health endpoint if configured
        if (companyHealthUrl) {
          try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 1500);
            const res = await fetch(companyHealthUrl, { method: "GET", signal: controller.signal });
            clearTimeout(timeout);
            if (res.ok) {
              setIsOnCompanyNetwork(true);
              setSsid(companySsid);
              setNetworkInfo(`✓ Company network (health endpoint reachable)`);
              return;
            }
          } catch (err) {
            // ignore and continue to IP check
          }
        }

        // Fall back to public IP check when prefixes configured
        if (allowedIpPrefixes.length > 0) {
          try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 2000);
            const ipRes = await fetch("https://api.ipify.org?format=json", { signal: controller.signal });
            clearTimeout(timeout);
            if (ipRes.ok) {
              const json = await ipRes.json();
              const ip = json.ip as string;
              setIpAddress(ip);
              const matched = allowedIpPrefixes.some((p: string) => ip.startsWith(p));
              if (matched) {
                setIsOnCompanyNetwork(true);
                setSsid(companySsid);
                setNetworkInfo(`✓ Company network (${companySsid} - IP ${ip})`);
                return;
              }
            }
          } catch (err) {
            console.log("[Network] Public IP check failed", err);
          }
        }

        setIsOnCompanyNetwork(false);
        setNetworkInfo("✗ External Network - Clock in/out disabled");
      } catch (error) {
        console.error("[Network] Check failed:", error);
        setIsOnCompanyNetwork(false);
        setNetworkInfo("✗ Network check failed - Clock in/out disabled");
      } finally {
        setIsChecking(false);
      }
    };

    // Initial network check
    checkNetwork();
    
    // Periodic network checks every 30 seconds
    const interval = setInterval(checkNetwork, 30000);
    
    return () => {
      clearInterval(interval);
    };
  }, []);

  return {
    isOnCompanyNetwork,
    networkInfo,
    isChecking,
    ipAddress,
    ssid,
  };
}
