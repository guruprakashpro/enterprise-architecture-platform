# Deployment & Run Guide — Windows & macOS

How to install, run, test, and build the platform on **Windows** and **macOS**
(Linux is the same as macOS). Design docs: [docs/HLD.md](docs/HLD.md) ·
[docs/LLD.md](docs/LLD.md).

> **TL;DR (any OS):** install Node 18+, then in two terminals run
> `cd backend && npm install && npm start` (API on **:3001**) and
> `cd frontend && npm install && npm run dev` (web on **:5173**). No database
> required — it runs on an in-memory provider out of the box.

---

## 1. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| **Node.js** | **18 LTS or newer** (20/22 LTS recommended) | Bundled `npm` is used. Verify: `node -v` |
| **PostgreSQL** | 14+ | **Optional.** Only needed to persist the Architecture Repository (see §5). The demo runs fully without it. |
| Git | any | To clone the repo |

### Installing Node

- **Windows:** download the LTS MSI from <https://nodejs.org> and install, **or**
  `winget install OpenJS.NodeJS.LTS`. Use **PowerShell** for the commands below.
- **macOS:** download the LTS `.pkg` from <https://nodejs.org>, **or**
  `brew install node`.

Confirm:

```bash
node -v   # v18.x or newer
npm -v
```

---

## 2. Get the code

```bash
# adjust the path to wherever you cloned/copied the project
cd path/to/platform
```

The project has two runnable apps — `backend/` and `frontend/` — plus a shared
`shared/` types package consumed by both (no separate install needed for shared).

---

## 3. Run in development (two terminals)

### Terminal 1 — Backend API (NestJS, port 3001)

**macOS / Linux**
```bash
cd backend
npm install
npm start
```

**Windows (PowerShell)**
```powershell
cd backend
npm install
npm start
```

You should see `Platform backend listening on http://localhost:3001`.

### Terminal 2 — Web app (Vite, port 5173)

**macOS / Linux**
```bash
cd frontend
npm install
npm run dev
```

**Windows (PowerShell)**
```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. The demo defaults to **In-memory (standalone)** mode,
so it works even if the backend is not running. To drive the live API, switch the
**Source** dropdown to **Backend API (localhost:3001)**. CORS is already enabled on
the backend.

---

## 4. Setting environment variables (port, database)

The backend reads two optional env vars: `PORT` (default `3001`) and
`DATABASE_URL` (see §5). Set them per OS:

**macOS / Linux (bash/zsh)** — inline for one run:
```bash
PORT=4000 npm start
```

**Windows PowerShell** — set for the session, then run:
```powershell
$env:PORT = "4000"
npm start
```

**Windows CMD**:
```bat
set PORT=4000&& npm start
```

---

## 5. Optional: persist with PostgreSQL

By default the **Architecture Repository** (catalog overrides, page definitions,
audit log) is in-memory and resets on restart. Point it at Postgres to persist and
version it durably.

> **Scope note:** `DATABASE_URL` currently powers the **Architecture Repository**
> persistence. The catalog/data themselves still come from the built-in mock
> provider until the real `pg` data-introspector is wired in
> (`backend/src/introspection/mock-postgres.provider.ts` is the single swap point).

1. **Install & start PostgreSQL**
   - Windows: EDB installer from <https://www.postgresql.org/download/windows/>, or `winget install PostgreSQL.PostgreSQL`.
   - macOS: `brew install postgresql@16 && brew services start postgresql@16`.
2. **Create a database**
   ```bash
   createdb platform
   ```
3. **Set `DATABASE_URL` and start** (the repository auto-applies its migration on boot):

   **macOS / Linux**
   ```bash
   DATABASE_URL="postgres://USER:PASSWORD@localhost:5432/platform" npm start
   ```
   **Windows PowerShell**
   ```powershell
   $env:DATABASE_URL = "postgres://USER:PASSWORD@localhost:5432/platform"
   npm start
   ```

   The schema lives in
   [`backend/src/repository/migrations/001_architecture_repository.sql`](backend/src/repository/migrations/001_architecture_repository.sql)
   and is applied automatically; you can also run it manually with `psql -d platform -f <file>`.

---

## 6. Verify it works (smoke test)

**macOS / Linux**
```bash
curl http://localhost:3001/health
curl -X POST http://localhost:3001/api/exec/public.get_low_stock_products \
  -H 'content-type: application/json' -H 'x-role: editor' -d '{"threshold":10}'
