# Verification log

Date: 27 October 2026 · environment: macOS, Node 22, Chrome, MongoDB 7 and Redis 7 containers for adapter checks.

## Automated test commands

```bash
pnpm typecheck
pnpm test
pnpm --filter @cmul/api test:e2e
pnpm --filter @cmul/web test:e2e
pnpm build
```

## Results

| Suite | Result |
|---|---|
| TypeScript typecheck (shared, API, web) | passed |
| Shared unit tests | 5 passed |
| API unit tests | 3 passed |
| Web unit tests | 6 passed |
| API e2e (Jest + Supertest) | 13 passed |
| Browser e2e (Playwright) | 12 passed |
| Total automated checks | 39 (14 unit, 25 e2e) |
| Production build + PWA service worker | passed |
| Docker API image | built and started |
| Docker web image (nginx/PWA) | built and served |
| API with MongoDB + Redis | connected, seeded, login worked |
| nginx `/api` + `/socket.io` proxy | REST, login, canvas and chat verified |
| Production preview service worker | registered and controlling the page |

### API e2e coverage

Health/seed integrity, sanitised content (no quiz keys/expected note terms), signup/login/me, refresh rotation + reuse rejection, role denial (player 403), zone-gated actions and locked zones, fictional cast/conversation XP, server-scored quiz + duplicate submit rejection, full wayfinding journey with wrong turn, printable guide, analytics after journey, semester promotion/graduation prerequisites, timetable/attendance, clerking, OSCE, exam desk, friends/mentor/groups, school-email verification + account deletion cascade, CSV quiz import validation, moderation and editor role restrictions.

### Browser e2e coverage

Landing/guide/privacy/Medilag; auth split-screen fixed-side-panel scrolling; student map + student desk; server-scored quiz submission; patient journey start/abandon on the shared canvas; signup + character onboarding; two-player presence and filtered chat, populated hospital cast and safe NPC conversation, Medilag sources page, local-only portrait crop, cutaway map; sign-out and account switching; content-editor restricted navigation; admin analytics/map/moderation.

## Manual checks performed

- Desktop and 390×844 mobile map rendering (Canvas fills container after responsive fix).
- WASD movement, click-to-move, waypoint route and zone interaction.
- World event banner and effects (rain, transport delay, long queues, surprise quiz, strike, power outage, ward drill).
- Live Socket.IO presence between two logged-in players; filtered profanity; chat delivery.
- Character onboarding for a fresh account, including avatar choice and MBBS details.
- Profile settings, low-bandwidth toggle and persistent disclaimer.
- Admin map/quiz/scenario editors, moderation queue and analytics views.
- JSON store persistence across API restart (317 KB clean seed database).
- Clean seed counts: 100 quiz questions, 7 scenarios, 39 map zones, 7 world events, 3 clerking cases, 5 OSCE stations.
- Printable route layout under print emulation: app chrome hidden, article visible, safety footer retained.
- Original screenshots captured from the running app in `docs/screenshots/`.
- Auth split-screen: left panel stays fixed while the right form scrolls in its own column (1440×700 assertion plus manual check).
- White light surface theme visually checked on landing, login, map, hospital, student, guide, Medilag, settings and 390×844 mobile; detailed house facades checked at the residential close.
- Sourced Medilag page checked for source links, distinction between real history and fictional vignettes.
- Local portrait cropper checked: file selection, crop sliders, local storage write, image display; no network upload.
- Hospital cutaway render, patient OPD start point and walk-in pathfinding inspected at desktop and 390×844 mobile sizes.
- Fictional cast dialogue modal opened from the map and from the “People here” list; server awarded XP once per topic.

## Known limitations / not claimed

- Docker Compose's full multi-service topology was assembled from individually verified components; the Compose file passes `docker compose config`, but the exact hosted deployment is environment-specific.
- No load/penetration test was run; production launch needs one plus an independent security review.
- Browser e2e uses demo accounts and a local API/JSON store. MongoDB and Redis adapters were smoke-tested separately.
- "Medical" content is sample educational content and must be reviewed by qualified faculty before any formal use.
