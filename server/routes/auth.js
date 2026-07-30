const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { signToken, requireAuth, planStatus, PLANS } = require('../auth');

const router = express.Router();

function slugify(name) {
  const base = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  let slug = base || 'shop';
  let n = 0;
  while (db.prepare('SELECT id FROM tenants WHERE slug = ?').get(slug)) {
    n += 1;
    slug = `${base}-${n}`;
  }
  return slug;
}

const seedShopData = require('../seedData');

router.post('/signup', (req, res) => {
  const { shopName, ownerName, email, password } = req.body;
  if (!shopName || !email || !password) {
    return res.status(400).json({ error: 'Shop name, email and password are required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  const existing = db.prepare('SELECT id FROM tenants WHERE email = ?').get(email.toLowerCase());
  if (existing) return res.status(409).json({ error: 'An account with this email already exists.' });

  const id = uuid();
  const slug = slugify(shopName);
  const passwordHash = bcrypt.hashSync(password, 10);
  const trialEnds = new Date();
  trialEnds.setDate(trialEnds.getDate() + PLANS.trial.days); // 3-month free trial

  db.prepare(`INSERT INTO tenants (id, name, slug, owner_name, email, password_hash, plan, trial_ends_at)
              VALUES (?, ?, ?, ?, ?, ?, 'trial', ?)`)
    .run(id, shopName, slug, ownerName || '', email.toLowerCase(), passwordHash, trialEnds.toISOString());

  seedShopData(id); // pre-populate with sample services/staff so the shop isn't empty on day one

  const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(id);
  const token = signToken(tenant);
  res.status(201).json({ token, tenant: publicTenant(tenant), status: planStatus(tenant) });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body;
  const tenant = db.prepare('SELECT * FROM tenants WHERE email = ?').get((email || '').toLowerCase());
  if (!tenant || !bcrypt.compareSync(password || '', tenant.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  const token = signToken(tenant);
  res.json({ token, tenant: publicTenant(tenant), status: planStatus(tenant) });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ tenant: publicTenant(req.tenant), status: planStatus(req.tenant) });
});

// Stage/upgrade plan. In production this is called after a successful Stripe/M-Pesa
// recurring-payment confirmation — wire your payment webhook to call this same update.
router.post('/upgrade', requireAuth, (req, res) => {
  const { plan } = req.body;
  if (!PLANS[plan] || plan === 'trial') return res.status(400).json({ error: 'Unknown plan.' });
  db.prepare('UPDATE tenants SET plan = ?, plan_status = ? WHERE id = ?').run(plan, 'active', req.tenant.id);
  const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.tenant.id);
  res.json({ tenant: publicTenant(tenant), status: planStatus(tenant) });
});

function publicTenant(t) {
  return { id: t.id, name: t.name, slug: t.slug, ownerName: t.owner_name, email: t.email, plan: t.plan };
}

module.exports = router;
