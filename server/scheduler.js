const cron = require('node-cron');
const { v4: uuid } = require('uuid');
const db = require('./db');
const { sendEmail, sendWhatsApp } = require('./notify');

// Runs every 15 minutes: sends a reminder for appointments happening in the next ~24h
// that haven't been reminded yet, and flags low-stock inventory once a day.
function startScheduler() {
  cron.schedule('*/15 * * * *', async () => {
    try { await sendUpcomingReminders(); } catch (e) { console.error('reminder job failed', e); }
  });

  cron.schedule('0 8 * * *', async () => {
    try { await lowStockDigest(); } catch (e) { console.error('low stock job failed', e); }
  });

  console.log('Scheduler started: reminders every 15 min, low-stock digest daily at 08:00.');
}

async function sendUpcomingReminders() {
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 3600000);
  const rows = db.prepare(`SELECT * FROM appointments WHERE status IN ('pending','confirmed') AND reminder_sent = 0`).all();

  for (const a of rows) {
    const when = new Date(`${a.date}T${a.time}:00`);
    if (when >= now && when <= in24h) {
      const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(a.tenant_id);
      const svc = db.prepare('SELECT * FROM services WHERE id = ?').get(a.service_id);
      const msg = `Reminder: your ${svc ? svc.name : 'appointment'} at ${tenant.name} is on ${a.date} at ${a.time}. Reply if you need to reschedule (at least 6 hours ahead).`;
      if (a.client_email) await sendEmail(tenant.id, a.client_email, `Appointment reminder — ${tenant.name}`, msg);
      if (a.client_phone) await sendWhatsApp(tenant.id, a.client_phone, msg);
      db.prepare('UPDATE appointments SET reminder_sent = 1 WHERE id = ?').run(a.id);
      db.prepare('INSERT INTO notifications (id, tenant_id, type, message, appointment_id) VALUES (?,?,?,?,?)')
        .run(uuid(), tenant.id, 'reminder', msg, a.id);
    }
  }
}

async function lowStockDigest() {
  const tenants = db.prepare('SELECT * FROM tenants').all();
  for (const t of tenants) {
    const low = db.prepare('SELECT * FROM inventory WHERE tenant_id = ? AND stock <= reorder_level').all(t.id);
    if (low.length) {
      const msg = `Low stock alert: ${low.map(i => `${i.name} (${i.stock} ${i.unit} left)`).join(', ')}.`;
      await sendEmail(t.id, t.email, `Low stock alert — ${t.name}`, msg);
    }
  }
}

module.exports = { startScheduler };
