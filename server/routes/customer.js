const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { upload } = require('../upload');
const { signCustomerToken, requireCustomerAuth } = require('../customerAuth');
const { validateNewBooking, validateReschedule, findAvailableStaff } = require('../bookingRules');
const { sendEmail, sendWhatsApp } = require('../notify');

const router = express.Router();
const todayStr = () => new Date().toISOString().slice(0, 10);

function tenantBySlug(slug) { return db.prepare('SELECT * FROM tenants WHERE slug = ?').get(slug); }
function safeCustomer(c) { const { password_hash, ...rest } = c; return rest; }

router.post('/signup', async (req, res) => {
  const { shopSlug, name, email, phone, password } = req.body;
  const tenant = tenantBySlug(shopSlug);
  if (!tenant) return res.status(404).json({ error: 'Shop not found.' });
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password are required.' });

  const existing = db.prepare('SELECT id FROM customers WHERE tenant_id = ? AND email = ?').get(tenant.id, email.toLowerCase());
  if (existing) return res.status(409).json({ error: 'An account with this email already exists for this shop.' });

  const id = uuid();
  db.prepare(`INSERT INTO customers (id, tenant_id, name, email, phone, password_hash) VALUES (?,?,?,?,?,?)`)
    .run(id, tenant.id, name, email.toLowerCase(), phone || '', bcrypt.hashSync(password, 10));

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  await sendEmail(tenant.id, email, `Welcome to ${tenant.name}`, `Hi ${name}, your account is ready. Book your next visit any time at your shop's booking link.`);
  res.status(201).json({ token: signCustomerToken(customer), customer: safeCustomer(customer), shop: { name: tenant.name, slug: tenant.slug } });
});

router.post('/login', (req, res) => {
  const { shopSlug, email, password } = req.body;
  const tenant = tenantBySlug(shopSlug);
  if (!tenant) return res.status(404).json({ error: 'Shop not found.' });
  const customer = db.prepare('SELECT * FROM customers WHERE tenant_id = ? AND email = ?').get(tenant.id, (email || '').toLowerCase());
  if (!customer || !bcrypt.compareSync(password || '', customer.password_hash)) return res.status(401).json({ error: 'Incorrect email or password.' });
  res.json({ token: signCustomerToken(customer), customer: safeCustomer(customer), shop: { name: tenant.name, slug: tenant.slug } });
});

router.get('/me', requireCustomerAuth, (req, res) => {
  res.json({ customer: safeCustomer(req.customer), shop: { name: req.tenant.name, slug: req.tenant.slug } });
});

router.put('/me', requireCustomerAuth, upload.single('idDocument'), (req, res) => {
  const { email, phone, address, lat, lng } = req.body;
  db.prepare(`UPDATE customers SET email = COALESCE(?, email), phone = COALESCE(?, phone), address = COALESCE(?, address),
              lat = COALESCE(?, lat), lng = COALESCE(?, lng), id_document_path = COALESCE(?, id_document_path) WHERE id = ?`)
    .run(email || null, phone || null, address || null, lat || null, lng || null, req.file ? req.file.filename : null, req.customer.id);
  res.json(safeCustomer(db.prepare('SELECT * FROM customers WHERE id = ?').get(req.customer.id)));
});

router.get('/services', requireCustomerAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM services WHERE tenant_id = ?').all(req.tenant.id));
});
router.get('/staff', requireCustomerAuth, (req, res) => {
  res.json(db.prepare("SELECT id, name, role, specialty FROM staff WHERE tenant_id = ? AND status='active'").all(req.tenant.id));
});

router.get('/appointments', requireCustomerAuth, (req, res) => {
  res.json(db.prepare('SELECT a.*, s.name as service_name, s.price, st.name as staff_name FROM appointments a LEFT JOIN services s ON s.id=a.service_id LEFT JOIN staff st ON st.id=a.staff_id WHERE a.tenant_id=? AND a.customer_id=? ORDER BY a.date DESC, a.time DESC').all(req.tenant.id, req.customer.id));
});

