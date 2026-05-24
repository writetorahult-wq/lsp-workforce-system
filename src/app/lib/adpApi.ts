export interface AdpIntegrationSettings {
  clientId: string;
  clientSecret: string;
  apiBaseUrl: string;
  webhookUrl: string;
  syncFrequency: number;
  isConnected?: boolean;
  lastSyncAt?: string | null;
  lastSyncStatus?: string | null;
  payrollSyncStatus?: string | null;
  employeeCountDifference?: number;
  errorMessage?: string | null;
}

export interface AdpSyncStatus {
  isConnected: boolean;
  lastSyncAt?: string | null;
  lastSyncStatus?: string | null;
  payrollSyncStatus?: string | null;
  employeeCountDifference: number;
  syncFrequency: number;
  errorMessage?: string | null;
}

export interface AdpLogEntry {
  id: number;
  run_at: string;
  status: string;
  completed_at: string;
  synced_employee_count: number;
  created_employee_count: number;
  updated_employee_count: number;
  failed_count: number;
  error_message: string | null;
  details: string | null;
}

async function fetchJson<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Request failed ${response.status}: ${errorText}`);
  }

  return response.json();
}

export async function fetchAdpSettings() {
  return fetchJson<{ ok: boolean; settings: AdpIntegrationSettings | null }>("/api/adp/settings");
}

export async function saveAdpSettings(settings: AdpIntegrationSettings) {
  return fetchJson<{ ok: boolean; settings: AdpIntegrationSettings }>("/api/adp/settings", {
    method: "POST",
    body: JSON.stringify(settings),
  });
}

export async function triggerAdpSync() {
  return fetchJson<{ ok: boolean; summary: any }>("/api/adp/sync", {
    method: "POST",
  });
}

export async function fetchAdpStatus() {
  return fetchJson<{ ok: boolean; status: AdpSyncStatus | null }>("/api/adp/status");
}

export async function fetchAdpLogs() {
  return fetchJson<{ ok: boolean; logs: AdpLogEntry[] }>("/api/adp/logs");
}
