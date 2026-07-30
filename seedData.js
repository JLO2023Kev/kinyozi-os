const { v4: uuid } = require('uuid');
const db = require('./db');

module.exports = function seedShopData(tenantId) {
  const services = [
    ['Skin Fade', 'Cuts', 30, 400],
    ['Kinyozi Basic Cut', 'Cuts', 20, 250],
    ['Beard Trim & Shape', 'Cuts', 15, 200],
    ['Box Braids', 'Braids', 180, 2500],
    ['Cornrows', 'Braids', 90, 1200],
    ['Dreadlock Retwist', 'Locs', 60, 1000],
    ['Gel Manicure', 'Nails', 45, 800],
    ['Relaxer Treatment', 'Chemical', 120, 1800],
  ];
  const insService = db.prepare('INSERT INTO services (id, tenant_id, name, category, duration, price) VALUES (?,?,?,?,?,?)');
  services.forEach(([name, category, duration, price]) => insService.run(uuid(), tenantId, name, category, duration, price));

  const staff = [
    ['Kevo Otieno', 'Master Barber', 'Fades & Beards'],
  ];
  const insStaff = db.prepare('INSERT INTO staff (id, tenant_id, name, role, specialty) VALUES (?,?,?,?,?)');
  staff.forEach(([name, role, specialty]) => insStaff.run(uuid(), tenantId, name, role, specialty));

  const inventory = [
    ['Clipper Blades', 6, 5, 'pcs'],
    ['Hair Gel (500ml)', 14, 6, 'bottles'],
    ['Braiding Extensions', 3, 8, 'packs'],
  ];
  const insInv = db.prepare('INSERT INTO inventory (id, tenant_id, name, stock, reorder_level, unit) VALUES (?,?,?,?,?,?)');
  inventory.forEach(([name, stock, reorder, unit]) => insInv.run(uuid(), tenantId, name, stock, reorder, unit));
};
