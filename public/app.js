/* ============================================================
   KINYOZI OS — frontend (vanilla JS, talks to the real API)
   ============================================================ */
const SCISSORS = `<svg class="brand-mark" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="20" cy="20" r="19" stroke="#E8A93B" stroke-width="1.4"/>
  <circle cx="13" cy="12" r="4" stroke="#F7F1E4" stroke-width="2"/>
  <circle cx="13" cy="28" r="4" stroke="#F7F1E4" stroke-width="2"/>
  <line x1="16.3" y1="14.3" x2="30" y2="27" stroke="#C1361F" stroke-width="2" stroke-linecap="round"/>
  <line x1="16.3" y1="25.7" x2="30" y2="13" stroke="#0F7173" stroke-width="2" stroke-linecap="round"/>
</svg>`;
const AVATAR_COLORS = ['#C1361F','#0F7173','#E8A93B','#6b5b95','#2B2620'];
const money = n => 'KES ' + Number(n||0).toLocaleString();
const initials = name => (name||'?').split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
const todayStr = () => new Date().toISOString().slice(0,10);
const qs = new URLSearchParams(location.search);

async function api(path, { method='GET', token=null, body=null, isForm=false } = {}) {
  const headers = {};
  if (token) headers['Authorization'] = 'Bearer ' + token;
  if (!isForm) headers['Content-Type'] = 'application/json';
  const res = await fetch('/api' + path, { method, headers, body: isForm ? body : (body ? JSON.stringify(body) : undefined) });
  let data = null;
  try { data = await res.json(); } catch (e) { /* no body */ }
  if (!res.ok) { const err = new Error((data && (data.message || data.error)) || 'Request failed'); err.data = data; err.status = res.status; throw err; }
  return data;
}
function toast(msg, isError) {
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : '');
  el.innerHTML = `<span class="dot"></span>${msg}`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

/* ---------------- GLOBAL STATE ---------------- */
let VIEW = 'landing';
let OWNER = { token: localStorage.getItem('kinyozi_owner_token') || null, tenant:null, status:null, tab:'overview', data:{} };
let STAFF = { token: localStorage.getItem('kinyozi_staff_token') || null, staff:null, shop:null, tab:'today' };
let SHOP = { slug: qs.get('shop'), tab: qs.get('page') === 'shop' ? 'shop' : 'book', tenantInfo:null,
             customerToken: null, customer:null,
             bookState:{ step:1, serviceId:null, staffId:null, date:null, time:null, locationType:'salon', bookingType:'appointment' },
             cart:{} , idFile:null };
if (SHOP.slug) SHOP.customerToken = localStorage.getItem('kinyozi_customer_token_' + SHOP.slug) || null;

function render(){ document.getElementById('app').innerHTML = ROUTES[VIEW](); bindEvents(); }
function go(view){ VIEW = view; render(); window.scrollTo(0,0); }

const ROUTES = {
  landing: renderLanding, ownerAuth: renderOwnerAuth, owner: renderOwnerShell,
  staffAuth: renderStaffAuth, staff: renderStaffShell, shop: renderShop,
};

/* ================= BOOT ================= */
(async function boot(){
  if (SHOP.slug) {
    try { SHOP.tenantInfo = await api(`/public/${SHOP.slug}`); } catch(e){ SHOP.tenantInfo = null; }
    if (SHOP.customerToken) { try { const me = await api('/customer/me', { token: SHOP.customerToken }); SHOP.customer = me.customer; } catch(e){ SHOP.customerToken=null; } }
    go('shop');
    return;
  }
  if (OWNER.token) {
    try { const me = await api('/auth/me', { token: OWNER.token }); OWNER.tenant = me.tenant; OWNER.status = me.status; go('owner'); return; }
    catch(e){ OWNER.token = null; localStorage.removeItem('kinyozi_owner_token'); }
  }
  if (STAFF.token) {
    try { const me = await api('/staff-portal/me', { token: STAFF.token }); STAFF.staff = me.staff; STAFF.shop = me.shop; go('staff'); return; }
    catch(e){ STAFF.token = null; localStorage.removeItem('kinyozi_staff_token'); }
  }
  go('landing');
})();

/* ================= LANDING ================= */
function renderLanding(){
  return `
  <div class="nav">
    <div class="brand">${SCISSORS}<span class="brand-name">Kinyozi OS</span></div>
    <div class="nav-links">
      <a href="#" data-scroll="features">Features</a>
      <a href="#" data-scroll="pricing">Pricing</a>
      <button class="linklike" data-go="staffAuth">Employee login</button>
      <button class="btn btn-gold btn-sm" data-go="ownerAuth">Owner login / Sign up</button>
    </div>
  </div>
  <div class="pole-stripe"></div>
  <section class="hero">
    <div>
      <div class="hero-eyebrow">Built for kinyozi &amp; salons across Kenya</div>
      <h1>Run your <span>kinyozi</span> like a boss.</h1>
      <p>Bookings, staff, payroll, stock, beauty-product sales and M-Pesa payments — one login, one shop, zero missed appointments. Your customers get their own booking &amp; shopping portal too.</p>
      <div class="hero-ctas">
        <button class="btn btn-primary" data-go="ownerAuth">Start free 3-month trial</button>
        <button class="btn btn-outline" data-scroll="features">See what's inside</button>
      </div>
    </div>
    <div class="panel" style="background:var(--ivory); align-self:center;">
      <div class="panel-head"><h3>What you get on day one</h3></div>
      <ul style="margin:0; padding-left:18px; font-size:.9rem; line-height:2;">
        <li>Owner dashboard — appointments, staff, stock, reports</li>
        <li>Employee logins with clock-in/out &amp; payroll</li>
        <li>Your own client booking + shopping link</li>
        <li>Home service bookings with ID verification</li>
        <li>Automated email/WhatsApp confirmations &amp; reminders</li>
      </ul>
    </div>
  </section>
  <section class="section" id="features">
    <div class="section-label">What's inside</div>
    <h2>Everything the shop runs on.</h2>
    <p class="section-sub">One system for the owner's office, the barber's chair, and the client's phone.</p>
    <div class="feature-grid">
      <div class="feature"><div class="feature-num">01</div><h3>Client booking portal</h3><p>Clients sign up, book in-salon or home service, reschedule, and see their own visit history and spend.</p></div>
      <div class="feature"><div class="feature-num">02</div><h3>Home service verification</h3><p>Address, map pin and an ID copy are captured automatically before a home visit is confirmed.</p></div>
      <div class="feature"><div class="feature-num">03</div><h3>Employee &amp; HR portal</h3><p>Staff log in to see their schedule, clock in/out, and track commission — payroll runs itself from real data.</p></div>
      <div class="feature"><div class="feature-num">04</div><h3>Beauty product shop</h3><p>Sell products online or at the till, with a shareable checkout link paid end-to-end via M-Pesa.</p></div>
      <div class="feature"><div class="feature-num">05</div><h3>Automated messaging</h3><p>Booking confirmations, reminders and receipts go out over email and WhatsApp with no manual work.</p></div>
      <div class="feature"><div class="feature-num">06</div><h3>Real-time reporting</h3><p>Revenue by channel, top services, top staff, home vs salon split — updated as the day happens.</p></div>
    </div>
  </section>
  <section class="section" id="pricing" style="padding-top:0;">
    <div class="section-label">Pricing</div>
    <h2>3 months free, then pick a stage as you grow.</h2>
    <div class="feature-grid">
      <div class="feature"><h3>Free Trial</h3><p class="mono" style="font-size:1.3rem; color:var(--teal);">KES 0</p><p>90 days, 1 staff login, everything unlocked so you can genuinely test it.</p></div>
      <div class="feature"><h3>Solo → Shop</h3><p class="mono" style="font-size:1.3rem; color:var(--teal);">999 → 2,499/mo</p><p>Solo is one chair. Shop unlocks up to 10 staff logins, payroll and full reporting.</p></div>
      <div class="feature"><h3>Chain</h3><p class="mono" style="font-size:1.3rem; color:var(--teal);">Custom</p><p>Unlimited staff and branches, talk to us for onboarding.</p></div>
    </div>
    <div style="margin-top:26px;"><button class="btn btn-primary" data-go="ownerAuth">Start your free trial</button></div>
  </section>
  <div class="footer">
    <div class="brand">${SCISSORS}<span class="brand-name" style="font-size:1rem;">Kinyozi OS</span></div>
    <div>© 2026 Kinyozi OS · Nairobi, Kenya</div>
  </div>`;
}

/* ================= OWNER AUTH ================= */
function renderOwnerAuth(){
  const mode = window._ownerAuthMode || 'signup';
  return `
  <div class="auth-wrap">
    <div class="auth-card">
      <div class="brand">${SCISSORS.replace(/#F7F1E4/g,'#171512').replace(/#E8A93B/g,'#C1361F')}</div>
      <h2>${mode === 'signup' ? 'Start your free trial' : 'Welcome back'}</h2>
      <div class="sub">${mode === 'signup' ? '3 months free, 1 staff login, no card needed.' : 'Log in to run today\'s shop.'}</div>
      <div class="auth-tabs">
        <div class="auth-tab ${mode==='signup'?'active':''}" data-authmode="signup">Sign up</div>
        <div class="auth-tab ${mode==='login'?'active':''}" data-authmode="login">Log in</div>
      </div>
      <div id="ownerAuthError"></div>
      ${mode==='signup' ? `
        <div class="field"><label>Shop name</label><input id="ownShop" placeholder="e.g. Fade Kings Kinyozi & Salon"></div>
        <div class="field"><label>Your name</label><input id="ownName" placeholder="e.g. Kevo Otieno"></div>
        <div class="field"><label>Email</label><input id="ownEmail" type="email" placeholder="you@shop.com"></div>
        <div class="field"><label>Password</label><input id="ownPass" type="password" placeholder="At least 6 characters"></div>
        <button class="btn btn-primary btn-block" id="ownerSignupBtn">Create my shop →</button>
      ` : `
        <div class="field"><label>Email</label><input id="ownEmailL" type="email"></div>
        <div class="field"><label>Password</label><input id="ownPassL" type="password"></div>
        <button class="btn btn-primary btn-block" id="ownerLoginBtn">Log in →</button>
      `}
      <div class="auth-foot"><button data-go="landing">← Back to home</button></div>
    </div>
  </div>`;
}

