# CMUL Life — Architecture

**Status:** v1.0.0 · sample educational world · unofficial project  
**Scope:** browser multiplayer life-sim for CMUL/LUTH orientation learning, student study and wayfinding practice.

> Safety boundary: CMUL Life is not medical advice, not an official CMUL/LUTH system, and must never contain real patient data. In an emergency, go to the nearest emergency unit.

## 1. Product shape

The game has four entry modes sharing one campus, one time system and one profile economy:

- **Student** — MBBS sample pathway, timetable, attendance, lecture sprints, dissection-bench quizzes, clinical postings, clerking, OSCE ordering, mock exams, allowances, rent and side hustles.
- **Patient** — fictional complaints and scored wayfinding journeys through registration, cashier, clinics, labs, imaging, pharmacy and follow-up.
- **Visitor / caregiver** — ward finding, privacy-aware visiting rules, permitted supply runs, follow-up logistics.
- **Practitioner** — fictional shifts covering triage priority, escalation, SBAR referral, teamwork, discharge, documentation and handover.

All are educational simulations. Navigation and case data are editable sample content with verification flags.

## 2. Monorepo layout

```text
apps/
  api/                 NestJS REST + Socket.IO API
    src/
      auth/            signup, login, JWT access/refresh, school-email verification, export/delete
      game/            profile, needs/clock hydration, actions, budget, leaderboard
      quiz/            server-scored quiz attempts, mastery, spaced repetition
      journeys/        branching wayfinding/shift engine and scoring
      student/         timetable, attendance, postings, clerking, OSCE, exams
      social/          friends, mentors, groups, blocks, reports
      gamification/    XP, levels, quests, badges, streaks
      content/         public map/scenario/guide endpoints + world events
      admin/           role-protected CMS, imports, moderation, analytics
      realtime/        Socket.IO presence, chat, Redis adapter hook
      store/           JSON/MongoDB repository abstraction
      seed/            idempotent content and demo seed
  web/                 React 18 + TypeScript + Vite + Tailwind PWA
    src/
      components/game/ Canvas map renderer, A* routing, chat, quests, journey HUD
      pages/           Landing, auth, onboarding, map, student, journeys, shifts, social, admin, legal
      store/           auth, game, realtime, toast
packages/
  shared/              domain types, XP/streak rules, wayfinding scoring, profanity filter, game constants
content/               editable seed JSON: map, 100 questions, 7 scenarios, clerking, OSCE, events
docs/                  architecture, API, content guide, deployment, licences
deploy/                nginx reverse proxy config
```

## 3. Technology choices

| Layer | Choice | Why |
|---|---|---|
| Web | React 18, TypeScript, Vite, Tailwind | Fast route-level code splitting, accessible component system and a distinctive hand-built UI. |
| Game canvas | Custom Canvas 2D engine (`CampusCanvas.tsx`) | Deliberate replacement for Phaser/PixiJS. The custom renderer is ~50 KB minified for the map chunk and avoids a large engine download on 3G/low-end Android. It also gives direct control over low-bandwidth mode, DPR caps, culling and A* route drawing. |
| Backend | NestJS 10, TypeScript, Express | Modular guards, validation, REST + WebSocket integration in one deployable. |
| Realtime | Socket.IO 4 | Presence, movement, emotes and chat with reconnect and optional Redis adapter. |
| Dev data | JSON file repository | Zero-install demo. Every mutation is queued and atomically renamed into place. |
| Production data | MongoDB (optional `MONGODB_URI`) | Same repository API. Indexes are created on connect. |
| Cache | Redis (optional `REDIS_URL`) | Login/chat/work/report rate limits, login limiter and Socket.IO multi-instance adapter. Falls back in-process. |
| Auth | JWT access + rotating opaque-hash refresh sessions | Short access lifetime, revocable refresh sessions, role-based guards. |
| PWA | `vite-plugin-pwa` | App-shell caching, runtime caching for public content, install prompt, offline banner. |
| Tests | Jest + Supertest, Vitest, Playwright | Unit, API e2e and browser e2e. |

