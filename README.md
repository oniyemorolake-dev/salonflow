# SalonFlow — Phase 3 Prototype

**Live demo:** https://salonflow-one.vercel.app (API: https://salonflow-api-b70a.onrender.com/api/health)
The live API runs in demo mode (in-memory database), so data resets when Render
restarts it or it sleeps after about 15 minutes idle. The first visit after a sleep takes about 30–60 seconds.

Minimal **working** local prototype for the SAIT pre-capstone project (Group 9).
Built from scratch for the Phase 3 presentation. It is a starter, not a finished
product: Login, Dashboard, Clock In / Out, Clients, and Payroll all work end to
end, and every clock-in, client, visit, and payroll figure is really saved and
retrieved — nothing is hard-coded in the UI.

## Stack (matches the approved architecture doc)

| Layer | Choice | Hosting |
| --- | --- | --- |
| Frontend | React (Vite) | Vercel (free tier) |
| Backend | Node.js + Express REST API | Render (free tier) |
| Database | PostgreSQL | Supabase (free tier) |
| Auth | bcrypt password hashing + JWT sessions, inside the Express API | — |

All free tier. No paid service is used anywhere.

## Demo logins

| Role | Email | Password |
| --- | --- | --- |
| Owner | ruth@intshi.ca | owner123 |
| Staff | morolake@intshi.ca | staff123 |

Demo only — change these passwords before any real use. The seed data also
includes 3 clients, 2 visits, loyalty records, 2 rebooking reminders, and one
open pay period (Dec 1–14, 2026).

## Project layout

```
prototype/
├── schema.sql            # the 9 core tables (users, clients, shifts, shift_tasks,
│                         # pay_periods, payroll_entries, visits, loyalty, reminders)
│                         # + salon_settings and activity_log (Admin console)
│                         # + Supabase-only section: one-open-shift index, Row Level Security
├── seed.sql              # demo users, clients, visits, loyalty, reminders, pay period
├── README.md             # this file
├── render.yaml           # Render blueprint for the API (free tier)
├── backend/              # Express API (port 5000)
│   ├── server.js         # all routes
│   ├── db.js             # Postgres (Supabase) or in-memory demo DB
│   ├── auth.js           # JWT + role checks
│   ├── .env.example      # copy to .env
│   └── package.json
└── frontend/             # React + Vite app (port 5173)
    ├── src/
    │   ├── App.jsx
    │   ├── api.js
    │   ├── styles.css
    │   └── screens/      # Login, Dashboard, ClockInOut, Timesheets, Clients,
    │                     # Payroll, Profile, Settings, Admin
    ├── vercel.json       # Vercel build settings
    ├── .env.example      # copy to .env
    └── package.json
```

## What's in the app

