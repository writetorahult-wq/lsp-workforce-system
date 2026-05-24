const { supabase } = require("./supabaseClient");
const fetch = global.fetch || require("node-fetch");

const ADP_SETTINGS_TABLE = "adp_integrations";
const ADP_LOGS_TABLE = "adp_sync_logs";
const ADP_MAPPING_TABLE = "adp_employee_mapping";

const maskSecret = (value) => (value ? "••••••••" : "");

function normalizeAdpRecord(record = {}) {
  const fullName = record.full_name || record.name || [record.first_name, record.last_name].filter(Boolean).join(" ") || record.email;
  const status = (record.employment_status || record.status || "active").toString().toLowerCase();

  return {
    adp_employee_id: String(record.employee_id || record.adp_employee_id || record.id || record.employee_number || "").trim(),
    full_name: fullName,
    email: (record.email || record.work_email || record.personal_email || "").toString().toLowerCase().trim(),
    department: record.department || record.department_name || record.team || "Operations",
    position: record.position || record.title || record.role || "Employee",
    manager: record.manager || record.team_leader || record.supervisor || null,
    status: status === "inactive" || status === "terminated" || status === "offboarded" ? "inactive" : "active",
    hire_date: record.hire_date || record.start_date || null,
    shift_info: record.shift || record.shift_information || null,
    location: record.location || record.office_location || record.work_location || null,
    payroll_status: record.payroll_status || record.payroll_state || "unknown",
    pto_balance: typeof record.pto_balance === "number" ? record.pto_balance : null,
    work_hours: typeof record.work_hours === "number" ? record.work_hours : null,
    overtime_hours: typeof record.overtime_hours === "number" ? record.overtime_hours : null,
    attendance_summary: record.attendance_summary ? JSON.stringify(record.attendance_summary) : null,
    source_data: record,
  };
}

async function getIntegrationSettings() {
  const { data, error } = await supabase.from(ADP_SETTINGS_TABLE).select("*").order("id", { ascending: false }).limit(1);
  if (error) {
    throw error;
  }
  return data?.[0] || null;
}

async function maskIntegrationSettings(settings) {
  if (!settings) return null;
  return {
    ...settings,
    client_secret: maskSecret(settings.client_secret),
  };
}

async function upsertIntegrationSettings(settingsPayload) {
  const { data: existing, error: fetchError } = await supabase.from(ADP_SETTINGS_TABLE).select("*").order("id", { ascending: false }).limit(1);
  if (fetchError) {
    throw fetchError;
  }

  const payload = {
    client_id: settingsPayload.clientId || null,
    client_secret: settingsPayload.clientSecret || null,
    api_base_url: settingsPayload.apiBaseUrl || null,
    webhook_url: settingsPayload.webhookUrl || null,
    sync_frequency_minutes: Number(settingsPayload.syncFrequency) || 15,
    updated_at: new Date().toISOString(),
  };

  if (existing?.length) {
    const setting = existing[0];
    const { error: updateError } = await supabase
      .from(ADP_SETTINGS_TABLE)
      .update(payload)
      .eq("id", setting.id);
    if (updateError) {
      throw updateError;
    }
    return await getIntegrationSettings();
  }

  const { data: inserted, error: insertError } = await supabase.from(ADP_SETTINGS_TABLE).insert(payload).select().maybeSingle();
  if (insertError) {
    throw insertError;
  }
  return inserted;
}

async function fetchAdpEmployees(settings) {
  if (!settings?.api_base_url) {
    throw new Error("ADP API base URL is not configured.");
  }

  const apiUrl = settings.api_base_url.replace(/\/$/, "") + "/employees";
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  if (settings.client_id && settings.client_secret) {
    headers.Authorization = `Basic ${Buffer.from(`${settings.client_id}:${settings.client_secret}`).toString("base64")}`;
  }

  const response = await fetch(apiUrl, { method: "GET", headers });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`ADP fetch failed (${response.status}): ${body}`);
  }

  const json = await response.json();
  return Array.isArray(json) ? json : json.data || [];
}