```

**Windows PowerShell**
```powershell
Invoke-RestMethod http://localhost:3001/health
Invoke-RestMethod -Method Post http://localhost:3001/api/exec/public.get_low_stock_products `
  -Headers @{ 'x-role'='editor' } -ContentType 'application/json' -Body '{"threshold":10}'
```

Expected: `{"status":"ok",...}` and a list of low-stock products.

---

## 7. Run the tests

| | macOS / Linux | Windows |
|---|---|---|
| Backend (71 tests) | `cd backend && npm test` | same |
| Frontend (23 tests) | `cd frontend && npm test` | same |

`npm test` is cross-platform (Jest / Vitest). No env setup required.

---

## 8. Production build

### Backend
The verified production run uses the same TypeScript entrypoint as dev, under a
process manager. (The `@platform/shared` package is consumed as TypeScript source
via a path alias, so a plain `tsc` emit is **not** directly runnable yet — see the
note below.)

```bash
cd backend
npm install
npm start              # ts-node entrypoint, honors PORT / DATABASE_URL
```

Run it under a supervisor for restarts and boot-on-startup:
- **Linux:** `pm2 start npm --name platform-api -- start` (or a `systemd` unit), or a container.
- **Windows:** run as a service with [NSSM](https://nssm.cc/) or `pm2`/`pm2-windows-startup`.

Put it behind a reverse proxy (Nginx/Traefik) for TLS.

> **Hardening (to ship a plain JS bundle):** add **`tsc-alias`** (MIT) after `tsc`
> to rewrite the `@platform/shared` path alias to the emitted
> `dist/shared/src/index.js`, then `node dist/backend/src/main.js` runs without
> ts-node. This isn't wired yet; `npm start` is the supported path today.

### Frontend
```bash
cd frontend
npm install
npm run build          # tsc + vite → dist/ (static assets)
npm run preview        # optional local preview of the production build
```
Serve `frontend/dist/` from any static host/CDN or the reverse proxy. Point the web
app's API base at your backend URL (the `HttpDataClient` base, currently
`http://localhost:3001`).

### Container sketch (optional, cross-platform)
- Backend image: `node:20-alpine`, `npm ci`, `npm run build`, `CMD node dist/main.js`.
- Frontend image: build stage then serve `dist/` via `nginx:alpine`.
- Compose: backend + frontend + `postgres:16`, with `DATABASE_URL` wired to the db service.

---

## 9. Ports & URLs

| Service | URL | Configurable |
|---|---|---|
| Backend API | http://localhost:3001 | `PORT` env |
| Web (dev) | http://localhost:5173 | `--port` flag to Vite |
| Health | http://localhost:3001/health | — |

---

## 10. Troubleshooting

| Symptom | Fix |
|---|---|
| `EADDRINUSE: 3001` (or 5173) | Another process owns the port. Set `PORT` (§4) or stop it: macOS `lsof -i :3001`; Windows `netstat -ano \| findstr :3001` then `taskkill /PID <pid> /F`. |
| Web shows a different app on :5173 | Another Vite project is running there. Start with a free port: `npm run dev -- --port 5184`. |
| `npm install` fails behind a proxy | Configure `npm config set proxy …` / registry; corporate mirrors are fine (all deps are permissive OSS). |
| PowerShell "running scripts is disabled" | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (npm uses `.ps1` shims). |
| Postgres connection refused | Ensure the service is running and `DATABASE_URL` host/port/creds are correct; the app falls back to in-memory only when `DATABASE_URL` is **unset**. |
| Node version errors | Upgrade to Node 18+ (`node -v`). |

---

## 11. What you get after deploy

- A running **API** exposing the metadata catalog, generic Data Gateway, procedure
  execution, governance (versioned repository + audit), and the **two-layer**
  consumer/developer workspace endpoints (see [docs/LLD.md §4](docs/LLD.md)).
- A **web app** with the live Renderer demo and the visual **Designer**.
- All on a **100% open-source** stack — no licensed components required.