The custom Canvas engine is the only intentional stack substitution; all other requested technologies are used.

## 4. Runtime topology

```text
Browser (React + Canvas + Service Worker)
   │  HTTPS / WSS
   ▼
nginx / Railway edge
   │  /api/*  and  /socket.io/* proxy
   ▼
NestJS API ──── Socket.IO gateway (presence + chat)
   │
   ├── MongoDB (content, profiles, attempts, analytics)
   ├── Redis (rate limits, presence adapter, cache)
   └── JSON fallback (single-node dev)
```

In development, Vite proxies `/api` and `/socket.io` to the API, so the browser remains same-origin. In production Docker, nginx performs the same proxy. When the frontend is on a separate host (Railway), the web container receives `VITE_API_URL` at runtime and the API must allow that origin through `WEB_ORIGIN`.

## 5. Domain model

### 5.1 Account and session

`users`:

- `id`, `email` nullable, `phone` nullable, `passwordHash` (bcrypt), `displayName`
- `role`: `player | admin | content_editor | moderator`
- `schoolEmail`, `schoolEmailVerified`, `consentAt`, `banned`
- `lastSeenAt`, `createdAt`, `updatedAt`, `isSeed`

`sessions`: `id`, `userId`, `jti`, `refreshHash` (SHA-256), `createdAt`, `expiresAt`, `revokedAt`.  
`verifications`: one active 6-digit school-email code per user with `expiresAt`.

### 5.2 Player profile

One profile per user in `profiles`:

- `mode`: student | patient | visitor | practitioner
- `avatar`: skin, outfit, accessory, hair
- `needs`: hunger, energy, hygiene, bladder, fun, social (0–100)
- `vitals`: stress, health, patience, knowledge
- `clock`: day, weekday, hour, minute, semesterWeek, season
- `money` (fictional Game Naira), `xp`, `level`, `weeklyXp`, streak
- `quests`: daily and weekly items, `badges`
- `courseMastery`, `reviewQueue` (spaced repetition)
- `journeyHistory`, `examResults`, `activeJourneyRunId`
- `counters`: lectures, quizzes, questions, correct answers, journeys, shifts, study, chats, perfect quizzes, best journey score
- `settings`: lowBandwidth, sound, reduceMotion
- `cosmetics`, `blockedUserIds`, `lastTickAt`, `lastActionAt`
- mode-specific details:
  - student: program, level, phase, semester, postings, attendance, promotion history, graduation flag
  - avatar: skin, outfit, hair, hair colour, accessory, optional facial hair and outfit pattern
  - ambient NPCs: name, role, scene, zone, coordinates, avatar, mood, prop, fictional flag, ambient lines, role-specific topics
  - patient: fictional complaint, emergency flag
  - visitor: sample ward, relationship
  - practitioner: role, department, sample call rota

**Map:** hospital rooms carry an `interior` flag. Walkability skips those footprints, approach points land just inside the doorway, and the client renders a cutaway room with furniture and a fictional cast. Other buildings remain solid.

**Housing:** residential zones use a detailed exterior renderer: roof, porch or balcony, windows with security bars, doors, water tanks, generators, fences, gates, cars and compounds. Current sample housing: `student-hostel`, `doctors-quarters`, `staff-bungalow`, `idi-araba-family-house`, `guest-house`. Houses are illustrative, not real addresses.

**UI surfaces:** page and card backgrounds are white. Rounded cards, pill navigation, lime active states, lilac calls to action and soft shadows are provided by `apps/web/src/styles/lagos-theme.css`. The styling layer is separate from Tailwind utility processing.

**Patient entry:** a patient character starts just outside the OPD cutaway; students keep the main-gate spawn and visitor/practitioner characters can route to OPD from the Hospital mode control.

