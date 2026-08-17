# Phase 3B — Progress UI

## Scope and gate

Progress is a read-only page available only when `habitEngineV2 === true` and
`migrationState === "test"`. Disabling either value removes Progress, stops its
evidence listeners, and restores legacy Today immediately. No legacy write path,
score, Sprint behavior, or production flag is changed.

## Page structure

The page consumes the Phase 3A `CoachV2Progress` contract without calculating
consistency, health, recovery, patterns, or Sprint metrics in the DOM:

1. current-week and anchor headline;
2. at most two canonical `topPatterns`;
3. habit-first summaries and expandable evidence;
4. Sprint context and active, sufficiently sampled pillars;
5. secondary by-habit and by-day history;
6. a separate outcomes section only when outcome data exists.

An unfinished week is labelled “This week so far” and “Through {date}”. Null
metrics render as “No score”; insufficient and inferred evidence use the
canonical data-quality flags. Corrected evidence receives a textual label.

## Live repository

`progress-repository.js` owns Firestore subscriptions for the exact flagged UID:
feature metadata, settings, active Sprint, memberships, Sprint changes,
opportunities, days and per-day revisions, habitStats, routines, and current
state. It passes normalized snapshots into `CoachV2Progress.build`. Registries
deduplicate listeners and clean them up on disable, sign-out, or user change.
The small flag watcher remains while signed in so live re-enable works; it is not
counted as an active Progress evidence listener.

## habitStats continuity

`progress-cache.js` deterministically rebuilds a bounded derived cache from a
Progress model. It retains at most 12 state transitions and 12 weekly signals,
includes `calculationVersion`, and never mutates opportunity/revision evidence.
The UI does not require a current cache: canonical calculations are the fallback.
Phase 3B does not auto-persist this cache because the page is deliberately
read-only. A future trusted maintenance command can persist `rebuildAll()` output
to `/users/{uid}/habitStats/{habitId}` and rebuild it at any time.

## Validation

Run from `functions/`:

```text
npm test
npm run test:e2e
npm run test:all
```

The E2E command seeds an isolated Auth/Firestore/Functions/Hosting emulator user
at `progress@angela.test`, with eight weeks of deterministic evidence, a recovery
transition, and corrected evidence. Browser coverage includes exact gating,
headline values, partial-week language, pattern filtering, health/recovery,
details/history, corrected evidence, live reconciliation, rollback, legacy
isolation, keyboard disclosure, and axe serious/critical scanning.

## Known limits

- No charting, outcome adapter, Progress writes, coaching recommendations, or
  weekly meeting is included.
- By-day disclosure is intentionally bounded to recent evidence.
- Cache persistence/rebuild scheduling remains a trusted-maintenance concern.
- Legacy Progress normalization is supported by the Phase 3A engine for preview
  and tests, but the Progress navigation remains test-v2-only in this phase.
