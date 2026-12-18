# CMUL Life — content editing guide

This guide is for administrators and content editors. The goal is **safe, verify-flagged educational sample content**, not a claim of official hospital or university procedure.

## 1. Access and roles

| Role | Can do |
|---|---|
| `admin` | Everything: analytics, all CMS content, moderation, users, imports. |
| `content_editor` | Map/zones, quiz bank, scenarios, announcements, seasonal events, imports. No analytics/report/user moderation. |
| `moderator` | Reports, user bans, announcements. No map/quiz editing. |
| `player` | No admin endpoints (403). |

Seeded staff accounts (local/demo only):

```text
admin@cmul.life      / AdminLife2026!
editor@cmul.life     / CampusLife2026!
moderator@cmul.life  / CampusLife2026!
```

Change every password and set `SEED_DEMO_PLAYERS=false` before a public deployment. Open `/admin` after signing in.

## 2. Where content lives

Seed content is in `/content`:

```text
map.json               39 illustrative zones + roads/trees/ponds
quiz-bank.json         100 original sample questions
scenarios.json         3 patient, 2 visitor, 2 practitioner journeys/shifts
clerking.json          3 fictional five-stage clerking cases
osce.json              5 ordering stations
announcements.json     3 sample notices
events.json            3 seasonal moments
world-events.json      7 rotating campus conditions
npcs.json              50 fictional characters with role-specific conversations
timetable.json         85 sample sessions + exam windows + postings
```

The API seeds these into the database once per `SEED_VERSION` (`apps/api/src/seed/seed.service.ts`). After that, edit through `/admin` so the database is the source of truth. Admin map edits persist immediately and are reflected in the game.

If editing seed files for a fresh deployment, bump `SEED_VERSION` and start with an empty data directory (JSON mode) or an empty Mongo database. For an existing deployment, export/import through the CMS instead.

## 3. Non-negotiable content rules

1. **Every navigation claim needs a verify flag.** Zone `verifyFlag` is mandatory and the API rejects saves without it.
2. **Every scenario needs a verify flag and educational disclaimer.** Cases must be explicitly fictional.
3. **No real patient data.** No names, hospital numbers, phone numbers, addresses, photos or identifiable clinical details. Use invented cases and label them.
4. **No real fees.** Use Game Naira and mark amounts as fictional. Do not imply official LUTH prices.
5. **No invented factual claims** about real buildings, room numbers, opening hours, staff, policies, visiting rules or procedures. Describe them as sample/illustrative and tell players to ask staff.
6. **No personalised medical advice.** Explain roles, safety behaviours and navigation; do not direct treatment.
7. **Emergency content** must clearly say: in a real emergency go to the nearest emergency unit / alert staff immediately.
8. **Every quiz question needs an explanation and source/verification note.** Do not copy past papers.
9. **Use inclusive, plain language.** Reward asking, checking, privacy, consent, escalation and supervision.
10. **Test after editing.** A route cannot pass if its zones are missing or the scenario has no correct choice.

## 4. Editing map zones

Open **Admin → Map & zones**.

Each zone has:

```json
{
  "id": "records-registration",
  "name": "Records & Registration",
  "shortName": "Records",
  "category": "Records",
  "kind": "support",
  "x": 1320, "y": 550, "w": 260, "h": 160,
  "color": "#F59E0B",
  "icon": "folder",
  "description": "Sample records/registration counter ...",
  "entrance": { "x": 1450, "y": 730 },
  "unlockLevel": 1,
  "interior": true,
  "sampleData": true,
  "verifyFlag": "Sample layout only. Verify with official ...",
  "actions": []
}
```

Guidelines:

- Canvas world is currently `2400 × 1600`.
- `kind` controls collision: `academic`, `clinical`, `support`, `social`, `residential`, `spiritual` are solid buildings by default. `transport` and `outdoor` are walkable overlays (e.g. gate, market, field).
- `interior: true` turns a clinical/support footprint into a **walk-in cutaway**. The client renders a floor, walls, a doorway, furniture and the room’s fictional cast; pathfinding routes the player just inside the entrance. Use it for hospital rooms only.
- `entrance` for an interior must sit on the room’s wall so the doorway and inside approach point line up.
- `entrance` must be outside a solid building near the road; for an interior it is the cutaway doorway. The route engine uses this to draw the entry point.
- `actions` accepts `eat`, `rest`, `shower`, `toilet`, `fun`, `study`, `work`, `transport`. The server rejects actions elsewhere.
- `unlockLevel > 1` creates a locked building; actions and journey targeting should not depend on a locked zone for low-level players.
- `color` is used on the canvas, map directory and admin cards. Use high contrast with dark ink outlines.
- Use the **Advanced map JSON** button to edit the full map. Export a backup first.
- Residential zones can set `houseStyle` to `bungalow`, `duplex`, `hostel` or `block`. The client draws a detailed exterior (roof, windows, porch, water tank, generator, car, fence and compound) for these zones. Added sample houses: `staff-bungalow`, `idi-araba-family-house`, `guest-house`.
- If you add a destination used in a scenario, update the scenario step's `targetZoneIds`.