/* ================= OWNER SHELL ================= */
const OWNER_SIDE = [
  {k:'overview', label:'Overview'}, {k:'appointments', label:'Appointments'}, {k:'staff', label:'Staff'},
  {k:'services', label:'Services'}, {k:'clients', label:'Clients'}, {k:'products', label:'Products'},
  {k:'orders', label:'Orders / E-commerce'}, {k:'inventory', label:'Inventory'}, {k:'invites', label:'Invite clients'},
  {k:'hr', label:'HR & Payroll'}, {k:'reports', label:'Reports'},
];

function renderOwnerShell(){
  const body = window._ownerTabHTML || '<div class="empty">Loading…</div>';
  const s = OWNER.status || {};
  const bookLink = `${location.origin}/index.html?shop=${OWNER.tenant.slug}`;
  return `
  <div class="shell">
    <div class="sidebar">
      <div class="brand">${SCISSORS}<span class="brand-name" style="font-size:.95rem;">Kinyozi OS</span></div>
      <div class="side-nav">${OWNER_SIDE.map(it=>`<div class="side-link ${OWNER.tab===it.k?'active':''}" data-ownertab="${it.k}">${it.label}</div>`).join('')}</div>
      <div class="side-bottom">
        <div class="side-shop">${OWNER.tenant.name}${OWNER.tenant.ownerName?' · '+OWNER.tenant.ownerName:''}</div>
        <div class="side-link" data-action="owner-logout">← Log out</div>
      </div>
    </div>
    <div class="main">
      ${s.isTrial ? `<div class="trial-banner ${s.trialExpired?'expired':''}">
        <span>${s.trialExpired ? 'Your free trial has ended — upgrade to keep using Kinyozi OS.' : `Free trial: ${s.daysLeft} day(s) left · 1 staff login`}</span>
        <button class="btn btn-dark-outline btn-sm" data-action="show-upgrade">Upgrade plan</button>
      </div>` : ''}
      <div id="ownerTabRoot">${body}</div>
    </div>
  </div>
  <div id="modalRoot"></div>`;
}

async function loadOwnerTab(tab){
  OWNER.tab = tab;
  window._ownerTabHTML = '<div class="empty">Loading…</div>';
  render();
  const T = OWNER.token;
  try {
    if (tab === 'overview') {
      const [appts, summary] = await Promise.all([
        api('/appointments?date=' + todayStr(), { token:T }),
        api('/reports/summary?range=today', { token:T }),
      ]);
      window._ownerTabHTML = tplOverview(appts, summary);
    } else if (tab === 'appointments') {
      const date = window._apptFilterDate || todayStr();
      const appts = await api('/appointments?date=' + date, { token:T });
      const [services, staffList] = await Promise.all([api('/services', {token:T}), api('/staff', {token:T})]);
      window._ownerTabHTML = tplAppointments(appts, services, staffList, date);
    } else if (tab === 'staff') {
      const staffList = await api('/staff', { token:T });
      window._ownerTabHTML = tplStaff(staffList);
    } else if (tab === 'services') {
      const services = await api('/services', { token:T });
      window._ownerTabHTML = tplServices(services);
    } else if (tab === 'clients') {
      const clients = await api('/reports/customers', { token:T });
      window._ownerTabHTML = tplClients(clients);
    } else if (tab === 'products') {
      const products = await api('/products', { token:T });
      window._ownerTabHTML = tplProducts(products);
    } else if (tab === 'orders') {
      const [orders, sales] = await Promise.all([api('/orders', {token:T}), api('/orders/service-sales', {token:T})]);
      window._ownerTabHTML = tplOrders(orders, sales);
    } else if (tab === 'inventory') {
      const inv = await api('/inventory', { token:T });
      window._ownerTabHTML = tplInventory(inv);
    } else if (tab === 'invites') {
      const invites = await api('/invites', { token:T });
      window._ownerTabHTML = tplInvites(invites);
    } else if (tab === 'hr') {
      const [attendance, staffList, payroll] = await Promise.all([
        api('/hr/attendance?date=' + todayStr(), { token:T }), api('/staff', {token:T}), api('/hr/payroll', {token:T}),
      ]);
      window._ownerTabHTML = tplHR(attendance, staffList, payroll);
    } else if (tab === 'reports') {
      const range = window._reportRange || 'week';
      const summary = await api('/reports/summary?range=' + range, { token:T });
      window._ownerTabHTML = tplReports(summary, range);
    }
  } catch (e) {
    window._ownerTabHTML = `<div class="panel"><div class="empty">Couldn't load this section: ${e.message}</div></div>`;
  }
  render();
}

function serviceOptionsHTML(services, price=true){
  return services.map(s=>`<option value="${s.id}">${s.name}${price?` — ${money(s.price)}`:''}</option>`).join('');
}
function staffOptionsHTML(staffList){
  return `<option value="">Auto-assign free staff</option>` + staffList.map(s=>`<option value="${s.id}">${s.name}</option>`).join('');
}

function tplOverview(appts, summary){
  return `
  <div class="topbar"><div><h1>Overview</h1><div class="today">${new Date().toDateString()}</div></div>
    <button class="btn btn-primary btn-sm" data-action="modal-new-appt">+ New appointment</button></div>
  <div class="kpi-grid">
    <div class="kpi"><div class="lbl">Today's appointments</div><div class="val">${appts.length}</div><div class="delta up">${appts.filter(a=>a.status==='pending').length} pending</div></div>
    <div class="kpi"><div class="lbl">Today's revenue</div><div class="val">${money(summary.totalRevenue)}</div><div class="delta up">services + products</div></div>
    <div class="kpi"><div class="lbl">Online vs in-store</div><div class="val" style="font-size:1.1rem;">${money(summary.onlineProductRevenue)} / ${money(summary.inStoreProductRevenue)}</div></div>
    <div class="kpi"><div class="lbl">Low stock alerts</div><div class="val">${summary.lowStockInventory.length + summary.lowStockProducts.length}</div><div class="delta ${(summary.lowStockInventory.length+summary.lowStockProducts.length)?'down':'up'}">${(summary.lowStockInventory.length+summary.lowStockProducts.length)?'needs reorder':'all stocked'}</div></div>
  </div>
  <div class="grid-2">
    <div class="panel"><div class="panel-head"><h3>Today's schedule</h3></div>
      ${appts.length ? `<table><thead><tr><th>Time</th><th>Client</th><th>Where</th><th>Status</th></tr></thead><tbody>
        ${appts.sort((a,b)=>a.time.localeCompare(b.time)).map(a=>`<tr><td class="mono">${a.time}</td><td>${a.client_name}</td><td>${a.location_type==='home'?'🏠 Home':'💈 Salon'}</td><td><span class="pill pill-${a.status}">${a.status}</span></td></tr>`).join('')}
      </tbody></table>` : `<div class="empty">Nothing booked yet today.</div>`}
    </div>
    <div class="panel"><div class="panel-head"><h3>Share your shop links</h3></div>
      <div class="field"><label>Booking &amp; shop link</label><input readonly value="${location.origin}/index.html?shop=${OWNER.tenant.slug}"></div>
      <div class="field"><label>Product shop link</label><input readonly value="${location.origin}/index.html?shop=${OWNER.tenant.slug}&page=shop"></div>
      <button class="btn btn-teal btn-block" data-ownertab="invites">Invite a client →</button>
    </div>
  </div>`;
}

function tplAppointments(appts, services, staffList, date){
  return `
  <div class="topbar"><div><h1>Appointments</h1><div class="today">${appts.length} on this date</div></div>
    <button class="btn btn-primary btn-sm" data-action="modal-new-appt">+ New appointment</button></div>
  <div class="panel">
    <div class="filter-row" style="margin-bottom:16px;"><input type="date" id="apptDateFilter" value="${date}"></div>
    ${appts.length ? `<table><thead><tr><th>Time</th><th>Client</th><th>Phone</th><th>Where</th><th>Status</th><th></th></tr></thead><tbody>
      ${appts.sort((a,b)=>a.time.localeCompare(b.time)).map(a=>`<tr>
        <td class="mono">${a.time}</td><td>${a.client_name}</td><td class="mono">${a.client_phone||'—'}</td>
        <td>${a.location_type==='home'?`🏠 ${a.address||'Home'}`:'💈 Salon'}${a.id_document_path?` <a href="/uploads/${a.id_document_path}" target="_blank" style="color:var(--teal); font-size:.75rem;">(ID)</a>`:''}</td>
        <td><span class="pill pill-${a.status}">${a.status}</span></td>
        <td class="row-actions">
          ${a.status!=='done'?`<button class="icon-btn" data-action="appt-status" data-id="${a.id}" data-status="done">Mark done</button>`:''}
          ${a.status!=='cancelled'&&a.status!=='done'?`<button class="icon-btn" data-action="appt-status" data-id="${a.id}" data-status="cancelled">Cancel</button>`:''}
        </td>
      </tr>`).join('')}
    </tbody></table>` : `<div class="empty">No appointments on this date.</div>`}
  </div>
  <div id="modalRoot"></div>`;
}

