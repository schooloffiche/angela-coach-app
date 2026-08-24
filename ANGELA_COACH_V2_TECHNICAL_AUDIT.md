# Angela Coach v2 Readiness Technical Audit

**Audit date:** 2026-08-15  
**Scope:** Current repository only  
**Change status:** Audit only. No application, schema, UI, deployment, or commit changes were made.

## 1. Executive Summary

Angela Coach is a small, functional Firebase-backed progressive web app (PWA). Its strongest existing mechanics are the append-oriented daily check-in record, realtime Firestore synchronization, configurable Sprint goals, proportional daily scoring, offline-capable frontend, and server-scheduled personalized reminders. Those mechanics can be preserved through a v2 redesign, but the implementation is currently concentrated in one large HTML file and several historical calculations depend on mutable current settings.

The most important finding is that a closed day's score is **not persisted as a historical snapshot**. `calcScore()` recalculates every old day using the user's current `activeGoals`, step goal, water goal, workout frequency, and mobility frequency. Changing any of those settings can therefore change old History scores, personal-best comparisons, and weekly recaps. Before changing scoring or introducing reusable habits, v2 should introduce versioned score context and preserve the legacy calculation path for old records.

The notification duplicate issue has at least three plausible sources:

1. The Cloud Function sends an FCM `notification` payload while the service worker also calls `showNotification()`. Background notification messages may be displayed automatically by FCM and then displayed again by the custom handler.
2. Duplicate schedule rows with the same time and type are allowed. The backend filters both as due before updating the shared sent-log key, so both can be sent in one invocation.
3. Old tokens can remain valid in some account/device histories. The current cleanup attempts to prevent that, but it deletes every token except the token from the device currently registering, which breaks legitimate multi-device use and can race between devices.

A data-only FCM payload is the correct direction, but it is not safe as a backend-only edit: the foreground handler currently reads only `payload.notification`, so it must also read `payload.data`. Schedule normalization and device-scoped token management should be addressed in the same isolated notification hardening phase.

The travel bug is also credible from the code. Timezone detection occurs only after a settings snapshot arrives following authentication. There are no `visibilitychange`, `pageshow`, focus, resume, or periodic checks. A long-lived installed PWA can travel without rerunning detection, leaving `settings.notifTimezone` stale indefinitely. The backend relies entirely on that Firestore value (or an Eastern Time fallback); the service worker does no timezone calculation.

Recommended sequence before v2 product work:

1. Add regression tests/fixtures around current score and Sprint rules.
2. Add immutable/versioned score context for newly closed days without rewriting old check-ins.
3. Isolate and fix notification display, duplicate schedule, token, and timezone lifecycle bugs.
4. Extract pure calculation and data-access modules while preserving the plain-JavaScript/no-build deployment.
5. Introduce v2 habit data alongside—not in place of—the legacy model, with adapters and feature flags.

## 2. Architecture Map

### 2.1 Important files

| File | Responsibility | Notes |
|---|---|---|
| `docs/index.html` | Entire client application: markup, styles, authentication, state, Firestore subscriptions/writes, scoring, streaks, coaching copy, navigation, check-ins, goals, macros, history, and notification preferences | Approximately 2,500 lines; the principal coupling hotspot |
| `docs/sw.js` | One service worker for app-shell caching, FCM background messages, notification display, and notification-click navigation | Cache version is manually bumped (`coach-angela-v16`) |
| `docs/firebase-config.js` | Public Firebase web configuration and VAPID key | Loaded by both the page and service worker; intentionally network-first |
| `docs/manifest.json` | Installable PWA metadata, icons, standalone display, portrait orientation | App name remains Angela-specific |
| `docs/icons/icon-192.png` / `icon-512.png` | PWA and notification icons | Used in manifest, cache, and notifications |
| `functions/index.js` | Scheduled notification backend, timezone/date calculation, goal gating, reminder copy, token sends, invalid-token cleanup, sent-log deduplication | Also contains a second, simplified score implementation |
| `functions/package.json` / `package-lock.json` | Node 20 Cloud Functions runtime and Firebase dependencies | No test or lint scripts |
| `firestore.rules` | Authenticated per-user subtree access | Very broad within each user's subtree; no field/schema validation |
| `firestore.indexes.json` | Firestore index config | No custom indexes |
| `firebase.json` | Firestore, Functions, and Hosting configuration | Hosting root is `docs`; function region is set in code |
| `.firebaserc` | Firebase project alias/configuration | Deployment metadata |
| `README.md` | Setup and deployment guide | Useful operational context, but not a full architecture/specification document |

### 2.2 Runtime architecture

```mermaid
flowchart LR
  User["Installed PWA / browser"] --> Page["docs/index.html"]
  Page --> Auth["Firebase Auth"]
  Page <--> FS["Cloud Firestore"]
  Page --> SW["docs/sw.js"]
  Page --> FCMToken["FCM token registration"]
  FCMToken --> FS
  Scheduler["Cloud Scheduler every 15 min"] --> Fn["checkNotifications"]
  Fn --> FS
  Fn --> FCM["Firebase Cloud Messaging"]
  FCM --> SW
  SW --> OS["Browser / OS notification"]
```

### 2.3 Where responsibilities currently live