The public directory and search read the same data. The verification flag is shown on every location card.

## 5. The fictional cast

Open `/content/npcs` in the API or edit `content/npcs.json` for a fresh seed. The admin map editor controls the room footprint; character placement lives in the cast file.

Every character needs a stable `id`, **fictional** name and role, `scene` (`campus` or `hospital`), `zoneId`, `x`/`y` coordinates, avatar colours, a mood, optional prop, greeting, ambient lines and at least one topic. Keep all names and stories invented and label the scene as fictional.

- Do not use real staff names, real patients, phone numbers, hospital numbers, addresses or identifiable stories.
- Hospital interiors display the cast inside their room. Coordinates should sit within the room footprint; exterior characters should sit on a walkable road or courtyard.
- Topics have `id`, `label`, `response` and an XP value capped at 8. Keep safety topics explicit: emergency escalation, privacy, consent, hand hygiene and “ask staff”.
- The server awards XP once per player/character/topic per 24 hours, so repeated conversations remain useful without becoming a grind.
- To make a cutaway room, set `interior: true` on the matching map zone and give it an entrance on the wall. Bump `SEED_VERSION` for a fresh seed.

## 6. Quiz bank

Open **Admin → Quiz bank**.

Required fields: `courseCode`, `courseTitle`, `phase`, `type`, `difficulty`, `stem`, at least 2 `options`, `correctOptionId`, `explanation`, `tags`, `sourceNote`, `verifyFlag`.

- Correct option must match an option ID (A, B, C, D…).
- Use **single best answer** for SBA/MCQ. The current runner scores one option.
- Explanations are shown only after submission.
- Sample content must remain marked as sample; do not claim official or past-paper provenance.
- Images are not supported in questions (low-bandwidth choice); use text-based stems.

### JSON import

```json
[
  {
    "courseCode": "PHS101",
    "courseTitle": "Medical Physiology",
    "phase": "preclinical",
    "type": "sba",
    "difficulty": "medium",
    "stem": "Your question?",
    "options": [
      { "id": "A", "text": "Option A" },
      { "id": "B", "text": "Option B" },
      { "id": "C", "text": "Option C" },
      { "id": "D", "text": "Option D" }
    ],
    "correctOptionId": "C",
    "explanation": "Why C is correct.",
    "tags": ["sample", "topic"],
    "sourceNote": "Original sample content.",
    "verifyFlag": "Sample content. Verify with official sources."
  }
]
```

### CSV import

```csv
courseCode,courseTitle,phase,type,difficulty,stem,option1,option2,option3,option4,correctOptionId,explanation,tags,sourceNote
PHS101,Medical Physiology,preclinical,sba,medium,"Question stem with, comma",Option A,Option B,Option C,Option D,C,Explanation,sample|topic,Original sample content
```

- Quote fields containing commas or quotes; double internal quotes.
- `correctOptionId` uses the letter generated for `option1`..`option4` (A, B, C, D).
- Use `|` for multiple tags.
- Invalid rows are skipped and reported with row-level errors.

## 7. Scenarios and shifts

Open **Admin → Scenarios**. The editor is JSON because steps/choices are nested. Create, edit, import/export.

### Schema

```json
{
  "id": "patient-example",
  "title": "Sample journey",
  "summary": "Fictional educational summary.",
  "mode": "patient",
  "difficulty": "starter",
  "estimatedMinutes": 30,
  "xpReward": 80,
  "tags": ["registration"],
  "fictionalCase": true,
  "disclaimer": "Fictional educational scenario — not medical advice ...",
  "verifyFlag": "Sample route. Verify with official LUTH or CMUL signage and staff.",
  "startZoneId": "main-gate",
  "passScore": 650,
  "steps": [],
  "guide": [],
  "sampleData": true
}
```

### Step types

