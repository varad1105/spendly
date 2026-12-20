# Spendly

> **Cloud Cost Tracker and Budget Alert System** — track cloud spending across teams and services, set monthly budgets, and get alerted before costs get out of hand.

Spendly is a full-stack MERN-style web app split into two folders:

- `client/` — React single-page app with a public marketing/landing page and a protected dashboard.
- `server/` — Express REST API backed by MongoDB/Mongoose, with JWT authentication and role-based access (admin / member).

---

## Features

### Public landing page (`/`)
- Sections for Hero, Objectives, How It Works, Features, an interactive playground, CTA and Footer.
- Interactive **Budget & Alert Playground** (client-side, no login needed): preset scenarios, budget and cost-entry inputs, validation messages, warning/critical alerts, an entries table, a spending donut chart and progress feedback.
- **Try live demo** buttons: log in with the seeded demo account using `VITE_DEMO_EMAIL` / `VITE_DEMO_PASSWORD`. If demo credentials are missing or fail, the UI shows: “Demo is unavailable right now, please register instead.”
- Logged-in demo sessions show a slim “You are viewing demo data” banner in the app layout.
- Redirects: logged-in users visiting `/` go to `/dashboard`; unknown routes redirect to `/dashboard`.

### Authentication and roles
- Register (new accounts are always `member`), log in and restore sessions with a JWT stored in `localStorage`.
- Protected client routes and admin-only routes (`/admin`).
- Backend middleware: `protect` (validates Bearer JWT and reloads the user) and `authorize("admin")`.
- Passwords are hashed with bcrypt and excluded from query results by default (`select: false`) and from JSON output (`toJSON` transform).

### Dashboard (`/dashboard`)
- Summary cards: **This month**, **Last month**, **Change vs last month**, **Unread alerts**.
- Charts: monthly spend trend (last 6 months), spend by service, spend by team, and budget progress.
- All totals and charts are in **USD**: non-USD cost entries are converted using the fixed reference rates in `server/utils/currency.js` before aggregation. The donut chart uses distinct colours per service, generated on demand beyond the fixed palette.
- Empty states and error/retry handling.

### Costs (`/costs`)
- Create, edit and delete cost entries (team, service, amount, currency, date, notes).
- Supported currencies: `USD`, `EUR`, `GBP`, `CAD`, `AUD`, `INR`, `JPY`, `SGD`. Each entry stores its original amount/currency plus an `amountUsd` equivalent; list rows show the original currency, while budgets and dashboards use the USD equivalent.
- Filter by team, service, provider and date range; sort by date/amount/created time and paginate results.
- Members can only edit/delete their own entries; admins can modify any entry.
- Admin-only **Add sample entries** button in the empty state: posts 5 sample entries one after another through the existing `POST /api/costs` endpoint, shows progress/errors, and refreshes the list. Sample dates are clamped to the current UTC month and never fall in the future.

### Budgets (`/budgets`)
- Monthly budgets per team (team-wide) or per team + service.
- One budget per team + service + month + year (unique index).
- Status calculation via `GET /api/budgets/status`: `green` (< 80%), `yellow` (80–99.99%), `red` (≥ 100%), with spent, remaining and percent used (spending converted to USD).
- The month/year default to the current UTC month/year; the year picker accepts the full API range (`2000`–`2100`) and always includes the selected budget's year.
- Reads for any logged-in user; create/update/delete are admin-only.

### Alerts (`/alerts`)
- Budget thresholds are reconciled whenever a cost entry is created, updated or deleted, or when a budget is created or edited. Moving a cost to another team, service or month re-evaluates both the old and new budgets.
- Generates **warning** alerts at ≥ 80% and **critical** alerts at ≥ 100% of a budget. A jump straight past 100% creates both warning and critical alerts, matching the landing-page playground.
- Alerts that are no longer justified (spending dropped below a threshold, or budget limit/scope changed) are removed; messages on remaining alerts are refreshed while preserving `isRead`. Duplicate alerts are prevented by an upsert + unique index on budget/level/month/year.
- Unread filter, mark-as-read action, and unread count badge in the navbar bell. The badge refreshes immediately after alert/cost/budget mutations and on window focus, without needing a navigation.

### Admin (`/admin`)
- Admin-only page with **Teams** and **Services** tabs.
- Manage teams (name, description) and services (name, provider `AWS` / `Azure` / `GCP` / `Other`, category `compute` / `storage` / `database` / `network` / `other`).
- Deleting a team or service is blocked with `409` while cost entries **or budgets** still reference it, so budgets cannot be orphaned.

