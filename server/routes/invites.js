const express = require('express');
const crypto = require('crypto');
const { v4: uuid } = require('uuid');
const db = require('../db');
const { requireAuth, requireActivePlan } = require('../auth');
const { sendEmail, sendWhatsApp } = require('../notify');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM invites WHERE tenant_id = ? ORDER BY created_at DESC').all(req.tenant.id));
});

function baseUrl(req) {
  return process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
}

router.post('/', requireActivePlan, async (req, res) => {
  const { email, phone, channel } = req.body; // channel: 'email' | 'whatsapp' | 'link'
  const token = crypto.randomBytes(12).toString('hex');
  const id = uuid();
  db.prepare('INSERT INTO invites (id, tenant_id, email, token) VALUES (?,?,?,?)').run(id, req.tenant.id, email || '', token);

  const link = `${baseUrl(req)}/portal.html?shop=${req.tenant.slug}&invite=${token}`;

  if (channel === 'email' && email) {
    await sendEmail(req.tenant.id, email, `You're invited to book with ${req.tenant.name}`,
      `Hi,\n\n${req.tenant.name} has invited you to book appointments online.\n\nJoin here: ${link}\n\nSee you soon!`);
  }
  let waLink = null;
  if (channel === 'whatsapp' && phone) {
    waLink = await sendWhatsApp(req.tenant.id, phone, `You're invited to book with ${req.tenant.name}! Join here: ${link}`);
  }

  res.status(201).json({ invite: db.prepare('SELECT * FROM invites WHERE id = ?').get(id), link, waLink });
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM invites WHERE id = ? AND tenant_id = ?').run(req.params.id, req.tenant.id);
  res.json({ ok: true });
});

module.exports = router;
