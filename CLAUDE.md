# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`nvsk_api` is a machine-to-machine (no UI, no sessions) Express + Sequelize + PostgreSQL + Redis API for ingesting government school data (attendance, enrollment, assessments) per Indian state. Callers are state education-department pipelines identified by a 2-digit `stateId` (e.g. `24` = Gujarat, `01` = J&K). Runs Node `v20.11.1` (`.nvmrc`); use built-in `fetch` and `node --test` — do not add axios/jest/mocha.

## Commands

```bash
npm run dev                 # nodemon server.js (local)
npm start                   # pm2-runtime server.js (prod)
npm run test:unit           # unit + in-process integration tests (node --test oauth/tests/)
node --test oauth/tests/middleware.test.js          # a single test FILE
node --test --test-name-pattern="rotation" oauth/tests/   # tests matching a name
npm run test:assessment     # LIVE e2e script — needs a running server + reachable auth service + DB
node scripts/test-apis.js [auth|school-v1|school-v2|assessment]   # LIVE e2e driver (real DB writes)
npx eslint .                # lint (airbnb-base)
```

- **Config is env-only** (`config/index.js` → `dotenv`). `.env` is gitignored; `.env.example` documents every var. The app **requires `AUTH_API_BASE_URL`** or auth returns 503.
- **`npm run test:unit` needs no DB and no network to a DB** — the models, the Sequelize instance, and Redis are stubbed via `require.cache` in the test files. It *does* reach the live auth service for a real public key in some tests unless that fetch is stubbed.
- Running a single **unit** test: point `node --test` at the file. The runner executes every `oauth/tests/*.test.js`; each file sets its own `process.env` **before** requiring `config` (config reads env once at require time), so per-file env is isolated only because `node --test` forks a process per file.

## Authentication — the core cross-cutting concern

This service **issues no tokens**. It locally verifies **RS256** access tokens minted by a central "Generic Authentication API" (`AUTH_API_BASE_URL`). Understanding this requires `oauth/middleware/index.js`, `oauth/public-key-manager.js`, `config.auth`, and `server.js` together.

- **Verification** ([oauth/middleware/index.js](oauth/middleware/index.js)): `authenticateToken` is the export every protected route uses; **its name/path must not change** (10 handlers in `school/route` + `assessment/route` depend on it, and none read `req.user`). It pins `algorithms: ['RS256']` (alg-confusion defense), then enforces **tenant isolation**: the token's `state_id` claim must equal the `:stateId` URL param.
- **`state_id` is a NUMBER in the token** (e.g. `5`) but the URL param is a **2-digit zero-padded string** (`'05'`). `normalizeStateId` does `String(value).padStart(2, '0')`. Clients MUST send 2-digit `:stateId` (`01`, `24`, `99`) — this matches the UDISE prefix convention (see below), not a new rule.
- **Claim shape**: live tokens carry the user id in **`user_id`**, not `sub` (the spec doc says `sub`); middleware uses `decoded.sub ?? decoded.user_id`. `/login` on the auth service is **form-encoded** (`application/x-www-form-urlencoded`), not JSON, and returns the token under `data.access_token`.
- **No refresh-token flow.** On expiry the middleware returns 403; the client re-runs `/login` (or the auth service's `/refresh`) — nvsk_api is not involved.
- **Public-key caching** ([oauth/public-key-manager.js](oauth/public-key-manager.js)): read path is **static pin → L1 in-memory (60s) → Redis (`auth:public_key`, 5min TTL) → origin `GET /public-key-read`**. Origin is hit ~once per 5 min per cluster; a single-flight guard prevents fetch stampedes. On an `'invalid signature'` verify failure (key rotation) it force-refreshes, **throttled** (full window on success, short cooldown on failure). Error handling is deliberately split: **Redis failures fail soft** (fall back to origin), but **no key at all fails closed** (`503 auth_unavailable`).

## Error-contract split (blocks are NOT interchangeable)

- Central-auth routes: missing token `401`, invalid/expired/forged/state-mismatch `403`, key unavailable `503 auth_unavailable`.
- **Maintenance gate** ([app.js](app.js)): a global middleware checks Redis set `maintenance:disabled_routes` (managed by `/api/admin/maintenance`, `x-admin-key` auth) and returns `503 service_unavailable` for matching `METHOD /path` patterns — **before** auth. It **fails open** on Redis error. A `503 service_unavailable` means maintenance, not auth.
- `423` (Locked) is this codebase's convention for "UDISE code doesn't match the state" in bulk handlers.
- `fetch-data` uses its own `code`/`message` shape and a static API key, not JWT.

## Data flow & schema

- **Two Postgres connections**: `utils/sequelize.js` (main; all models) and `utils/rvsk-replica-sequelize.js` (read replica; only `fetch-data`). Schemas: `auth`, `rvsk_masters`, `attendance`, `enrollment`, `assessment`. Sequelize connects **lazily** (no connection at `require`), which is why tests can boot the app without a DB.
- **V1/V2 duality**: attendance and enrollment each have a flat **V1** and a richer **V2** (gender × social-category × grade). Student-attendance V2 is **wide-columnar** (`male_present`, `sc_absent`, …); enrollment V2 is **dimensional** (one row per grade × `dimension_type` × `dimension_value`). Route handlers transform the nested JSON request into these row shapes inline in `school/route/index.js`.
- **Enrollment is a two-stage async pipeline**: `info-update` writes to `enrollment.*_update_temp` **and** `*_update_history`; a **stored procedure** (`scripts/process_school_enrollment_updates*.sql`, run out-of-band) merges temp → `rvsk_masters.school` and truncates temp. The API never writes the master table directly.
- **Assessment is an ordered flow** ([assessment/service/index.js](assessment/service/index.js)): `register` → `upload/subject-level` → `upload/lo-level` (requires the matching subject-level row to exist) → `status` (close). Registration enforces one active session per (type, state) and heavy master-data validation (assessment_type, medium, subject, academic-year-in-`state_academic_year_master`). Upload/close identify the session by a **guessable, `Date.now()`-based `assessment_id`** passed in the URL, re-validated against `stateId`.
- **`fetch-data`** ([fetch-data/](fetch-data/service/index.js)) is an encrypted SQL tunnel: client AES-encrypts a raw SELECT, server decrypts with a per-DB key, wraps it `select * from (<q>) limit N`, runs it on the **replica**, and returns the AES-encrypted result. Guarded by a static `DATA_API_KEY` + a Redis-backed **global** rate limiter.

## Gotchas that bite

- **No DB transactions anywhere.** Handlers that do multiple writes are not atomic: enrollment `info-update` (temp + history, up to 4 `bulkCreate`s in V2) and assessment uploads (main + history table). A mid-sequence failure diverges the tables. Wrap new multi-write handlers in `sequelize.transaction()`.
- **`node_modules` is often root-owned here** (past `sudo npm install`); `npm install` may `EACCES`. `rm -rf node_modules` only works while the dir is empty (repo root is user-owned). Prefer `npm install --no-package-lock` when you must reinstall without churning the committed lockfile — the local npm version rewrites the whole lockfile otherwise (this is why the `jsonwebtoken` v9 bump was deferred).
- **Two Joi versions coexist**: `@hapi/joi@16` (school + assessment routes) and `joi@17` (fetch-data schema). Match whatever the file you're editing already imports.
- **`raw: true` and manual `.length = 0` / `.clear()`** in the assessment service are intentional memory mitigations for large batches — keep them.
- Tests stub `utils/redis` (and, for reachability tests, the models) via `require.cache` injection **before** requiring the app/middleware; preserve that ordering or `node --test` can hang on a live Redis TLS connection.
