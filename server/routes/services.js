const express = require('express');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { requireAuth, requireActivePlan } = require('../auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM services WHERE tenant_id = ? ORDER BY created_at').all(req.tenant.id));
});

router.post('/', requireActivePlan, (req, res) => {
  const { name, category, duration, price } = req.body;
  if (!name) return res.status(400).json({ error: 'Service name is required.' });
  const id = uuid();
  db.prepare('INSERT INTO services (id, tenant_id, name, category, duration, price) VALUES (?,?,?,?,?,?)')
    .run(id, req.tenant.id, name, category || 'General', Number(duration) || 30, Number(price) || 0);
  res.status(201).json(db.prepare('SELECT * FROM services WHERE id = ?').get(id));
});

router.put('/:id', requireActivePlan, (req, res) => {
  const svc = db.prepare('SELECT * FROM services WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenant.id);
  if (!svc) return res.status(404).json({ error: 'Service not found.' });
  const { name, category, duration, price } = req.body;
  db.prepare('UPDATE services SET name=?, category=?, duration=?, price=? WHERE id=?')
    .run(name ?? svc.name, category ?? svc.category, duration ?? svc.duration, price ?? svc.price, svc.id);
  res.json(db.prepare('SELECT * FROM services WHERE id = ?').get(svc.id));
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM services WHERE id = ? AND tenant_id = ?').run(req.params.id, req.tenant.id);
  res.json({ ok: true });
});

module.exports = router;