| Concern | Current location |
|---|---|
| UI markup and all CSS | `docs/index.html`, lines ~1-930 |
| Client state | Globals near `docs/index.html:983-997` |
| Firestore reads/subscriptions | `subscribeData()`, ~1132-1169 |
| Firestore writes | Scattered across sign-up, timezone, token, check-in, weight, measurement, profile, preferences, Sprint, and craving functions |
| Goal defaults/activation | `defaultSettings()` and `activeGoals()`, ~999-1033 |
| Scoring | Client `calcScore()`, ~1392-1474; separate backend approximation in `functions/index.js:94-110` |
| Streaks/frequency | `getStreaks()`, `countGoalDaysInWeekUpTo()`, `countRestDaysInWeekUpTo()`, ~1341-1382 |
| Coaching copy | Client `getCoachMessage()` / craving libraries, ~1264-1335 and ~2320 onward; server `MESSAGE_BUILDERS`, `functions/index.js:136-172` |
| Notification settings/UI | `initNotifications()` through `registerToken()`, ~1185-1247; schedule UI ~2078-2148 |
| Scheduled notification logic | `functions/index.js:177-267` |
| PWA/cache/background display | `docs/sw.js` |
| Sprint behavior | `renderGoals()` through `startNewSprint()`, ~2184-2342 |
| Macro business logic | `calcMacros()`, ~1943-1983 |

### 2.4 Coupling and fragility

- `renderAll()` is the central fan-out. Any settings/check-in/weight/measurement snapshot can cause Today, Goals, labels, and the active secondary page to rerender.
- `calcScore()` reads global `settings` and global `checkins`; it is not a pure function despite taking `data` and `dateStr`. Historical results therefore depend on current state.
- `getCoachMessage()` mixes time, current check-in, streak calculation, active-goal gating, product policy, and copy.
- `startNewSprint()` mixes UI confirmation, input parsing, Sprint history creation, goal changes, counter reset policy, and persistence.
- Notification copy is duplicated between the client coach and backend reminders. Scoring is also duplicated, but the server version intentionally differs.
- Firestore access is scattered rather than behind a repository/data layer. Schema changes would require searching many UI functions.
- There is no automated test suite, schema validator, migration marker, or score version.
- Dynamic HTML uses inline `onclick` handlers, making module extraction possible but requiring care with global function exposure.
- `notifScheduleInitialized` is global and is never reset on sign-out/settings-user changes. A different user in the same page session could see stale schedule editing state.
- The service-worker cache requires manual version bumps; missing one can preserve old assets.

## 3. Firestore Schema

Firestore rules permit any authenticated user to read/write any document beneath their own `/users/{uid}` path. Types below are the types actually written by the code, not enforced types.

### 3.1 `/users/{uid}/meta/settings`

This is the primary user profile, configuration, Sprint, and notification document. It is created at sign-up by `handleSignUp()` and merged with client defaults whenever read.

| Field | Type | Purpose | Written by | Read by | Required/default/assumptions |
|---|---|---|---|---|---|
| `firstName` | string | Personalized UI/coaching | Sign-up | UI and server copy | Optional in storage; defaults to `''`, display fallback `there` |
| `sprintStart` | `YYYY-MM-DD` string | Current Sprint start date | Defaults; `startNewSprint()` | Header, Goals | Default: client-local today |
| `sprintLength` | number | Current Sprint length in days | Defaults; Sprint action; alcohol slip increment | Header, Goals | Default 14; incremented on each newly counted alcohol slip |
| `goalWeight` | number | Weight target and macro fallback | Defaults; Sprint action | Weight and macros | Default 110 |
| `sprintHistory` | array<object> | Prior Sprint boundary log | `startNewSprint()` | Not currently rendered/read except when appending | Default `[]`; entries contain `start`, `length`, `endedAt`, `type`; no goal snapshot/end date/score version |
| `cravingCount` | number | Number of craving panel opens | `openCraving()` increment | Today copy | Default 0; counts opens, not resolved cravings |
| `lifetimeAlcoholSlips` | number | Lifetime slip count | Check-in close/save increment; optional Sprint reset | Today accountability | Default 0; can become inconsistent after edits |
| `sex` | string | Mifflin-St Jeor input | `saveProfile()` | `calcMacros()` | `female`, `male`, or empty; default empty |
| `age` | string | Macro input from HTML input | `saveProfile()` | `calcMacros()` | Stored as string; default empty |
| `heightFt` | string | Macro input | `saveProfile()` | `calcMacros()` | Stored as string; default empty |
| `heightIn` | string | Macro input | `saveProfile()` | `calcMacros()` | Stored as string; default empty |
| `activityLevel` | string | Non-workout activity multiplier | `saveProfile()` | `calcMacros()` | `sedentary`, `light`, `moderate`, `active`; default `moderate` |
| `goalType` | string | Calorie adjustment | `saveProfile()` | `calcMacros()` | Defaults `lose-moderate`; expected enumerated value |
| `proteinPerLb` | number | Protein macro ratio | `saveProfile()` | `calcMacros()` | Default 0.8 |
| `stepGoal` | number | Daily threshold | `savePreferences()` | Scoring, labels, history, reminders | Default/fallback 10,000 |
| `waterGoal` | number | Daily ounces threshold | `savePreferences()` | Client scoring and labels | Default/fallback 90; server wind-down scorer ignores this and always uses 90 |
| `workoutDaysPerWeek` | number | Workout frequency and macro exercise credit | `savePreferences()` | Scoring, rules, macros | Intended 0-7; `0` cannot persist through UI because `parseInt(...) || 4` changes it to 4 |
| `foodApp` | string | Meal-log app selector | `savePreferences()` | Labels and copy | Default `MyFitnessPal`; may be `other` |
| `foodAppOther` | string | Custom food app name | `savePreferences()` | Label helper | Default empty |
| `workoutApp` | string | Workout app selector | `savePreferences()` | Labels | Default `Caliber`; may be `other` |
| `workoutAppOther` | string | Custom workout app name | `savePreferences()` | Label helper | Default empty |
| `measurementUnit` | string | Preferred body-measurement unit | `saveMeasurements()` | Measurement form | `in` or `cm`; default `in` |
| `theme` | string | Light/dark theme | `toggleTheme()` | `applyTheme()` | `light` or `dark`; localStorage fallback exists |
| `mindfulPractices` | array<string> | Enabled preset mindful practices | `savePreferences()` | Check-in form | Default prayer/bible/journal/meditation |
| `mindfulCustomLabel` | string | One custom practice label | `savePreferences()` | Check-in form | Default empty; completion key is always `custom`, so renaming changes meaning retroactively |
| `activeGoals` | map | Goals contributing to UI and scoring | Defaults; `startNewSprint()` | Most goal/scoring/render logic and server gates | Legacy-safe merge defaults all goals on |
| `activeGoals.alcohol` | boolean | Track alcohol | Sprint action | Client/server | Default true |
| `activeGoals.sugar` | boolean | Track sugar | Sprint action | Client/server | Default true |
| `activeGoals.mobility` | boolean | Track mobility | Sprint action | Client/server | Default true |
| `activeGoals.mobilityPerWeek` | number | Allowed mobility frequency | Sprint action | Client scoring/rules | Clamped 1-7; default 7 |
| `activeGoals.workout` | boolean | Track workout | Sprint action | Client/server | Default true |
| `activeGoals.steps` | boolean | Track steps | Sprint action | Client/server | Default true |
| `activeGoals.meals` | boolean | Track meal logging | Sprint action | Client/server | Default true |
| `activeGoals.water` | boolean | Track water | Sprint action | Client/server | Default true |
| `notifTimezone` | IANA timezone string | User-local scheduling zone | `syncTimezone()` | Cloud Function | Default empty; backend fallback `America/New_York` |
| `notifSchedule` | array<object> | Up to seven reminder slots | `saveNotifSchedule()` | Schedule UI and Cloud Function | Default `[]`; entries `{time:'HH:MM', type:string}`; duplicates allowed |
| `notifSentLog` | map<boolean> | Per-local-day/time/type dedup state | Cloud Function | Cloud Function | Optional; keys `${date}_${time}_${type}`; pruned to today/yesterday |

