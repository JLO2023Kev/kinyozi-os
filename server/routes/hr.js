const express = require('express');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { requireAuth, requireActivePlan } = require('../auth');

const router = express.Router();
router.use(requireAuth);

router.get('/attendance', (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const rows = db.prepare(`SELECT a.*, st.name as staff_name FROM attendance a
    JOIN staff st ON st.id = a.staff_id WHERE a.tenant_id = ? AND a.date = ? ORDER BY a.clock_in`).all(req.tenant.id, date);
  res.json(rows);
});

router.get('/payroll', (req, res) => {
  res.json(db.prepare('SELECT * FROM payroll_runs WHERE tenant_id = ? ORDER BY created_at DESC').all(req.tenant.id));
});

router.get('/payroll/:id', (req, res) => {
  const run = db.prepare('SELECT * FROM payroll_runs WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenant.id);
  if (!run) return res.status(404).json({ error: 'Payroll run not found.' });
  const items = db.prepare('SELECT * FROM payroll_items WHERE payroll_run_id = ?').all(run.id);
  res.json({ run, items });
});

// Generates payslips for every active staff member for a given period: base salary +
// (commission_rate% x revenue from their completed appointments in that window).
router.post('/payroll/run', requireActivePlan, (req, res) => {
  const { periodStart, periodEnd } = req.body;
  if (!periodStart || !periodEnd) return res.status(400).json({ error: 'periodStart and periodEnd are required (YYYY-MM-DD).' });

  const runId = uuid();
  db.prepare('INSERT INTO payroll_runs (id, tenant_id, period_start, period_end) VALUES (?,?,?,?)').run(runId, req.tenant.id, periodStart, periodEnd);

  const staffList = db.prepare("SELECT * FROM staff WHERE tenant_id = ? AND status = 'active'").all(req.tenant.id);
  const insItem = db.prepare(`INSERT INTO payroll_items
    (id, payroll_run_id, staff_id, staff_name, base_salary, appointments_completed, revenue_generated, commission_earned, net_pay)
    VALUES (?,?,?,?,?,?,?,?,?)`);

  const results = staffList.map(s => {
    const doneAppts = db.prepare(`SELECT a.*, sv.price FROM appointments a LEFT JOIN services sv ON sv.id = a.service_id
      WHERE a.tenant_id = ? AND a.staff_id = ? AND a.status = 'done' AND a.date BETWEEN ? AND ?`)
      .all(req.tenant.id, s.id, periodStart, periodEnd);
    const revenue = doneAppts.reduce((sum, a) => sum + (a.price || 0), 0);
    const commission = Math.round(revenue * (s.commission_rate / 100));
    const net = Math.round(s.base_salary + commission);
    insItem.run(uuid(), runId, s.id, s.name, s.base_salary, doneAppts.length, revenue, commission, net);
    return { staffId: s.id, staffName: s.name, baseSalary: s.base_salary, appointmentsCompleted: doneAppts.length, revenueGenerated: revenue, commissionEarned: commission, netPay: net };
  });

  res.status(201).json({ run: db.prepare('SELECT * FROM payroll_runs WHERE id = ?').get(runId), items: results });
});

module.exports = router;
