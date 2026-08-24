# Phase 3A Progress read model

`shared/v2/progress.js` is the canonical pure Progress model. The shared build copies it to browser and Functions targets; it has no Firebase or DOM dependency.

## Input

The builder accepts `localDate`, `effectiveTimezone`, `source`, Sprint, memberships, persisted opportunities, appended day revisions, Sprint changes, optional routine/pause day counts, historical health-state context, and an optional outcomes payload. Dates and clocks are supplied by the caller.

Revision application selects the highest `currentRevision` for each behavioral `localDate`, applies only its `evidenceOverrides`, and preserves the original opportunity rule, schedule, timezone, membership, Sprint, and local-date snapshots. Inputs and revision zero are never mutated.

## Output contract

- `headline`: current/previous Monday–Sunday consistency and delta; current/previous/28-day anchor consistency and delta.
- `habits`: identity/snapshot metadata, current and previous week, trailing and previous 28-day metrics, trend delta, health context, recovery, timestamps, graduation metadata, recent history, and quality flags.
- `sprintProgress`: day number, remaining days, Sprint-wide overall/anchor consistency, active and health-state counts, graduations, adjustments, routine/pause days, and status.
- `recovery`: early or sustained recovery context, kept separate from Habit Health.
- `patterns` and `topPatterns`: deterministic evidence candidates and the highest two actionable candidates.
- `pillarSummaries`: only pillars with active habits; sparse evidence returns `null`, not zero.
- `historySummary`: normalized by-habit and by-day evidence with correction, contribution, membership, routine, timezone, rule, and schedule context.
- `outcomes`: pass-through placeholder; behavior and outcome progress remain separate.
- `dataQuality`: source precision, corrections, applied revisions, and explicit insufficiency flags.

## Historical consistency

Progress includes only resolved statuses in historical periods. Done earns 1; Partial uses the snapshotted policy; Missed and Intentional Skip earn 0; Excused and replaced Rescheduled sources are excluded. Pending evidence is excluded. Empty periods return `null` consistency.

The week boundary is centralized as Monday–Sunday. Comparison windows are current week, previous week, trailing 28 days ending on `localDate`, and the immediately preceding 28 days.

## Patterns

Current codes are `anchor_consistency_low`, `habit_at_risk`, `habit_slipping`, `intentional_skips_repeated`, `misses_repeated`, `recovery_detected`, `habit_established`, `habit_stable`, `weekend_consistency_lower`, `weekday_consistency_lower`, `sprint_consistency_improving`, `sprint_consistency_declining`, and `active_habits_overload`.

Priority is anchor problem, At Risk, Slipping, repeated intentional skips, repeated misses, recovery, Established, major Sprint trend, day-pattern evidence, overload, and informational Stable. Raw priority scores are internal.

Day-group conclusions require at least three comparable eligible opportunities and a 20-point difference. No motive or psychological explanation is inferred.

## Data-quality flags

`insufficient_history`, `inferred_legacy_schedule`, `no_comparison_period`, `low_sample_size`, `partial_period`, and `corrected_evidence` are emitted as applicable. Legacy-adapter evidence is deterministic and receives inferred-precision flags rather than fabricated schedule detail.