Potential legacy/unused settings:

- `sprintHistory` is written but not presented to the user and lacks enough context to reconstruct old scoring.
- The README may describe defaults/schedules that no longer match `notifSchedule: []` for new users.
- `workoutApp` is mainly a label; the corresponding check-in field remains named `caliber`, a legacy coupling.

### 3.2 `/users/{uid}/checkins/{YYYY-MM-DD}`

Document ID is the user's client-local calendar date. `saveCheckin()` uses replacement `.set(data)` rather than merge, so unknown future fields would be removed by a legacy client editing that day.

| Field | Type | Purpose / accepted values | Required/default |
|---|---|---|---|
| `saved` | number (epoch ms) | Last save time | Always written |
| `closed` | boolean | Whether final score/closeout should display | Always written; past dates always true |
| `closedAt` | number (epoch ms) | First close timestamp | Optional; preserved once set |
| `mobility` | string | `yes`, `partial`, `no`, or empty | Always written, possibly empty |
| `water` | string | Early water/check-in answer | Always written; not used in score (legacy/qualitative) |
| `breakfast` | string | Meal status; scoring only credits `yes` | Always written |
| `lunch` | string | Meal status; scoring only credits `yes` | Always written |
| `dinner` | string | Meal status; scoring only credits `yes` | Always written |
| `steps` | string | Midday step count from number input | Always written; not scored (legacy/intermediate) |
| `stepsFinal` | string | Final step count | Always written; scored |
| `workout` | string | `full`, `partial`, `rest`, `no`, or empty | Always written |
| `workoutDetail` | string | Free-text workout description | Always written |
| `caliber` | string | Whether workout was logged in selected app (`yes`, `no`, `na`, empty) | Always written; not scored; legacy name |
| `alcohol` | string | `no`, `yes`, or empty | Always written |
| `alcoholSlipCounted` | boolean | Per-document guard against repeat slip increment | Always written after first save |
| `sugar` | string | `no`, `yes`, or empty | Always written |
| `waterOz` | string | Total ounces from number input | Always written; scored |
| `calorieTarget` | string | `under`, `on`, `over`, or empty | Always written; feedback only, not score |
| `notes` | string | Free-text mood/energy/wins/struggles | Always written |
| `mindfulDone` | array<string> | Completed mindful keys | Always written; drives mindful streak only |

Reads: the complete collection is subscribed into the global `checkins` map. It drives Today, coach selection, streaks, weekly recap, History, score comparison, check-in edits, and server reminders (backend reads latest 21 only).

Important assumptions and risks:

- Empty strings are used instead of absent fields.
- Dates are device-local IDs without stored timezone or UTC day boundary.
- Scores, score inputs/configuration, and Sprint membership are not persisted.
- Replacing the full document makes mixed v1/v2 clients dangerous unless v2 fields are nested elsewhere or v1 is retired.
- Editing a prior alcohol slip back to `no` does not decrement `lifetimeAlcoholSlips` or Sprint length. Changing it back to `yes` can count it again because the guard was reset.
- Adding an old slip extends the *current* Sprint, regardless of which Sprint owned that date.

### 3.3 `/users/{uid}/weights/{autoId}`

| Field | Type | Purpose |
|---|---|---|
| `date` | `YYYY-MM-DD` string | Client-local weigh-in date |
| `weight` | number | Pounds |
| `time` | string | `morning`, `midday`, or `evening` |
| `createdAt` | number (epoch ms) | Creation time/order tie-break context |

The collection is ordered by `date` descending, not `createdAt`. Multiple entries per day are allowed. Current weight is the first result; equal-date ordering is undefined. Weight records should remain append-only in migration.

### 3.4 `/users/{uid}/measurements/{autoId}`

| Field | Type | Purpose |
|---|---|---|
| `date` | `YYYY-MM-DD` string | Client-local date |
| `unit` | string | `in` or `cm` |
| `waist`, `chest` | string | Optional measurements from number inputs |
| `thighL`, `thighR`, `calfL`, `calfR`, `bicepL`, `bicepR` | string | Optional side-specific measurements |
| `createdAt` | number (epoch ms) | Creation time |

