const jwt = require('jsonwebtoken');
const db = require('./db');
const { JWT_SECRET } = require('./auth');

function signStaffToken(staff) {
  return jwt.sign({ staffId: staff.id, tenantId: staff.tenant_id, role: 'staff' }, JWT_SECRET, { expiresIn: '30d' });
}

function requireStaffAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please log in.' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.role !== 'staff') return res.status(401).json({ error: 'Invalid session.' });
    const staff = db.prepare('SELECT * FROM staff WHERE id = ?').get(payload.staffId);
    if (!staff || staff.status !== 'active') return res.status(401).json({ error: 'Account not found or deactivated.' });
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(staff.tenant_id);
    req.staff = staff;
    req.tenant = tenant;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Session expired, please log in again.' });
  }
}

module.exports = { signStaffToken, requireStaffAuth };