```json
{ "id": "go-records", "title": "Find records", "instruction": "...", "type": "navigate",
  "targetZoneIds": ["records-registration"], "minutes": 6, "guide": "Ask records staff.",
  "why": "Reading the sign saves a wrong turn." }

{ "id": "choose-docs", "title": "What do you carry?", "instruction": "...", "type": "choose",
  "choices": [
    { "id": "a", "label": "Right action", "correct": true, "feedback": "Correct." },
    { "id": "b", "label": "Wrong action", "correct": false, "feedback": "Try again." }
  ], "minutes": 2, "guide": "...", "why": "..." }

{ "id": "queue", "title": "Choose queue", "instruction": "...", "type": "queue",
  "choices": [{ "id": "a", "label": "...", "correct": true, "feedback": "..." }], "minutes": 5 }

{ "id": "sbar", "title": "Write handover", "instruction": "...", "type": "write",
  "expectedTerms": ["situation", "background", "assessment", "recommendation"],
  "minutes": 8, "guide": "...", "why": "..." }
```

Rules enforced by the API:

- At least 2 steps.
- Navigate steps require non-empty `targetZoneIds` referencing real map zones.
- Choose/queue steps require at least one correct choice.
- Write steps require `expectedTerms`; the public API never exposes them.
- Verify flag and disclaimer are mandatory.
- Scenario is forced to `fictionalCase: true` and `sampleData: true`.
- Completion score includes wrong turns, real elapsed time, spending and world-event time additions.

### Scenario import

**JSON:** array of complete scenario objects.

**CSV headers** (steps and guide must be JSON strings in quoted fields):

```csv
id,title,summary,mode,difficulty,estimatedMinutes,xpReward,tags,startZoneId,steps,guide,passScore,disclaimer,verifyFlag
patient-demo,Sample,"Summary",patient,starter,20,60,"tag1|tag2",main-gate,"[{...}]","[{...}]",650,"...","..."
```

Keep the JSON string valid and escape quotes. If this is error-prone, prefer JSON.

### Printed guide

`guide` is the ordered route shown on the printable page. Every guide item should have `order`, `action`, `note`, and — where relevant — `zoneId`, `zoneName`. Add the same verification flag and educational disclaimer. The print view includes a generated timestamp and safety footer.

## 8. Clerking and OSCE content

These are seeded JSON collections. Clerking cases have five stages: history, examination, investigation, diagnosis, management. Each stage needs options, one correct option, and feedback for every option. OSCE stations have an ordered `correctOrder` array of indexes; the public API strips it.

All cases are fictional. Do not use real patient details, real images or identifiable staff.

## 9. Announcements and events

- Announcements can be `info`, `warning` or `success`; pinned notices appear first. Safety and verification reminders should remain visible.
- Seasonal events have start/end dates and an accent colour. They do not override disclaimers or safety copy.

## 10. World events

`world-events.json` seeds the rotating campus conditions. Each event carries a kind used by server mechanics:

| Kind | Mechanical effect |
|---|---|
| `rain` | +4 navigation minutes, slower canvas movement |
| `transport-delay` | +10 navigation minutes |
| `long-queues` | +12 queue minutes |
| `surprise-quiz` | +10 XP on next submitted quiz |
| `ward-emergency` | +20 XP on practitioner shift completion |
| `strike-notice` | Side-hustle work paused |
| `power-outage` | Visual dimming only |

Events rotate every 20 real minutes, deterministically, so all players see the same world state. Keep disclaimers explicit, especially for the fictional “strike notice” — it is not a claim about a real union or institution.

## 11. Timetable and exam windows

`timetable.json` contains sample sessions by MBBS level. Each session has a `zoneId` that must exist in the map. Check-in validates game day, session window and zone. The UI labels all of this as sample content; keep that visible. Exam windows are illustrative only.

## 12. Content review checklist

- [ ] All new zones have a verify flag and realistic entrance.
- [ ] New route targets exist and are not locked for the intended level.
- [ ] Scenario has at least one correct choice per decision and all expected terms in write steps.
- [ ] No real patient data, real fee, real room number or unverified institutional claim.
- [ ] Emergency and medical-advice disclaimers present.
- [ ] Printable guide matches steps (same order/targets).
- [ ] Quiz correct option exists, explanation is present and not copied from a past paper.
- [ ] Import reported 0 skipped rows (or you reviewed every error).
- [ ] Test the route/quiz in the student/player UI.
- [ ] Check mobile layout and low-bandwidth mode.
- [ ] Export a JSON backup after significant edits.

## 13. Rollback and backups

- In JSON mode, back up `apps/api/data/cmul-life.json` (or the configured `DATA_DIR`).
- In Mongo mode, use `mongodump`/`mongorestore` or Atlas backups.
- Export the full map JSON from Admin → Map.
- Seed files in Git are the baseline for fresh deployments.
- Admin changes are not automatically written back to seed JSON; export them deliberately if you want them in Git.
