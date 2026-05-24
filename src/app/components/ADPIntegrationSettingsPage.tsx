import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AdpIntegrationSettings, AdpLogEntry, fetchAdpSettings, saveAdpSettings, triggerAdpSync, fetchAdpStatus, fetchAdpLogs } from "../lib/adpApi";

const defaultSettings: AdpIntegrationSettings = {
  clientId: "",
  clientSecret: "",
  apiBaseUrl: "",
  webhookUrl: "",
  syncFrequency: 15,
};

export function ADPIntegrationSettingsPage() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState<AdpIntegrationSettings>(defaultSettings);
  const [status, setStatus] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [logs, setLogs] = useState<AdpLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const settingsResponse = await fetchAdpSettings();
        if (settingsResponse.ok && settingsResponse.settings) {
          setSettings(settingsResponse.settings);
        }
        const statusResponse = await fetchAdpStatus();
        if (statusResponse.ok && statusResponse.status) {
          setStatus(statusResponse.status.lastSyncStatus || "Not synced yet");
        }
        const logsResponse = await fetchAdpLogs();
        if (logsResponse.ok) {
          setLogs(logsResponse.logs);
        }
      } catch (err: any) {
        setError(err.message || "Failed to load ADP integration status.");
      } finally {
        setLoading(false);
      }
    }

    void loadData();
  }, []);

  const handleSave = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await saveAdpSettings(settings);
      if (response.ok) {
        setSettings(response.settings);
        setSyncStatus("Settings saved successfully.");
      }
    } catch (err: any) {
      setError(err.message || "Failed to save integration settings.");
    } finally {
      setLoading(false);
    }
  };

  const handleManualSync = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await triggerAdpSync();
      if (response.ok) {
        setSyncStatus("Manual ADP sync executed.");
      }
    } catch (err: any) {
      setError(err.message || "Manual sync failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">ADP Integration Settings</h1>
          <p className="text-gray-600 mt-1">Configure secure ADP sync, webhook handling, and manual sync operations.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => navigate("/hr-admin")}
            className="rounded-lg border border-gray-300 px-4 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Back to HR Dashboard
          </button>
          <button
            onClick={handleManualSync}
            className="rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700"
            disabled={loading}
          >
            {loading ? "Working..." : "Run Manual Sync"}
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-gray-900">Connection & Sync Settings</h2>
            <div className="mt-6 grid gap-4">
              <label className="space-y-2 text-sm text-gray-700">
                <span>ADP Client ID</span>
                <input
                  type="text"
                  value={settings.clientId}
                  onChange={(e) => setSettings({ ...settings, clientId: e.target.value })}
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="space-y-2 text-sm text-gray-700">
                <span>ADP Client Secret</span>
                <input
                  type="password"
                  value={settings.clientSecret}
                  onChange={(e) => setSettings({ ...settings, clientSecret: e.target.value })}
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="space-y-2 text-sm text-gray-700">
                <span>ADP API Base URL</span>
                <input
                  type="text"
                  value={settings.apiBaseUrl}
                  onChange={(e) => setSettings({ ...settings, apiBaseUrl: e.target.value })}
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="space-y-2 text-sm text-gray-700">
                <span>ADP Webhook URL</span>
                <input
                  type="text"
                  value={settings.webhookUrl}
                  onChange={(e) => setSettings({ ...settings, webhookUrl: e.target.value })}
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="space-y-2 text-sm text-gray-700">
                <span>Sync Frequency (minutes)</span>
                <input
                  type="number"
                  min={5}
                  value={settings.syncFrequency}
                  onChange={(e) => setSettings({ ...settings, syncFrequency: Number(e.target.value) })}
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                onClick={handleSave}
                disabled={loading}
                className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
              >
                Save Settings
              </button>
              <p className="text-sm text-gray-500">
                Secrets are stored securely on the backend and the frontend never exposes the raw client secret.
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {syncStatus && (
            <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
              {syncStatus}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-gray-900">Current Sync Status</h2>
            <div className="mt-5 space-y-4 text-sm text-gray-700">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
                <span>Sync status</span>
                <span className="font-semibold">{status || "Waiting for first sync"}</span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
                <span>Connected</span>
                <span className="font-semibold">{settings.apiBaseUrl ? "Yes" : "No"}</span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
                <span>Last saved</span>
                <span className="font-semibold">{settings.syncFrequency} min</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-semibold text-gray-900">Recent Sync Logs</h2>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">Last {logs.length}</span>
            </div>
            <div className="mt-4 space-y-3">
              {logs.length === 0 && <p className="text-sm text-gray-500">No sync logs available yet.</p>}
              {logs.slice(0, 5).map((log) => (
                <div key={log.id} className="rounded-xl border border-gray-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{new Date(log.run_at).toLocaleString()}</p>
                      <p className="text-xs text-gray-500">{log.status}</p>
                    </div>
                    <div className="text-right text-xs text-gray-500">
                      <div>Synced: {log.synced_employee_count}</div>
                      <div>Failed: {log.failed_count}</div>
                    </div>
                  </div>
                  {log.error_message && <p className="mt-2 text-xs text-red-600">{log.error_message}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