### Seed data and security
- `npm run seed` clears the collections and inserts demo users, teams, services, ~6 months of cost entries, current-month budgets and alerts.
- Security middleware: `helmet`, restricted CORS via `CLIENT_URL`, and `express-rate-limit` on `POST /api/auth/login` (10 attempts per 15 minutes per IP).
- Joi validation with unknown-field stripping, centralized JSON error handler, and no password hashes in API responses.

---

## Technologies

### Client (`client/package.json`)
- **React** `^19.3.1` and **React DOM** `^19.3.1`
- **Vite** `^8.4.4` with `@vitejs/plugin-react` `^6.3.1`
- **React Router DOM** `^7.18.8`
- **Tailwind CSS** `^4.3.5` via `@tailwindcss/vite` `^4.3.5` (design tokens in `src/index.css`, documented in `src/theme.md`)
- **Recharts** `^3.11.3`
- **Axios** `^1.22.0`
- **Vitest** `^5.1.2`
- Inter font loaded in `index.html`

### Server (`server/package.json`)
- **Node.js + Express** `^5.3.0`
- **MongoDB + Mongoose** `^9.13.6`
- **jsonwebtoken** `^9.0.3`, **bcryptjs** `^3.0.3`
- **Joi** `^18.3.2`
- **helmet** `^9.0.0`, **cors** `^2.8.6`, **express-rate-limit** `^8.7.6`, **morgan** `^1.12.1`, **dotenv** `^18.0.10`
- **Jest** `^30.5.2`, **Supertest** `^7.3.2`, **mongodb-memory-server** `^12.1.0`, **nodemon** `^3.1.14`

---

## Architecture

### Folder structure

```text
spendly/
├── client/
│   ├── index.html
│   ├── vite.config.js
│   ├── .env.example
│   └── src/
│       ├── App.jsx                 # public, protected and admin routes
│       ├── main.jsx
│       ├── index.css               # Tailwind v4 theme tokens
│       ├── theme.md                # design-system reference
│       ├── pages/                  # Landing, Login, Register, Dashboard, Costs, Budgets, Alerts, Admin
│       ├── components/             # Layout, ProtectedRoute, AdminRoute, shared UI, landing sections
│       ├── context/AuthContext.jsx # session restore, login/register/logout
│       ├── hooks/useDemoLogin.js   # one-click demo login
│       ├── services/               # Axios instance + formatting helpers
│       └── utils/                  # budgetLogic.js, sampleCosts.js and Vitest tests
└── server/
    ├── server.js                   # Express app, global middleware, route mounting
    ├── seed.js                     # demo data seeder
    ├── config/db.js                # MongoDB connection
    ├── routes/                     # /api/auth, /api/teams, /api/services, /api/costs,
    │                               # /api/budgets, /api/alerts, /api/dashboard
    ├── controllers/                # request/response handlers
    ├── services/                   # business logic (costs, budgets, alerts, dashboard, teams, services)
    ├── models/                     # User, Team, Service, CostEntry, Budget, Alert
    ├── middleware/                 # auth, authorize, validate, validateObjectId,
    │                               # rateLimiter, notFound, errorHandler
    ├── validators/                 # Joi schemas
    ├── utils/                      # AppError, asyncHandler, budgetStatus, generateToken
    ├── tests/                      # Jest + Supertest tests (in-memory MongoDB)
    └── .env.example
```

### Request flow

```text
React page
  → Axios instance (client/src/services/api.js, adds "Authorization: Bearer <token>")
  → Express route (server/routes/*)
  → protect / authorize / validate / validateObjectId middleware
  → Controller (server/controllers/*)
  → Service (server/services/*)
  → Mongoose model (server/models/*)
  → MongoDB
  ← { success, data, ... } or { success: false, message, errors } via errorHandler
```

### Data model

| Model | Main fields |
| --- | --- |
| `User` | `name`, `email` (unique, lowercase), `password` (bcrypt hash, `select: false`), `role` (`admin` / `member`, default `member`), `team` (optional ref) |
| `Team` | `name` (unique), `description`, `createdBy` → `User` |
| `Service` | `name`, `provider` (`AWS` / `Azure` / `GCP` / `Other`), `category` (`compute` / `storage` / `database` / `network` / `other`); unique on `name + provider` |
| `CostEntry` | `team`, `service`, `amount` (min 0.01), `currency` (default `USD`, one of `USD`/`EUR`/`GBP`/`CAD`/`AUD`/`INR`/`JPY`/`SGD`), `amountUsd` (auto-computed USD equivalent), `date`, `notes` (max 300), `createdBy` → `User` |
| `Budget` | `team`, `service` (`null` = team-wide), `monthlyLimit` (min 0.01), `month`, `year`; unique on `team + service + month + year` |
| `Alert` | `budget`, `team`, `level` (`warning` / `critical`), `message`, `month`, `year`, `isRead`; unique on `budget + level + month + year` |

