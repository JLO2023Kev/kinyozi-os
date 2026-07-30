# Kinyozi OS

A complete SaaS system for Kenyan kinyozi (barbershops) and salons: booking, staff/HR,
payroll, inventory, a beauty-product shop, and a customer-facing portal — front end and
back end, working end to end.

## What's inside

**Owner dashboard** — overview, appointments, staff, services, clients, products,
orders/e-commerce (online vs in-store split), inventory, invite-a-client links, HR &
payroll, and full reporting.

**Employee portal** (separate login) — today's schedule, mark appointments done, clock
in/out, and a live earnings view (base salary + commission).

**HR & Payroll** — set base salary + commission % per staff member, track daily
attendance, and generate payroll runs that calculate real pay from completed
appointments.

**Customer portal** (one per shop, at `yourdomain.com?shop=your-shop-slug`) — clients
sign up, book in-salon or home service, reschedule/cancel within policy, see their own
visit history and spend ("my report"), and browse & buy beauty products online with
end-to-end M-Pesa checkout. Guests can also book or buy without an account.

**Automation** — email + WhatsApp confirmations, reminders (cron job every 15 min),
and a daily low-stock digest, all wired through `server/notify.js`.

**Business rules (enforced server-side, not just in the UI)**:
- Standard appointments: 12–48 hours' notice
- Reschedules: at least 6 hours before the original slot
- Walk-ins: at least 4 hours' notice, and only if a staff member is actually free
- All three numbers live in `server/bookingRules.js` if you want to retune them.

**Plans** — 90-day free trial (1 staff login), then Solo (999/mo), Shop (2,499/mo, up
to 10 logins), Chain (custom). Seat limits and trial expiry are enforced by the API
itself (`server/auth.js`), not just hidden in the UI.

## Stack

Node.js + Express, SQLite (`better-sqlite3`, file-based — no external database to
provision), JWT auth (three separate token types: owner, staff, customer), `bcryptjs`,
`multer` for ID-copy uploads, `node-cron` for scheduled automation, `nodemailer` for
real email once you add SMTP credentials.

## Run it locally

```bash
npm install
cp .env.example .env      # optional — works without it
npm start
```

Open `http://localhost:3000`. Sign up as an owner, then open the same URL with
`?shop=your-shop-slug` (shown on your dashboard's Overview and Invites tabs) in another
tab/incognito window to see the customer side.

## Going live — step by step (Render.com, free tier, ~10 minutes)

I can't deploy this to a public URL on your behalf from here — that needs your own
hosting account and, for real payments/WhatsApp, your own provider credentials. Here's
the fastest path:

1. **Push this folder to a GitHub repo** (Render deploys from GitHub).
2. Go to [render.com](https://render.com) → New → **Web Service** → connect the repo.
3. Settings: Build command `npm install`, Start command `npm start`, plan **Free**.
4. Add a **persistent disk** (Render → your service → Disks → Add Disk, mount path
   `/opt/render/project/src/data`) so your database and uploaded ID copies survive
   restarts. Set `DATA_DIR` and `UPLOAD_DIR` env vars to match if you change the mount
   path.
5. Add environment variables from `.env.example` — at minimum set `JWT_SECRET` to a
   long random string, and `PUBLIC_URL` to the `https://your-app.onrender.com` URL
   Render gives you.
6. Deploy. Your app is now live at that URL — that's what you share as your shop's
   booking/shop link (`?shop=your-slug`), and what you point a custom domain at from
   Render's Settings → Custom Domains if you own one.

Railway, Fly.io, or a small VPS work the same way — install Node 18+, run `npm install
&& npm start`, and make sure the data folder is on persistent storage.

## Wiring up the real integrations

Everything below runs in **simulated mode** out of the box so you can test end to end
immediately. Nothing needs code changes to go live — just add credentials:

- **Email**: set `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` in `.env` (any
  provider — Gmail app password, Zoho, SendGrid, Mailgun all work).
- **WhatsApp**: set `WHATSAPP_API_URL` / `WHATSAPP_API_TOKEN` to a Twilio WhatsApp or
  Meta Cloud API endpoint. Until then, a `wa.me` click-to-chat link is generated so
  staff can still send the message by hand.
- **M-Pesa**: checkout currently simulates an STK push and instantly "confirms"
  payment (`server/routes/customer.js` and `server/routes/public.js`, search for
  `Simulated M-Pesa`). Swap that block for a real Safaricom Daraja API call once you
  have a paybill/till number and API credentials.
- **Billing** (Solo/Shop/Chain upgrades): `POST /api/auth/upgrade` currently activates
  a plan immediately for testing. Wire your M-Pesa recurring charge or Stripe webhook
  to call that same endpoint after a successful payment.

## A note on the free uploads folder

ID copies for home-service verification are stored in `/uploads` and currently served
statically for staff to review. Before going fully live, put this behind owner-only
auth (e.g. proxy `/uploads` through an authenticated route) rather than leaving it as a
public static folder, since it can contain identity documents.

## Project layout

```
server/
  index.js          — Express app entry point
  db.js              — SQLite schema
  auth.js            — owner auth + plan/trial logic
  customerAuth.js     — customer-portal auth
  staffAuth.js        — employee-portal auth
  bookingRules.js     — the 12–48h / 6h / 4h policy engine
  notify.js           — email/WhatsApp sending (real or simulated)
  scheduler.js        — cron jobs: reminders, low-stock digest
  routes/             — one file per resource (appointments, staff, products, orders…)
public/
  index.html, app.js, styles.css  — the entire front end (single-page, vanilla JS)
```