async function logSyncSummary(summary) {
  const payload = {
    run_at: new Date().toISOString(),
    status: summary.status,
    completed_at: new Date().toISOString(),
    synced_employee_count: summary.syncedCount,
    created_employee_count: summary.createdCount,
    updated_employee_count: summary.updatedCount,
    failed_count: summary.failedCount,
    error_message: summary.errorMessage || null,
    details: summary.details ? JSON.stringify(summary.details) : null,
  };

  const { error } = await supabase.from(ADP_LOGS_TABLE).insert(payload);
  if (error) {
    console.error("[ADP] Failed to write sync log", error.message);
  }
}

async function updateIntegrationStatus(updates) {
  const settings = await getIntegrationSettings();
  if (!settings) {
    return null;
  }
  const { error } = await supabase
    .from(ADP_SETTINGS_TABLE)
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", settings.id);
  if (error) {
    console.error("[ADP] Failed to update integration status", error.message);
  }
  return error ? null : updates;
}

async function getSyncStatus() {
  const settings = await getIntegrationSettings();
  const { data: logs, error } = await supabase.from(ADP_LOGS_TABLE).select("*").order("run_at", { ascending: false }).limit(5);
  if (error) {
    throw error;
  }

  return {
    settings: settings
      ? {
          isConnected: !!settings.api_base_url,
          lastSyncAt: settings.last_sync_at,
          lastSyncStatus: settings.last_sync_status,
          payrollSyncStatus: settings.payroll_sync_status,
          employeeCountDifference: settings.employee_count_difference || 0,
          syncFrequency: settings.sync_frequency_minutes || 15,
          errorMessage: settings.error_message || null,
        }
      : null,
    logs: logs?.map((log) => ({
      ...log,
      details: typeof log.details === "string" ? log.details : null,
    })) || [],
  };
}

async function getSyncLogs() {
  const { data, error } = await supabase.from(ADP_LOGS_TABLE).select("*").order("run_at", { ascending: false }).limit(20);
  if (error) {
    throw error;
  }
  return data;
}

async function syncAdpFromSettings() {
  const settings = await getIntegrationSettings();
  if (!settings) {
    throw new Error("ADP integration settings are not configured.");
  }

  const adpEmployees = await fetchAdpEmployees(settings);
  const summary = {
    syncedCount: 0,
    createdCount: 0,
    updatedCount: 0,
    failedCount: 0,
    status: "success",
    errorMessage: null,
    details: {
      added: [],
      updated: [],
      failed: [],
    },
  };

  for (const record of adpEmployees) {
    const normalized = normalizeAdpRecord(record);
    if (!normalized.adp_employee_id || !normalized.email) {
      summary.failedCount += 1;
      summary.status = "warning";
      summary.details.failed.push({ reason: "missing_adp_employee_id_or_email", record });
      continue;
    }

    try {
      const result = await upsertAdpEmployeeRecord(normalized);
      summary.syncedCount += 1;
      if (result.created) summary.createdCount += 1;
      if (result.updated) summary.updatedCount += 1;
      summary.details[result.created ? "added" : "updated"].push({ adpEmployeeId: normalized.adp_employee_id, employeeId: result.employeeId });
    } catch (error) {
      summary.failedCount += 1;
      summary.status = "failed";
      summary.errorMessage = error.message;
      summary.details.failed.push({ adpEmployeeId: normalized.adp_employee_id, message: error.message });
    }
  }

  const localCountRes = await supabase.from("employees").select("id", { count: "exact", head: true });
  const adpCount = adpEmployees.length;
  const localCount = localCountRes.count || 0;
  const countDiff = localCount - adpCount;

  await updateIntegrationStatus({
    is_connected: true,
    last_sync_at: new Date().toISOString(),
    last_sync_status: summary.status,
    payroll_sync_status: "synced",
    employee_count_difference: countDiff,
    error_message: summary.errorMessage,
  });

  await logSyncSummary(summary);
  return {
    summary,
    countDifference: countDiff,
  };
}

