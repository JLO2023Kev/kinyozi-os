const db = require('./db');

// ---- Business rules (change these three numbers to retune policy shop-wide) ----
const RULES = {
  APPOINTMENT_MIN_HOURS: 12, // normal appointments need at least this much notice
  APPOINTMENT_MAX_HOURS: 48, // ...and are only opened for booking this far out
  RESCHEDULE_MIN_HOURS: 6,   // must reschedule at least this many hours before the original slot
  WALKIN_MIN_HOURS: 4,       // walk-ins need at least this much notice (and a free staff member)
};

function hoursUntil(dateStr, timeStr) {
  const target = new Date(`${dateStr}T${timeStr}:00`);
  return (target.getTime() - Date.now()) / 3600000;
}

// Validates a NEW booking request against the lead-time policy.
// bookingType: 'appointment' (12–48h out) or 'walk_in' (>=4h out, needs a free staff member)
function validateNewBooking(dateStr, timeStr, bookingType) {
  const hrs = hoursUntil(dateStr, timeStr);
  if (Number.isNaN(hrs)) return { ok: false, error: 'Invalid date or time.' };

  if (bookingType === 'walk_in') {
    if (hrs < RULES.WALKIN_MIN_HOURS) {
      return { ok: false, error: `Walk-in slots need at least ${RULES.WALKIN_MIN_HOURS} hours' notice.` };
    }
    return { ok: true };
  }

  if (hrs < RULES.APPOINTMENT_MIN_HOURS) {
    return { ok: false, error: `Appointments must be booked at least ${RULES.APPOINTMENT_MIN_HOURS} hours in advance. For sooner slots, try a walk-in booking (needs a free staff member).` };
  }
  if (hrs > RULES.APPOINTMENT_MAX_HOURS) {
    return { ok: false, error: `Appointments can currently be booked up to ${RULES.APPOINTMENT_MAX_HOURS} hours ahead. Please pick a closer date.` };
  }
  return { ok: true };
}

// Validates a RESCHEDULE against the original slot's remaining lead time.
function validateReschedule(originalDateStr, originalTimeStr) {
  const hrs = hoursUntil(originalDateStr, originalTimeStr);
  if (hrs < RULES.RESCHEDULE_MIN_HOURS) {
    return { ok: false, error: `This appointment is less than ${RULES.RESCHEDULE_MIN_HOURS} hours away and can no longer be rescheduled online. Please call the shop directly.` };
  }
  return { ok: true };
}

// Finds a free staff member for a given slot. If preferredStaffId is given, only checks
// that person; otherwise scans everyone and returns the first free staff id, or null.
function findAvailableStaff(tenantId, date, time, durationMin, preferredStaffId, excludeApptId) {
  const staffList = preferredStaffId
    ? db.prepare('SELECT * FROM staff WHERE id = ? AND tenant_id = ?').all(preferredStaffId, tenantId)
    : db.prepare('SELECT * FROM staff WHERE tenant_id = ?').all(tenantId);

  const slotStart = new Date(`${date}T${time}:00`).getTime();
  const slotEnd = slotStart + (durationMin || 30) * 60000;

  for (const s of staffList) {
    const dayAppts = db.prepare(
      `SELECT * FROM appointments WHERE tenant_id = ? AND staff_id = ? AND date = ? AND status NOT IN ('cancelled')` +
      (excludeApptId ? ' AND id != ?' : ''),
    ).all(...(excludeApptId ? [tenantId, s.id, date, excludeApptId] : [tenantId, s.id, date]));

    const conflict = dayAppts.some(a => {
      const svc = db.prepare('SELECT duration FROM services WHERE id = ?').get(a.service_id);
      const dur = svc ? svc.duration : 30;
      const aStart = new Date(`${a.date}T${a.time}:00`).getTime();
      const aEnd = aStart + dur * 60000;
      return slotStart < aEnd && aStart < slotEnd;
    });

    if (!conflict) return s.id;
  }
  return null;
}

module.exports = { RULES, hoursUntil, validateNewBooking, validateReschedule, findAvailableStaff };
