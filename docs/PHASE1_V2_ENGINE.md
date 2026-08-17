# Angela Coach v2 — Phase 1 data engine

Phase 1 is additive and inert by default. It does not load v2 modules from the
legacy page, change legacy reads/writes, migrate data, alter scoring, or change
the UI. All v2 records are user-owned under `/users/{uid}` and use
`schemaVersion: 2`.

## Enable, disable, and rollback

The per-user flag lives at `/users/{uid}/meta/v2`:

```js
{ schemaVersion: 2, habitEngineV2: false, migrationState: 'legacy', updatedAt: Timestamp }
```

For a test user, set `habitEngineV2: true` and `migrationState: 'test'`. A future
Focus bootstrap must read this exact document and call
`CoachV2FeatureFlags.isEnabled(data)` before using v2. Set the flag back to
`false` to disable it. Since the current legacy renderer does not load or call
the v2 engine, this flag does not change the current production experience.

Rollback is flag-only: disable the test user's flag and deploy the previous
client/rules if needed. V2 documents remain inert and must not be deleted;
legacy `meta/settings`, `checkins`, `weights`, `measurements`, and `tokens`
remain authoritative for the current app.

## Firestore paths and shapes

- `/users/{uid}/habitDefinitions/{habitId}`: `schemaVersion`, `habitId`, `name`,
  `pillar`, `type`, `unit`, `description`, `source`, `definitionVersion`,
  `presentation`, `graduation`, `createdAt`, `updatedAt`, `archivedAt`.
  `graduation` contains `status`, `graduatedAt`, `graduationReason`, and
  `approvedByUser`. System templates are copied with template provenance in
  `presentation`; they are never live global references.
- `/users/{uid}/sprints/{sprintId}`: `schemaVersion`, `name`, `status`,
  `startDate`, `endDate`, `plannedDurationDays`, `timezoneAtStart`,
  `goalSummary`, `notes`, `createdAt`, `startedAt`, `completedAt`.
- `/users/{uid}/sprints/{sprintId}/habits/{membershipId}`: immutable snapshot
  identity/version/name/pillar/type fields plus `active`, `anchor`, `priority`,
  `order`, `why`, `rule`, optional `schedule`, `effectiveFrom`, `effectiveTo`,
  `createdAt`, `updatedAt`.
- `/users/{uid}/sprints/{sprintId}/changes/{changeId}`: `type`,
  `effectiveDate`, `before`, `after`, `reason`, `createdAt`, `source`. Records
  are append-only.
- `/users/{uid}/opportunities/{opportunityId}`: `schemaVersion`, IDs,
  `localDate`, `effectiveTimezone`, `sourceRoutineId`, schedule timestamps,
  original schedule timestamps, `status`, `value`, `unit`, `completedAt`,
  creation/update timestamps, reschedule links, `source`, `note`,
  `ruleSnapshot`, `scheduleSnapshot`. Snapshot/timezone/date/identity fields
  cannot be changed after creation.
- `/users/{uid}/days/{YYYY-MM-DD}`: the requested day fields including
  `scoringVersion`, score out of 10, breakdown, consistency/anchor totals,
  state, reflection, and revision pointer. A closed day cannot be updated.
- `/users/{uid}/days/{YYYY-MM-DD}/revisions/{revisionId}`: append-only prior
  score, breakdown, consistency, edit metadata, and scoring version.
- `/users/{uid}/habitStats/{habitId}`: optional rebuildable derived cache with
  rolling consistency, health state, recovery, sample, timestamps, and
  `calculationVersion`. Opportunities remain authoritative.
- `/users/{uid}/routines/{routineId}`: temporary routine dates/status,
  timezone mode/value, sleep/quiet context, habit overrides, and timestamps.
- `/users/{uid}/state/current`: `schemaVersion`, `status`, `reason`, start/end,
  and policy. No engine code creates retrospective excuses.
- `/users/{uid}/meta/v2`: explicit per-user feature flag/migration state.

User timezone settings are prepared as additive fields rather than a new
authoritative document: `homeTimezone`, `detectedTimezone`,
`activeTimezoneOverride`, and `overrideExpiresAt`. The legacy
`notifTimezone` behavior is unchanged. Each opportunity freezes the effective
timezone that applied at creation.

## Opportunity generation strategy

`generationWindow(localDate)` returns today plus a seven-day upcoming horizon.
Generators should materialize only that window and use deterministic IDs so
retries are idempotent. Routine context is resolved first, then Sprint
membership, then definition defaults. Planned rest returns no opportunity.
Flexible weekly habits use the weekly target helper against eligible evidence;
Phase 2 should materialize only the remaining required occurrences within the
same short horizon. Past opportunities are never regenerated when rules,
schedule, routine, or timezone settings change.

Rescheduling is a two-record operation: the source becomes `rescheduled` and
links to the replacement; the replacement links back. Production callers
should commit both writes in one Firestore batch/transaction.

## Calculation behavior

Completion credit is `done=1`, `partial=.5`, skip/miss `=0`; excused and
rescheduled source records are excluded. A snapshotted per-habit partial value
can override `.5`. Limit and avoid habits stay binary by default. Daily score
is eligible earned/possible times 10; when possible is zero, score is `null`.
Weekly and anchor consistency use the
same opportunity evidence and are not persisted as truth.

Habit health thresholds are centralized in `HEALTH_CONFIG`. Windows use
eligible opportunity samples, not raw calendar days. The result includes a
derived recovery flag but never changes coaching status or graduates a habit.

## Rules and limitations

Rules retain the exact per-user ownership boundary. Legacy collection behavior
is preserved. V2 validates core enums, path/document IDs, schema version, and
selected shapes; immutable snapshot fields, append-only changes/revisions, and
closed days are protected. Deletes are denied for v2 historical data.

Firestore Rules cannot validate full semantic relationships (for example that
a `membershipId` belongs to the supplied `sprintId`, that two reschedule writes
are atomic, IANA timezone validity, date ordering, or arbitrary nested rule
shapes). Those remain engine/repository responsibilities. `meta/v2` shares the
legacy `meta` rule to avoid changing current settings behavior.

## Test and verification commands

From `functions/`, run `npm test`. Tests use Node's built-in runner and fixed
dates/timezones; no network, Firebase project, migration, or deployment is
needed. Rules emulator tests are not included because this repository does not
contain `firebase-tools` or an emulator-test dependency.

## Phase 2 recommendation

Build Focus as a flag-gated reader first. Feed it either persisted v2 evidence
or the read-only legacy adapter behind one view-model interface. Add an
idempotent short-horizon opportunity materializer and Firestore emulator rule
tests before enabling any v2 writes. Pilot one explicit test user, compare
legacy and v2 calculations without changing legacy screens, then add day-close
and correction workflows. Keep onboarding, broad migration, and global enablement
out of that pilot.
