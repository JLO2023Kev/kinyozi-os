const express = require('express');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { requireAuth, requireActivePlan } = require('../auth');
const { validateNewBooking, validateReschedule, findAvailableStaff } = require('../bookingRules');
const { sendEmail, sendWhatsApp } = require('../notify');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const { date } = req.query;
  const rows = date
    ? db.prepare('SELECT * FROM appointments WHERE tenant_id = ? AND date = ? ORDER BY time').all(req.tenant.id, date)
    : db.prepare('SELECT * FROM appointments WHERE tenant_id = ? ORDER BY date DESC, time').all(req.tenant.id);
  res.json(rows);
});

// Staff creating a booking manually has discretion to override the online lead-time
// window (e.g. a phone-in request), but a free staff member is still required.
router.post('/', requireActivePlan, async (req, res) => {
  const b = req.body;
  if (!b.clientName || !b.serviceId || !b.date || !b.time) {
    return res.status(400).json({ error: 'Client, service, date and time are required.' });
  }
  const svc = db.prepare('SELECT * FROM services WHERE id = ? AND tenant_id = ?').get(b.serviceId, req.tenant.id);
  if (!svc) return res.status(400).json({ error: 'Unknown service.' });

  let staffId = b.staffId || null;
  if (staffId) {
    const free = findAvailableStaff(req.tenant.id, b.date, b.time, svc.duration, staffId);
    if (!free) return res.status(409).json({ error: 'That staff member already has an appointment at this time.' });
  } else {
    staffId = findAvailableStaff(req.tenant.id, b.date, b.time, svc.duration, null);
    if (!staffId) return res.status(409).json({ error: 'No staff member is free at that time.' });
  }

  const id = uuid();
  db.prepare(`INSERT INTO appointments
    (id, tenant_id, client_name, client_phone, client_email, service_id, staff_id, date, time, status, booking_type, location_type, address, lat, lng, source)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'staff')`)
    .run(id, req.tenant.id, b.clientName, b.clientPhone || '', b.clientEmail || '', svc.id, staffId, b.date, b.time,
         'confirmed', b.bookingType || 'appointment', b.locationType || 'salon', b.address || '', b.lat || null, b.lng || null);

  res.status(201).json(db.prepare('SELECT * FROM appointments WHERE id = ?').get(id));
});

router.post('/:id/status', requireActivePlan, (req, res) => {
  const appt = db.prepare('SELECT * FROM appointments WHERE id = ? AND tenant_id = ?').get(req.params.id, req.tenant.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });
  const { status } = req.body;
  if (!['pending', 'confirmed', 'done', 'cancelled'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run(status, appt.id);

  if (status === 'done') {
    // bump client visit stats automatically
    const client = db.prepare('SELECT * FROM clients WHERE tenant_id = ? AND phone = ?').get(req.tenant.id, appt.client_phone);
    if (client) {
      db.prepare('UPDATE clients SET visits = visits + 1, last_visit = ? WHERE id = ?').run(appt.date, client.id);
    } else if (appt.client_phone) {
      db.prepare('INSERT INTO clients (id, tenant_id, name, phone, email, visits, last_visit) VALUES (?,?,?,?,?,1,?)')
        .run(uuid(), req.tenant.id, appt.client_name, appt.client_phone, appt.client_email || '', appt.date);
    }
  }
  res.json(db.prepare('SELECT * FROM appointments WHERE id = ?').get(appt.id));
});

module.exports = router;