At least one measurement is required by UI. Numeric values are stored as strings. Like weights, ordering is by `date` only.

### 3.5 `/users/{uid}/tokens/{FCM-token}`

| Field | Type | Purpose |
|---|---|---|
| Document ID | string | Raw FCM registration token |
| `createdAt` | number (epoch ms) | Registration time |
| `ua` | string | Browser user agent |

The client deletes all other token documents before saving its current token. The server reads all surviving documents, sends multicast, and deletes invalid/unregistered tokens after failed sends.

### 3.6 Browser-only and derived state

Browser-only persisted state:

- `localStorage['coach-theme']`: pre-login/no-flash theme fallback. Firestore wins after settings load.
- Firestore SDK IndexedDB persistence with `synchronizeTabs: true`: cached Firestore documents and queued writes.
- Service-worker Cache Storage: app shell under manually versioned cache name.
- Firebase Auth browser persistence: managed by Firebase Auth (not explicitly configured).

Session/in-memory only:

- `uid`, `checkins`, `weights`, `measurements`, `settings`
- unsubscribe callbacks and loading guards
- `currentCheckinDate`, `currentCravingType`
- `scoreBreakdownExpanded`
- `notifScheduleInitialized`
- `swRegistration`

Derived, not persisted:

- All daily scores and score breakdowns
- Current/best streaks and weekly workout count
- weekly recap averages/best day
- Sprint day number/progress/end date
- macro targets, BMR, and TDEE
- weight progress percentage/current/start weight
- coach message selection
- progress count on an open day

## 4. Goals / Sprint / Scoring Audit

### 4.1 Active goals

- **Source:** `defaultSettings()`, `activeGoals()`, `renderSprintGoalsForm()`, `readActiveGoalsFromForm()`.
- **Inputs:** `settings.activeGoals`, with defaults merged for legacy accounts.
- **Outputs:** field visibility, Today habit cards, Sprint rules, score denominator/weight scaling, and server notification gates.
- **Edge cases:** all goals can be disabled. `calcScore()` then uses `totalW || 1` and returns zero; progress uses total 1 even though there are no keys. Mindful practices are tracked but are not an active goal and never affect score.
- **Migration risk:** high. Goal keys are hard-coded across rendering, scoring, progress, notifications, and copy.

### 4.2 Sprint lifecycle

- **Source:** `renderGoals()`, `updateHeader()`, `startNewSprint()`.
- **Inputs:** `sprintStart`, `sprintLength`, `goalWeight`, goal form, optional lifetime-slip reset.
- **Outputs:** new current settings and one appended `sprintHistory` entry.
- **Continue:** despite its label, writes dates, goal weight, **and active goals**. Therefore it is not strictly “dates only.”
- **Restart:** same writes plus optional reset of lifetime slip count. It does not delete check-ins.
- **End calculation:** UI uses `start + sprintLength` and displays that end date. Day-number semantics may be off by one depending on whether a 14-day Sprint starting day 1 should end on start+13 or start+14.
- **History limitation:** prior entry does not snapshot goal weight, active goals, preferences, end date, or score algorithm.
- **Migration risk:** high. Sprint membership of historical check-ins cannot be determined reliably after extensions and corrections without deriving from mutable date ranges.

### 4.3 Proportional scoring

- **Source:** client `calcScore(data, dateStr)`.
- **Inputs:** check-in, date, global current `settings`, global all `checkins`.
- **Output:** `{score, details, missed}`, rounded to one decimal and capped at 10.
- **Weights:** mobility 1.5, alcohol 2, sugar 1, workout 2, steps 1.5, meals 1.5, water 0.5. Active weights are scaled to sum to 10.
- **Risk:** critical. Old days are recomputed under current settings and current algorithm. A redesigned weight model will rewrite history visually unless versioned.

### 4.4 Rule-by-rule behavior

| Rule | Current behavior | Edge cases / migration risk |
|---|---|---|
| Mobility | `yes` full; `partial` half. For frequency <7, an unlogged/non-complete day receives full credit while weekly misses are within `7-frequency`. | Missing/open check-ins count as misses only if documents exist. This is “allowed misses” logic, not “complete N opportunities” logic; historical calculation uses current frequency. High risk. |
| Alcohol | `no` full; `yes`/empty zero. A first `yes` per document increments lifetime slips and current Sprint length. | Edit reversals do not reverse counters; old-date edits modify current Sprint. Streak uses document sequence, not strict calendar continuity. High risk. |
| Sugar | `no` full; `yes`/empty zero. Streak increments on `no`. | No partial/intentional exception model. Streak has same calendar-gap issue. Medium risk. |
| Workout | `full` full; `partial` half; allowed `rest` days full; extra `rest` gets 25%; `no` and empty zero. | `0` planned workout days cannot be saved correctly. Only `full` counts on weekly card; rest allowance uses current frequency. No cardio/weights distinction. High risk. |
| Steps | At target full; >=75% half; otherwise zero. | Uses `stepsFinal`; `steps` is ignored. Historical score uses current goal. Medium/high risk. |
| Meals | Each of breakfast/lunch/dinner `yes` earns one-third. Other statuses earn zero. | Hard-coded three-meal model; statuses beyond `yes` are displayed but not differentiated in scoring. Medium risk. |
| Water | `waterOz >= waterGoal` full; otherwise zero. | Early `water` answer is ignored. Backend scorer hard-codes 90 oz. Historical score uses current goal. Medium risk. |
| Mindful | Any non-empty `mindfulDone` earns a day in mindful streak. | No score weight, no active-goal gate, custom key is not stable. Medium risk for Mind pillar. |
| Day closeout | Today can save open or closed; past-day save always closes. `closedAt` is first-close time. | Closed days can be reopened only by saving today with Save Progress; editing replacement writes can drop future fields. High compatibility risk. |
| Historical comparison | Yesterday and personal best are recalculated over closed check-ins. | Both use current scoring configuration, so “personal best” can move after settings changes. Critical risk. |

