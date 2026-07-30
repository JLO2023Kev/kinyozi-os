require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const { startScheduler } = require('./scheduler');
const { UPLOAD_DIR } = require('./upload');

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Static frontend (business dashboard, employee portal, HR, customer portal, guest shop)
app.use(express.static(path.join(__dirname, '..', 'public')));
// Uploaded ID-copy documents (served so staff can review them — lock this down with auth in production)
app.use('/uploads', express.static(UPLOAD_DIR));

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/staff', require('./routes/staff'));
app.use('/api/services', require('./routes/services'));
app.use('/api/clients', require('./routes/clients'));
app.use('/api/appointments', require('./routes/appointments'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/products', require('./routes/products'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/invites', require('./routes/invites'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/hr', require('./routes/hr'));

app.use('/api/staff-portal', require('./routes/staffPortal'));
app.use('/api/customer', require('./routes/customer'));
app.use('/api/public', require('./routes/public'));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Something went wrong.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Kinyozi OS running on http://localhost:${PORT}`);
  startScheduler();
});
