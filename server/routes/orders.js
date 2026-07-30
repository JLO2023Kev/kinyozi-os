const express = require('express');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { requireAuth, requireActivePlan } = require('../auth');
const { sendEmail } = require('../notify');

const router = express.Router();
router.use(requireAuth);
const todayStr = () => new Date().toISOString().slice(0, 10);

// All product orders — shows both online and in-store, so the owner can see the split.
router.get('/', (req, res) => {
  const orders = db.prepare('SELECT * FROM orders WHERE tenant_id = ? ORDER BY created_at DESC').all(req.tenant.id);
  res.json(orders.map(o => ({ ...o, items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id) })));
});

// Ring up a product sale at the till (in person) — decrements stock immediately.
router.post('/in-store', requireActivePlan, (req, res) => {
  const { items, clientName, method } = req.body; // items: [{productId, qty}]
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Add at least one product.' });

  let total = 0;
  const lineItems = [];
  for (const it of items) {
    const p = db.prepare('SELECT * FROM products WHERE id = ? AND tenant_id = ?').get(it.productId, req.tenant.id);
    if (!p) continue;
    const qty = Math.max(1, Number(it.qty) || 1);
    if (p.stock < qty) return res.status(409).json({ error: `${p.name} only has ${p.stock} in stock.` });
    total += p.price * qty;
    lineItems.push({ product: p, qty });
  }
  if (!lineItems.length) return res.status(400).json({ error: 'No valid products.' });

  const orderId = uuid();
  db.prepare(`INSERT INTO orders (id, tenant_id, guest_name, channel, status, total, method, date, time)
    VALUES (?,?,?,'in_store','paid',?,?,?,?)`)
    .run(orderId, req.tenant.id, clientName || 'Walk-in', total, method || 'mpesa', todayStr(), new Date().toTimeString().slice(0, 5));
  const insItem = db.prepare('INSERT INTO order_items (id, order_id, product_id, name, qty, price) VALUES (?,?,?,?,?,?)');
  lineItems.forEach(li => insItem.run(uuid(), orderId, li.product.id, li.product.name, li.qty, li.product.price));
  lineItems.forEach(li => db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(li.qty, li.product.id));

  res.status(201).json(db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId));
});

// Service checkout (haircut/braids etc paid at the till) — separate from product orders.
router.post('/service-sale', requireActivePlan, async (req, res) => {
  const { serviceId, clientName, clientPhone, clientEmail, appointmentId, method } = req.body;
  const svc = db.prepare('SELECT * FROM services WHERE id = ? AND tenant_id = ?').get(serviceId, req.tenant.id);
  if (!svc) return res.status(400).json({ error: 'Unknown service.' });

  const id = uuid();
  db.prepare(`INSERT INTO sales (id, tenant_id, appointment_id, client_name, service_id, total, method, date, time)
    VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(id, req.tenant.id, appointmentId || null, clientName || 'Walk-in', svc.id, svc.price, method || 'mpesa', todayStr(), new Date().toTimeString().slice(0, 5));

  if (appointmentId) db.prepare("UPDATE appointments SET status = 'done' WHERE id = ? AND tenant_id = ?").run(appointmentId, req.tenant.id);
  if (clientEmail) await sendEmail(req.tenant.id, clientEmail, `Receipt — ${req.tenant.name}`, `Thank you ${clientName || ''}! You paid KES ${svc.price} for ${svc.name}.`);

  res.status(201).json(db.prepare('SELECT * FROM sales WHERE id = ?').get(id));
});

router.get('/service-sales', (req, res) => {
  res.json(db.prepare('SELECT * FROM sales WHERE tenant_id = ? ORDER BY created_at DESC').all(req.tenant.id));
});

module.exports = router;
