require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fetch = global.fetch || require('node-fetch');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const PORT = process.env.PORT || 4000;
const { getIntegrationSettings, maskIntegrationSettings, upsertIntegrationSettings, syncAdpFromSettings, getSyncStatus, getSyncLogs, handleAdpWebhook } = require("./adpService");
const { startAdpSyncScheduler } = require("./adpSyncService");

function ipMatchesPrefixes(ip, prefixes) {
  if (!ip || !prefixes) return false;
  return prefixes.split(',').some(p => ip.startsWith(p.trim()));
}

app.post('/api/verify-ip', async (req, res) => {
  try {
    const { ip, healthUrl } = req.body || {};
    const prefixes = process.env.COMPANY_IP_PREFIXES || '';
    const health = healthUrl || process.env.COMPANY_HEALTH_URL || null;

    // Prefer provided IP, otherwise infer from request connection
    const remoteIp = ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress || req.ip;

    // Check IP prefixes first
    if (remoteIp && ipMatchesPrefixes(remoteIp, prefixes)) {
      return res.json({ inside: true, reason: 'ip_prefix_match', ip: remoteIp });
    }

    // Optionally check health endpoint
    if (health) {
      try {
        const r = await fetch(health, { method: 'GET', timeout: 3000 });
        if (r.ok) {
          return res.json({ inside: true, reason: 'health_endpoint_ok', ip: remoteIp });
        }
      } catch (err) {
        // ignore
      }
    }

    return res.json({ inside: false, reason: 'no_match', ip: remoteIp });
  } catch (err) {
    console.error('verify-ip error', err);
    return res.status(500).json({ error: 'internal_error' });
  }
});

async function sendEmailViaSendGrid(to, subject, html) {
  const key = process.env.SENDGRID_API_KEY;
  if (!key) {
    console.log('[notify] SendGrid key not configured — skipping email to', to);
    return { ok: true, info: 'no_key' };
  }
  const payload = {
    personalizations: [{ to: [{ email: to }] }],
    from: { email: 'no-reply@lsp.llc', name: 'LSP Workforce' },
    subject,
    content: [{ type: 'text/html', value: html }]
  };
  const r = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return { ok: r.ok, status: r.status };
}

async function sendSmsViaTwilio(to, body) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) {
    console.log('[notify] Twilio not configured — skipping sms to', to);
    return { ok: true, info: 'no_key' };
  }
  const url = `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`;
  const params = new URLSearchParams();
  params.append('To', to);
  params.append('From', from);
  params.append('Body', body);
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Authorization': 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64') },
    body: params
  });
  return { ok: r.ok, status: r.status };
}

app.post('/api/notify', async (req, res) => {
  /*
    Expected body:
    { title, message, type, timestamp, targetEmployeeEmail, channels: ['email','sms'], extra }
  */
  try {
    const { title, message, type, targetEmployeeEmail, channels = [] } = req.body || {};
    const results = [];

    if (channels.includes('email') && targetEmployeeEmail) {
      const r = await sendEmailViaSendGrid(targetEmployeeEmail, title || 'Notification', `<p>${message}</p>`);
      results.push({ channel: 'email', to: targetEmployeeEmail, result: r });
    }
    if (channels.includes('sms') && req.body.targetEmployeePhone) {
      const r = await sendSmsViaTwilio(req.body.targetEmployeePhone, message || title || 'Notification');
      results.push({ channel: 'sms', to: req.body.targetEmployeePhone, result: r });
    }

    console.log('[notify] webhook handled', { title, type, targetEmployeeEmail, channels });
    return res.json({ ok: true, results });
  } catch (err) {
    console.error('notify error', err);
    return res.status(500).json({ error: 'internal_error' });
  }
});

app.get('/api/adp/settings', async (req, res) => {
  try {
    const settings = await getIntegrationSettings();
    return res.json({ ok: true, settings: settings ? await maskIntegrationSettings(settings) : null });
  } catch (error) {
    console.error('[ADP] get settings failed', error);
    return res.status(500).json({ ok: false, error: error.message || 'failed_to_load_settings' });
  }
});

app.post('/api/adp/settings', async (req, res) => {
  try {
    const settings = req.body || {};
    const savedSettings = await upsertIntegrationSettings(settings);
    return res.json({ ok: true, settings: savedSettings ? await maskIntegrationSettings(savedSettings) : null });
  } catch (error) {
    console.error('[ADP] save settings failed', error);
    return res.status(500).json({ ok: false, error: error.message || 'failed_to_save_settings' });
  }
});

app.post('/api/adp/sync', async (req, res) => {
  try {
    const result = await syncAdpFromSettings();
    return res.json({ ok: true, summary: result.summary, countDifference: result.countDifference });
  } catch (error) {
    console.error('[ADP] manual sync failed', error);
    return res.status(500).json({ ok: false, error: error.message || 'sync_failed' });
  }
});

app.get('/api/adp/status', async (req, res) => {
  try {
    const status = await getSyncStatus();
    return res.json({ ok: true, status: status.settings, logs: status.logs });
  } catch (error) {
    console.error('[ADP] status fetch failed', error);
    return res.status(500).json({ ok: false, error: error.message || 'failed_to_fetch_status' });
  }
});

app.get('/api/adp/logs', async (req, res) => {
  try {
    const logs = await getSyncLogs();
    return res.json({ ok: true, logs });
  } catch (error) {
    console.error('[ADP] logs fetch failed', error);
    return res.status(500).json({ ok: false, error: error.message || 'failed_to_fetch_logs' });
  }
});

app.post('/api/adp/webhook', async (req, res) => {
  try {
    const result = await handleAdpWebhook(req.body || {});
    return res.json({ ok: true, result });
  } catch (error) {
    console.error('[ADP] webhook handler failed', error);
    return res.status(500).json({ ok: false, error: error.message || 'webhook_failed' });
  }
});

startAdpSyncScheduler();

app.listen(PORT, () => {
  console.log(`Server listening on ${PORT}`);
});