### 4.5 Backend score divergence

`functions/index.js:94-110` has a simplified score used only in wind-down copy. It:

- does not proportionally scale active goals;
- ignores active-goal selection in score calculation;
- gives all `rest` days 0.5, unlike client allowance logic;
- hard-codes 90 oz;
- has no mobility frequency logic;
- does not pass a date or weekly context.

The comment acknowledges approximation, but users can receive a notification score that disagrees with the app. v2 should either share a pure versioned scorer or omit numeric scores from notifications.

## 5. Today / Check-In Audit

### 5.1 Initial load and rerender triggers

1. Firebase initializes; Firestore persistence and service-worker registration start.
2. `auth.onAuthStateChanged()` reveals the app, resets `currentCheckinDate`, starts four realtime subscriptions, and initializes notifications.
3. Each settings/check-ins/weights/measurements snapshot updates a global and calls `renderAll()` (settings also calls theme/timezone sync).
4. `renderAll()` always updates header, dynamic labels, Today, and Goals; it conditionally rerenders the active Weight, History, or Macros page.
5. Navigation calls page-specific render functions. Entering Check-In through `showPage('checkin')` always loads today.

There is no timer that rerenders when the hour crosses a coaching boundary or when midnight passes. Time-of-day coach copy and local date can remain stale while the app stays open until another snapshot/navigation/render occurs.

### 5.2 Today screen

- `getCoachMessage()` selects the first matching branch based on current hour, today's check-in, streaks, active goals, name, and food app.
- Priority is: alcohol slip; morning mobility; breakfast; lunch; danger zone; workout; dinner; alcohol streak encouragement; generic morning/midday/evening.
- Streak cards are computed by `getStreaks()` from all loaded check-ins. Loading guards show dashes until the check-in listener resolves.
- The score card has three states: no data, in progress (count answered fields), or closed (score and missed items).
- Habit cards are hard-coded from `activeGoals`; every card navigates to the entire Check-In page rather than completing that habit directly.
- The craving button opens a content panel and increments a global open counter.

### 5.3 Check-in flow

- `loadCheckinForm(date)` copies the document into fixed form controls and builds mindful checkboxes.
- Active-goal settings hide irrelevant form sections but fields are still present and are still written, typically as empty strings.
- Today offers `Save Progress` (`closed:false`) and `Close Out Day` (`closed:true`).
- Past days have one save action and are always closed.
- `saveCheckin()` creates a full replacement object, detects a newly counted alcohol slip, predicts a new alcohol best, writes the check-in, then increments settings if needed.
- Feedback and comparison are calculated immediately from local state plus the candidate record; navigation returns to Today and realtime snapshots later reconcile state.
- History shows every check-in, computes current score dynamically, and opens a selected day through `editHistoryDay()`.

### 5.4 Focus screen preparation (do not implement yet)

The future Focus screen needs a view-model layer that the current app lacks. It should not read form IDs or hard-coded goal keys directly. Required capabilities:

| Future need | Required technical change |
|---|---|
| Next action | A scheduler/prioritizer over active habit instances and time windows |
| Anchor habits | Explicit anchor metadata in Sprint habit membership, not UI ordering |
| Remaining habits | Normalized per-day opportunity/completion state |
| Contextual coaching | Coaching engine receiving user style, context, habit state, and time as data |
| Direct completion | Atomic completion writes independent of the full daily check-in replacement |
| Reschedule | Opportunity instance with original and new schedule, status, and reason |
| Intentional skip | First-class completion status distinct from missing/failed |
| Closeout | A day-summary snapshot that can aggregate legacy and v2 records |

Safe transitional approach: build a read-only `focusViewModel(date, legacyCheckin, settings)` adapter first. It can map current fields into habit-like items without changing writes. Only after its behavior is tested should direct per-habit writes be introduced.

## 6. Notification Audit

### 6.1 End-to-end path

1. User edits up to seven `{time,type}` rows in Profile and `saveNotifSchedule()` merges `notifSchedule` into settings.
2. On authenticated app launch, `initNotifications()` checks API/FCM support and permission.
3. `registerToken()` gets an FCM token using the VAPID key and registered service worker, deletes all other token documents, then saves this token.
4. Cloud Scheduler invokes `checkNotifications` every 15 minutes in UTC.
5. The function collection-group queries all `meta` docs, filters to `settings`, selects `notifTimezone` or Eastern fallback, computes current local date and quantized time, and filters due schedule entries.
6. It checks `notifSentLog`, gates reminder types against active goals, reads recent check-ins and tokens, builds copy, and sends multicast.
7. `docs/sw.js` receives background messages and explicitly calls `showNotification()`.
8. Clicking a notification focuses any existing app window or opens `index.html`.
9. Foreground messages use `messaging.onMessage()` and currently display `alert()` only from `payload.notification`.

### 6.2 Duplicate notification findings

**FCM display duplication:** the backend currently sends:

```text
notification: { title, body }
```

and the service worker also displays the message. A data-only payload is the safest single-display architecture because only application code will decide when to call `showNotification()`.

**Required companion edits for a data-only fix:**

- Backend: send string-valued `data: {title, body, ...}` and omit `notification`.
- Service worker: continue reading `payload.data` and call `showNotification()` once.
- Foreground page: change `onMessage` to read `payload.data` as well as `payload.notification`; otherwise foreground data-only pushes disappear.
- Add one stable event/dedup ID to payload and use it as the notification `tag` or local recent-event guard if delivery-level dedup is required.
- Increment service-worker cache version/deploy both frontend and Functions together.