function tplStaff(staffList){
  return `
  <div class="topbar"><div><h1>Staff</h1><div class="today">${staffList.length} on the team</div></div>
    <button class="btn btn-primary btn-sm" data-action="modal-new-staff">+ Add staff</button></div>
  <div class="panel"><div class="card-list">
    ${staffList.map((s,i)=>`<div class="staff-card">
      <div class="avatar" style="background:${AVATAR_COLORS[i%AVATAR_COLORS.length]}">${initials(s.name)}</div>
      <div class="info"><div class="name">${s.name}</div><div class="role">${s.role} · ${s.specialty} ${s.hasLogin?'· <span style="color:var(--teal);">has portal login</span>':''}</div></div>
      <div style="font-size:.78rem; opacity:.6;">Base ${money(s.base_salary)} · ${s.commission_rate}% comm.</div>
      ${s.hasLogin?`<button class="icon-btn" data-action="staff-reset-pass" data-id="${s.id}">Reset password</button>`:''}
      <button class="icon-btn" data-action="staff-delete" data-id="${s.id}">Remove</button>
    </div>`).join('') || '<div class="empty">No staff yet.</div>'}
  </div></div>
  <div id="modalRoot"></div>`;
}

function tplServices(services){
  return `
  <div class="topbar"><div><h1>Services</h1><div class="today">${services.length} services</div></div>
    <button class="btn btn-primary btn-sm" data-action="modal-new-service">+ Add service</button></div>
  <div class="panel"><table><thead><tr><th>Service</th><th>Category</th><th>Duration</th><th>Price</th><th></th></tr></thead><tbody>
    ${services.map(s=>`<tr><td style="font-weight:700;">${s.name}</td><td>${s.category}</td><td class="mono">${s.duration} min</td><td class="mono">${money(s.price)}</td>
      <td><button class="icon-btn" data-action="service-delete" data-id="${s.id}">Remove</button></td></tr>`).join('')}
  </tbody></table></div>
  <div id="modalRoot"></div>`;
}

function tplClients(clients){
  return `
  <div class="topbar"><div><h1>Clients</h1><div class="today">${clients.length} customer-portal accounts</div></div></div>
  <div class="panel">${clients.length?`<table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Visits</th><th>Total spent</th></tr></thead><tbody>
    ${clients.map(c=>`<tr><td style="font-weight:700;">${c.name}</td><td class="mono">${c.email||'—'}</td><td class="mono">${c.phone||'—'}</td><td class="mono">${c.visits}</td><td class="mono">${money(c.totalSpent)}</td></tr>`).join('')}
  </tbody></table>`:`<div class="empty">No customer-portal sign-ups yet — invite your first client.</div>`}</div>`;
}

function tplProducts(products){
  return `
  <div class="topbar"><div><h1>Beauty Products</h1><div class="today">${products.length} products listed</div></div>
    <button class="btn btn-primary btn-sm" data-action="modal-new-product">+ Add product</button></div>
  <div class="panel"><table><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th></th></tr></thead><tbody>
    ${products.map(p=>`<tr><td style="font-weight:700;">${p.name}</td><td>${p.category}</td><td class="mono">${money(p.price)}</td><td class="mono">${p.stock}</td>
      <td><button class="icon-btn" data-action="product-delete" data-id="${p.id}">Remove</button></td></tr>`).join('') || ''}
  </tbody></table>${!products.length?'<div class="empty">No products yet — add your first beauty product to sell online and in-store.</div>':''}</div>
  <div id="modalRoot"></div>`;
}

function tplOrders(orders, sales){
  const online = orders.filter(o=>o.channel==='online').reduce((s,o)=>s+o.total,0);
  const inStore = orders.filter(o=>o.channel==='in_store').reduce((s,o)=>s+o.total,0);
  return `
  <div class="topbar"><div><h1>Orders / E-commerce</h1><div class="today">${orders.length} product orders total</div></div>
    <button class="btn btn-primary btn-sm" data-action="modal-instore-sale">+ Ring up in-store sale</button></div>
  <div class="channel-split"><div><b>${money(online)}</b>Sold online</div><div><b>${money(inStore)}</b>Sold in-store</div></div>
  <div class="panel" style="margin-top:18px;"><div class="panel-head"><h3>Product orders</h3></div>
    ${orders.length?`<table><thead><tr><th>Date</th><th>Customer</th><th>Channel</th><th>Items</th><th>Total</th><th>Status</th></tr></thead><tbody>
      ${orders.map(o=>`<tr><td class="mono">${o.date} ${o.time}</td><td>${o.guest_name||'Customer'}</td><td>${o.channel==='online'?'🌐 Online':'🏪 In-store'}</td>
        <td>${o.items.map(i=>i.name+' ×'+i.qty).join(', ')}</td><td class="mono">${money(o.total)}</td><td><span class="pill pill-${o.status}">${o.status.replace('_',' ')}</span></td></tr>`).join('')}
    </tbody></table>`:`<div class="empty">No product orders yet.</div>`}
  </div>
  <div class="panel"><div class="panel-head"><h3>Service checkouts (POS)</h3></div>
    ${sales.length?`<table><thead><tr><th>Date</th><th>Client</th><th>Total</th></tr></thead><tbody>
      ${sales.slice(0,10).map(s=>`<tr><td class="mono">${s.date} ${s.time}</td><td>${s.client_name}</td><td class="mono">${money(s.total)}</td></tr>`).join('')}
    </tbody></table>`:`<div class="empty">No service checkouts recorded yet.</div>`}
  </div>
  <div id="modalRoot"></div>`;
}

function tplInventory(inv){
  return `
  <div class="topbar"><div><h1>Inventory</h1><div class="today">${inv.filter(i=>i.stock<=i.reorder_level).length} items need reordering</div></div>
    <button class="btn btn-primary btn-sm" data-action="modal-new-item">+ Add item</button></div>
  <div class="panel"><table><thead><tr><th>Item</th><th>Stock</th><th>Reorder at</th><th></th><th></th></tr></thead><tbody>
    ${inv.map(i=>{ const low=i.stock<=i.reorder_level; const pct=Math.min(100,Math.round((i.stock/(i.reorder_level*3||1))*100));
      return `<tr><td style="font-weight:700;">${i.name}</td><td class="mono">${i.stock} ${i.unit}</td><td class="mono">${i.reorder_level} ${i.unit}</td>
        <td><div class="stock-bar"><div class="stock-fill ${low?'low':''}" style="width:${pct}%"></div></div></td>
        <td class="row-actions"><button class="icon-btn" data-action="restock" data-id="${i.id}">+5 stock</button>${low?'<span class="pill pill-cancelled">Reorder</span>':''}</td></tr>`;
    }).join('')}
  </tbody></table></div>
  <div id="modalRoot"></div>`;
}

function tplInvites(invites){
  return `
  <div class="topbar"><div><h1>Invite clients</h1><div class="today">Send your booking link out, or track who's joined</div></div>
    <button class="btn btn-primary btn-sm" data-action="modal-new-invite">+ Invite a client</button></div>
  <div class="panel"><div class="panel-head"><h3>Your shareable links</h3></div>
    <div class="field"><label>Booking &amp; shop link (copy to WhatsApp/Instagram bio)</label><input readonly id="shareLink" value="${location.origin}/index.html?shop=${OWNER.tenant.slug}"></div>
    <button class="btn btn-ghost btn-sm" data-action="copy-share-link">Copy link</button>
  </div>
  <div class="panel"><div class="panel-head"><h3>Sent invites</h3></div>
    ${invites.length?`<table><thead><tr><th>Email</th><th>Status</th><th>Sent</th></tr></thead><tbody>
      ${invites.map(i=>`<tr><td>${i.email||'—'}</td><td><span class="pill pill-${i.status==='accepted'?'confirmed':'pending'}">${i.status}</span></td><td class="mono">${i.created_at}</td></tr>`).join('')}
    </tbody></table>`:`<div class="empty">No invites sent yet.</div>`}
  </div>
  <div id="modalRoot"></div>`;
}

function tplHR(attendance, staffList, payroll){
  return `
  <div class="topbar"><div><h1>HR &amp; Payroll</h1><div class="today">Attendance today &amp; payroll history</div></div>
    <button class="btn btn-primary btn-sm" data-action="modal-run-payroll">+ Run payroll</button></div>
  <div class="grid-2">
    <div class="panel"><div class="panel-head"><h3>Attendance today</h3></div>
      ${attendance.length?`<table><thead><tr><th>Staff</th><th>Clock in</th><th>Clock out</th></tr></thead><tbody>
        ${attendance.map(a=>`<tr><td>${a.staff_name}</td><td class="mono">${a.clock_in||'—'}</td><td class="mono">${a.clock_out||'—'}</td></tr>`).join('')}
      </tbody></table>`:`<div class="empty">No one has clocked in yet today.</div>`}
    </div>
    <div class="panel"><div class="panel-head"><h3>Set pay terms</h3></div>
      <div class="card-list">${staffList.map(s=>`<div class="staff-card">
        <div class="info"><div class="name">${s.name}</div><div class="role">Base ${money(s.base_salary)} · ${s.commission_rate}% commission</div></div>
        <button class="icon-btn" data-action="edit-pay" data-id="${s.id}" data-base="${s.base_salary}" data-comm="${s.commission_rate}">Edit</button>
      </div>`).join('') || '<div class="empty">Add staff first.</div>'}</div>
    </div>
  </div>
  <div class="panel"><div class="panel-head"><h3>Payroll runs</h3></div>
    ${payroll.length?`<table><thead><tr><th>Period</th><th>Status</th><th></th></tr></thead><tbody>
      ${payroll.map(p=>`<tr><td class="mono">${p.period_start} → ${p.period_end}</td><td><span class="pill pill-confirmed">${p.status}</span></td><td><button class="icon-btn" data-action="view-payroll" data-id="${p.id}">View payslips</button></td></tr>`).join('')}
    </tbody></table>`:`<div class="empty">No payroll runs yet.</div>`}
  </div>
  <div id="modalRoot"></div>`;
}

