const { syncAdpFromSettings, getIntegrationSettings } = require("./adpService");

const DEFAULT_INTERVAL_MINUTES = 15;
let syncTimer = null;

function getIntervalMs() {
  const configured = Number(process.env.ADP_SYNC_FREQUENCY_MINUTES || DEFAULT_INTERVAL_MINUTES);
  return Math.max(5, configured) * 60 * 1000;
}

async function runScheduledSync() {
  try {
    const settings = await getIntegrationSettings();
    if (!settings?.api_base_url) {
      console.log("[ADP Scheduler] Skipping sync because ADP settings are not configured.");
      return;
    }

    console.log("[ADP Scheduler] Starting scheduled sync.");
    await syncAdpFromSettings();
    console.log("[ADP Scheduler] Scheduled sync completed.");
  } catch (err) {
    console.error("[ADP Scheduler] Scheduled sync failed:", err.message || err);
  }
}

function startAdpSyncScheduler() {
  const intervalMs = getIntervalMs();
  syncTimer = setInterval(runScheduledSync, intervalMs);
  console.log(`[ADP Scheduler] ADP sync scheduler started (${intervalMs / 60000} min interval).`);
}

module.exports = { startAdpSyncScheduler };
