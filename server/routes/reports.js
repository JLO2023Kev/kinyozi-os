const express = require('express');
const db = require('../db');
const { requireAuth } = require('../auth');

const router = express.Router();
router.use(requireAuth);

function range(period) {
  const end = new Date();
  const start = new Date();
  if (period === 'week') start.setDate(start.getDate() - 7);
  else if (period === 'month') start.setDate(start.getDate() - 30);
  else start.setHours(0, 0, 0, 0); // today
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

router.get('/summary', (req, res) => {
  const period = req.query.range || 'today';
  const { start, end } = range(period);
  const tenantId = req.tenant.id;

  const serviceSales = db.prepare(`SELECT s.*, sv.name as service_name FROM sales s LEFT JOIN services sv ON sv.id = s.service_id
    WHERE s.tenant_id = ? AND s.date BETWEEN ? AND ?`).all(tenantId, start, end);
  const productOrders = db.prepare(`SELECT * FROM orders WHERE tenant_id = ? AND status='paid' AND date BETWEEN ? AND ?`).all(tenantId, start, end);
  const appts = db.prepare(`SELECT * FROM appointments WHERE tenant_id = ? AND date BETWEEN ? AND ?`).all(tenantId, start, end);

  const serviceRevenue = serviceSales.reduce((s, r) => s + r.total, 0);
  const onlineProductRevenue = productOrders.filter(o => o.channel === 'online').reduce((s, o) => s + o.total, 0);
  const inStoreProductRevenue = productOrders.filter(o => o.channel === 'in_store').reduce((s, o) => s + o.total, 0);

  const byService = {};
  serviceSales.forEach(s => { byService[s.service_name || 'Other'] = (byService[s.service_name || 'Other'] || 0) + s.total; });
  const topServices = Object.entries(byService).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, total]) => ({ name, total }));

  const byStaff = {};
  appts.filter(a => a.status === 'done').forEach(a => { byStaff[a.staff_id] = (byStaff[a.staff_id] || 0) + 1; });
  const topStaff = Object.entries(byStaff).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([staffId, count]) => ({ staffName: db.prepare('SELECT name FROM staff WHERE id=?').get(staffId)?.name || 'Unknown', appointmentsCompleted: count }));

  const homeVsSalon = {
    home: appts.filter(a => a.location_type === 'home').length,
    salon: appts.filter(a => a.location_type === 'salon').length,
  };

  const lowStockInventory = db.prepare('SELECT * FROM inventory WHERE tenant_id = ? AND stock <= reorder_level').all(tenantId);
  const lowStockProducts = db.prepare('SELECT * FROM products WHERE tenant_id = ? AND stock <= 3').all(tenantId);

  res.json({
    period, start, end,
    serviceRevenue, onlineProductRevenue, inStoreProductRevenue,
    totalRevenue: serviceRevenue + onlineProductRevenue + inStoreProductRevenue,
    appointmentsTotal: appts.length,
    appointmentsDone: appts.filter(a => a.status === 'done').length,
    appointmentsCancelled: appts.filter(a => a.status === 'cancelled').length,
    topServices, topStaff, homeVsSalon,
    lowStockInventory, lowStockProducts,
  });
});

router.get('/customers', (req, res) => {
  const tenantId = req.tenant.id;
  const customers = db.prepare('SELECT * FROM customers WHERE tenant_id = ?').all(tenantId);
  const withStats = customers.map(c => {
    const done = db.prepare("SELECT s.price FROM appointments a LEFT JOIN services s ON s.id=a.service_id WHERE a.tenant_id=? AND a.customer_id=? AND a.status='done'").all(tenantId, c.id);
    const orders = db.prepare("SELECT total FROM orders WHERE tenant_id=? AND customer_id=? AND status='paid'").all(tenantId, c.id);
    return {
      id: c.id, name: c.name, email: c.email, phone: c.phone, address: c.address,
      visits: done.length,
      totalSpent: done.reduce((s, a) => s + (a.price || 0), 0) + orders.reduce((s, o) => s + o.total, 0),
    };
  });
  res.json(withStats.sort((a, b) => b.totalSpent - a.totalSpent));
});

module.exports = router;