function tplReports(summary, range){
  return `
  <div class="topbar"><div><h1>Reports</h1><div class="today">${summary.start} → ${summary.end}</div></div></div>
  <div class="filter-row" style="margin-bottom:18px;">
    ${['today','week','month'].map(r=>`<button class="btn ${range===r?'btn-primary':'btn-ghost'} btn-sm" data-action="report-range" data-range="${r}">${r[0].toUpperCase()+r.slice(1)}</button>`).join('')}
  </div>
  <div class="kpi-grid">
    <div class="kpi"><div class="lbl">Total revenue</div><div class="val">${money(summary.totalRevenue)}</div></div>
    <div class="kpi"><div class="lbl">Service revenue</div><div class="val">${money(summary.serviceRevenue)}</div></div>
    <div class="kpi"><div class="lbl">Product — online</div><div class="val">${money(summary.onlineProductRevenue)}</div></div>
    <div class="kpi"><div class="lbl">Product — in-store</div><div class="val">${money(summary.inStoreProductRevenue)}</div></div>
  </div>
  <div class="grid-2">
    <div class="panel"><div class="panel-head"><h3>Top services</h3></div>
      ${summary.topServices.length?`<table><thead><tr><th>Service</th><th>Revenue</th></tr></thead><tbody>${summary.topServices.map(s=>`<tr><td>${s.name}</td><td class="mono">${money(s.total)}</td></tr>`).join('')}</tbody></table>`:`<div class="empty">No sales yet in this period.</div>`}
    </div>
    <div class="panel"><div class="panel-head"><h3>Top staff (completed appts)</h3></div>
      ${summary.topStaff.length?`<table><thead><tr><th>Staff</th><th>Completed</th></tr></thead><tbody>${summary.topStaff.map(s=>`<tr><td>${s.staffName}</td><td class="mono">${s.appointmentsCompleted}</td></tr>`).join('')}</tbody></table>`:`<div class="empty">No completed appointments yet.</div>`}
    </div>
  </div>
  <div class="panel"><div class="panel-head"><h3>Home vs salon visits</h3></div>
    <div class="channel-split"><div><b>${summary.homeVsSalon.salon}</b>In-salon</div><div><b>${summary.homeVsSalon.home}</b>Home service</div></div>
  </div>
  <div class="panel"><div class="panel-head"><h3>Low stock</h3></div>
    ${(summary.lowStockInventory.length+summary.lowStockProducts.length)?`<ul style="margin:0; padding-left:18px; font-size:.88rem; line-height:1.9;">
      ${summary.lowStockInventory.map(i=>`<li>${i.name} — ${i.stock} ${i.unit} left</li>`).join('')}
      ${summary.lowStockProducts.map(p=>`<li>${p.name} — ${p.stock} left</li>`).join('')}
    </ul>`:`<div class="empty">Everything is well stocked.</div>`}
  </div>`;
}

/* ---- Owner modals ---- */
function showModal(html){ document.getElementById('modalRoot').innerHTML = `<div class="modal-backdrop" data-action="close-modal"><div class="modal" data-stop>${html}</div></div>`; bindEvents(); }
function closeModal(){ const r=document.getElementById('modalRoot'); if(r) r.innerHTML=''; }

async function modalNewAppt(){
  const [services, staffList] = await Promise.all([api('/services',{token:OWNER.token}), api('/staff',{token:OWNER.token})]);
  showModal(`
    <h3>New appointment</h3>
    <div class="field"><label>Client name</label><input id="mClient"></div>
    <div class="field-row"><div class="field"><label>Phone</label><input id="mPhone"></div><div class="field"><label>Email</label><input id="mEmail"></div></div>
    <div class="field"><label>Service</label><select id="mService">${serviceOptionsHTML(services)}</select></div>
    <div class="field"><label>Staff</label><select id="mStaff">${staffOptionsHTML(staffList)}</select></div>
    <div class="field-row"><div class="field"><label>Date</label><input id="mDate" type="date" value="${todayStr()}"></div><div class="field"><label>Time</label><input id="mTime" type="time" value="09:00"></div></div>
    <div class="field"><label>Location</label><select id="mLoc"><option value="salon">In-salon</option><option value="home">Home service</option></select></div>
    <div class="hint">Staff bookings skip the online 12–48h window but still need a free staff member.</div>
    <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">Cancel</button><button class="btn btn-primary" id="saveAppt">Save</button></div>`);
  document.getElementById('saveAppt').onclick = async () => {
    try {
      await api('/appointments', { method:'POST', token:OWNER.token, body:{
        clientName: val('mClient'), clientPhone: val('mPhone'), clientEmail: val('mEmail'),
        serviceId: val('mService'), staffId: val('mStaff'), date: val('mDate'), time: val('mTime'), locationType: val('mLoc'),
      }});
      closeModal(); toast('Appointment added'); loadOwnerTab(OWNER.tab);
    } catch(e){ toast(e.message, true); }
  };
}
function modalNewStaff(){
  showModal(`
    <h3>Add staff member</h3>
    <div class="field"><label>Full name</label><input id="mName"></div>
    <div class="field-row"><div class="field"><label>Role</label><input id="mRole" placeholder="Barber"></div><div class="field"><label>Specialty</label><input id="mSpec"></div></div>
    <div class="field"><label>Email (optional — creates an employee portal login)</label><input id="mEmailS" type="email"></div>
    <div class="field-row"><div class="field"><label>Base salary (KES/mo)</label><input id="mBase" type="number" value="0"></div><div class="field"><label>Commission %</label><input id="mComm" type="number" value="0"></div></div>
    <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">Cancel</button><button class="btn btn-primary" id="saveStaff">Add staff</button></div>`);
  document.getElementById('saveStaff').onclick = async () => {
    try {
      const r = await api('/staff', { method:'POST', token:OWNER.token, body:{ name:val('mName'), role:val('mRole'), specialty:val('mSpec'), email:val('mEmailS'), baseSalary:val('mBase'), commissionRate:val('mComm') }});
      closeModal();
      toast(r.tempPassword ? `Staff added — temp password: ${r.tempPassword}` : 'Staff added');
      loadOwnerTab('staff');
    } catch(e){ toast(e.message, true); }
  };
}
function modalNewService(){
  showModal(`
    <h3>Add service</h3>
    <div class="field"><label>Service name</label><input id="mSName"></div>
    <div class="field-row"><div class="field"><label>Category</label><input id="mSCat" value="Cuts"></div><div class="field"><label>Duration (min)</label><input id="mSDur" type="number" value="30"></div></div>
    <div class="field"><label>Price (KES)</label><input id="mSPrice" type="number" value="300"></div>
    <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">Cancel</button><button class="btn btn-primary" id="saveService">Add</button></div>`);
  document.getElementById('saveService').onclick = async () => {
    try { await api('/services', { method:'POST', token:OWNER.token, body:{ name:val('mSName'), category:val('mSCat'), duration:val('mSDur'), price:val('mSPrice') }});
      closeModal(); toast('Service added'); loadOwnerTab('services'); } catch(e){ toast(e.message, true); }
  };
}
function modalNewProduct(){
  showModal(`
    <h3>Add beauty product</h3>
    <div class="field"><label>Product name</label><input id="mPName"></div>
    <div class="field-row"><div class="field"><label>Category</label><input id="mPCat" value="Hair Care"></div><div class="field"><label>Price (KES)</label><input id="mPPrice" type="number" value="500"></div></div>
    <div class="field"><label>Starting stock</label><input id="mPStock" type="number" value="10"></div>
    <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">Cancel</button><button class="btn btn-primary" id="saveProduct">Add</button></div>`);
  document.getElementById('saveProduct').onclick = async () => {
    try { await api('/products', { method:'POST', token:OWNER.token, body:{ name:val('mPName'), category:val('mPCat'), price:val('mPPrice'), stock:val('mPStock') }});
      closeModal(); toast('Product added'); loadOwnerTab('products'); } catch(e){ toast(e.message, true); }
  };
}
function modalNewItem(){
  showModal(`
    <h3>Add inventory item</h3>
    <div class="field"><label>Item name</label><input id="mIName"></div>
    <div class="field-row"><div class="field"><label>Starting stock</label><input id="mIStock" type="number" value="10"></div><div class="field"><label>Reorder level</label><input id="mIReorder" type="number" value="5"></div></div>
    <div class="field"><label>Unit</label><input id="mIUnit" value="pcs"></div>
    <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">Cancel</button><button class="btn btn-primary" id="saveItem">Add</button></div>`);
  document.getElementById('saveItem').onclick = async () => {
    try { await api('/inventory', { method:'POST', token:OWNER.token, body:{ name:val('mIName'), stock:val('mIStock'), reorder_level:val('mIReorder'), unit:val('mIUnit') }});
      closeModal(); toast('Item added'); loadOwnerTab('inventory'); } catch(e){ toast(e.message, true); }
  };
}
async function modalNewInvite(){
  showModal(`
    <h3>Invite a client</h3>
    <div class="field"><label>Channel</label><select id="mInvChannel"><option value="link">Just give me a link</option><option value="email">Send email</option><option value="whatsapp">Send via WhatsApp</option></select></div>
    <div class="field"><label>Client email (for email invite)</label><input id="mInvEmail" type="email"></div>
    <div class="field"><label>Client phone (for WhatsApp invite)</label><input id="mInvPhone" placeholder="07XX XXX XXX"></div>
    <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">Cancel</button><button class="btn btn-primary" id="sendInvite">Send / Generate</button></div>`);
  document.getElementById('sendInvite').onclick = async () => {
    try {
      const r = await api('/invites', { method:'POST', token:OWNER.token, body:{ channel:val('mInvChannel'), email:val('mInvEmail'), phone:val('mInvPhone') }});
      closeModal();
      if (r.waLink) window.open(r.waLink, '_blank');
      toast('Invite ready: ' + r.link);
      loadOwnerTab('invites');
    } catch(e){ toast(e.message, true); }
  };
}
function modalInstoreSale(){
  api('/products', {token:OWNER.token}).then(products=>{
    showModal(`
      <h3>Ring up in-store sale</h3>
      <div class="field"><label>Product</label><select id="mSaleProduct">${products.map(p=>`<option value="${p.id}">${p.name} — ${money(p.price)} (${p.stock} in stock)</option>`).join('')}</select></div>
      <div class="field"><label>Quantity</label><input id="mSaleQty" type="number" value="1" min="1"></div>
      <div class="field"><label>Client name (optional)</label><input id="mSaleClient" placeholder="Walk-in"></div>
      <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">Cancel</button><button class="btn btn-primary" id="saveSale">Charge &amp; record</button></div>`);
    document.getElementById('saveSale').onclick = async () => {
      try { await api('/orders/in-store', { method:'POST', token:OWNER.token, body:{ items:[{productId:val('mSaleProduct'), qty:val('mSaleQty')}], clientName:val('mSaleClient') }});
        closeModal(); toast('Sale recorded'); loadOwnerTab('orders'); } catch(e){ toast(e.message, true); }
    };
  });
}
function modalRunPayroll(){
  const end = todayStr();
  const start = new Date(Date.now()-30*86400000).toISOString().slice(0,10);
  showModal(`
    <h3>Run payroll</h3>
    <div class="field-row"><div class="field"><label>Period start</label><input id="mPStart" type="date" value="${start}"></div><div class="field"><label>Period end</label><input id="mPEnd" type="date" value="${end}"></div></div>
    <div class="hint">Base salary + commission % on completed appointments in this period, for every active staff member.</div>
    <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">Cancel</button><button class="btn btn-primary" id="runPayroll">Generate payslips</button></div>`);
  document.getElementById('runPayroll').onclick = async () => {
    try { await api('/hr/payroll/run', { method:'POST', token:OWNER.token, body:{ periodStart: val('mPStart'), periodEnd: val('mPEnd') }});
      closeModal(); toast('Payroll generated'); loadOwnerTab('hr'); } catch(e){ toast(e.message, true); }
  };
}
async function modalViewPayroll(id){
  const { run, items } = await api('/hr/payroll/' + id, { token:OWNER.token });
  showModal(`
    <h3>Payslips — ${run.period_start} → ${run.period_end}</h3>
    <table><thead><tr><th>Staff</th><th>Base</th><th>Commission</th><th>Net pay</th></tr></thead><tbody>
      ${items.map(i=>`<tr><td>${i.staff_name}</td><td class="mono">${money(i.base_salary)}</td><td class="mono">${money(i.commission_earned)}</td><td class="mono" style="font-weight:700;">${money(i.net_pay)}</td></tr>`).join('')}
    </tbody></table>
    <div class="modal-actions"><button class="btn btn-primary btn-block" data-action="close-modal">Close</button></div>`);
}
function modalEditPay(id, base, comm){
  showModal(`
    <h3>Set pay terms</h3>
    <div class="field-row"><div class="field"><label>Base salary (KES/mo)</label><input id="mEditBase" type="number" value="${base}"></div><div class="field"><label>Commission %</label><input id="mEditComm" type="number" value="${comm}"></div></div>
    <div class="modal-actions"><button class="btn btn-ghost" data-action="close-modal">Cancel</button><button class="btn btn-primary" id="savePay">Save</button></div>`);
  document.getElementById('savePay').onclick = async () => {
    try { await api('/staff/' + id, { method:'PUT', token:OWNER.token, body:{ baseSalary:val('mEditBase'), commissionRate:val('mEditComm') }});
      closeModal(); toast('Pay terms updated'); loadOwnerTab('hr'); } catch(e){ toast(e.message, true); }
  };
}
function modalUpgrade(){
  const plans = [
    {k:'solo', name:'Solo', price:'KES 999/mo', desc:'1 staff login'},
    {k:'shop', name:'Shop', price:'KES 2,499/mo', desc:'Up to 10 staff logins, payroll, full reports'},
    {k:'chain', name:'Chain', price:'Custom', desc:'Unlimited staff & branches'},
  ];
  showModal(`
    <h3>Upgrade your plan</h3>
    ${plans.map(p=>`<div class="staff-card" style="margin-bottom:10px;"><div class="info"><div class="name">${p.name} — ${p.price}</div><div class="role">${p.desc}</div></div><button class="btn btn-gold btn-sm" data-action="do-upgrade" data-plan="${p.k}">Choose</button></div>`).join('')}
    <div class="hint">This demo activates the plan immediately. In production, wire this button to your M-Pesa/Stripe recurring-billing webhook before flipping the plan.</div>
    <div class="modal-actions"><button class="btn btn-ghost btn-block" data-action="close-modal">Close</button></div>`);
}