**Optional portrait:** a user may select a local image in onboarding/settings. The browser crops it to 320×320 JPEG and stores it in `localStorage` keyed by user ID. It is never uploaded, sent over Socket.IO, included in exports or used by the procedural canvas sprite. Other players see the avatar configuration only.

**CMUL context:** `/medilag` carries sourced institutional history with citations and explicitly separates real facts from invented game content. See `docs/CMUL_CONTEXT.md`.

**People:** 50 fictional NPCs are seeded from `content/npcs.json`. The client renders them deterministically with idle drift, name/role tags, mood, props and ambient speech; conversations are server-validated and award XP only once per topic per 24h.

**Clock:** one real second advances one game minute. Needs decay continuously. The game clock is hydrated on profile fetch/actions and persisted. A semester is 12 game weeks, each game day is 24 real minutes, and a season label is derived from the week.

**Hydration:** on each profile read, elapsed real time (capped at 30 minutes) is applied to clock, needs and stress. If hunger hits zero or stress maxes out, health falls. Hydration persists so offline progress is bounded rather than instant burnout.

### 5.3 Content

- `maps` — one document (`id: main`), 39 zones, roads, trees, ponds, disclaimer, spawn. Zones include entrance, dimensions, category, kind, colour, actions, unlockLevel and mandatory `verifyFlag`.
- `quiz` — 100 sample questions. Fields: course, phase, type (mcq/sba/osce), difficulty, stem, options, correct option, explanation, tags, source note, verification flag.
- `scenarios` — 7 branching scenarios: 3 patient, 2 visitor, 2 practitioner. Steps are `navigate | choose | queue | write`, each with guide text, rationale and scoring metadata. A printed guide is separate.
- `clerking_cases` — 3 fictional five-stage cases.
- `osce_stations` — 5 ordering mini-games.
- `announcements`, `events` — CMS-managed notices and seasonal moments.
- `world_events` — 7 rotating conditions (rain, transport delay, power outage, long queues, surprise quiz, ward emergency drill, sample strike notice).

All seeded content is marked sample data. The API refuses to save a map zone without a verify flag and refuses scenarios without a verify flag and disclaimer.

### 5.4 Activity

- `quiz_attempts`: question IDs, mode, answers, expiry, score, submission.
- `journey_runs`: current step, wrong turns, correct steps, spend, start/last step, status, score.
- `chat_messages`: campus channel, filtered flag, timestamps.
- `reports`: reporter, reported user, message copy, reason, status, reviewer.
- `friendships`: friend/mentor request statuses.
- `study_groups`: course, meeting zone, owner, member IDs.
- `analytics`: anonymous event stream (started/completed journey, failed step, quiz submitted, chat sent, etc.).

### 5.5 Analytics event examples

```json
{ "event": "journey_step_failed", "scenarioId": "patient-new-opd-card", "stepId": "p1-pay", "stepTitle": "Confirm before paying" }
{ "event": "quiz_submitted", "mode": "practice", "meta": { "percent": 70 } }
{ "event": "chat_sent", "meta": { "filtered": true } }
```

## 6. Scoring and progression rules

### 6.1 Wayfinding score

```text
score = clamp(
  1000
  - wrongTurns × 60
  - max(0, elapsedRealMinutes - estimatedMinutes - 3) × 8   (capped at 180)
  - min(120, spentGameNaira / 25),
  100, 1000
)
```

Pass threshold is content-defined (650–700 usually). XP is proportional to score; badges for first completion, 900+ score, and practitioner shifts. World events can add navigation/queue minutes or shift XP.

### 6.2 Quiz

- Questions and timers are server-created; correct answers are stripped from start/attempt public payloads.
- Submission validates option IDs, scores against the stored key and returns explanations only after scoring.
- Course mastery = cumulative correct / attempted.
- Spaced repetition: correct doubles interval (max 60 days); incorrect resets and is due in 10 minutes.
- Mock exams save a result with pass/carryover state. No official academic standing.

