const express = require('express');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { upload } = require('../upload');
const { validateNewBooking, findAvailableStaff } = require('../bookingRules');
const { sendEmail, sendWhatsApp } = require('../notify');

const router = express.Router();
const todayStr = () => new Date().toISOString().slice(0, 10);

function tenantBySlug(slug) { return db.prepare('SELECT * FROM tenants WHERE slug = ?').get(slug); }

router.get('/:slug', (req, res) => {
  const t = tenantBySlug(req.params.slug);
  if (!t) return res.status(404).json({ error: 'Shop not found.' });
  res.json({ name: t.name, slug: t.slug });
});

router.get('/:slug/services', (req, res) => {
  const t = tenantBySlug(req.params.slug);
  if (!t) return res.status(404).json({ error: 'Shop not found.' });
  res.json(db.prepare('SELECT * FROM services WHERE tenant_id = ?').all(t.id));
});

router.get('/:slug/staff', (req, res) => {
  const t = tenantBySlug(req.params.slug);
  if (!t) return res.status(404).json({ error: 'Shop not found.' });
  res.json(db.prepare("SELECT id, name, role, specialty FROM staff WHERE tenant_id = ? AND status='active'").all(t.id));
});

router.get('/:slug/products', (req, res) => {
  const t = tenantBySlug(req.params.slug);
  if (!t) return res.status(404).json({ error: 'Shop not found.' });
  res.json(db.prepare('SELECT * FROM products WHERE tenant_id = ? AND active = 1').all(t.id));
});

// Guest booking — no account needed, still respects the lead-time / free-staff rules.
router.post('/:slug/book', upload.single('idDocument'), async (req, res) => {
  const t = tenantBySlug(req.params.slug);
  if (!t) return res.status(404).json({ error: 'Shop not found.' });
  const b = req.body;
  if (!b.name || !b.phone || !b.serviceId || !b.date || !b.time) return res.status(400).json({ error: 'Name, phone, service, date and time are required.' });

  const bookingType = b.bookingType === 'walk_in' ? 'walk_in' : 'appointment';
  const check = validateNewBooking(b.date, b.time, bookingType);
  if (!check.ok) return res.status(422).json({ error: check.error });

  const svc = db.prepare('SELECT * FROM services WHERE id = ? AND tenant_id = ?').get(b.serviceId, t.id);
  if (!svc) return res.status(400).json({ error: 'Unknown service.' });

  const locationType = b.locationType === 'home' ? 'home' : 'salon';
  if (locationType === 'home' && (!b.address || !b.lat || !b.lng || !req.file)) {
    return res.status(400).json({ error: 'Home service needs an address, map pin location and an ID copy.' });
  }

  const staffId = findAvailableStaff(t.id, b.date, b.time, svc.duration, b.staffId || null);
  if (!staffId) return res.status(409).json({ error: 'No staff member is free at that time — please pick another slot.' });

  const id = uuid();
  db.prepare(`INSERT INTO appointments
    (id, tenant_id, client_name, client_phone, client_email, service_id, staff_id, date, time, status, booking_type, location_type, address, lat, lng, id_document_path, source)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'customer_portal')`)
    .run(id, t.id, b.name, b.phone, b.email || '', svc.id, staffId, b.date, b.time,
         bookingType === 'walk_in' ? 'confirmed' : 'pending', bookingType, locationType, b.address || '', b.lat || null, b.lng || null, req.file ? req.file.filename : null);

  const staffName = db.prepare('SELECT name FROM staff WHERE id = ?').get(staffId)?.name || 'a team member';
  const msg = `Hi ${b.name}, your ${svc.name} on ${b.date} at ${b.time} with ${staffName} at ${t.name} is booked.`;
  if (b.email) await sendEmail(t.id, b.email, `Booking confirmed — ${t.name}`, msg);
  await sendWhatsApp(t.id, b.phone, msg);

  res.status(201).json(db.prepare('SELECT * FROM appointments WHERE id = ?').get(id));
});

// Guest product checkout — click a product link, pay end-to-end via M-Pesa, no account needed.
router.post('/:slug/orders', async (req, res) => {
  const t = tenantBySlug(req.params.slug);
  if (!t) return res.status(404).json({ error: 'Shop not found.' });
  const { name, phone, email, items } = req.body;
  if (!name || !phone || !Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Name, phone and at least one product are required.' });

  let total = 0;
  const lineItems = [];
  for (const it of items) {
    const p = db.prepare('SELECT * FROM products WHERE id = ? AND tenant_id = ?').get(it.productId, t.id);
    if (!p) continue;
    const qty = Math.max(1, Number(it.qty) || 1);
    if (p.stock < qty) return res.status(409).json({ error: `${p.name} only has ${p.stock} in stock.` });
    total += p.price * qty;
    lineItems.push({ product: p, qty });
  }
  if (!lineItems.length) return res.status(400).json({ error: 'No valid products selected.' });

  const orderId = uuid();
  db.prepare(`INSERT INTO orders (id, tenant_id, guest_name, guest_phone, guest_email, channel, status, total, date, time)
    VALUES (?,?,?,?,?,'online','pending_payment',?,?,?)`)
    .run(orderId, t.id, name, phone, email || '', total, todayStr(), new Date().toTimeString().slice(0, 5));
  const insItem = db.prepare('INSERT INTO order_items (id, order_id, product_id, name, qty, price) VALUES (?,?,?,?,?,?)');
  lineItems.forEach(li => insItem.run(uuid(), orderId, li.product.id, li.product.name, li.qty, li.product.price));

  // Simulated STK push + confirmation (swap in Safaricom Daraja API credentials for production)
  lineItems.forEach(li => db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(li.qty, li.product.id));
  const mpesaRef = 'M' + Math.random().toString(36).slice(2, 10).toUpperCase();
  db.prepare("UPDATE orders SET status = 'paid', mpesa_ref = ? WHERE id = ?").run(mpesaRef, orderId);

  if (email) await sendEmail(t.id, email, `Order confirmed — ${t.name}`, `Thanks ${name}! Your order of KES ${total} has been paid (ref ${mpesaRef}).`);
  await sendWhatsApp(t.id, phone, `Order confirmed — KES ${total} paid (ref ${mpesaRef}). Thank you for shopping with ${t.name}!`);

  res.status(201).json({ order: db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId), mpesaRef });
});

// Invite link landing — resolves an invite token to the shop it belongs to, so the
// customer-portal signup form can be pre-filled (email, shop) from a shared link.
router.get('/invite/:token', (req, res) => {
  const invite = db.prepare('SELECT * FROM invites WHERE token = ?').get(req.params.token);
  if (!invite) return res.status(404).json({ error: 'Invite not found or expired.' });
  const t = db.prepare('SELECT name, slug FROM tenants WHERE id = ?').get(invite.tenant_id);
  res.json({ shop: t, email: invite.email || '' });
});

module.exports = router;
