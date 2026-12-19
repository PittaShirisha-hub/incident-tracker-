# Incident Tracker

A full-stack MERN application for reporting, tracking and resolving incidents (outages, bugs, operational issues) with a team. Anyone can report an incident, assign it, follow it through **Open → Investigating → Resolved**, and see how the team is doing on a live dashboard.

**Problem it solves:** when something breaks, teams often track it in chat threads and spreadsheets, so nobody knows who owns it, how urgent it is, or whether it is overdue. Incident Tracker gives every incident an owner, a severity, a due date based on that severity, and a timeline of everything that happened to it.

---

## Table of contents

1. [Screenshots](#screenshots)
2. [Features](#features)
3. [Technologies used](#technologies-used)
4. [Application architecture](#application-architecture)
5. [Setup and installation](#setup-and-installation)
6. [Running the application](#running-the-application)
7. [Accounts and roles](#accounts-and-roles)
8. [Due dates (SLA)](#due-dates-sla)
9. [API reference](#api-reference)
10. [Testing and debugging](#testing-and-debugging)
11. [Security notes](#security-notes)
12. [Known limitations](#known-limitations)
13. [AI development experience (Code0)](#ai-development-experience-code0)

---

## Screenshots

| Dashboard | Dashboard (hidden / alternate view) |
|---|---|
| ![Dashboard](screenshots/dashboard1.png) | ![Dashboard 2](screenshots/dashboard2.png) |

| Incident list | Filtered list |
|---|---|
| ![Incident list](screenshots/incident-list.png) | ![Filtered list](screenshots/list-filtered.png) |

| Report an incident | Incident reported |
|---|---|
| ![Report form](screenshots/report-form.png) | ![Incident reported](screenshots/incident-reported.png) |

| Investigating | Resolved |
|---|---|
| ![Investigating](screenshots/investigating.png) | ![Resolved](screenshots/resolve.png) |

| Create account | Sign in |
|---|---|
| ![Create account](screenshots/create-account.png) | ![Sign in](screenshots/sign-in.png) |

| Users (admin) | Export CSV |
|---|---|
| ![User management](screenshots/users-admin.png) | ![Export CSV](screenshots/export-csv.png) |

| Light and dark theme | Hide dashboard |
|---|---|
| ![Theme](screenshots/dark-light.png) | ![Hide dashboard](screenshots/hide-dashboard.png) |

---

## Features

**Incident workflow**
- Report an incident with a title, description, severity (low, medium, high, critical), assignee and due date
- Move an incident through **Open → Investigating → Resolved**, with an optional note on each change
- Full **timeline** per incident: who changed what, and when. Edits to fields (severity, assignee, due date, title, description) are recorded too, shown as "edited" entries
- Edit or delete incidents (permissions below)

**Finding things**
- Search by title, description or assignee
- Filter by severity, status, **overdue only** and **reported by me**
- Sort by newest, oldest, recently updated, highest severity or due soonest
- Server-side pagination

**Dashboard**
- Summary bar: counts by status, severity and past due (click to filter)
- Severity mix donut chart and status progress bars
- Reported vs resolved per day chart for 7, 14 or 30 days (time-zone aware)
- Average time to resolve
- Hide or show the dashboard

**Accounts and access**
- Register and sign in with JWT authentication
- Two roles: **admin** and **reporter**, enforced on the server
- Admin user management (promote or demote users)

**Extras**
- **Suggested due dates (SLA)** based on severity
- **CSV export** of whatever the current filters match (admin only), safe against spreadsheet formula injection
- Light and dark theme
- Validation errors and API failures are shown in the interface, with a retry for network problems

---

## Technologies used

| Layer | Technology |
|---|---|
| Database | **MongoDB** (MongoDB Atlas, or a local MongoDB) with **Mongoose** |
| Backend | **Node.js** and **Express.js** |
| Frontend | **React 18** built with **Vite** |
| Authentication | JWT (HS256) and scrypt password hashing, using Node's built-in `crypto` |
| Testing | **Jest**, **Supertest** and `mongodb-memory-server` |
| Dev tools | Nodemon, **Code0** (VS Code extension), Git |

---

## Application architecture

```
incident-tracker/
├── client/                     React frontend (Vite)
│   └── src/
│       ├── api/                fetch wrapper and API functions (auth, incidents)
│       ├── auth/               AuthContext: login state and token handling
│       ├── components/         Dashboard, IncidentList, IncidentDetail, IncidentForm, ...
│       ├── lib/                formatting, SLA helpers, theme
│       ├── Tracker.jsx         main screen: state, filters, data loading
│       └── App.jsx
├── server/                     Express API
│   ├── src/
│   │   ├── config/             MongoDB connection
│   │   ├── routes/             URL → handler mapping (auth, incidents, users)
│   │   ├── middleware/         authentication, validation, error handler
│   │   ├── controllers/        request handling and business logic
│   │   ├── models/             Mongoose schemas (User, Incident)
│   │   ├── utils/              list query builder, CSV, dates, SLA, permissions,
│   │   │                       tokens, password hashing, rate limiter, change descriptions
│   │   ├── app.js              Express app setup
│   │   ├── server.js           startup
│   │   └── seed.js             demo data
│   └── tests/                  Jest tests (auth, incidents, utilities)
└── docs/                       screenshots and test output
```

**How a request flows** (for example, changing an incident's status):

1. In the React app, `IncidentDetail` calls `changeStatus()` in `api/incidents.js`, which sends `PATCH /api/incidents/:id/status` with the JWT in the `Authorization` header.
2. Express matches the route in `routes/incidentRoutes.js`. Middleware runs in order: `authenticate` (verifies the token and loads the user from the database), `validateId` and `validateStatus` (reject bad input with a 400).
3. `controllers/incidentController.js` loads the incident, checks the user may change it (the reporter or an admin), updates the status and appends a timeline entry.
4. Mongoose saves the document to MongoDB. The API returns the updated incident.
5. The React app updates the detail panel and refreshes the list and dashboard.

Errors at any step are turned into a consistent JSON response by `middleware/errorHandler.js`, and the client shows them to the user.

**Design decisions worth noting**
- **Role checks happen on the server** and the role is read from the database on every request, so a demotion takes effect immediately. The interface hiding buttons is only a convenience.
- **The list endpoint uses one aggregation with `$facet`** to return a page of incidents and the total count in a single database query.
- **Timeline entries have a `kind`** (`status` or `edit`). Editing a resolved incident adds an `edit` entry, which is deliberately not counted as a new resolution in the resolved-per-day chart or the average time to resolve.
- **Query parameters are validated as plain strings**, which blocks NoSQL operator injection such as `?status[$ne]=open`. Search text is regex-escaped.

---

## Setup and installation

### Prerequisites
- **Node.js 18 or newer** and npm
- **MongoDB**: either a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster or a local MongoDB on `localhost:27017`
- **Git**

### 1. Get the code
```bash
git clone https://github.com/YOUR-USERNAME/incident-tracker.git
cd incident-tracker
```

### 2. Install dependencies
```bash
cd server && npm install
cd ../client && npm install
```

### 3. Configure the API
```bash
cd server
cp .env.example .env
```

Edit `server/.env`:

| Variable | Description |
|---|---|
| `PORT` | API port. Keep `5000`, which the Vite proxy expects |
| `MONGO_URI` | MongoDB connection string (see below) |
| `JWT_SECRET` | Long random secret used to sign login tokens |

Generate a `JWT_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
If it is unset in development, the server uses a temporary secret and everyone is signed out on each restart. It is **required** when `NODE_ENV=production`.

**Local MongoDB:** keep the default `MONGO_URI=mongodb://localhost:27017/incident-tracker`.

**MongoDB Atlas:** create a free cluster, add a database user, and use its connection string, with the database name added:
```
MONGO_URI=mongodb+srv://<user>:<password>@<cluster-host>/incident-tracker?retryWrites=true&w=majority
```
In Atlas, open **Network Access** and allow your current IP address. If the password contains special characters (`@ : / ? # %`), URL-encode them.

> `.env` is listed in `.gitignore` and must never be committed.

---

## Running the application

Use two terminals.

```bash
# Terminal 1: API on http://localhost:5000
cd server
npm run dev
```
You should see `MongoDB connected: ...` and `API running on http://localhost:5000`.

```bash
# Terminal 2: frontend on http://localhost:5173
cd client
npm run dev
```

Open **http://localhost:5173**.

### Demo data (optional)
```bash
cd server
npm run seed          # adds 2 demo users and 30 incidents spread over the last 30 days
npm run seed:reset    # deletes ALL incidents and the demo users first
```

| Role | Email | Password |
|---|---|---|
| Admin | admin@example.com | `Admin123!` |
| Reporter | reporter@example.com | `Reporter123!` |

These are demo accounts for local testing only. The seed script refuses to run when `NODE_ENV=production`.

### A quick tour
1. Sign in as the admin (or create an account; the first account on an empty database becomes the admin).
2. Click **+ Report incident**, fill in the form and submit.
3. Open the incident, add a note and click **Investigating**, then **Resolved**. Watch the timeline and the dashboard update.
4. Try the filters, **Overdue only**, sorting and **Export CSV**.

---

## Accounts and roles

Anyone can create an account. **The first account on an empty database becomes the admin**; every later account is a reporter until an admin promotes it (Users button in the header).

| Action | Reporter | Admin |
|---|---|---|
| View incidents, stats, dashboard | yes | yes |
| Report an incident | yes | yes |
| Edit or change status | only their own | any |
| Delete an incident | no | yes |
| Export CSV | no | yes |
| Manage users and roles | no | yes |

Incidents created before accounts existed have no owner, so only admins can change them.

---

## Due dates (SLA)

New incidents get a suggested due date from their severity, which can be changed or cleared:

| Severity | Due after |
|---|---|
| critical | 4 hours |
| high | 24 hours |
| medium | 3 days |
| low | 7 days |

An incident is **overdue** when it is past its due date and not resolved. Overdue incidents are flagged in the list, counted in the summary bar, and can be filtered or sorted with "Due soonest".

---

## API reference

All routes except `/api/auth/register`, `/api/auth/login` and `/api/health` need `Authorization: Bearer <token>`.

| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | return `{ token, user }` |
| GET | `/api/auth/me` | current user |
| GET | `/api/users` | admin |
| PATCH | `/api/users/:id/role` | admin; at least one admin must remain |
| GET | `/api/incidents` | `q`, `severity`, `status`, `overdue=true`, `mine=true`, `sort` (`newest` `oldest` `updated` `severity` `due`), `page`, `limit` (max 50). Returns `{ items, total, page, pages, limit }` |
| POST | `/api/incidents` | create |
| GET / PUT / DELETE | `/api/incidents/:id` | DELETE is admin only |
| PATCH | `/api/incidents/:id/status` | `{ status, note }` |
| GET | `/api/incidents/stats` | counts by status and severity, overdue |
| GET | `/api/incidents/trends?days=14&tz=Asia/Kolkata` | reported vs resolved per day, average time to resolve |
| GET | `/api/incidents/export.csv` | admin; same filters as the list |

Validation failures return HTTP 400 with `{ message, errors: [...] }`. Missing or invalid tokens return 401, insufficient permissions 403, and unknown ids 404.

---

## Testing and debugging

### Automated tests
```bash
cd server
npm test
```
The suite uses Jest, Supertest and an in-memory MongoDB (`mongodb-memory-server`), which downloads a MongoDB binary the first time it runs. It covers:

- **Authentication:** registration, login, first user becoming admin, rate limiting, role changes
- **Incidents:** create, update, status changes, permissions, filters, sorting, pagination, validation, CSV export, stats and trends
- **Utilities:** dates, SLA, CSV escaping, query parsing, tokens

Latest result: 3 test suites, 54 tests, all passing. Full output: [`docs/test-results.txt`](docs/test-results.txt).

---

### Manual workflow tests

| # | Workflow | Expected | Result |
|---|---|---|---|
| 1 | Register the first user | Becomes admin | Pass: first account on an empty database got the admin role |
| 2 | Register with a bad email or short password | Validation message, no account created | Pass: validation message shown, no account created |
| 3 | Sign in with a wrong password | Error shown, no sign-in | Pass: error shown, stayed on the sign-in page |
| 4 | Report an incident with an empty or too-short title | Error shown, nothing saved | Pass: error shown, nothing added to the list |
| 5 | Report a valid incident | Appears in the list, "Incident created" in the timeline | Pass: appeared in the list with a "created" timeline entry |
| 6 | Move Open → Investigating → Resolved with notes | Timeline grows, dashboard counts update | Pass: timeline grew with each note, dashboard counts updated |
| 7 | Edit an incident's severity and assignee | "Edited" entry in the timeline | Pass: "edited" entry appeared in the timeline |
| 8 | Set a past due date | "Overdue" badge, shown under Overdue only | Pass: badge shown, incident appeared under Overdue only |
| 9 | Sign in as a reporter and open an admin's incident | Cannot edit, delete or export | Pass: edit and delete were unavailable, no Export CSV button |
| 10 | Delete as admin | Confirmation dialog, then removed | Pass: dialog shown, incident removed after confirming |
| 11 | Export CSV with a filter on | Only matching rows downloaded | Pass: the CSV contained only the filtered rows |
| 12 | Stop the API and use the app | "Cannot reach the server" message with retry | Pass: "Cannot reach the server" message shown with a Retry button |

---

### Bugs found and fixed

| Bug | Cause | Fix | How I verified it |
|---|---|---|---|
| After changing an incident's status, the detail panel briefly showed the old status | `selected` preferred the list copy (`data.items`), which was still stale, over the fresher `selectedCache` | `selectedCache` is now used first in `Tracker.jsx` | I throttled the network to Slow 4G in the browser dev tools and changed a status. The badge updated immediately and did not flip back |
| Editing an incident left no trace in its timeline | `update` only saved the fields | `describeChanges()` in `utils/changes.js` adds an `edit` timeline entry, and the resolution logic and trends skip `edit` entries so editing a resolved incident is not counted as a new resolution | I added 3 tests, and `npm test` now shows 57 passing. When I temporarily removed the `kind` filter in the trends query, the resolution test failed. I restored it and all tests passed |

---

## Security notes

- Passwords are hashed with scrypt (Node's built-in `crypto`). Tokens are HS256 JWTs valid for 7 days, with the algorithm and expiry checked on every request.
- The role is read from the database on every request, so a role change or deleted account applies immediately.
- Failed sign-ins are limited to 10 per email and IP per 15 minutes.
- Request bodies are validated with a whitelist of fields, so clients cannot set `status` or `timeline` through the create or edit endpoints.
- Query parameters must be plain strings (blocks NoSQL operator injection) and search text is regex-escaped.
- CSV export neutralises cells that start with `=`, `+`, `-` or `@` (spreadsheet formula injection).
- The login token is kept in `localStorage`, which any script on the page could read. This is acceptable while the app serves no third-party scripts; use httpOnly cookies and CSRF protection if that changes.
- Serve the API over HTTPS in production.

---

## Known limitations

- The failed-login rate limiter is **in memory**, so it resets when the server restarts and is per server process. There is no IP-level limit on registration.
- The JWT is stored in `localStorage` (see Security notes).
- The average time to resolve is computed in application memory over all resolved incidents. It is fine for this scale but would need a database aggregation for very large datasets.
- Anyone can register an account. There is no email verification or password reset.
- Incidents do not have comments or attachments; the timeline holds one note per status change.
- CORS is open and there are no HTTP security headers (for example `helmet`) yet.
- The first-admin rule counts users before creating one, so two simultaneous registrations on an empty database could both become admin.
- The demo accounts created by `npm run seed` have publicly known passwords and are for local use only.
- No end-to-end or frontend component tests; testing of the React interface was done manually.

---

## AI development experience (Code0)

I used the **Code0 (CodeZero) VS Code extension** while building and reviewing this project, with a free OpenRouter model as the AI provider and the chat set to ask before it changes anything. I used it to understand parts of the code, review a bug fix, and (where noted below) make and check changes.

I treated every suggestion as a draft: I read each change before accepting it, ran the tests or tried the behaviour myself, and rejected or edited anything I could not explain.

### Specific tasks where I used Code0

> Only keep the tasks you really did in Code0. Three honest tasks are better than five invented ones.

#### 1. Understanding the list query (explaining code)
- **Prompt:** "Explain how the list query in `server/src/utils/listQuery.js` works, in simple words."
- **How Code0 helped:** It read the file and explained how the list query is built. At first it could not find the file, because my project folder had not been added to CodeZero's repositories, so it searched the whole machine. After the folder was added it read `listQuery.js` directly.
- **What I verified independently:** "I read `listQuery.js` myself and compared it point by point: escaped search text, the combined filters, the `severityRank` and `dueSort` sorting fields, the `$facet` stage, and the page and limit caps. Code0's explanation matched the code on all five points."
- **Outcome:** I can explain how the `$facet` stage returns a page of results and the total count in one database query. I also learned to add the project folder to CodeZero first, so it reads the right files quickly.

#### 2. Reviewing the status-flicker fix (debugging)
- **Prompt:** "In client/src/Tracker.jsx, after I change an incident's status, the detail panel used to show the old status for a moment, because the list data (data.items) was used before selectedCache. I changed the selected line to use selectedCache first. Is my fix correct? Is there any case where it could show stale data?"
- **How Code0 helped:** It read `Tracker.jsx` and reviewed my `selected` change. It said the fix was {correct / mostly correct / not correct}. {It pointed out that the cached copy could go stale if the list reloads with newer data for the same incident. / It did not raise any stale-data case.}`
- **What I verified independently:** "I throttled the network to Slow 4G in the browser dev tools, changed an incident's status and watched the badge. The badge changed immediately and did not flip back to the old status."
- **Outcome:** "The fix is confirmed. The detail panel now shows the new status as soon as the API responds, even on a throttled connection. Nothing further was needed."

#### 3. indexes
- **Prompt:** "Look at the filters and sorts in server/src/utils/listQuery.js and the queries in server/src/controllers/incidentController.js. Suggest MongoDB indexes for the Incident model and say which query each one helps. Don't change files yet."
- **How Code0 helped:** "It suggested {number} indexes: {list them}."
- **What I verified independently:** "I checked each suggested index against a real filter or sort in the code. All of them matched a query. I restarted the API, the app still worked, and `npm test` passed (54 tests)."
- **Outcome:** "{number} indexes added to `models/Incident.js`."

#### 4. security review
- **Prompt:** "Review the server for security problems: authentication, CORS, rate limiting on /api/auth/register and missing HTTP security headers. List findings by severity. Don't change files yet.
Do: read the findings, then apply only what you understand (for example helmet). Test login and the list afterwards, and check the response headers in the Network tab."
- **How Code0 helped:** "It reported {number} findings, including {main ones}."
- **What I verified independently:** "I added `helmet` to `app.js`, restarted the API, and confirmed that sign-in, the incident list and creating an incident still worked. I checked the security headers in the Network tab, and `npm test` still passed. I did not apply the suggestion to restrict CORS and rate-limit registration because I wanted to understand the change first; I listed them under known limitations."
- **Outcome:** "`helmet` added to the API. CORS restriction and registration rate limiting are documented as known limitations."

#### 5. tests for the edit timeline
- **Prompt:** "Write Jest tests for the update handler in incidentController.js: an edit adds a timeline entry with kind 'edit', an edit that changes nothing adds no entry, and editing a resolved incident does not count as a new resolution in /api/incidents/trends. Follow the style of tests/incidents.test.js.
Do: add the tests, run npm test, then temporarily remove the kind filter in the trends query, confirm the resolution test fails, and restore it."
- **How Code0 helped:** "It wrote 3 tests for the edit-timeline behaviour. I used them as written.I ran `npm test` ({number} passing). I temporarily removed the `kind` filter in the trends query and {the resolution test failed as expected}, then restored it and the tests passed again.
- **What I verified independently:** "I ran `npm test` ({number} passing). I temporarily removed the `kind` filter in the trends query and {the resolution test failed as expected}, then restored it and the tests passed again."
- **Outcome:** "{number} new tests, {total} tests in total."

### What I learned about working with an AI assistant
"Code0 was useful for getting a quick explanation of code I had not looked at closely, such as the list query. It was slower and less reliable when it lacked context: at first it could not find my files because the project folder had not been added to CodeZero, so it searched the whole machine, and its many tool calls used up my free daily request limit. I now add the project folder first, send one prompt at a time, and compare every answer with the actual code and a test run before I trust it."

---

## Developer

SHIRISHA PITTA

GitHub: https://github.com/PittaShirisha-hub/incident-tracker-
Email: pshirisha501@gmail.com

---

## License

MIT. Free to use and modify for learning and demonstration.