### 6.3 XP and levels

`level = min(50, floor(sqrt(xp / 100)) + 1)`, so level 2 at 100 XP and level 3 at 400 XP. XP is awarded only by server-side actions, quiz scoring, journey completion, quest claims and streaks; the XP increment per award is capped.

### 6.4 Quests and streaks

Daily (3) and weekly (2) quests are deterministically picked from templates per user/date/week, ensuring consistent quests across requests. Quest progress increments on the relevant server action. Streaks use UTC calendar days; consecutive activity increments, gaps reset to 1, and new-day activity grants 10 XP. Game-day and real-day behaviour are intentionally separate: streaks are a real habit mechanic.

## 7. Anti-cheat and safety controls

- Server-authoritative quiz keys, scoring, XP awards, money deductions, quest completion and journey advancement.
- Action endpoint validates the zone exists, the action is enabled there, the area is unlocked, money is sufficient, and a cooldown/rate limit applies.
- Server clamps XP and needs, rejects unknown content and prevents repeated quiz submission.
- Chat has a 280-character cap, HTML stripping, profanity masking, 2-second per-user rate limit and reporting.
- Login, signup, work, report and chat limits use Redis or in-process fallback.
- Role guards on all admin endpoints; a player receives 403.
- Admin content validation requires verification flags and educational disclaimers.
- **Known limit:** movement is rendered client-side, so the API validates the claimed zone rather than exact avatar distance. This is deliberate for a low-cost browser demo; a production anti-cheat upgrade should send signed position snapshots or validate zone occupancy server-side.

## 8. Realtime design

- Socket.IO handshake verifies the access JWT and requires an existing profile.
- Presence is an in-memory map of `socketId → {userId, name, avatar, x, y, emote}`; Redis adapter enables multi-instance room fan-out.
- Position events are client-throttled (~11/s) and clamped to map dimensions.
- Chat is persisted, filtered server-side, then broadcast to the `campus` room. Last 40 messages are replayed on connect.
- Emotes broadcast a timed overlay.
- Reports are submitted by REST so moderators can review persisted evidence.

## 9. Privacy and compliance design

- Data minimisation: only account, game progress, social and operational data. No real health record fields exist.
- Consent captured at signup; age confirmation 13+.
- Self-service JSON export and cascading account deletion.
- Password hashing, rotating refresh sessions, role-based access, rate limits.
- Privacy and terms pages are shipped; operators must configure a real contact and complete local legal review.
- Aggregate analytics only; no clinical profiling or advertising trackers.
- NDPA-aligned principles documented, but this is not a legal certification.

## 10. Performance

- Route-level lazy loading; main JS ~86 KB gzip in the production build.
- Canvas DPR capped at 2 (1 in low-bandwidth), only visible zones/trees drawn, labels only for visible zones, single rAF loop, cached interpolated remote positions.
- No external image assets; original SVG/CSS canvas art and packaged WOFF2 fonts.
- PWA precaches app shell and public content; low-bandwidth mode disables animated patterns, reduces canvas resolution and effects.
- JSON store writes are serialized and atomically renamed. Production should use Mongo.

## 11. Assumptions and deliberate limitations

1. All map, timetable, fee, route, ward and workflow data is illustrative sample content. The game does not claim to know real LUTH/CMUL details.
2. Game Naira is fictional and has no monetary value.
3. MBBS is the only programme exposed in the UI; `student.program` exists in the type model for future programmes.
4. Small-group/mentor features are player social features, not clinical supervision.
5. The backend uses a generic document repository rather than Mongoose schemas to preserve JSON/Mongo parity; validation lives in services and DTOs.
6. Resend email is optional. Dev school-email codes are returned to the client and logged outside production; production uses `RESEND_API_KEY`/`RESEND_FROM` and never returns dev codes.
7. No real-time voice, file uploads, payments, advertisements, telemedicine or real appointment booking.
8. Analytics is operational, not clinical research.