**Duplicate schedule rows:** the UI permits two identical `{time,type}` rows. Both survive `toSend` because the sent-log is checked before either is marked, and both execute in the send loop. Normalize/deduplicate schedule rows on save and defensively dedupe in the function.

**Token behavior:** old valid tokens can cause duplicate sends if multiple token documents exist. Current registration cleanup reduces this for a single-device user but is unsafe for multiple devices: whichever device registers last deletes the others. Two devices registering concurrently can also race. A safer model assigns a stable client-generated installation ID as document ID and stores `{token, platform, ua, lastSeenAt, enabled}`; the server deduplicates token values and cleans invalid/stale installations.

### 6.3 Dedup limitations

- Sent-log key excludes schedule-row identity. This prevents repeated scheduler invocations but does not prevent duplicate identical rows within one invocation.
- The log is written after sends. Overlapping function invocations can both read “not sent” before either writes. `maxInstances:3` makes this possible. A transaction/lease or deterministic delivery document created before send would be stronger.
- If send succeeds but the settings-log write fails, a later invocation may resend.
- If tokens are absent, the slot is marked handled; enabling notifications later that day will not receive the missed slot. This may be acceptable but should be explicit product policy.
- Scheduler execution is exact-slot based. A delayed run that misses the quantized `HH:MM` receives no catch-up.

### 6.4 Browser/iOS observations

- Code correctly recognizes that iOS web push requires an installed standalone PWA and surfaces install guidance.
- Permission-denied guidance is hard-coded to old default times even though schedules are configurable.
- Foreground delivery uses blocking browser alerts, not in-app toast/banner state.
- A single service worker handles caching and messaging, which is appropriate for one scope.
- `renotify:true` with constant tag `coach-reminder` requests user attention while replacing prior notifications; behavior varies by browser/OS. It should not itself create two simultaneous notification objects, but it can feel repetitive.

## 7. Timezone / Travel Findings

### 7.1 Actual lifecycle

- Detection: `syncTimezone()` calls `Intl.DateTimeFormat().resolvedOptions().timeZone`.
- Trigger: only inside the settings `onSnapshot` success branch after authentication.
- Write: merge of `{notifTimezone: tz}` to `/meta/settings` if different from the current in-memory setting.
- Backend use: `settings.notifTimezone || 'America/New_York'` for both local date and time.
- Service worker use: none. It displays whatever arrives.
- Client date IDs: `todayStr()` uses the browser's current local clock but does not store timezone with the record.

### 7.2 Likely root causes

1. **No resume/focus detection.** Installed PWAs may stay alive or be restored without auth state/settings snapshot changing.
2. **No periodic detection.** A travel change is never noticed until some event causes settings to be reread or the app is fully relaunched.
3. **OS/browser timezone refresh timing.** `Intl` reflects runtime/OS behavior; some engines may update only after process restart.
4. **Silent write failure.** `syncTimezone()` catches and ignores Firestore write failures, gives no UI state, and has no retry schedule beyond a future settings snapshot.
5. **Offline/cache sequence.** Cached settings can load quickly; sync may queue offline, but if the app is suspended before delivery the backend keeps the old zone.
6. **Fallback mismatch.** New/uninitialized users are scheduled in Eastern Time even though the deployed region/user may be elsewhere.
7. **Date-boundary ambiguity.** Existing check-in IDs have no timezone provenance, so travel across midnight can produce dates that do not align with the backend's stale zone.

### 7.3 Safe fix strategy

No schema-breaking change is required for the first hardening pass:

1. Extract `detectTimezone()` and `refreshTimezone(reason)`.
2. Call it after authentication/settings load, on `visibilitychange` when visible, `pageshow`, window focus, and a conservative interval while active (for example hourly).
3. Store `notifTimezoneUpdatedAt` and optionally `notifTimezoneSource:'device'` as additive fields.
4. Retry failed writes and expose diagnostic status in a nonintrusive settings row.
5. Validate timezone server-side with `Intl`; log/fallback on invalid values.
6. Keep the backend authoritative for notification date/time; do not move scheduling into the service worker.
7. Later, add an optional temporary override/travel mode with explicit expiry. Do not overwrite the permanent home zone without product approval.

This fix should be delivered and observed separately before v2 schema work.

## 8. Modularization Plan

Preserve plain JavaScript and no-build deployment initially. Use ordered classic scripts (`defer`) or ES modules if service-worker/browser targets are confirmed. Because inline handlers require globals, the lowest-risk first pass is classic scripts that attach only intentional entry points to `window`.

| Order | Proposed module | Code to move | Dependencies | Risk / safeguards |
|---|---|---|---|---|
| 1 | `js/date-utils.js` | `todayStr`, `parseDateStr`, week/date helpers | None | Low. Add fixed-date tests first. |
| 2 | `js/scoring.js` | Goal weights, pure legacy scorer, progress, comparisons with explicit context | Date utils; passed settings/check-ins | Medium/high. Freeze legacy fixtures and preserve exact rounding/copy-neutral outputs. |
| 3 | `js/state.js` | App state container, loading flags, subscriptions notification | Firebase data adapter | Medium. Keep current render timing until tests exist. |
| 4 | `js/firebase.js` / `js/data.js` | Firebase init, auth, typed path helpers, subscriptions, write methods | Firebase globals/config | Medium. Preserve offline persistence and auth lifecycle. |
| 5 | `js/goals.js` | Defaults, active-goal merge, Sprint view model/rules | Scoring/date/data | Medium/high due to historical semantics. Do not change data shapes. |
| 6 | `js/coaching.js` | Coach decision tree and craving copy | Explicit context only | Low/medium. Snapshot copy behavior by hour/state. |
| 7 | `js/notifications.js` | Permission, token lifecycle, schedule editor model, timezone refresh | Data, service worker registration | Medium. Deploy with backend/SW contract tests. |
| 8 | `js/render/today.js`, `checkin.js`, `progress.js`, etc. | DOM rendering and event handlers | View models/state | Medium. Keep IDs/classes unchanged during extraction. |
| 9 | `styles/*.css` | Tokens/base/components/pages | HTML | Low visual risk if extracted without edits; verify offline cache list. |

