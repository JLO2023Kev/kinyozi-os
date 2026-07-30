const { v4: uuid } = require('uuid');
const db = require('./db');

let transporter = null;
if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
  // Real email sending — plug in any SMTP provider (Gmail, SendGrid, Mailgun, Zoho, etc.)
  // by setting SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS in .env. No code changes needed.
  const nodemailer = require('nodemailer');
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

function logMessage(tenantId, channel, to, subject, body, status) {
  db.prepare(`INSERT INTO messages (id, tenant_id, channel, to_address, subject, body, status) VALUES (?,?,?,?,?,?,?)`)
    .run(uuid(), tenantId, channel, to || '', subject || '', body, status);
}

// Sends a real email if SMTP is configured, otherwise logs it to the Messages tab
// so nothing is silently lost during testing/free trial.
async function sendEmail(tenantId, to, subject, body) {
  if (!to) return;
  if (transporter) {
    try {
      await transporter.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text: body });
      logMessage(tenantId, 'email', to, subject, body, 'sent');
      return;
    } catch (e) {
      logMessage(tenantId, 'email', to, subject, body + `\n\n[send failed: ${e.message}]`, 'failed');
      return;
    }
  }
  // No SMTP configured yet — simulate so the flow can still be tested end-to-end.
  logMessage(tenantId, 'email', to, subject, body, 'simulated');
}

// WhatsApp automation needs a provider (Twilio WhatsApp API or Meta Cloud API) and a
// business-verified number. Until WHATSAPP_API_URL/WHATSAPP_API_TOKEN are set, this
// logs the message and prepares a click-to-chat wa.me link staff can use manually.
async function sendWhatsApp(tenantId, toPhone, body) {
  if (!toPhone) return null;
  const digits = toPhone.replace(/[^0-9]/g, '');
  const waLink = `https://wa.me/${digits.startsWith('254') ? digits : '254' + digits.replace(/^0/, '')}?text=${encodeURIComponent(body)}`;

  if (process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_TOKEN) {
    try {
      await fetch(process.env.WHATSAPP_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}` },
        body: JSON.stringify({ to: digits, message: body }),
      });
      logMessage(tenantId, 'whatsapp', toPhone, '', body, 'sent');
      return waLink;
    } catch (e) {
      logMessage(tenantId, 'whatsapp', toPhone, '', body + `\n\n[send failed: ${e.message}]`, 'failed');
      return waLink;
    }
  }
  logMessage(tenantId, 'whatsapp', toPhone, '', body, 'simulated');
  return waLink;
}

module.exports = { sendEmail, sendWhatsApp, logMessage };
