# Get Space at Case

A web application for discovering and reserving athletic and recreational facilities at Case Western Reserve University.

## Tech Stack

- **Client:** React (Vite), React Router, Leaflet, Socket.IO client  
- **Server:** Node.js, Express, SQLite, Socket.IO  
- **Auth:** JWT (Bearer tokens), bcrypt password hashing  
- **Access:** New accounts must register with a **CWRU email** (`@case.edu`).

## Application Workflow (Overview)

1. Discover facilities on the map or list, open a facility detail page (hours, busy status, schedule, mini-map).  
2. Students and staff submit event requests (title, facility, time window); non-admin requests start as pending until an administrator approves or rejects them.  
3. Administrators use the admin dashboard to review queues, approve or cancel events, and manage users or conflict reports.  
4. Real-time updates use Socket.IO: notifications (e.g. request submitted, approved), facility-scoped event refreshes, and admin-facing live event streams. The UI stays aligned with the database without manual reloads.  
5. Profile features (picture upload, favorites) and faculty tools (conflict reporting) sit behind role checks on both the API and the client routes.

## Design Choices

- **SQLite** for a single-file, easy-to-ship database with migrations handled in `server/db.js` startup.  
- **JWT** in `Authorization: Bearer` headers; protected routes use Express middleware (`requireAuth`, `requireStaff`, `requireFaculty`).  
- **Separation of concerns:** Express routers per area (`routes/events.js`, `routes/profile.js`, …), React contexts for auth, sockets, and notifications.  
- **Client API base URL** via `VITE_API_URL` when deployed; in local dev, `client/src/api.js` can target `http://localhost:3000` so the browser talks to Express directly.

## Advanced Feature: Real-Time Layer (Socket.IO)

The server attaches Socket.IO to the same HTTP server as Express (`server/server.js`). Clients authenticate with the same JWT used for REST calls. Events include user-targeted notifications, facility room joins for live schedule/event updates, and admin broadcast channels.

## Prerequisites

- [Node.js](https://nodejs.org/) (LTS recommended) and npm  
- Two terminals (or tabs): one for the API, one for the Vite dev server  

## Clone and Install

```bash
git clone https://github.com/your-username/Get-Space-At-Case.git
cd Get-Space-At-Case

cd server && npm install && cd ..
cd client && npm install && cd ..
```

## Configuration

### Server (`server/`)

| Variable | Required | Description |
|----------|----------|-------------|
| `JWT_SECRET` | **Yes** | Secret used to sign and verify login tokens. Must be at least 32 characters.

**Setup**

1. `cp server/.env.example server/.env`
2. Set `JWT_SECRET` in `server/.env`. Generate locally:

   ```bash
   openssl rand -hex 32
   ```


## Run

Start the **server** first, then the **client**.

**Terminal 1 — API**

```bash
cd server
node server.js
```

You should see the server listening on port 3000 (or your `PORT`).

**Terminal 2 — web app**

```bash
cd client
npm run dev
```

Open **http://localhost:5173**.

## Testing and Quality Assurance

We use mock-object tests at two boundaries:

| Layer | Tooling | What is mocked |
|--------|---------|----------------|
| **Server** | Jest + Supertest | The **`db`** module (SQLite access) is replaced so routes are exercised without a real database file. Socket emissions are asserted where relevant. |
| **Client** | Vitest + Testing Library | **`fetch`** is mocked end-to-end for a student workflow (login → submit event request → see pending on My Events). Heavy UI (e.g. Leaflet map home page) and Socket.IO are stubbed in that test. |

### How quality and correctness were verified

- **Automated API checks (Jest)** — HTTP requests hit real Express route code while **`db` is mocked**, so we assert status codes, JSON bodies, and error paths (validation, 403/404, DB failures) without depending on a live SQLite file. **`npm run test:coverage`** produces an LCOV/HTML report; **`server/jest.config.cjs`** sets **global coverage floors** so large regressions fail the run.
- **Automated client workflow (Vitest)** — One integration-style test drives the **login → event form → success dialog → My Events** path with a **mocked `fetch`** contract, so the UI still shows a **pending** request when the API returns the expected shapes.
- **Manual and exploratory QA** — Team members run the stack locally (`node server.js` + `npm run dev`) and walk **register/login**, **student event request**, **admin approve/deny**, **notifications**, and **facility detail** flows; we treat this as the ground truth that mocks alone cannot guarantee (real DB, Socket.IO, and browser behavior).
- **Security-sensitive review** — Changes touching **JWT**, **bcrypt**, **`multer`**, **CORS**, or upload paths get a human pass even when tests pass; AI-generated code is not merged on trust alone.

### Server (Jest)

```bash
cd server
npm test
```

With **coverage** (statements/branches/lines/functions thresholds apply):

```bash
cd server
npm run test:coverage
```


### Client (Vitest)

```bash
cd client
npm run test:run
```

Watch mode during development:

```bash
cd client
npm test
```

## AI-Assisted Development

- **Cursor** — IDE-integrated assistance for editing, refactors, and test. Suggestions were treated as drafts.
- **GitHub Copilot** — Inline completions and small edits in GitHub and supported editors.
- **Claude** — Help with design explanations, README drafts, debugging reasoning, and reviewing larger diffs.
- **Manual Work** — Browser runs of login, event requests, and admin flows; careful review of JWT, CORS, and uploads. 

Although AI helped to cut repetition, wiring, security, debugging and correctness are carefully checked by the team. We confirmed with `npm test` / `npm run test:run` or a quick manual pass in the browser before merging.
