# CMUL Life — API reference

Base URL: `/api` (development: `http://localhost:4310/api`, proxied at `http://localhost:5173/api`).  
Auth: `Authorization: Bearer <accessToken>` unless marked **public**.  
Errors: JSON `{ statusCode, message, error? }`. Validation is whitelist-based.

## Auth

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/signup` | public | `{ email?, phone?, displayName, password, consent, ageConfirm }` → user + tokens. |
| POST | `/auth/login` | public | `{ identifier, password }` → user, profile, tokens. |
| POST | `/auth/refresh` | public | Rotate refresh token; old session revoked. |
| POST | `/auth/logout` | public | Revoke a refresh session (idempotent). |
| GET | `/auth/me` | player | Current user + profile. |
| POST | `/auth/school-email/request` | player | Generate/send 6-digit verification code. Dev mode may return `devCode`. |
| POST | `/auth/school-email/confirm` | player | `{ code }`; sets verified school email. |
| GET | `/auth/export` | player | Download account/profile/attempts/journeys JSON. |
| DELETE | `/auth/account` | player | `{ password, confirmation: "DELETE" }`; cascades profile, sessions, attempts, journeys and social links. |

## Stakeholder surveys

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/surveys` | public + survey ingest key | Accept a gated survey response. Requires header `x-survey-ingest-key`. Body: `{ audience, consent, formVersion?, answers }`. Returns `{ id, receivedAt }`. |
| GET | `/admin/surveys?audience=` | admin | List stored survey responses. `audience` can be `students`, `staff`, `patients` or `departments`. |
| GET | `/admin/surveys/export.csv?audience=` | admin | Download a wide CSV of responses. |

`SURVEY_OPEN` must be `true`; otherwise the submission endpoint returns 403. The survey pages stay in preview mode and both services stay closed until institutional, ethics and privacy approvals are complete. The endpoint does not store client IP addresses.

## Public content

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Service, storage, seed counts, uptime. |
| GET | `/meta` | Product metadata and feature list. |
| GET | `/content/map` | Full editable map JSON. All zones include a verify flag. |
| GET | `/content/announcements` | Active announcements, pinned first. |
| GET | `/content/events` | Active seasonal events. |
| GET | `/content/world-state` | Current rotating campus event + mechanical effects. |
| GET | `/content/scenarios?mode=patient|visitor|practitioner` | Sanitised scenarios; **no correct choices or expected note terms**. |
| GET | `/content/scenarios/:id` | Sanitised scenario. |
| GET | `/content/scenarios/:id/guide` | Sanitised printable route/guide (correct choices and expected note terms stripped). |
| GET | `/content/quiz-courses` | Course list and counts. |
| GET | `/content/clerking-cases` | Sanitised fictional clerking cases. |
| GET | `/content/osce-stations` | OSCE station data with `correctOrder: []`. |
| GET | `/content/search?q=` | Search zones and scenario routes. |
| GET | `/content/npcs?scene=campus|hospital` | Fictional cast with roles, positions and conversation topics. |
| GET | `/content/stats` | Public content counts including characters. |
| GET | `/presence/online` | Online player count and current positions. |

## Player profile and world

| Method | Path | Purpose |
|---|---|---|
| POST | `/game/character` | Create character. Mode-specific fields: studentLevel/studentProgram; practitionerRole/department; complaint/isEmergency; visitingWard/relationship. |
| GET | `/game/profile` | Hydrate clock/needs/quests and return profile. |
| POST | `/game/action` | `{ type: eat|rest|shower|toilet|fun|study|work|transport, zoneId }`; server validates location/actions/unlock/money/cooldown. |
| POST | `/game/npc-talk` | `{npcId, topicId}`; validates the seeded character/topic, rate-limits and awards topic XP once per 24h. |
| PATCH | `/game/settings` | lowBandwidth, sound, reduceMotion. |
| PATCH | `/game/avatar` | Avatar colours/accessory/hair/hair colour/facial hair/pattern. Local photo portraits are not accepted or stored by the API. |
| POST | `/game/allowance` | Student weekly fictional allowance (once per game week). |
| POST | `/game/rent` | Student semester rent (fictional Game Naira). |
| GET | `/game/leaderboard?period=all|weekly&limit=25` | XP leaderboard. |

## Quiz engine

| Method | Path | Purpose |
|---|---|---|
| POST | `/quiz/start` | `{ mode: practice|timed|exam|practical, courseCode?, count? }` → attempt with public questions and expiry. |
| GET | `/quiz/attempts/:id` | Resume unsubmitted attempt. |
| POST | `/quiz/attempts/:id/submit` | `{ answers: { [questionId]: optionId } }`; server scores, updates mastery/review queue/XP, returns explanations. |
| GET | `/quiz/review` | Due spaced-repetition items and mastery. |
| GET | `/quiz/history` | Recent submitted attempts. |

## Journeys and shifts

| Method | Path | Purpose |
|---|---|---|
| GET | `/journeys/active` | Current run + sanitised current step. |
| POST | `/journeys/:scenarioId/start` | Start a run; conflicts if another is active. |
| POST | `/journeys/runs/:runId/step` | `{ stepId, zoneId?, choiceId?, note? }`; wrong turns/feedback accepted for learning. |
| POST | `/journeys/runs/:runId/abandon` | Abandon active run. |
| GET | `/journeys/history` | Last 30 runs. |

Step handling:

- `navigate`: `zoneId` must be in `targetZoneIds`.
- `choose` / `queue`: `choiceId`; wrong choices are logged and penalised.
- `write`: note must include at least half of the scenario's `expectedTerms`; never exposes the expected terms publicly.
- Completion computes wayfinding score, XP, badges, history and analytics. World events may add travel/queue minutes and practitioner shift bonus XP.

