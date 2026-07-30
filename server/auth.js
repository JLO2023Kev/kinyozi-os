const jwt = require('jsonwebtoken');
const db = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

// ---- Plan definitions (the "staged" pricing referenced on the landing page) ----
const PLANS = {
  trial: { label: 'Free Trial', maxStaff: 1, priceKES: 0, days: 90 },
  solo:  { label: 'Solo',       maxStaff: 1, priceKES: 999 },
  shop:  { label: 'Shop',       maxStaff: 10, priceKES: 2499 },
  chain: { label: 'Chain',      maxStaff: Infinity, priceKES: null }, // custom pricing
};

function signToken(tenant) {
  return jwt.sign({ tenantId: tenant.id, email: tenant.email }, JWT_SECRET, { expiresIn: '30d' });
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Not logged in.' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(payload.tenantId);
    if (!tenant) return res.status(401).json({ error: 'Account not found.' });
    req.tenant = tenant;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Session expired, please log in again.' });
  }
}

// Returns a fresh status object: whether trial/plan is active, days left, staff limit, etc.
function planStatus(tenant) {
  const plan = PLANS[tenant.plan] || PLANS.trial;
  const now = new Date();
  const trialEnds = new Date(tenant.trial_ends_at);
  const isTrial = tenant.plan === 'trial';
  const trialExpired = isTrial && now > trialEnds;
  const daysLeft = isTrial ? Math.max(0, Math.ceil((trialEnds - now) / 86400000)) : null;
  return {
    plan: tenant.plan,
    label: plan.label,
    maxStaff: plan.maxStaff,
    priceKES: plan.priceKES,
    isTrial,
    trialExpired,
    daysLeft,
    active: tenant.plan_status === 'active' && !trialExpired,
  };
}

// Middleware: block write actions once a trial has expired and no paid plan is active.
function requireActivePlan(req, res, next) {
  const status = planStatus(req.tenant);
  if (!status.active) {
    return res.status(402).json({
      error: 'trial_expired',
      message: 'Your free trial has ended. Upgrade a plan to keep booking, taking payments and managing your shop.',
      status,
    });
  }
  next();
}

module.exports = { PLANS, signToken, requireAuth, planStatus, requireActivePlan, JWT_SECRET };
