const express = require('express');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { requireAuth, requireActivePlan } = require('../auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM products WHERE tenant_id = ? ORDER BY created_at DESC').all(req.tenant.id));
});

router.post('/', requireActivePlan, (req, res) => {
  const { name, description, category, price, stock, image_url } = req.body;
  if (!name) return res.status(400).json({ error: 'Product name is required.' });
  const id = uuid();
  db.prepare(`INSERT INTO products (id, tenant_id, name, description, category, price, stock, image_url)
              VALUES (?,?,?,?,?,?,?,?)`)
    .run(id, req.tenant.id, name, description || '', category || 'Beauty', Number(price) || 0, Number(stock) || 0, image_url || '');
  res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
});

router.put('/:id', requireActivePlan, (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenant.id);
  if (!p) return res.status(404).json({ error: 'Product not found.' });
  const { name, description, category, price, stock, image_url, active } = req.body;
  db.prepare(`UPDATE products SET name=?, description=?, category=?, price=?, stock=?, image_url=?, active=? WHERE id=?`)
    .run(name ?? p.name, description ?? p.description, category ?? p.category, price ?? p.price, stock ?? p.stock,
         image_url ?? p.image_url, active === undefined ? p.active : (active ? 1 : 0), p.id);
  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(p.id));
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM products WHERE id = ? AND tenant_id = ?').run(req.params.id, req.tenant.id);
  res.json({ ok: true });
});

module.exports = router;