/* ================= STAFF (EMPLOYEE) AUTH + PORTAL ================= */
function renderStaffAuth(){
  return `
  <div class="auth-wrap">
    <div class="auth-card">
      <div class="brand">${SCISSORS.replace(/#F7F1E4/g,'#171512').replace(/#E8A93B/g,'#C1361F')}</div>
      <h2>Employee login</h2>
      <div class="sub">Log in with the email your manager set up for you.</div>
      <div id="staffAuthError"></div>
      <div class="field"><label>Email</label><input id="stEmail" type="email"></div>
      <div class="field"><label>Password</label><input id="stPass" type="password"></div>
      <button class="btn btn-primary btn-block" id="staffLoginBtn">Log in →</button>
      <div class="auth-foot"><button data-go="landing">← Back to home</button></div>
    </div>
  </div>`;
}

const STAFF_SIDE = [ {k:'today', label:"Today's schedule"}, {k:'earnings', label:'My earnings'} ];

function renderStaffShell(){
  const body = window._staffTabHTML || '<div class="empty">Loading…</div>';
  return `
  <div class="shell">
    <div class="sidebar">
      <div class="brand">${SCISSORS}<span class="brand-name" style="font-size:.95rem;">Kinyozi OS</span></div>
      <div class="side-nav">${STAFF_SIDE.map(it=>`<div class="side-link ${STAFF.tab===it.k?'active':''}" data-stafftab="${it.k}">${it.label}</div>`).join('')}</div>
      <div class="side-bottom">
        <div class="side-shop">${STAFF.staff.name} · ${STAFF.shop.name}</div>
        <div class="side-link" data-action="staff-logout">← Log out</div>
      </div>
    </div>
    <div class="main">${body}</div>
  </div>`;
}

async function loadStaffTab(tab){
  STAFF.tab = tab;
  window._staffTabHTML = '<div class="empty">Loading…</div>';
  render();
  const T = STAFF.token;
  try {
    if (tab === 'today') {
      const [schedule, attendance] = await Promise.all([api('/staff-portal/schedule?date='+todayStr(), {token:T}), api('/staff-portal/attendance/today', {token:T})]);
      window._staffTabHTML = tplStaffToday(schedule, attendance);
    } else {
      const earnings = await api('/staff-portal/earnings', { token:T });
      window._staffTabHTML = tplStaffEarnings(earnings);
    }
  } catch(e){ window._staffTabHTML = `<div class="panel"><div class="empty">${e.message}</div></div>`; }
  render();
}

function tplStaffToday(schedule, attendance){
  return `
  <div class="topbar"><div><h1>Today's schedule</h1><div class="today">${new Date().toDateString()}</div></div></div>
  <div class="panel"><div class="panel-head"><h3>Attendance</h3></div>
    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
      <span class="mono">Clock in: ${attendance?.clock_in || '—'} · Clock out: ${attendance?.clock_out || '—'}</span>
      ${!attendance?.clock_in ? '<button class="btn btn-teal btn-sm" data-action="clock-in">Clock in</button>' : ''}
      ${attendance?.clock_in && !attendance?.clock_out ? '<button class="btn btn-dark-outline btn-sm" data-action="clock-out">Clock out</button>' : ''}
    </div>
  </div>
  <div class="panel"><div class="panel-head"><h3>Appointments</h3></div>
    ${schedule.length?`<table><thead><tr><th>Time</th><th>Client</th><th>Service</th><th>Where</th><th>Status</th><th></th></tr></thead><tbody>
      ${schedule.map(a=>`<tr><td class="mono">${a.time}</td><td>${a.client_name}</td><td>${a.service_name||'—'}</td><td>${a.location_type==='home'?'🏠 Home':'💈 Salon'}</td><td><span class="pill pill-${a.status}">${a.status}</span></td>
        <td class="row-actions">${a.status!=='done'?`<button class="icon-btn" data-action="staff-appt-status" data-id="${a.id}" data-status="done">Done</button>`:''}</td></tr>`).join('')}
    </tbody></table>`:`<div class="empty">Nothing on your schedule today.</div>`}
  </div>`;
}
function tplStaffEarnings(e){
  return `
  <div class="topbar"><div><h1>My earnings</h1><div class="today">Since ${e.periodStart}</div></div></div>
  <div class="kpi-grid">
    <div class="kpi"><div class="lbl">Base salary</div><div class="val">${money(e.baseSalary)}</div></div>
    <div class="kpi"><div class="lbl">Appointments completed</div><div class="val">${e.appointmentsCompleted}</div></div>
    <div class="kpi"><div class="lbl">Commission (${e.commissionRate}%)</div><div class="val">${money(e.commissionEarned)}</div></div>
    <div class="kpi"><div class="lbl">Estimated total</div><div class="val">${money(e.estimatedTotal)}</div></div>
  </div>`;
}

