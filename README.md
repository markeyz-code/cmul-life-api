# CMUL Life API

NestJS 10 backend, shared TypeScript contracts, seed content and gameplay systems for **CMUL Life**, an unofficial educational campus and LUTH wayfinding life-sim set in Idi-Araba, Lagos.

> **Educational only.** Not medical advice, not an official CMUL or LUTH product, not endorsed by either institution. All patients, cases, staff, characters, buildings, room numbers, fees and routes are fictional or explicitly marked as sample data. Never enter real patient information.

The frontend lives in a separate repository: [markeyz-code/cmul-life-web](https://github.com/markeyz-code/cmul-life-web).

## What is in this repo

- NestJS API with JWT access/refresh rotation, role-based access (`player`, `admin`, `content_editor`, `moderator`), rate limits, Socket.IO chat/presence and admin CMS.
- Server-authoritative gameplay: compressed clock, needs, money, actions, XP, levels, quests, badges, streaks, world events, scenarios, quizzes, exams, clerking, OSCE and wayfinding journeys.
- **39-zone** sample campus/LUTH map with **9 walk-in hospital cutaway rooms** and **5 detailed residential houses/quarters**.
- **50 fictional characters** with deterministic procedural avatars from the shared contract, ambient speech and server-validated conversations.
- **100 quiz questions**, 7 branching scenarios, 3 clerking cases, 5 OSCE stations, 7 world events and 7 season events.
- Zero-install JSON storage for development, with optional MongoDB and Redis adapters.
- Optional SMTP-ready school-email verification using a development code flow.
- Demo seeding controlled by `SEED_DEMO_PLAYERS`.
- API e2e, unit and typecheck coverage.

## Quick start

```bash
pnpm install
cp .env.example .env
pnpm dev
```

- API: `http://localhost:4310/api`
- Health: `http://localhost:4310/api/health`
- Web client (separate repo): `http://localhost:5173`
- In development, set `WEB_ORIGIN=http://localhost:5173`.

Useful commands:

```bash
pnpm dev             # compile shared contracts then run Nest in watch mode
pnpm build           # shared + Nest production build
pnpm start           # run built API
pnpm typecheck
pnpm test            # shared unit tests + API unit tests
pnpm test:e2e        # API e2e suite
pnpm seed            # re-run the seed command
```

### Demo accounts

When `SEED_DEMO_PLAYERS=true`:

| Role | Email | Password |
| --- | --- | --- |
| Student | `student@cmul.life` | `CampusLife2026!` |
| Patient | `patient@cmul.life` | `CampusLife2026!` |
| Visitor | `visitor@cmul.life` | `CampusLife2026!` |
| Practitioner | `doctor@cmul.life` | `CampusLife2026!` |
| Content editor | `editor@cmul.life` | `CampusLife2026!` |
| Moderator | `moderator@cmul.life` | `CampusLife2026!` |

The administrator is created from `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `ADMIN_NAME`; it is not tied to demo seeding. For a public demo, set a strong admin password. For a private deployment, set `SEED_DEMO_PLAYERS=false`.

## Configuration

Copy `.env.example` to `.env` and set:

- `WEB_ORIGIN` — exact frontend origin allowed by CORS, e.g. `https://cmul-life-web.vercel.app`
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` — long random values, generated on Render
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`
- `SEED_DEMO_PLAYERS` — `true` only for a public demo with fictional data
- `MONGODB_URI` / `MONGODB_DB` — optional durable storage; leave blank to use the JSON store
- `REDIS_URL` — optional shared cache/Socket.IO adapter
- `DATA_DIR` — JSON store location if Mongo is not configured
- `SMTP_*` — optional; school-email verification uses the dev-code flow without SMTP

Storage fallback order: MongoDB when `MONGODB_URI` is set; otherwise JSON in `DATA_DIR`. Redis is optional. On Render's ephemeral filesystem, configure MongoDB for durable data.

## Deploy

### Option A — Render (blueprint)

The repo contains `render.yaml` and a production `Dockerfile`.

1. Create a Render Blueprint from this repo.
2. Set `WEB_ORIGIN` to the deployed frontend origin.
3. Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and (optionally) `MONGODB_URI`/`REDIS_URL`.
4. Choose whether `SEED_DEMO_PLAYERS` should be `true`. The blueprint defaults to `false`; set it to `true` only for a public fictional demo.
5. Health check: `/api/health`. Port: `4310`.

If `plan: starter` is not desired, change the plan in `render.yaml` in your fork.

### Option B — Docker / VPS

```bash
#define env values, then:
docker compose up --build -d
```

The compose file runs API + MongoDB + Redis. Set `WEB_ORIGIN` to the frontend origin and put a TLS-terminating proxy in front of port 4310.

## Shared contracts

`packages/shared` is bundled here so the API can install and build on its own. The same `packages/shared` folder is also included in the web repository. Keep both copies in sync when changing shared DTOs/types; the API is the source of truth for server validation.

## API overview

See [docs/API.md](docs/API.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Key public prefixes:

- `/api/auth` — signup, login, refresh rotation, logout, me
- `/api/content` — map, cast, scenarios, quiz metadata, announcements, events, public stats
- `/api/game` — profile, actions, queries, conversations, gameplay state
- `/api/quiz`, `/api/exams`, `/api/journeys`, `/api/social`, `/api/admin`
- `/socket.io` — authenticated presence, chat and state updates

## Safety and data

- No real patient data model; conversations are moderated/validated and safe.
- Game Naira (`₲`) is fictional and cannot be withdrawn or exchanged.
- All map/clinical content is sample data; verify anything real with official CMUL/LUTH sources.
- Local portrait uploads belong to the web client and are never uploaded or exported by this API.
- Privacy and content notes: [docs/CMUL_CONTEXT.md](docs/CMUL_CONTEXT.md), [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md), [docs/LICENCES.md](docs/LICENCES.md).

## Licence

MIT. See [LICENSE](LICENSE).