| Screen | Who | What you can do |
| --- | --- | --- |
| Login | everyone | Remember me, Forgot password help |
| Dashboard | everyone | My Tasks, Hours Worked, Estimated Pay, Clock In/Out button, rebooking reminders. The owner also sees who is on shift now and the open pay period |
| Clock In / Out | everyone | Enter the rotating **clock-in code**, start or end a shift, log tasks against clients |
| Clock code | owner | The 6-digit code that changes every 60 s, for a front-desk tablet. Full screen, New code now |
| Timesheets | everyone | Your own shifts (owner: everyone's, filter by staff/date, **edit a shift**). ⬇ CSV |
| Clients | everyone | Search, add, edit, visit history, loyalty points. ⬇ CSV |
| Payroll | owner | Pay periods, hours × rate per staff, approve, **close**. ⬇ CSV, ⬇ printable payslip per staff |
| Admin → Staff | owner | Search and filter, on-shift-now status, last login and last shift, add, edit, reset password, deactivate/reactivate (with confirmations). ⬇ CSV |
| Admin → staff page | owner | One person's shifts (edit), tasks, payroll history, payslips. ⬇ timesheet CSV |
| Admin → Activity log | owner | Who changed what and when (staff, shifts, payroll, clients, settings). ⬇ CSV |
| Admin → Salon settings | owner | Salon name, time zone, loyalty points per visit, automatic rebooking reminder (weeks), clock-in code on/off |

**Clock-in code (anti buddy-punching).** Staff must type the code on the
salon's screen to clock in or out, so they have to be there. The code is
HMAC-based like an authenticator app (secret stays on the server), changes
every 60 s, works once per person, and 5 wrong tries lock that person out for
5 minutes. "New code now" kills every earlier code.

**PWA.** SalonFlow installs like an app (Install app button in Chrome/Edge/
Android, or Share → Add to Home Screen on iPhone). It has a home-screen icon,
opens full screen, and has shortcuts to Clock In/Out and Clients. A service
worker caches the app shell for a fast, offline-capable start, but never
caches API data (pay, shifts, clock codes are always live).

Rules worth knowing:
- Deactivated staff are signed out right away and cannot log in. Their shifts and pay history are kept.
- Role changes take effect on the next click, with no new login needed.
- Shifts in an approved or closed pay period are locked and can't be edited.
- Saving a visit adds loyalty points and (if switched on) a rebooking reminder N weeks later.
- CSV files open in Excel or Google Sheets. Payslips open in a new tab: print them or Save as PDF (allow pop-ups).

## Quick start — no Supabase needed (demo mode)

The backend runs an in-memory PostgreSQL database when `DATABASE_URL` is not
set, loaded with `schema.sql` + `seed.sql` at startup. Data resets when the
server restarts — that is fine for the demo.

```bash
# 1. Backend
cd backend
npm install
npm start            # http://localhost:5000

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev          # http://localhost:5173
```

Open http://localhost:5173 and log in with a demo account above. Try it:
log in as staff → Clock In → add a task → Clock Out → check Payroll as the
owner (ruth@intshi.ca) to see the hours and gross pay.

## Full setup — with Supabase (for the real database)

1. Create a free project at https://supabase.com (no card needed).
2. In the Supabase dashboard, open the **SQL Editor** and run the contents of
   `schema.sql`, then the contents of `seed.sql` (in that order). Run
   `seed.sql` only once: running it again duplicates the demo clients.
   `schema.sql` also turns on Row Level Security for every table. The backend
   connects to Postgres directly, so it is not affected, but Supabase's public
   REST API can read nothing.
3. Copy the connection string: **Connect → Session pooler** (URI format, port
   5432). Use the pooler, not the direct connection: Render's free tier has no
   IPv6, and Supabase's direct connection is IPv6-only. It looks like:
   `postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`
4. In `backend/`, copy `.env.example` to `.env` and set:
   ```
   PORT=5000
   DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
   JWT_SECRET=<a long random string>
   ```
5. In `frontend/`, copy `.env.example` to `.env` if the API is not on
   `http://localhost:5000`:
   ```
   VITE_API_URL=http://localhost:5000
   ```
6. Start both servers as in the quick start. The backend now reads and writes
   the Supabase database, so data persists between restarts.

## Deploy (free tier): Supabase → Render → Vercel

1. **Database:** set up Supabase as in the section above.
2. **API on Render:** push this folder to GitHub. In Render, choose **New →
   Blueprint** and pick the repo. Render reads `render.yaml`, creates
   `salonflow-api` and generates `JWT_SECRET` for you. When it asks, paste
   `DATABASE_URL` (the Supabase session-pooler URI) and leave `CORS_ORIGIN`
   empty for now. Check that `https://<your-api>.onrender.com/api/health`
   returns `{"ok":true}`.
3. **Frontend on Vercel:** choose **Add New → Project**, import the same repo
   and set **Root Directory** to `frontend`. Add the env var
   `VITE_API_URL=https://<your-api>.onrender.com`, then deploy.
4. **Lock CORS:** back in Render, set `CORS_ORIGIN` to the Vercel URL (for
   example `https://salonflow.vercel.app`) and save. Render redeploys.
5. **Change the demo passwords:** log in as the owner, open Admin, and give
   both accounts new passwords.

Notes: Render's free tier sleeps after about 15 minutes idle, so the first
request after that takes around 30–60 seconds. With `NODE_ENV=production`,
the API refuses to start if `JWT_SECRET` is missing.

## API endpoints

Base: `http://localhost:5000/api`. All routes except login need a
`Authorization: Bearer <token>` header.

| Method & path | Who | What |
| --- | --- | --- |
| POST /auth/login | anyone | Log in, get a JWT |
| POST /auth/logout | logged in | Log out (frontend deletes the token) |
| GET /staff | owner | List staff |
| POST /staff | owner | Create staff / owner account |
| GET /staff/:id | owner | One staff member + their payroll history |
| PUT /staff/:id | owner | Update name, rate, role, `active` (deactivate/reactivate), optional `password` reset |
| POST /shifts/clock-in | staff | Start a shift (one open shift at a time) |
| POST /shifts/:id/clock-out | staff (own) | End a shift |
| GET /shifts | staff (own) / owner (all) | List shifts with their tasks, optional ?user=&from=&to= (dates inclusive) |
| PUT /shifts/:id | owner | Fix a shift's clock-in / clock-out (locked once its pay period is approved) |
| POST /shifts/:id/tasks | staff (own) | Log a task in a shift |
| GET /pay-periods | owner | List pay periods |
| POST /pay-periods | owner | Open a pay period |
| GET /pay-periods/:id/summary | owner | Hours + gross pay per staff member (frozen once approved) |
| POST /pay-periods/:id/approve | owner | Calculate final figures and approve the period |
| POST /pay-periods/:id/close | owner | Close an approved period (final) |
| GET /clients | staff, owner | List / search clients (?q=) |
| POST /clients | staff, owner | Add a client |
| GET / PUT /clients/:id | staff, owner | View / update a client |
| GET / POST /clients/:id/visits | staff, owner | Visit history / add a visit |
| GET / PUT /clients/:id/loyalty | staff, owner | Loyalty points & visit count |
| GET /reminders | staff, owner | Pending rebooking reminders |
| PUT /reminders/:id | staff, owner | Mark a reminder done |
| GET /settings | staff, owner | Salon settings |
| PUT /settings | owner | Update salon name, time zone, points per visit, rebook weeks |
| GET /activity | owner | Activity log (?limit=) |
| GET /clock-code | owner | Current clock-in code + seconds left |
| POST /clock-code/regenerate | owner | New secret: earlier codes stop working |

`POST /shifts/clock-in` and `POST /shifts/:id/clock-out` take `{ "code": "123456" }`
when the clock-in code is switched on.

## What was verified (Dec 7, 2026)

- 122 automated API checks (66 core + 41 Admin console + 15 clock-in code) pass **in demo mode
  (pg-mem)** and **against a real PostgreSQL 16 server** with `DATABASE_URL` set. They cover auth (401/403),
  staff management, clock in/out (including two clock-ins at the same moment),
  tasks, own-shift rules, payroll math, approval, clients, visits, loyalty
  and reminders.
- `schema.sql` + `seed.sql` run cleanly on PostgreSQL 16, with RLS on for all
  9 tables.
- Pay-period days follow the salon's local calendar: a 6–8 pm shift on Dec 14
  counts in the Dec 1–14 period even though it is Dec 15 in UTC.
- Browser walkthrough (Chrome): staff login without Remember Me (session only),
  Forgot Password help, dashboard cards, Clock In from Quick actions, log a
  task, clock out, Timesheets, edit a client, add a visit (+10 points),
  Profile, Settings sign-out. Then owner login with Remember Me (survives
  reload), owner dashboard, payroll approval, password reset in Admin, and the
  mobile layout.
- Admin console walkthrough (Chrome): search, add staff, promote with
  confirmation, deactivate (then the login is refused), fix a forgotten
  clock-out, locked shift after approval, approve → close, salon settings,
  activity log, and every download (staff, timesheet, payroll, clients and
  activity CSVs, payslip).
- `NODE_ENV=production` without `JWT_SECRET` refuses to start; `CORS_ORIGIN`
  blocks other origins.

## What was NOT tested live

- **A hosted Supabase project** has not been created yet. The same SQL and
  code path ran against a real PostgreSQL 16 server, so after you create the
  project, log in and clock in once to confirm.
- **Deployed hosting** (Vercel / Render): the config files are ready, but no
  deploy has been done.

## Known limits of this prototype

- The in-memory demo database resets on every backend restart (Supabase mode
  does not).
- No self-service password reset by email. "Forgot password?" tells staff to
  ask the owner, who sets a new password in Admin. No pagination, no file
  uploads: Phase 3 minimum only.
- Payroll counts completed shifts only. A shift still open at approval time
  is left out.
- The dev JWT secret is a placeholder when `JWT_SECRET` is not set; set a
  real one before any real use.
- `POST /auth/logout` is a no-op server-side (JWTs are stateless); the
  frontend logs out by deleting the token.
