const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { requireAuth, requireActivePlan, planStatus } = require('../auth');
const { sendEmail } = require('../notify');

const router = express.Router();
router.use(requireAuth);

function safeStaff(s) {
  const { password_hash, ...rest } = s;
  return { ...rest, hasLogin: !!password_hash };
}

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM staff WHERE tenant_id = ? ORDER BY created_at').all(req.tenant.id);
  res.json(rows.map(safeStaff));
});

router.post('/', requireActivePlan, async (req, res) => {
  const { name, role, specialty, email, phone, baseSalary, commissionRate, tempPassword } = req.body;
  if (!name) return res.status(400).json({ error: 'Staff name is required.' });

  const status = planStatus(req.tenant);
  const count = db.prepare('SELECT COUNT(*) c FROM staff WHERE tenant_id = ?').get(req.tenant.id).c;
  if (count >= status.maxStaff) {
    return res.status(402).json({
      error: 'seat_limit',
      message: `Your ${status.label} plan allows up to ${status.maxStaff} staff login${status.maxStaff === 1 ? '' : 's'}. Upgrade to add more.`,
      status,
    });
  }

  const id = uuid();
  const pwd = tempPassword || Math.random().toString(36).slice(-8);
  const passwordHash = email ? bcrypt.hashSync(pwd, 10) : null;

  db.prepare(`INSERT INTO staff (id, tenant_id, name, role, specialty, email, phone, password_hash, base_salary, commission_rate)
              VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(id, req.tenant.id, name, role || 'Stylist', specialty || 'General', email || '', phone || '',
         passwordHash, Number(baseSalary) || 0, Number(commissionRate) || 0);

  if (email) {
    await sendEmail(req.tenant.id, email,
      `You've been added to ${req.tenant.name} on Kinyozi OS`,
      `Hi ${name},\n\nYou now have an employee login for ${req.tenant.name}.\n\nEmployee portal login\nEmail: ${email}\nTemporary password: ${pwd}\n\nPlease log in and change your password from the employee portal.`);
  }

  res.status(201).json({ ...safeStaff(db.prepare('SELECT * FROM staff WHERE id = ?').get(id)), tempPassword: email ? pwd : null });
});

router.put('/:id', requireActivePlan, (req, res) => {
  const s = db.prepare('SELECT * FROM staff WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenant.id);
  if (!s) return res.status(404).json({ error: 'Staff member not found.' });
  const { name, role, specialty, phone, baseSalary, commissionRate, status } = req.body;
  db.prepare(`UPDATE staff SET name=?, role=?, specialty=?, phone=?, base_salary=?, commission_rate=?, status=? WHERE id=?`)
    .run(name ?? s.name, role ?? s.role, specialty ?? s.specialty, phone ?? s.phone,
         baseSalary ?? s.base_salary, commissionRate ?? s.commission_rate, status ?? s.status, s.id);
  res.json(safeStaff(db.prepare('SELECT * FROM staff WHERE id = ?').get(s.id)));
});

router.post('/:id/reset-password', requireActivePlan, async (req, res) => {
  const s = db.prepare('SELECT * FROM staff WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenant.id);
  if (!s) return res.status(404).json({ error: 'Staff member not found.' });
  if (!s.email) return res.status(400).json({ error: 'Add an email address for this staff member first.' });
  const pwd = Math.random().toString(36).slice(-8);
  db.prepare('UPDATE staff SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(pwd, 10), s.id);
  await sendEmail(req.tenant.id, s.email, `Your Kinyozi OS password was reset`, `Hi ${s.name},\n\nYour new temporary password is: ${pwd}\n\nPlease log in and change it.`);
  res.json({ ok: true, tempPassword: pwd });
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM staff WHERE id = ? AND tenant_id = ?').run(req.params.id, req.tenant.id);
  res.json({ ok: true });
});

module.exports = router;
