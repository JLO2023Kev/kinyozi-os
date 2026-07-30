const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { signStaffToken, requireStaffAuth } = require('../staffAuth');

const router = express.Router();

function todayStr() { return new Date().toISOString().slice(0, 10); }
function safeStaff(s) { const { password_hash, ...rest } = s; return rest; }

router.post('/login', (req, res) => {
  const { email, password } = req.body;
  const staff = db.prepare('SELECT * FROM staff WHERE email = ?').get((email || '').toLowerCase());
  if (!staff || !staff.password_hash || !bcrypt.compareSync(password || '', staff.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  if (staff.status !== 'active') return res.status(403).json({ error: 'This account has been deactivated.' });
  const tenant = db.prepare('SELECT id, name, slug FROM tenants WHERE id = ?').get(staff.tenant_id);
  res.json({ token: signStaffToken(staff), staff: safeStaff(staff), shop: tenant });
});

router.post('/change-password', requireStaffAuth, (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  db.prepare('UPDATE staff SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(newPassword, 10), req.staff.id);
  res.json({ ok: true });
});

router.get('/me', requireStaffAuth, (req, res) => {
  const tenant = db.prepare('SELECT id, name, slug FROM tenants WHERE id = ?').get(req.tenant.id);
  res.json({ staff: safeStaff(req.staff), shop: tenant });
});

router.get('/schedule', requireStaffAuth, (req, res) => {
  const date = req.query.date || todayStr();
  const rows = db.prepare(`SELECT a.*, s.name as service_name, s.duration, s.price FROM appointments a
    LEFT JOIN services s ON s.id = a.service_id
    WHERE a.tenant_id = ? AND a.staff_id = ? AND a.date = ? ORDER BY a.time`)
    .all(req.tenant.id, req.staff.id, date);
  res.json(rows);
});

router.post('/appointments/:id/status', requireStaffAuth, (req, res) => {
  const appt = db.prepare('SELECT * FROM appointments WHERE id = ? AND tenant_id = ? AND staff_id = ?').get(req.params.id, req.tenant.id, req.staff.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });
  const { status } = req.body;
  if (!['confirmed', 'done', 'cancelled'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run(status, appt.id);
  res.json(db.prepare('SELECT * FROM appointments WHERE id = ?').get(appt.id));
});

router.get('/attendance/today', requireStaffAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM attendance WHERE tenant_id = ? AND staff_id = ? AND date = ?').get(req.tenant.id, req.staff.id, todayStr());
  res.json(row || null);
});

router.post('/clock-in', requireStaffAuth, (req, res) => {
  const date = todayStr();
  const existing = db.prepare('SELECT * FROM attendance WHERE tenant_id = ? AND staff_id = ? AND date = ?').get(req.tenant.id, req.staff.id, date);
  const time = new Date().toTimeString().slice(0, 5);
  if (existing) {
    if (existing.clock_in) return res.status(400).json({ error: 'Already clocked in today.' });
    db.prepare('UPDATE attendance SET clock_in = ? WHERE id = ?').run(time, existing.id);
  } else {
    db.prepare('INSERT INTO attendance (id, tenant_id, staff_id, date, clock_in) VALUES (?,?,?,?,?)').run(uuid(), req.tenant.id, req.staff.id, date, time);
  }
  res.json(db.prepare('SELECT * FROM attendance WHERE tenant_id = ? AND staff_id = ? AND date = ?').get(req.tenant.id, req.staff.id, date));
});

router.post('/clock-out', requireStaffAuth, (req, res) => {
  const date = todayStr();
  const existing = db.prepare('SELECT * FROM attendance WHERE tenant_id = ? AND staff_id = ? AND date = ?').get(req.tenant.id, req.staff.id, date);
  if (!existing || !existing.clock_in) return res.status(400).json({ error: 'You have not clocked in today.' });
  if (existing.clock_out) return res.status(400).json({ error: 'Already clocked out today.' });
  db.prepare('UPDATE attendance SET clock_out = ? WHERE id = ?').run(new Date().toTimeString().slice(0, 5), existing.id);
  res.json(db.prepare('SELECT * FROM attendance WHERE id = ?').get(existing.id));
});

// Earnings summary this month: base salary (prorated view) + commission from completed appointments/sales
router.get('/earnings', requireStaffAuth, (req, res) => {
  const monthStart = todayStr().slice(0, 8) + '01';
  const doneAppts = db.prepare(`SELECT a.*, s.price FROM appointments a LEFT JOIN services s ON s.id = a.service_id
    WHERE a.tenant_id = ? AND a.staff_id = ? AND a.status = 'done' AND a.date >= ?`).all(req.tenant.id, req.staff.id, monthStart);
  const revenue = doneAppts.reduce((sum, a) => sum + (a.price || 0), 0);
  const commission = revenue * (req.staff.commission_rate / 100);
  res.json({
    periodStart: monthStart,
    baseSalary: req.staff.base_salary,
    commissionRate: req.staff.commission_rate,
    appointmentsCompleted: doneAppts.length,
    revenueGenerated: revenue,
    commissionEarned: Math.round(commission),
    estimatedTotal: Math.round(req.staff.base_salary + commission),
  });
});

module.exports = router;