/* ================= CUSTOMER SHOP / BOOKING MICROSITE ================= */
function renderShop(){
  if (!SHOP.tenantInfo) return `<div class="auth-wrap"><div class="auth-card"><h2>Shop not found</h2><div class="auth-foot"><a href="/index.html">← Back to Kinyozi OS</a></div></div></div>`;
  const tabs = [ {k:'book', label:'Book appointment'}, {k:'shop', label:'Shop products'}, {k:'account', label: SHOP.customer ? 'My account' : 'Login / Sign up'} ];
  return `
  <div class="shop-wrap">
    <div class="shop-head">
      <div class="brand">${SCISSORS}<span class="brand-name" style="font-size:1rem;">${SHOP.tenantInfo.name}</span></div>
      <a href="/index.html" class="btn btn-outline btn-sm">Powered by Kinyozi OS</a>
    </div>
    <div class="shop-tabs">${tabs.map(t=>`<div class="shop-tab ${SHOP.tab===t.k?'active':''}" data-shoptab="${t.k}">${t.label}</div>`).join('')}</div>
    <div class="shop-body" id="shopBody">${window._shopBodyHTML || '<div class="empty">Loading…</div>'}</div>
  </div>`;
}

async function loadShopTab(tab){
  SHOP.tab = tab;
  window._shopBodyHTML = '<div class="empty">Loading…</div>';
  render();
  try {
    if (tab === 'book') window._shopBodyHTML = await buildBookTab();
    else if (tab === 'shop') window._shopBodyHTML = await buildShopTab();
    else window._shopBodyHTML = await buildAccountTab();
  } catch(e){ window._shopBodyHTML = `<div class="empty">${e.message}</div>`; }
  render();
}

async function buildBookTab(){
  const services = await api(`/public/${SHOP.slug}/services`);
  const staffList = await api(`/public/${SHOP.slug}/staff`);
  const b = SHOP.bookState;
  const slots = ['09:00','10:00','11:00','11:30','13:00','14:00','15:00','16:30'];

  if (b.confirmed) {
    const html = `<div class="confirm-box"><div class="check">✓</div><h2>You're booked!</h2>
      <p style="opacity:.7;">We'll see you on <b>${b.date} at ${b.time}</b>. A confirmation has been sent by email/WhatsApp.</p>
      <button class="btn btn-primary" data-action="book-reset">Book another</button></div>`;
    return html;
  }

  let inner = '';
  if (b.step === 1) {
    inner = `<div class="step-title mono" style="color:var(--red); font-size:.8rem; text-transform:uppercase;">Step 1 of 4</div><h2>Choose a service</h2>
      <div class="option-grid">${services.map(s=>`<button type="button" class="option-card ${b.serviceId===s.id?'selected':''}" data-action="book-service" data-id="${s.id}">
        <div class="oname">${s.name}</div><div class="osub">${s.category} · ${s.duration} min</div><div class="oprice">${money(s.price)}</div></button>`).join('')}</div>
      <button class="btn btn-primary" ${b.serviceId?'':'disabled'} data-action="book-next">Continue →</button>`;
  } else if (b.step === 2) {
    inner = `<div class="loc-toggle">
        <button class="${b.locationType==='salon'?'active':''}" data-action="book-loc" data-loc="salon">💈 In-salon</button>
        <button class="${b.locationType==='home'?'active':''}" data-action="book-loc" data-loc="home">🏠 Home service</button>
      </div>
      <h2>Choose your stylist</h2>
      <div class="option-grid">${staffList.map(s=>`<button type="button" class="option-card ${b.staffId===s.id?'selected':''}" data-action="book-staff" data-id="${s.id}">
        <div class="oname">${s.name}</div><div class="osub">${s.role} · ${s.specialty}</div></button>`).join('')}</div>
      ${b.locationType==='home'?`
        <div class="field"><label>Home address</label><input id="bkAddress" value="${b.address||''}"></div>
        <div class="field-row">
          <div class="field"><label>Pin latitude</label><input id="bkLat" value="${b.lat||''}" placeholder="-1.2921"></div>
          <div class="field"><label>Pin longitude</label><input id="bkLng" value="${b.lng||''}" placeholder="36.8219"></div>
        </div>
        <button class="btn btn-ghost btn-sm" data-action="use-my-location" style="margin-bottom:10px;">📍 Use my current location</button>
        ${(b.lat&&b.lng)?`<div class="hint"><a href="https://maps.google.com/?q=${b.lat},${b.lng}" target="_blank" style="color:var(--teal);">View pin on Google Maps →</a></div>`:''}
        <div class="upload-box"><div>ID copy required for home service (JPG, PNG or PDF)</div><input type="file" id="bkIdFile" accept="image/*,.pdf"></div>
      `:''}
      <div style="display:flex; gap:10px; margin-top:16px;"><button class="btn btn-ghost" data-action="book-back">← Back</button>
        <button class="btn btn-primary" ${b.staffId?'':'disabled'} data-action="book-next">Continue →</button></div>`;
  } else if (b.step === 3) {
    inner = `<h2>Pick a date &amp; time</h2>
      <div class="field"><label>Date</label><input type="date" id="bkDate" value="${b.date||''}"></div>
      <div class="hint" style="margin-bottom:14px;">Appointments need 12–48 hours' notice. Need something sooner? Choose a walk-in below (needs a free staff member, min. 4 hours' notice).</div>
      <div class="field"><label>Booking type</label><select id="bkType"><option value="appointment" ${b.bookingType==='appointment'?'selected':''}>Standard appointment</option><option value="walk_in" ${b.bookingType==='walk_in'?'selected':''}>Walk-in (soon)</option></select></div>
      <div class="slot-grid">${slots.map(t=>`<button type="button" class="slot ${b.time===t?'selected':''}" data-action="book-time" data-time="${t}">${t}</button>`).join('')}</div>
      <div style="display:flex; gap:10px;"><button class="btn btn-ghost" data-action="book-back">← Back</button><button class="btn btn-primary" ${b.time?'':'disabled'} data-action="book-next">Continue →</button></div>`;
  } else {
    const svc = services.find(s=>s.id===b.serviceId), st = staffList.find(s=>s.id===b.staffId);
    inner = `<h2>Confirm your booking</h2>
      ${!SHOP.customer ? `<div class="field-row"><div class="field"><label>Your name</label><input id="bkName"></div><div class="field"><label>Phone</label><input id="bkPhone"></div></div><div class="field"><label>Email (for confirmations)</label><input id="bkEmail" type="email"></div>` : ''}
      <div class="summary-card">
        <div class="summary-row"><span>Service</span><span>${svc?svc.name:''}</span></div>
        <div class="summary-row"><span>Stylist</span><span>${st?st.name:''}</span></div>
        <div class="summary-row"><span>Where</span><span>${b.locationType==='home'?'Home service':'In-salon'}</span></div>
        <div class="summary-row"><span>When</span><span>${b.date} · ${b.time}</span></div>
        <div class="summary-row"><span>Total</span><span>${svc?money(svc.price):''}</span></div>
      </div>
      <div id="bookErr"></div>
      <div style="display:flex; gap:10px; margin-top:20px;"><button class="btn btn-ghost" data-action="book-back">← Back</button><button class="btn btn-primary" data-action="book-confirm">Confirm booking</button></div>`;
  }
  return `<div style="display:flex; gap:6px; margin-bottom:28px;">${[1,2,3,4].map(n=>`<div style="flex:1; height:4px; border-radius:99px; background:${n<=b.step?'var(--red)':'var(--line)'};"></div>`).join('')}</div>${inner}`;
}

async function buildShopTab(){
  const products = await api(`/public/${SHOP.slug}/products`);
  const cart = SHOP.cart;
  const cartCount = Object.values(cart).reduce((a,c)=>a+c.qty,0);
  const cartTotal = Object.values(cart).reduce((a,c)=>a+c.qty*c.price,0);
  return `
  <h2>Beauty products</h2>
  <div class="product-grid">
    ${products.map(p=>`<div class="product-card">
      <div class="product-thumb">${initials(p.name)}</div>
      <div style="font-weight:800;">${p.name}</div>
      <div style="font-size:.8rem; opacity:.6;">${p.category} · ${p.stock} in stock</div>
      <div class="mono" style="font-weight:700; color:var(--teal);">${money(p.price)}</div>
      <div style="display:flex; gap:8px; align-items:center;">
        <input type="number" class="qty-input" id="qty-${p.id}" value="1" min="1" max="${p.stock}">
        <button class="btn btn-dark-outline btn-sm" data-action="add-to-cart" data-id="${p.id}" data-name="${p.name}" data-price="${p.price}">Add</button>
      </div>
    </div>`).join('') || '<div class="empty">No products listed yet.</div>'}
  </div>
  ${cartCount ? `<div class="cart-bar"><span>${cartCount} item(s) — ${money(cartTotal)}</span><button class="btn btn-gold btn-sm" data-action="checkout-cart">Checkout with M-Pesa →</button></div>` : ''}
  <div id="checkoutModalRoot"></div>`;
}