async function upsertAdpEmployeeRecord(normalizedAdp) {
  const summary = {
    created: false,
    updated: false,
    employeeId: null,
  };

  const mappingRes = await supabase.from(ADP_MAPPING_TABLE).select("*").eq("adp_employee_id", normalizedAdp.adp_employee_id).maybeSingle();
  if (mappingRes.error) {
    throw mappingRes.error;
  }

  let employee = null;
  if (mappingRes.data) {
    const employeeRes = await supabase.from("employees").select("*").eq("id", mappingRes.data.employee_id).single();
    if (employeeRes.error) {
      throw employeeRes.error;
    }
    employee = employeeRes.data;
  }

  if (!employee) {
    const emailRes = await supabase.from("employees").select("*").eq("email", normalizedAdp.email).limit(1);
    if (emailRes.error) {
      throw emailRes.error;
    }
    employee = emailRes.data?.[0] || null;
  }

  const employeePayload = {
    name: normalizedAdp.full_name,
    email: normalizedAdp.email,
    department: normalizedAdp.department,
    position: normalizedAdp.position,
    team: normalizedAdp.manager || normalizedAdp.department,
    status: normalizedAdp.status,
    hire_date: normalizedAdp.hire_date,
    adp_employee_id: normalizedAdp.adp_employee_id,
    payroll_status: normalizedAdp.payroll_status,
    shift_info: normalizedAdp.shift_info,
    location: normalizedAdp.location,
    pto_balance: normalizedAdp.pto_balance,
    work_hours: normalizedAdp.work_hours,
    overtime_hours: normalizedAdp.overtime_hours,
    attendance_summary: normalizedAdp.attendance_summary,
  };

  if (employee) {
    const currentRole = employee.role;
    if (currentRole === "hr_admin" || currentRole === "team_leader") {
      employeePayload.role = currentRole;
    }

    const { error: updateError } = await supabase.from("employees").update(employeePayload).eq("id", employee.id);
    if (updateError) {
      throw updateError;
    }

    summary.updated = true;
    summary.employeeId = employee.id;
  } else {
    const payload = {
      ...employeePayload,
      role: "employee",
    };
    const { data: created, error: createError } = await supabase.from("employees").insert(payload).select("id").maybeSingle();
    if (createError || !created) {
      throw createError || new Error("Failed to create employee record.");
    }
    summary.created = true;
    summary.employeeId = created.id;
  }

  const mappingPayload = {
    adp_employee_id: normalizedAdp.adp_employee_id,
    employee_id: summary.employeeId,
    source_data: normalizedAdp.source_data,
    payroll_status: normalizedAdp.payroll_status,
    updated_at: new Date().toISOString(),
  };

  if (mappingRes.data) {
    const { error: mappingUpdateError } = await supabase
      .from(ADP_MAPPING_TABLE)
      .update(mappingPayload)
      .eq("id", mappingRes.data.id);
    if (mappingUpdateError) {
      throw mappingUpdateError;
    }
  } else {
    const { error: mappingInsertError } = await supabase.from(ADP_MAPPING_TABLE).insert(mappingPayload);
    if (mappingInsertError) {
      throw mappingInsertError;
    }
  }

  return summary;
}

async function handleAdpWebhook(payload) {
  const event = payload.event || payload.type || "unknown";
  const data = payload.data || payload.payload || payload;
  let result = { handled: false, event };

  try {
    const employeeRecord = data.employee || data;
    if (employeeRecord && (employeeRecord.employee_id || employeeRecord.adp_employee_id || employeeRecord.email)) {
      const normalized = normalizeAdpRecord(employeeRecord);
      const upserted = await upsertAdpEmployeeRecord(normalized);
      result = {
        handled: true,
        event,
        result: upserted,
      };
    } else {
      result = { ...result, reason: "unhandled_payload" };
    }
  } catch (error) {
    result = { ...result, error: error.message || String(error) };
  }

  await logSyncSummary({
    status: result.handled ? "webhook_processed" : "webhook_skipped",
    syncedCount: result.handled ? 1 : 0,
    createdCount: result.result?.created ? 1 : 0,
    updatedCount: result.result?.updated ? 1 : 0,
    failedCount: result.handled ? 0 : 1,
    errorMessage: result.error || null,
    details: { event, payload },
  });

  return result;
}

module.exports = {
  getIntegrationSettings,
  maskIntegrationSettings,
  upsertIntegrationSettings,
  syncAdpFromSettings,
  getSyncStatus,
  getSyncLogs,
  handleAdpWebhook,
};