## Student

| Method | Path | Purpose |
|---|---|---|
| GET | `/student/timetable` | Weekly sample sessions, current/next class, clock, attendance, exam windows, postings. |
| POST | `/student/attendance` | `{ sessionId, zoneId }`; validates game day/time/venue and records attendance. |
| GET | `/student/postings` | Sample rotations and verification note. |
| GET | `/student/clerking` | Sanitised fictional cases. |
| GET | `/student/clerking/:id` | Sanitised case. |
| POST | `/student/clerking/:id/stage` | `{ stageId, optionId }` → correctness + feedback. |
| POST | `/student/clerking/:id/complete` | `{ answers }` → score, teaching point, XP. |
| GET | `/student/osce` | Station list. |
| POST | `/student/osce/:id/submit` | `{ order: number[] }` → positional score and model sequence. |
| GET | `/student/exams` | Season, stress, mastery, windows, results, carryovers. |
| GET | `/student/progress` | Semester review eligibility and promotion history. |
| POST | `/student/promote` | Server-validated semester progression; promotes level/semester or graduates the in-game MBBS pathway. |

## Social

| Method | Path | Purpose |
|---|---|---|
| GET | `/social/players?q=` | Player directory + online status. |
| GET | `/social/mentors` | Higher-level student mentors. |
| GET | `/social/friends` | Pending/accepted/mentor connections. |
| POST | `/social/friends/request` | `{ targetUserId, kind: friend|mentor }`. |
| POST | `/social/friends/:id/respond` | `{ accept }`. |
| DELETE | `/social/friends/:id` | Remove connection. |
| POST | `/social/block` | `{ targetUserId, block }`. |
| POST | `/social/reports` | `{ messageId, reason }`; stored for moderator review. |
| GET | `/social/groups` | Study groups. |
| POST | `/social/groups` | `{ name, description, courseCode, meetingZoneId }`. |
| POST | `/social/groups/:id/join` | Join group. |
| POST | `/social/groups/:id/leave` | Leave/delete own group. |

## Gamification

| Method | Path | Purpose |
|---|---|---|
| GET | `/gamification` | Quests, streak, weekly XP, badge catalog. |
| POST | `/gamification/quests/:id/claim` | Claim completed quest reward (server-validated). |

## Admin CMS and analytics

All endpoints require a staff role. Admin role required where noted.

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/admin/analytics` | admin | Active users, completion rate, average quiz score, mode mix, 7-day active, most-failed steps, open reports. |
| GET | `/admin/map` | admin/editor | Full map including unsanitised content. |
| PUT | `/admin/map` | admin/editor | Replace map; validates dimensions, unique IDs, verify flags. |
| POST | `/admin/map/zones` | admin/editor | Add zone. |
| PATCH | `/admin/map/zones/:id` | admin/editor | Edit zone. |
| DELETE | `/admin/map/zones/:id` | admin/editor | Delete zone. |
| GET | `/admin/quiz?q=&course=` | admin/editor | Full question bank. |
| POST / PATCH | `/admin/quiz[/:id]` | admin/editor | Create/update question; validates options and correct key. |
| DELETE | `/admin/quiz/:id` | admin/editor | Delete question. |
| GET | `/admin/scenarios` | admin/editor | Full scenarios. |
| POST / PATCH | `/admin/scenarios[/:id]` | admin/editor | Create/update scenario with step validation. |
| DELETE | `/admin/scenarios/:id` | admin/editor | Delete scenario. |
| POST | `/admin/import/quiz` | admin/editor | `{ format: json|csv, data }`; returns imported/skipped/errors. |
| POST | `/admin/import/scenarios` | admin/editor | `{ format: json|csv, data }`; nested steps/guide JSON fields for CSV. |
| GET / POST | `/admin/announcements[/:id]` | admin/editor/moderator | Manage notices (POST upserts). |
| DELETE | `/admin/announcements/:id` | admin/editor/moderator | Delete notice. |
| GET / POST | `/admin/events[/:id]` | admin/editor | Seasonal events (POST upserts). |
| DELETE | `/admin/events/:id` | admin/editor | Delete event. |
| GET | `/admin/reports?status=` | admin/moderator | Moderation queue. |
| POST | `/admin/reports/:id/moderate` | admin/moderator | `{ action: dismiss|actioned, ban? }`. |
| GET | `/admin/users?q=` | admin/moderator | User directory. |
| POST | `/admin/users/:id/ban` | admin/moderator | `{ banned }`; revokes sessions when banned. |

## WebSocket events

Namespace: default (`/`), URL same origin, auth `{ auth: { token: accessToken } }`.

Client → server:

- `position` `{ x, y }`
- `emote` `{ emote }` — wave|clap|heart|laugh|book|run
- `chat:typing`
- `chat:send` `{ text }` (max 280, rate-limited, filtered)

Server → client:

- `session:ready` `{ online }`
- `presence:init` `PresencePlayer[]`
- `presence:join`, `presence:update`, `presence:leave`
- `presence:emote` `{ socketId, userId, emote }`
- `chat:history` `ChatMessage[]`
- `chat:message` `ChatMessage`
- `chat:typing` `{ userId, displayName }`

## Example: login and play

```bash
BASE=http://localhost:4310/api
TOKEN=$(curl -s -X POST "$BASE/auth/login" -H 'Content-Type: application/json' \
  -d '{"identifier":"student@cmul.life","password":"CampusLife2026!"}' | jq -r .accessToken)
curl -s "$BASE/game/profile" -H "Authorization: Bearer $TOKEN" | jq '.displayName,.level,.money'
curl -s -X POST "$BASE/quiz/start" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"mode":"practice","courseCode":"ANA101","count":5}' | jq '.questions[0].stem'
```