// Book — salon visit or home service (home service requires address + pin + ID copy)
router.post('/appointments', requireCustomerAuth, upload.single('idDocument'), async (req, res) => {
  const b = req.body;
  const bookingType = b.bookingType === 'walk_in' ? 'walk_in' : 'appointment';
  const check = validateNewBooking(b.date, b.time, bookingType);
  if (!check.ok) return res.status(422).json({ error: check.error });

  const svc = db.prepare('SELECT * FROM services WHERE id = ? AND tenant_id = ?').get(b.serviceId, req.tenant.id);
  if (!svc) return res.status(400).json({ error: 'Unknown service.' });

  const locationType = b.locationType === 'home' ? 'home' : 'salon';
  if (locationType === 'home') {
    if (!b.address || !b.lat || !b.lng) return res.status(400).json({ error: 'Home service needs an address and a map pin location.' });
    if (!req.file) return res.status(400).json({ error: 'Home service requires a copy of your ID for verification.' });
  }

  const staffId = findAvailableStaff(req.tenant.id, b.date, b.time, svc.duration, b.staffId || null);
  if (!staffId) return res.status(409).json({ error: 'No staff member is free at that time — please pick another slot.' });

  const id = uuid();
  db.prepare(`INSERT INTO appointments
    (id, tenant_id, customer_id, client_name, client_phone, client_email, service_id, staff_id, date, time, status, booking_type, location_type, address, lat, lng, id_document_path, source)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'customer_portal')`)
    .run(id, req.tenant.id, req.customer.id, req.customer.name, req.customer.phone, req.customer.email, svc.id, staffId,
         b.date, b.time, bookingType === 'walk_in' ? 'confirmed' : 'pending', bookingType, locationType,
         b.address || '', b.lat || null, b.lng || null, req.file ? req.file.filename : null);

  const appt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
  const staffName = db.prepare('SELECT name FROM staff WHERE id = ?').get(staffId)?.name || 'a team member';
  const msg = `Hi ${req.customer.name}, your ${svc.name} on ${b.date} at ${b.time} with ${staffName} at ${req.tenant.name} is booked (${locationType === 'home' ? 'home service' : 'in-salon'}).`;
  await sendEmail(req.tenant.id, req.customer.email, `Booking confirmed — ${req.tenant.name}`, msg);
  await sendWhatsApp(req.tenant.id, req.customer.phone, msg);

  res.status(201).json(appt);
});

router.post('/appointments/:id/reschedule', requireCustomerAuth, async (req, res) => {
  const appt = db.prepare('SELECT * FROM appointments WHERE id = ? AND tenant_id = ? AND customer_id = ?').get(req.params.id, req.tenant.id, req.customer.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });
  const canMove = validateReschedule(appt.date, appt.time);
  if (!canMove.ok) return res.status(422).json({ error: canMove.error });

  const { date, time } = req.body;
  const newCheck = validateNewBooking(date, time, appt.booking_type);
  if (!newCheck.ok) return res.status(422).json({ error: newCheck.error });

  const svc = db.prepare('SELECT * FROM services WHERE id = ?').get(appt.service_id);
  const staffId = findAvailableStaff(req.tenant.id, date, time, svc ? svc.duration : 30, appt.staff_id, appt.id);
  if (!staffId) return res.status(409).json({ error: 'No staff member is free at the new time.' });

  db.prepare('UPDATE appointments SET date = ?, time = ?, staff_id = ?, status = ? WHERE id = ?').run(date, time, staffId, 'pending', appt.id);
  const updated = db.prepare('SELECT * FROM appointments WHERE id = ?').get(appt.id);
  await sendEmail(req.tenant.id, req.customer.email, `Appointment rescheduled — ${req.tenant.name}`, `Your appointment has been moved to ${date} at ${time}.`);
  res.json(updated);
});