PWA/GitHub Pages safeguards:

- Use relative URLs under `docs/`; do not assume root hosting.
- Add every extracted static asset to the app shell or intentionally use runtime caching.
- Bump `CACHE_NAME` whenever assets/contracts change.
- Do not introduce bare module imports requiring bundling.
- Test from the same GitHub Pages subpath, not only localhost root.
- Preserve one service worker and its scope.
- Extract mechanically first; redesign only after behavior parity.

## 9. Proposed V2 Schema Direction

This is a direction, not an approved schema. The safest approach is additive collections with immutable IDs and adapters for legacy data.

### 9.1 Recommended conceptual model

```text
/users/{uid}/meta/settings                 existing, retained
/users/{uid}/habitDefinitions/{habitId}    reusable personal/catalog habit definition
/users/{uid}/sprints/{sprintId}             immutable-ish Sprint configuration
/users/{uid}/sprints/{sprintId}/habits/{membershipId}
/users/{uid}/opportunities/{opportunityId} scheduled habit occurrence
/users/{uid}/days/{YYYY-MM-DD}              v2 day summary/closeout snapshot
/users/{uid}/routines/{routineId}           temporary or recurring routine
/users/{uid}/outcomes/{outcomeId}           weight/fitness/wellbeing outcome tracking
/users/{uid}/state/current                  pause/life-event/travel state
```

Keep existing `checkins`, `weights`, `measurements`, and settings untouched and readable.

### 9.2 Habit definitions

Candidate fields:

- stable `habitId`, `name`, `pillar` (`move|fuel|rest|mind`)
- `type` (`do|frequency|target|time|limit|avoid|routine`)
- `unit`, `target`, `comparison`, `defaultSchedule`
- `source` (`system|user`), `definitionVersion`, `createdAt`, `archivedAt`
- presentation metadata (`icon`, short instructions) separated from completion data

Tradeoff: global catalog definitions reduce duplication but complicate personalization/versioning. User-owned definitions are simpler and safer initially. System templates can be copied into user-owned immutable versions.

### 9.3 Sprint habit membership

Membership should snapshot the rule used for that Sprint:

- `habitId`, `definitionVersion`
- `active`, `anchor`, `priority`, `order`
- schedule/frequency/target override
- scoring weight and scoring-rule version
- notification policy/intensity override
- `effectiveFrom`, `effectiveTo`

This prevents later definition edits from rewriting old Sprint meaning.

### 9.4 Opportunities and completion states

An opportunity represents one expected occurrence, not the habit definition itself:

- `localDate`, `timezone`, scheduled window, original scheduled window
- `habitId`, `sprintId`, `membershipId`
- `status`: `pending|done|missed|intentional_skip|rescheduled`
- quantity/value, completion timestamp, note, source
- reschedule linkage (`rescheduledFrom`, `rescheduledTo`)

Tradeoff: pre-generating every opportunity simplifies Focus and reporting but creates write volume and regeneration complexity. Lazy generation (today plus short horizon) is cheaper and sufficient for this app; rules must be versioned so past opportunities remain stable.

### 9.5 Day summary

On closeout, persist a versioned snapshot:

- `localDate`, `timezone`, `closedAt`
- `sprintId`, active membership/rule versions
- score, maximum score, score algorithm version, breakdown
- consistency numerator/denominator
- coaching context/style version if needed
- source (`legacy-adapter|v2`)

The original events/opportunities remain the source evidence; the summary guarantees historical display stability.

### 9.6 Habit health, consistency, and graduation

Prefer derived/materialized summaries rather than mutable fields on definitions:

- rolling 7/28-day opportunity completion rate
- trend and confidence/sample size
- last completed/missed date
- graduation status/event with criteria version

Store a cached summary for UI performance but keep it rebuildable from immutable opportunities.

### 9.7 Coaching, notification, routines, travel, life events, outcomes

- `settings.coaching`: style, tone boundaries, intensity, quiet hours.
- Habit/Sprint memberships: notification eligibility and per-habit policy.
- `routines`: schedule, timezone mode, start/end, temporary flag, member habits.
- `state/current`: pause/life-event status, reason category, effective dates, policy for streak/scoring.
- Travel: home timezone, detected timezone, optional override, effective/expiry timestamps. Product must decide whether opportunities follow the person or home schedule.
- `outcomes`: typed goals and observations; keep existing weight records as legacy measurements rather than copying/destructively converting.

## 10. Migration / Compatibility Strategy

### 10.1 Recommendation: lazy, additive migration

Do not eagerly rewrite historical check-ins. Introduce `schemaVersion`/`scoringVersion` only on new v2 documents and use dual-read adapters:

1. If a v2 day summary exists, render it.
2. Otherwise adapt the legacy check-in into a legacy view model and score with a frozen `legacy-v1` scorer.
3. Continue reading legacy weights/measurements directly.
4. During a controlled transition, dual-write new completion actions into v2 opportunity/day structures and a compatible legacy check-in where needed.
5. Stop legacy writes only after all supported clients are upgraded and rollback has been exercised.

### 10.2 Versioning

- `schemaVersion` on v2 documents.
- `scoringVersion` on every closed v2 day summary.
- immutable or versioned habit-definition/rule references.
- `clientVersion`/`source` on writes for diagnostics.
- optional `migrationState` in metadata, never inferred solely from document presence.

