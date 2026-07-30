const express = require('express');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { requireAuth, requireActivePlan } = require('../auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM inventory WHERE tenant_id = ? ORDER BY created_at').all(req.tenant.id));
});

router.post('/', requireActivePlan, (req, res) => {
  const { name, stock, reorder_level, unit } = req.body;
  if (!name) return res.status(400).json({ error: 'Item name is required.' });
  const id = uuid();
  db.prepare('INSERT INTO inventory (id, tenant_id, name, stock, reorder_level, unit) VALUES (?,?,?,?,?,?)')
    .run(id, req.tenant.id, name, Number(stock) || 0, Number(reorder_level) || 1, unit || 'pcs');
  res.status(201).json(db.prepare('SELECT * FROM inventory WHERE id = ?').get(id));
});

router.post('/:id/restock', requireActivePlan, (req, res) => {
  const item = db.prepare('SELECT * FROM inventory WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenant.id);
  if (!item) return res.status(404).json({ error: 'Item not found.' });
  const qty = Number(req.body.qty) || 5;
  db.prepare('UPDATE inventory SET stock = stock + ? WHERE id = ?').run(qty, item.id);
  res.json(db.prepare('SELECT * FROM inventory WHERE id = ?').get(item.id));
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM inventory WHERE id = ? AND tenant_id = ?').run(req.params.id, req.tenant.id);
  res.json({ ok: true });
});

module.exports = router;