router.post('/appointments/:id/cancel', requireCustomerAuth, (req, res) => {
  const appt = db.prepare('SELECT * FROM appointments WHERE id = ? AND tenant_id = ? AND customer_id = ?').get(req.params.id, req.tenant.id, req.customer.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });
  db.prepare("UPDATE appointments SET status = 'cancelled' WHERE id = ?").run(appt.id);
  res.json({ ok: true });
});

// Customer's own report: visit history + total spend
router.get('/report', requireCustomerAuth, (req, res) => {
  const done = db.prepare(`SELECT a.*, s.name as service_name, s.price FROM appointments a LEFT JOIN services s ON s.id=a.service_id
    WHERE a.tenant_id=? AND a.customer_id=? AND a.status='done'`).all(req.tenant.id, req.customer.id);
  const orders = db.prepare(`SELECT * FROM orders WHERE tenant_id=? AND customer_id=? AND status='paid'`).all(req.tenant.id, req.customer.id);
  res.json({
    totalVisits: done.length,
    totalSpentOnServices: done.reduce((s, a) => s + (a.price || 0), 0),
    totalSpentOnProducts: orders.reduce((s, o) => s + o.total, 0),
    favoriteService: mostFrequent(done.map(d => d.service_name)),
    recentVisits: done.slice(-5).reverse(),
    recentOrders: orders.slice(-5).reverse(),
  });
});

function mostFrequent(arr) {
  if (!arr.length) return null;
  const counts = {};
  arr.forEach(x => { if (x) counts[x] = (counts[x] || 0) + 1; });
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

// ---- Product shop (logged-in customer) ----
router.get('/products', requireCustomerAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM products WHERE tenant_id = ? AND active = 1').all(req.tenant.id));
});

router.post('/orders', requireCustomerAuth, async (req, res) => {
  const { items, mpesaPhone } = req.body; // items: [{productId, qty}]
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Cart is empty.' });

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
  if (!lineItems.length) return res.status(400).json({ error: 'No valid products in cart.' });

  const orderId = uuid();
  db.prepare(`INSERT INTO orders (id, tenant_id, customer_id, guest_name, guest_phone, guest_email, channel, status, total, date, time)
    VALUES (?,?,?,?,?,?,'online','pending_payment',?,?,?)`)
    .run(orderId, req.tenant.id, req.customer.id, req.customer.name, mpesaPhone || req.customer.phone, req.customer.email, total, todayStr(), new Date().toTimeString().slice(0, 5));
  const insItem = db.prepare('INSERT INTO order_items (id, order_id, product_id, name, qty, price) VALUES (?,?,?,?,?,?)');
  lineItems.forEach(li => insItem.run(uuid(), orderId, li.product.id, li.product.name, li.qty, li.product.price));

  // Simulated M-Pesa STK push confirmation (swap in Safaricom Daraja API here for production)
  lineItems.forEach(li => db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(li.qty, li.product.id));
  const mpesaRef = 'M' + Math.random().toString(36).slice(2, 10).toUpperCase();
  db.prepare("UPDATE orders SET status = 'paid', mpesa_ref = ? WHERE id = ?").run(mpesaRef, orderId);

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  await sendEmail(req.tenant.id, req.customer.email, `Order confirmed — ${req.tenant.name}`, `Thanks ${req.customer.name}! Your order of KES ${total} has been paid (ref ${mpesaRef}) and will be ready for pickup or delivery.`);
  res.status(201).json({ order, items: lineItems.map(li => ({ name: li.product.name, qty: li.qty, price: li.product.price })), mpesaRef });
});

router.get('/orders', requireCustomerAuth, (req, res) => {
  const orders = db.prepare('SELECT * FROM orders WHERE tenant_id = ? AND customer_id = ? ORDER BY created_at DESC').all(req.tenant.id, req.customer.id);
  res.json(orders.map(o => ({ ...o, items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id) })));
});

module.exports = router;