async function buildAccountTab(){
  if (SHOP.customer) {
    const [report, appts, orders] = await Promise.all([
      api('/customer/report', { token: SHOP.customerToken }),
      api('/customer/appointments', { token: SHOP.customerToken }),
      api('/customer/orders', { token: SHOP.customerToken }),
    ]);
    return `
    <h2>My account</h2>
    <div class="panel"><div class="panel-head"><h3>My report</h3></div>
      <div class="kpi-grid">
        <div class="kpi"><div class="lbl">Total visits</div><div class="val">${report.totalVisits}</div></div>
        <div class="kpi"><div class="lbl">Spent on services</div><div class="val">${money(report.totalSpentOnServices)}</div></div>
        <div class="kpi"><div class="lbl">Spent on products</div><div class="val">${money(report.totalSpentOnProducts)}</div></div>
        <div class="kpi"><div class="lbl">Favorite service</div><div class="val" style="font-size:1rem;">${report.favoriteService||'—'}</div></div>
      </div>
    </div>
    <div class="panel"><div class="panel-head"><h3>My appointments</h3></div>
      ${appts.length?`<table><thead><tr><th>Date</th><th>Service</th><th>Status</th><th></th></tr></thead><tbody>
        ${appts.map(a=>`<tr><td class="mono">${a.date} ${a.time}</td><td>${a.service_name||'—'}</td><td><span class="pill pill-${a.status}">${a.status}</span></td>
          <td class="row-actions">${(a.status==='pending'||a.status==='confirmed')?`<button class="icon-btn" data-action="cancel-my-appt" data-id="${a.id}">Cancel</button>`:''}</td></tr>`).join('')}
      </tbody></table>`:`<div class="empty">No appointments yet — book one!</div>`}
    </div>
    <div class="panel"><div class="panel-head"><h3>My orders</h3></div>
      ${orders.length?`<table><thead><tr><th>Date</th><th>Items</th><th>Total</th><th>Status</th></tr></thead><tbody>
        ${orders.map(o=>`<tr><td class="mono">${o.date}</td><td>${o.items.map(i=>i.name+' ×'+i.qty).join(', ')}</td><td class="mono">${money(o.total)}</td><td><span class="pill pill-${o.status}">${o.status.replace('_',' ')}</span></td></tr>`).join('')}
      </tbody></table>`:`<div class="empty">No orders yet.</div>`}
    </div>
    <button class="btn btn-ghost" data-action="customer-logout">Log out</button>`;
  }
  const mode = window._custAuthMode || 'signup';
  return `
  <h2>${mode==='signup'?'Create your account':'Log in'}</h2>
  <div class="auth-tabs" style="max-width:340px;">
    <div class="auth-tab ${mode==='signup'?'active':''}" data-custauthmode="signup">Sign up</div>
    <div class="auth-tab ${mode==='login'?'active':''}" data-custauthmode="login">Log in</div>
  </div>
  <div id="custAuthError"></div>
  ${mode==='signup' ? `
    <div class="field"><label>Full name</label><input id="cName"></div>
    <div class="field"><label>Email (for confirmations)</label><input id="cEmail" type="email"></div>
    <div class="field"><label>Phone (for WhatsApp updates)</label><input id="cPhone"></div>
    <div class="field"><label>Password</label><input id="cPass" type="password"></div>
    <button class="btn btn-primary" id="custSignupBtn">Create account</button>
  ` : `
    <div class="field"><label>Email</label><input id="cEmailL" type="email"></div>
    <div class="field"><label>Password</label><input id="cPassL" type="password"></div>
    <button class="btn btn-primary" id="custLoginBtn">Log in</button>
  `}`;
}

/* ================= HELPERS + EVENT BINDING ================= */
function val(id){ const el = document.getElementById(id); return el ? el.value.trim() : ''; }

