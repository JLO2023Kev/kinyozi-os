const express = require('express');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { requireAuth, requireActivePlan } = require('../auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM clients WHERE tenant_id = ? ORDER BY visits DESC').all(req.tenant.id));
});

router.post('/', requireActivePlan, (req, res) => {
  const { name, phone } = req.body;
  if (!name) return res.status(400).json({ error: 'Client name is required.' });
  const id = uuid();
  db.prepare('INSERT INTO clients (id, tenant_id, name, phone, visits, last_visit) VALUES (?,?,?,?,0,NULL)')
    .run(id, req.tenant.id, name, phone || '');
  res.status(201).json(db.prepare('SELECT * FROM clients WHERE id = ?').get(id));
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM clients WHERE id = ? AND tenant_id = ?').run(req.params.id, req.tenant.id);
  res.json({ ok: true });
});

module.exports = router;
