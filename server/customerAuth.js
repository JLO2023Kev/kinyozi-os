const jwt = require('jsonwebtoken');
const db = require('./db');
const { JWT_SECRET } = require('./auth');

function signCustomerToken(customer) {
  return jwt.sign({ customerId: customer.id, tenantId: customer.tenant_id, role: 'customer' }, JWT_SECRET, { expiresIn: '90d' });
}

function requireCustomerAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please log in to your account.' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.role !== 'customer') return res.status(401).json({ error: 'Invalid session.' });
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(payload.customerId);
    if (!customer) return res.status(401).json({ error: 'Account not found.' });
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(customer.tenant_id);
    req.customer = customer;
    req.tenant = tenant;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Session expired, please log in again.' });
  }
}

module.exports = { signCustomerToken, requireCustomerAuth };