Notes:
- Dates and budget months are evaluated in **UTC**.
- Currency: cost entries keep their original `amount` and `currency`; `amountUsd` is recomputed on every save using the fixed reference rates in `server/utils/currency.js`. Budget status, alerts and all dashboard aggregations sum `amountUsd` (falling back to `amount` for legacy entries) so different currencies are never mixed.
- `GET /api/costs` returns paginated results (`page`, `pages`, `total`, `data`) and supports `team`, `service`, `provider`, `from`, `to`, `page`, `limit`, `sort` (whitelisted sort fields). The Costs page exposes team/service/provider/date filters plus sort controls and clamps the current page when a filtered result set shrinks.
- Dashboard endpoints: `/api/dashboard/summary`, `/by-service`, `/by-team`, `/trend?months=6`, `/budget-status`.

### API overview

| Route | Access |
| --- | --- |
| `GET /api/health` | Public |
| `POST /api/auth/register` | Public |
| `POST /api/auth/login` | Public, rate limited (10 attempts / 15 min / IP) |
| `GET /api/auth/me` | Logged-in user |
| `GET /api/teams`, `GET /api/teams/:id`, `GET /api/services`, `GET /api/services/:id` | Logged-in user |
| `POST` / `PUT` / `DELETE` on `/api/teams` and `/api/services` | Admin only |
| `GET /api/costs`, `GET /api/costs/:id`, `POST /api/costs` | Logged-in user |
| `PUT /api/costs/:id`, `DELETE /api/costs/:id` | Entry creator or admin |
| `GET /api/budgets`, `GET /api/budgets/status`, `GET /api/budgets/:id` | Logged-in user |
| `POST` / `PUT` / `DELETE` on `/api/budgets` | Admin only |
| `GET /api/alerts` (optional `?unread=true`), `PATCH /api/alerts/:id/read` | Logged-in user |
| `/api/dashboard/summary`, `/by-service`, `/by-team`, `/trend`, `/budget-status` | Logged-in user |

---

## Setup and Installation

### Prerequisites
- Node.js and npm
- A MongoDB connection string (local MongoDB or MongoDB Atlas)

### 1. Server setup

```bash
cd server
npm install
cp .env.example .env
```

Fill in `server/.env`:

| Variable | Purpose |
| --- | --- |
| `PORT` | API port (`5000` in the example) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret used to sign JWT tokens |
| `JWT_EXPIRES_IN` | Token lifetime (e.g. `7d`) |
| `CLIENT_URL` | React app origin allowed by CORS (e.g. `http://localhost:5173`) |

### 2. Client setup

```bash
cd client
npm install
cp .env.example .env
```

Fill in `client/.env`:

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | API base URL including `/api` (e.g. `http://localhost:5000/api`) |
| `VITE_DEMO_EMAIL` | Demo account email for the landing-page demo buttons (e.g. `admin@spendly.com`) |
| `VITE_DEMO_PASSWORD` | Password for that demo account (needed for the demo login buttons) |

> `.env` files are git-ignored in both `client/` and `server/`.

---

## How to Run

### 1. Seed the database (optional but recommended for demo)

From `server/`:

```bash
npm run seed
```

What the seed script does:
- Clears the `User`, `Team`, `Service`, `CostEntry`, `Budget` and `Alert` collections.
- Inserts:
  - 2 users (admin + member)
  - 3 teams: Platform Engineering, Data & Analytics, Product & Growth
  - 7 services across AWS, Azure and GCP
  - 126 cost entries across 6 months (including the current month), spread across all teams and services
  - current-month budgets for each team (team-wide), plus a service budget for Platform Engineering – EC2
  - runs the budget threshold check to create alerts (the current seed produces 3 alerts: 2 critical, 1 warning)
- Prints the demo credentials at the end.
- Refuses to run when `NODE_ENV=production` unless `ALLOW_SEED=true` is set, because it deletes existing data.

### Demo credentials

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@spendly.com` | `Admin@12345` |
| Member | `member@spendly.com` | `Member@12345` |

To make the landing page **Try live demo** button work, set `VITE_DEMO_EMAIL=admin@spendly.com` and `VITE_DEMO_PASSWORD=Admin@12345` in `client/.env`.

### 2. Start the API server

From `server/`:

```bash
npm run dev    # nodemon (auto-restart)
# or
npm start      # plain node
```

Runs on `http://localhost:5000` by default; health check: `GET http://localhost:5000/api/health`.

