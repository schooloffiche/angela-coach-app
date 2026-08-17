# Phase 1.5 — v2 validation and opportunity materialization

Phase 1.5 remains additive and disabled by default. Nothing in the legacy page
loads these modules. No migration, UI change, production enablement, or deploy
is part of this phase.

## Validation pyramid

- Pure unit/contract tests cover materialization, scoring, health analytics,
  routine overlap, immutable snapshots, and legacy adaptation.
- Firestore emulator integration tests cover authentication boundaries,
  structural validation, status transitions, append-only history, and closed
  evidence.
- The legacy comparison fixture and diagnostic exercise representative data;
  there are deliberately no UI/E2E tests in this phase.

Run from `functions/`:

```powershell
npm test
npm run test:rules
npm run test:all
```

The first emulator run downloads the Firestore emulator. The test launcher uses
`.tools/temurin-jre` when present or Java from `PATH`. `.tools` and emulator
logs are ignored. Java 21+ is required if the local portable runtime is absent.

## Materializer

`materializer.js` is pure. It receives an explicit local `today`, Sprint,
memberships, definitions, routines, user state, timezone inputs, and existing
opportunities. It returns proposed opportunities and weekly risk signals.
Firestore persistence is separate.

The horizon is today plus seven days. Specific-day schedules generate only on
their day keys and all generation respects Sprint/membership effective dates.
Daily habits generate once per viable day. Weekly target/limit evidence defaults
to Sunday unless a different `schedule.day` is provided. Time opportunities
snapshot `availableFrom`, target time, end/window, rule tolerance, schedule, and
effective timezone. Planned-rest dates create no evidence.

Policy behavior:

- `full_pause` and `excused_period`: create nothing.
- `anchors_only`: create only anchor memberships.
- `reduced_plan`: create only IDs in `activeMembershipIds` or
  `reducedMembershipIds`.

An excused period suppresses new expectations; it does not retrospectively
rewrite existing evidence.

## Flexible weekly algorithm

Weeks are Monday–Sunday. For each membership/week:

```text
required = targetCount
completed = fully done opportunities (partial does not reduce session count)
activePending = existing pending opportunities
remainingRequired = ceil(required - completed - activePending)
```

Viable unscheduled dates are dates inside the Sprint/membership bounds that
survive routine schedule and user-state policy filtering and have no existing
non-rescheduled opportunity. Explicit selected dates are materialized first.

The default strategy is “latest safe” and is configurable through the exported
materializer configuration:

- If remaining required is less than remaining viable unscheduled dates, keep
  the slack and create no arbitrary slots.
- If they are equal, create every viable slot and emit
  `weekly_target_at_risk`.
- If required exceeds viable dates, create every viable slot and emit
  `weekly_target_impossible`; never lower the commitment.
- Future weeks visible only because of the eight-day horizon do not trigger
  urgency until that week starts. Explicit future slots are still honored.

## Idempotency and persistence

IDs use `opp_{YYYYMMDD}_{length-prefixed encoded sprint/membership/slot}`.
Length-prefixing makes the tuple unambiguous and URI encoding prevents path
separators without relying on a collision-prone hash. Reruns filter known IDs in the pure
planner. Persistence runs a transaction, checks `/meta/v2`, reads every target
document, creates only absent IDs, reports matching existing records, and
reports immutable snapshot conflicts without overwriting them.

Persistence requires both `habitEngineV2: true` and `migrationState: "test"`.
The reschedule primitive transactionally moves a pending source to
`rescheduled` and creates an absent replacement. Existing past opportunities
are never rewritten when rules, routines, memberships, or travel state change.

## Temporary routine overlap

Date ranges are inclusive: routines overlap when
`a.startDate <= b.endDate && b.startDate <= a.endDate`. Thus one ending on the
same local date another begins is an overlap. Only `active` `temporary`
routines conflict; normal/base and inactive routines may coexist. The engine
returns `active_temporary_routine_overlap`, including both routine IDs. The
repository checks before create and changes neither routine on failure.

Dates are interpreted in each routine's declared local-date domain. Product UI
must eventually resolve timezone/date intent before creating a routine. A
simultaneous multi-client create race cannot be fully prevented by the current
query guard; see limitations.

## Scoring and evidence analytics

A day with zero eligible opportunities has `score: null`, `scoreMax: 10`, and
zero possible/earned consistency and anchor values. It is not a failure.

Habit health now excludes pending, excused, and rescheduled evidence from its
resolved performance window and exposes separate `missedCount`,
`intentionalSkipCount`, `missedRate`, `intentionalSkipRate`, plus done, partial,
excused, rescheduled, and pending counts. Miss and intentional skip both earn
zero but are never collapsed.

## Legacy comparison

Run:

```powershell
node ../scripts/compare-legacy-v2.js
```

The fixture covers daily and frequency mobility, full/partial/rest workouts,
steps, water, meals, alcohol, sugar, a mindful practice, and open/closed days.
The adapter is deterministic and source objects remain byte-for-byte equivalent
after adaptation. Rest produces no workout opportunity.

Semantic gaps: legacy mobility records daily answers even when configured as a
weekly target; v2 retains both the answer evidence and membership target.
Legacy planned workout rest is inferred from the check-in value, not a prior
schedule. Missing legacy fields map to pending evidence, while future native v2
generation knows whether an opportunity should exist. Mindful practices remain
non-scoring evidence. V1 and v2 scores are intentionally not expected to match.

## One-user pilot

1. Use a dedicated Firebase test project or a specifically approved test UID.
2. Set `/users/{uid}/meta/v2` to:

   ```js
   { schemaVersion: 2, habitEngineV2: true,
     migrationState: "test", updatedAt: Timestamp }
   ```

3. Create an active v2 Sprint and user-owned definitions/memberships using the
   shapes in `PHASE1_V2_ENGINE.md`. Keep `startDate`, `endDate`, membership
   snapshots, rules, and schedules explicit.
4. With Application Default Credentials pointed to that test project, dry-run:

   ```powershell
   node scripts/materialize-test-user.js --uid TEST_UID --today 2026-01-05
   ```

5. Review IDs/signals, then explicitly add `--write`. The script refuses users
   without the exact test flag.
6. Inspect `/users/{uid}/opportunities` for the reported IDs and snapshots.
7. Disable by setting `habitEngineV2: false`, `migrationState: "legacy"`.

Test cleanup must target only the test UID's v2 collections. Export evidence
first, then use an authorized Admin/console operation to remove the exact test
documents if necessary; v2 client rules intentionally deny evidence deletion.
Never remove `meta/settings`, `checkins`, `weights`, `measurements`, or `tokens`.

## Rule limitations

Rules cannot verify IANA timezone names, semantic date ordering, membership-to-
Sprint relationships, flexible-frequency arithmetic, routine overlap across a
query, or atomic semantic correspondence between arbitrary reschedule records.
Those are enforced in pure engine/repository logic. The routine query guard has
a concurrent-create race until a per-user serialized routine registry or
trusted transaction service is introduced.