function bindEvents(){
  document.querySelectorAll('[data-go]').forEach(el => el.onclick = e => { e.preventDefault(); go(el.getAttribute('data-go')); });
  document.querySelectorAll('[data-scroll]').forEach(el => el.onclick = e => { e.preventDefault(); const t=document.getElementById(el.getAttribute('data-scroll')); if(t) t.scrollIntoView({behavior:'smooth'}); });
  document.querySelectorAll('[data-authmode]').forEach(el => el.onclick = () => { window._ownerAuthMode = el.getAttribute('data-authmode'); render(); });
  document.querySelectorAll('[data-custauthmode]').forEach(el => el.onclick = () => { window._custAuthMode = el.getAttribute('data-custauthmode'); render(); });
  document.querySelectorAll('[data-ownertab]').forEach(el => el.onclick = () => loadOwnerTab(el.getAttribute('data-ownertab')));
  document.querySelectorAll('[data-stafftab]').forEach(el => el.onclick = () => loadStaffTab(el.getAttribute('data-stafftab')));
  document.querySelectorAll('[data-shoptab]').forEach(el => el.onclick = () => loadShopTab(el.getAttribute('data-shoptab')));

  const modalBackdrop = document.querySelector('.modal-backdrop');
  if (modalBackdrop) modalBackdrop.onclick = e => { if (e.target === modalBackdrop) closeModal(); };
  document.querySelectorAll('[data-action="close-modal"]').forEach(el => el.onclick = closeModal);

  // ---- Owner auth ----
  const ownerSignup = document.getElementById('ownerSignupBtn');
  if (ownerSignup) ownerSignup.onclick = async () => {
    try {
      const r = await api('/auth/signup', { method:'POST', body:{ shopName:val('ownShop'), ownerName:val('ownName'), email:val('ownEmail'), password:val('ownPass') }});
      OWNER.token = r.token; OWNER.tenant = r.tenant; OWNER.status = r.status;
      localStorage.setItem('kinyozi_owner_token', r.token);
      OWNER.tab='overview'; go('owner'); loadOwnerTab('overview');
    } catch(e){ document.getElementById('ownerAuthError').innerHTML = `<div class="error-box">${e.message}</div>`; }
  };
  const ownerLogin = document.getElementById('ownerLoginBtn');
  if (ownerLogin) ownerLogin.onclick = async () => {
    try {
      const r = await api('/auth/login', { method:'POST', body:{ email:val('ownEmailL'), password:val('ownPassL') }});
      OWNER.token = r.token; OWNER.tenant = r.tenant; OWNER.status = r.status;
      localStorage.setItem('kinyozi_owner_token', r.token);
      OWNER.tab='overview'; go('owner'); loadOwnerTab('overview');
    } catch(e){ document.getElementById('ownerAuthError').innerHTML = `<div class="error-box">${e.message}</div>`; }
  };
  const ownerLogout = document.querySelector('[data-action="owner-logout"]');
  if (ownerLogout) ownerLogout.onclick = () => { OWNER = { token:null, tenant:null, status:null, tab:'overview', data:{} }; localStorage.removeItem('kinyozi_owner_token'); go('landing'); };
  const showUpgrade = document.querySelector('[data-action="show-upgrade"]');
  if (showUpgrade) showUpgrade.onclick = modalUpgrade;

  // owner action buttons (delegated where needed)
  const actions = {
    'modal-new-appt': modalNewAppt, 'modal-new-staff': modalNewStaff, 'modal-new-service': modalNewService,
    'modal-new-product': modalNewProduct, 'modal-new-item': modalNewItem, 'modal-new-invite': modalNewInvite,
    'modal-instore-sale': modalInstoreSale, 'modal-run-payroll': modalRunPayroll,
  };
  document.querySelectorAll('[data-action]').forEach(el => {
    const act = el.getAttribute('data-action');
    if (actions[act]) { el.onclick = e => { e.preventDefault(); actions[act](); }; return; }
    if (act === 'appt-status') el.onclick = async () => { try { await api(`/appointments/${el.dataset.id}/status`, {method:'POST', token:OWNER.token, body:{status:el.dataset.status}}); toast('Updated'); loadOwnerTab('appointments'); } catch(e){ toast(e.message,true); } };
    if (act === 'staff-delete') el.onclick = async () => { await api('/staff/'+el.dataset.id, {method:'DELETE', token:OWNER.token}); toast('Removed'); loadOwnerTab('staff'); };
    if (act === 'staff-reset-pass') el.onclick = async () => { try { const r = await api(`/staff/${el.dataset.id}/reset-password`, {method:'POST', token:OWNER.token}); toast('New password: '+r.tempPassword); } catch(e){ toast(e.message,true);} };
    if (act === 'service-delete') el.onclick = async () => { await api('/services/'+el.dataset.id, {method:'DELETE', token:OWNER.token}); toast('Removed'); loadOwnerTab('services'); };
    if (act === 'product-delete') el.onclick = async () => { await api('/products/'+el.dataset.id, {method:'DELETE', token:OWNER.token}); toast('Removed'); loadOwnerTab('products'); };
    if (act === 'restock') el.onclick = async () => { await api(`/inventory/${el.dataset.id}/restock`, {method:'POST', token:OWNER.token, body:{qty:5}}); toast('Stock updated'); loadOwnerTab('inventory'); };
    if (act === 'copy-share-link') el.onclick = () => { navigator.clipboard.writeText(document.getElementById('shareLink').value); toast('Link copied'); };
    if (act === 'view-payroll') el.onclick = () => modalViewPayroll(el.dataset.id);
    if (act === 'edit-pay') el.onclick = () => modalEditPay(el.dataset.id, el.dataset.base, el.dataset.comm);
    if (act === 'do-upgrade') el.onclick = async () => { try { const r = await api('/auth/upgrade', {method:'POST', token:OWNER.token, body:{plan:el.dataset.plan}}); OWNER.status = r.status; closeModal(); toast('Plan upgraded'); render(); } catch(e){ toast(e.message,true);} };
  });
  const apptDateFilter = document.getElementById('apptDateFilter');
  if (apptDateFilter) apptDateFilter.onchange = e => { window._apptFilterDate = e.target.value; loadOwnerTab('appointments'); };
  document.querySelectorAll('[data-action="report-range"]').forEach(el => el.onclick = () => { window._reportRange = el.getAttribute('data-range'); loadOwnerTab('reports'); });

  // ---- Staff auth + actions ----
  const staffLogin = document.getElementById('staffLoginBtn');
  if (staffLogin) staffLogin.onclick = async () => {
    try {
      const r = await api('/staff-portal/login', { method:'POST', body:{ email:val('stEmail'), password:val('stPass') }});
      STAFF.token = r.token; STAFF.staff = r.staff; STAFF.shop = r.shop;
      localStorage.setItem('kinyozi_staff_token', r.token);
      STAFF.tab='today'; go('staff'); loadStaffTab('today');
    } catch(e){ document.getElementById('staffAuthError').innerHTML = `<div class="error-box">${e.message}</div>`; }
  };
  const staffLogout = document.querySelector('[data-action="staff-logout"]');
  if (staffLogout) staffLogout.onclick = () => { STAFF = { token:null, staff:null, shop:null, tab:'today' }; localStorage.removeItem('kinyozi_staff_token'); go('landing'); };
  const clockIn = document.querySelector('[data-action="clock-in"]');
  if (clockIn) clockIn.onclick = async () => { try { await api('/staff-portal/clock-in', {method:'POST', token:STAFF.token}); toast('Clocked in'); loadStaffTab('today'); } catch(e){ toast(e.message,true);} };
  const clockOut = document.querySelector('[data-action="clock-out"]');
  if (clockOut) clockOut.onclick = async () => { try { await api('/staff-portal/clock-out', {method:'POST', token:STAFF.token}); toast('Clocked out'); loadStaffTab('today'); } catch(e){ toast(e.message,true);} };
  document.querySelectorAll('[data-action="staff-appt-status"]').forEach(el => el.onclick = async () => { await api(`/staff-portal/appointments/${el.dataset.id}/status`, {method:'POST', token:STAFF.token, body:{status:el.dataset.status}}); toast('Updated'); loadStaffTab('today'); });

  // ---- Customer/shop actions ----
  document.querySelectorAll('[data-action="book-service"]').forEach(el => el.onclick = () => { SHOP.bookState.serviceId = el.dataset.id; loadShopTab('book'); });
  document.querySelectorAll('[data-action="book-staff"]').forEach(el => el.onclick = () => { SHOP.bookState.staffId = el.dataset.id; loadShopTab('book'); });
  document.querySelectorAll('[data-action="book-loc"]').forEach(el => el.onclick = () => { SHOP.bookState.locationType = el.dataset.loc; loadShopTab('book'); });
  document.querySelectorAll('[data-action="book-time"]').forEach(el => el.onclick = () => { SHOP.bookState.time = el.dataset.time; loadShopTab('book'); });
  const bookBack = document.querySelector('[data-action="book-back"]');
  if (bookBack) bookBack.onclick = () => { SHOP.bookState.step = Math.max(1, SHOP.bookState.step-1); loadShopTab('book'); };
  const bookNext = document.querySelector('[data-action="book-next"]');
  if (bookNext) bookNext.onclick = () => {
    if (SHOP.bookState.step===2) { SHOP.bookState.address = val('bkAddress'); SHOP.bookState.lat = val('bkLat'); SHOP.bookState.lng = val('bkLng'); const f = document.getElementById('bkIdFile'); SHOP.idFile = f && f.files[0] ? f.files[0] : SHOP.idFile; }
    if (SHOP.bookState.step===3) { SHOP.bookState.date = val('bkDate') || todayStr(); SHOP.bookState.bookingType = val('bkType'); }
    SHOP.bookState.step++; loadShopTab('book');
  };
  const useLoc = document.querySelector('[data-action="use-my-location"]');
  if (useLoc) useLoc.onclick = () => { navigator.geolocation && navigator.geolocation.getCurrentPosition(pos => { document.getElementById('bkLat').value = pos.coords.latitude.toFixed(5); document.getElementById('bkLng').value = pos.coords.longitude.toFixed(5); }, () => toast('Could not get location', true)); };
  const bookConfirm = document.querySelector('[data-action="book-confirm"]');
  if (bookConfirm) bookConfirm.onclick = async () => {
    const b = SHOP.bookState;
    try {
      const fd = new FormData();
      fd.append('serviceId', b.serviceId); fd.append('staffId', b.staffId); fd.append('date', b.date); fd.append('time', b.time);
      fd.append('bookingType', b.bookingType); fd.append('locationType', b.locationType);
      if (b.locationType==='home'){ fd.append('address', b.address||''); fd.append('lat', b.lat||''); fd.append('lng', b.lng||''); if (SHOP.idFile) fd.append('idDocument', SHOP.idFile); }
      let resp;
      if (SHOP.customer) {
        resp = await fetch('/api/customer/appointments', { method:'POST', headers:{ Authorization:'Bearer '+SHOP.customerToken }, body: fd });
      } else {
        fd.append('name', val('bkName')); fd.append('phone', val('bkPhone')); fd.append('email', val('bkEmail'));
        resp = await fetch(`/api/public/${SHOP.slug}/book`, { method:'POST', body: fd });
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not book');
      SHOP.bookState.confirmed = true; loadShopTab('book');
    } catch(e){ document.getElementById('bookErr').innerHTML = `<div class="error-box">${e.message}</div>`; }
  };
  const bookReset = document.querySelector('[data-action="book-reset"]');
  if (bookReset) bookReset.onclick = () => { SHOP.bookState = { step:1, serviceId:null, staffId:null, date:null, time:null, locationType:'salon', bookingType:'appointment' }; SHOP.idFile=null; loadShopTab('book'); };
  document.querySelectorAll('[data-action="cancel-my-appt"]').forEach(el => el.onclick = async () => { await api(`/customer/appointments/${el.dataset.id}/cancel`, {method:'POST', token:SHOP.customerToken}); toast('Cancelled'); loadShopTab('account'); });

  document.querySelectorAll('[data-action="add-to-cart"]').forEach(el => el.onclick = () => {
    const id = el.dataset.id, name = el.dataset.name, price = Number(el.dataset.price);
    const qty = Number(document.getElementById('qty-'+id).value) || 1;
    SHOP.cart[id] = { id, name, price, qty };
    toast(name + ' added to cart'); loadShopTab('shop');
  });
  const checkoutBtn = document.querySelector('[data-action="checkout-cart"]');
  if (checkoutBtn) checkoutBtn.onclick = () => openCheckoutModal();

  // customer auth
  const custSignup = document.getElementById('custSignupBtn');
  if (custSignup) custSignup.onclick = async () => {
    try {
      const r = await api('/customer/signup', { method:'POST', body:{ shopSlug:SHOP.slug, name:val('cName'), email:val('cEmail'), phone:val('cPhone'), password:val('cPass') }});
      SHOP.customerToken = r.token; SHOP.customer = r.customer;
      localStorage.setItem('kinyozi_customer_token_'+SHOP.slug, r.token);
      toast('Account created'); loadShopTab('account');
    } catch(e){ document.getElementById('custAuthError').innerHTML = `<div class="error-box">${e.message}</div>`; }
  };
  const custLogin = document.getElementById('custLoginBtn');
  if (custLogin) custLogin.onclick = async () => {
    try {
      const r = await api('/customer/login', { method:'POST', body:{ shopSlug:SHOP.slug, email:val('cEmailL'), password:val('cPassL') }});
      SHOP.customerToken = r.token; SHOP.customer = r.customer;
      localStorage.setItem('kinyozi_customer_token_'+SHOP.slug, r.token);
      toast('Welcome back'); loadShopTab('account');
    } catch(e){ document.getElementById('custAuthError').innerHTML = `<div class="error-box">${e.message}</div>`; }
  };
  const custLogout = document.querySelector('[data-action="customer-logout"]');
  if (custLogout) custLogout.onclick = () => { SHOP.customer=null; SHOP.customerToken=null; localStorage.removeItem('kinyozi_customer_token_'+SHOP.slug); loadShopTab('account'); };
}

function openCheckoutModal(){
  const items = Object.values(SHOP.cart);
  const total = items.reduce((a,c)=>a+c.qty*c.price,0);
  document.getElementById('checkoutModalRoot').innerHTML = `<div class="modal-backdrop" data-action="close-checkout"><div class="modal" data-stop>
    <h3>Checkout — ${money(total)}</h3>
    ${!SHOP.customer ? `<div class="field"><label>Your name</label><input id="coName"></div><div class="field"><label>Phone (M-Pesa)</label><input id="coPhone"></div><div class="field"><label>Email</label><input id="coEmail" type="email"></div>` : `<div class="field"><label>M-Pesa phone</label><input id="coPhone" value="${SHOP.customer.phone||''}"></div>`}
    <div id="checkoutErr"></div>
    <div class="modal-actions"><button class="btn btn-ghost" id="closeCheckout">Cancel</button><button class="btn btn-gold" id="payNow">Pay with M-Pesa →</button></div>
  </div></div>`;
  document.getElementById('closeCheckout').onclick = () => { document.getElementById('checkoutModalRoot').innerHTML=''; };
  document.getElementById('payNow').onclick = async () => {
    try {
      const payload = { items: items.map(i=>({productId:i.id, qty:i.qty})) };
      let r;
      if (SHOP.customer) { payload.mpesaPhone = val('coPhone'); r = await api('/customer/orders', {method:'POST', token:SHOP.customerToken, body:payload}); }
      else { payload.name = val('coName'); payload.phone = val('coPhone'); payload.email = val('coEmail'); r = await api(`/public/${SHOP.slug}/orders`, {method:'POST', body:payload}); }
      SHOP.cart = {}; document.getElementById('checkoutModalRoot').innerHTML='';
      toast('Payment confirmed — ref ' + r.mpesaRef); loadShopTab('shop');
    } catch(e){ document.getElementById('checkoutErr').innerHTML = `<div class="error-box">${e.message}</div>`; }
  };
}