### 3. Start the React client

From `client/`:

```bash
npm run dev
```

Vite serves the app at `http://localhost:5173` by default (matches the example `CLIENT_URL`).

Other client scripts:
- `npm run build` — production build into `client/dist/`
- `npm run preview` — preview the production build

### 4. Run tests

```bash
cd server && npm test   # Jest + Supertest + in-memory MongoDB
cd client && npm test   # Vitest (budget logic, sample costs, chart colours)
```

---

## Screenshots

> Placeholder — add your own screenshots here.

| Screen | Route | Placeholder |
| --- | --- | --- |
| Landing page | `/` | `docs/screenshots/landing.png` |
| Interactive playground | `/` (Playground section) | `docs/screenshots/playground.png` |
| Login / Register | `/login`, `/register` | `docs/screenshots/login.png` |
| Dashboard | `/dashboard` | `docs/screenshots/dashboard.png` |
| Cost entries | `/costs` | `docs/screenshots/costs.png` |
| Budgets | `/budgets` | `docs/screenshots/budgets.png` |
| Alerts | `/alerts` | `docs/screenshots/alerts.png` |
| Admin | `/admin` | `docs/screenshots/admin.png` |

---

## AI Development Experience

> Placeholder — rewrite this section in your own words (which AI tools you used, how you prompted/iterated, what you reviewed, what you learned).

Facts from the project you can reference:
- The design system is documented in `client/src/theme.md`, with Tailwind v4 tokens in `client/src/index.css` and shared UI components under `client/src/components/`.
- The landing-page playground uses a pure reducer/helper module in `client/src/utils/budgetLogic.js`, covered by Vitest tests in `client/src/utils/budgetLogic.test.js`.
- The admin “Add sample entries” helper is isolated in `client/src/utils/sampleCosts.js` with tests in `client/src/utils/sampleCosts.test.js`.
- Server tests cover auth (including password-hash checks), security basics (login rate limit, no password hash exposure), the seed script, team/service CRUD and orphan-budget protection, cost CRUD/filtering/sorting/currency conversion, budget CRUD, alert reconciliation (including jumps, stale-alert removal and moving costs), and dashboard aggregations.
- Client tests cover the budget/alert playground logic (including warning + critical alerts on a single jump), sample entry date clamping, and chart colour uniqueness.

---

## Code0 Tasks

> Placeholder — map this table to the Code0 tasks you were given and add your own notes.

| Task area | What is implemented in this project | Key files |
| --- | --- | --- |
| Design system and shared UI | Tailwind v4 color tokens/theme, reusable components (Button, Input, Select, Modal, Toast, EmptyState, ErrorMessage, Loader), responsive app layout | `client/src/index.css`, `client/src/theme.md`, `client/src/components/` |
| Public landing page and playground | Landing sections, public navbar, interactive budget/alert playground, CTA/footer, demo login buttons and demo banner | `client/src/pages/Landing.jsx`, `client/src/components/landing/`, `client/src/hooks/useDemoLogin.js` |
| Authentication and access control | JWT register/login/session restore, protected and admin routes, role checks on API writes | `server/controllers/authController.js`, `server/middleware/`, `client/src/context/AuthContext.jsx`, `client/src/components/ProtectedRoute.jsx`, `client/src/components/AdminRoute.jsx` |
| Dashboard, costs, budgets, alerts | Summary cards and Recharts charts; cost CRUD with filters/sorting/pagination/ownership and currency conversion to USD; budgets CRUD with status; automatic threshold alerts and live unread badge | `client/src/pages/`, `server/services/`, `server/controllers/` |
| Admin management | Teams and services tabs with create/edit/delete (blocked while cost entries or budgets reference them) | `client/src/pages/Admin.jsx`, `server/services/teamService.js`, `server/services/serviceService.js` |
| Demo data seed | Clears collections, seeds users/teams/services/6 months of costs/current-month budgets, runs alert checks, prints credentials | `server/seed.js` |
| Security pass | Helmet, restricted CORS, login rate limiting (10 attempts / 15 min), password hash exclusion, sanitized `.env.example` | `server/server.js`, `server/middleware/rateLimiter.js`, `server/routes/authRoutes.js`, `server/models/User.js` |
| Tests | Server Jest/Supertest suites and client Vitest suites | `server/tests/`, `client/src/utils/*.test.js` |