### 10.3 Existing historical scores

Because no historical score context is currently stored, exact historical intent cannot be reconstructed after preferences changed. Options require product approval:

- **Option A (recommended):** label all old days as legacy and freeze their displayed score at migration time into separate additive summary documents, while keeping source check-ins untouched. This freezes the score as observed at migration, not necessarily as originally observed.
- **Option B:** continue calculating legacy days with current legacy settings. No migration effort, but historical scores keep moving.
- **Option C:** reconstruct settings by git/code-era assumptions and Sprint history. This is unreliable because Firestore setting history is absent.

Export/back up Firestore before any score-freeze job. Produce a dry-run report and counts/hashes; never overwrite check-ins.

### 10.4 Fallback and rollback

- Feature-flag v2 reads/writes per user.
- Keep legacy collections and legacy renderer available for at least one release cycle.
- If v2 fails, disable the flag and return to legacy reads; additive v2 documents can remain inert.
- Avoid legacy check-in replacement writes after v2-only fields are introduced into those same documents. Prefer separate v2 collections.
- Migration jobs must be idempotent and write provenance/timestamps.

## 11. Risks

### A. High-risk areas

1. Historical scores and best/weekly comparisons change under mutable current settings.
2. Hard-coded goal keys span UI, scoring, reminders, streaks, and Sprint rules.
3. Alcohol edits can desynchronize lifetime slips and Sprint length.
4. Full replacement writes to check-ins can erase fields written by newer clients.
5. No test coverage around scoring, date boundaries, Sprint semantics, or notifications.
6. Date-only records lack timezone provenance.
7. Multi-device notification tokens are modeled as “only the latest token wins.”
8. Sprint history lacks sufficient snapshots for historical membership/scoring.

### B. Low-risk quick wins

1. Add pure legacy calculation fixtures/tests before extraction.
2. Add app/client version diagnostics to new writes.
3. Reset `notifScheduleInitialized` during cleanup/user changes.
4. Correct notification banner copy so it does not claim fixed reminder times.
5. Validate and deduplicate notification schedule rows client and server side.
6. Add timezone refresh lifecycle hooks and observable last-sync status as additive fields.
7. Document accepted enum values and path helpers.
8. Fix `workoutDaysPerWeek` parsing so zero is valid if product intends to allow zero.

### C. Bugs worth fixing before v2

1. Data-only notification contract across Function, service worker, and foreground handler.
2. Duplicate identical schedule sends.
3. Stale timezone on app resume/travel.
4. Token cleanup/multi-device race.
5. Alcohol counter/Sprint-extension behavior on historical edits.
6. Historical score mutation; at minimum establish a version/freeze policy.
7. Server wind-down score disagreement with the app.
8. `Continue Current Sprint` changes active goals despite saying dates only.
9. Sprint end/day-count off-by-one semantics.
10. Streak logic should explicitly decide how missing calendar dates behave.

### D. Decisions requiring product approval

- Whether weights and cardio are separate habits, one “Move” habit with activity type, or independent opportunities.
- Whether rest days, intentional skips, illness, and life events earn score/consistency credit.
- Whether historical scores should be frozen at migration, remain dynamic, or be hidden/reframed as legacy.
- Definition of weekly consistency and week boundary (user locale, ISO week, rolling seven days).
- Whether streaks require consecutive calendar days or consecutive logged opportunities.
- Whether alcohol slips extend a Sprint, affect only that day, or trigger coaching without changing duration.
- Whether editing old records adjusts counters and old Sprint summaries.
- Travel policy: follow current location automatically, retain home schedule, or ask.
- Multi-device support expectations.
- Coaching tone/style options and medical/behavioral copy review.
- Whether mindful practices enter scoring and how “Rest” differs from “Mind.”

## 12. Questions Before Implementation

1. Should v2 preserve the exact numeric score users saw historically, even if that requires a one-time snapshot/freeze?
2. What is the authoritative meaning of a Sprint: a fixed date range, a required number of successful days, or a flexible program that slips can extend?
3. When a prior check-in is edited, should lifetime counters and Sprint length be recomputed, adjusted transactionally, or remain audit-history values?
4. Are “weights” and “cardio” separate scored habits? Can both occur on one day, and is cardio expected daily while weights use frequency/rest logic?
5. What should an intentional skip do to score, consistency, streak, and coaching?
6. Should planned rest be a completed opportunity, a day with no opportunity, or a neutral status?
7. Are users expected to use Angela Coach on multiple phones/tablets/browsers simultaneously?
8. Should travel automatically follow the detected timezone, and should the app notify the user when it changes?
9. How should overnight habits and timezone-crossing days be assigned to a local date?
10. Is weekly consistency based on scheduled opportunities or calendar days?
11. Can habit definitions change during a Sprint, or only between Sprints?
12. Which habits are eligible to be anchors, and can a user have more than one anchor per day?
13. What does habit graduation mean operationally: remove from Focus, reduce frequency, archive, or convert to maintenance?
14. Should the Focus screen allow direct completion without requiring a day-level Save Progress action?
15. Does Closeout lock the day, or can it be reopened with an audit trail?
16. Should coaching copy be reviewed for health claims and tone before broader use?
17. Is multi-device notification delivery desired, or should the app explicitly support one installation only?
18. What retention/export/deletion expectations apply to health-related data?

---

## Safe-to-change boundary

Before product decisions are answered, the following are safe as isolated engineering work: add tests and documentation; extract pure date/scoring helpers with exact behavior parity; harden timezone refresh; normalize duplicate notification schedules; and change notification delivery to a coordinated data-only payload across backend, foreground, and service worker.

Do **not** yet change hard-coded goal semantics, Firestore check-in shape, Sprint extension rules, historical score behavior, habit completion statuses, or the UI information architecture. Those require explicit product decisions and a compatibility plan.
