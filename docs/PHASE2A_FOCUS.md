# Phase 2A — Focus read model and read-only UI

Focus answers “What matters next?” It is additive, read-only, and available
only when `/users/{uid}/meta/v2` has `habitEngineV2: true` and
`migrationState: "test"`. Legacy Today remains the default and no Focus code
writes evidence.

## View-model contract

`focus-view-model.js` accepts normalized v2 opportunities or output from the
legacy adapter. The renderer receives the same contract for both:

```js
{
  schemaVersion: 2,
  source: "v2" | "legacy-adapter",
  localDate, effectiveTimezone, sprint,
  summary: { completedCount, eligibleCount, anchorCompleted, anchorEligible },
  nextUp,
  anchors: [], remaining: [], completed: [], upcoming: [], alerts: [],
  state: "active" | "on_track" | "nothing_scheduled" | "needs_closeout",
  timeContext: "morning" | "active_day" | "evening",
  coachContext: { phase, message }
}
```

Items contain only rendering/ranking fields: evidence IDs, habit identity and
snapshot name/pillar/type, anchor/status/date/timezone, availability/target/end,
display window, value/unit/credit, health and weekly state, source/inference
flags, read-only preview flag, time-state booleans, priority reason, and an
internal priority score. Raw Firestore documents are not exposed to DOM code.

## Priority and reasons

Constants are centralized in `PRIORITY`:

```text
anchor 1000              overdue 700
window closing 500       due now 300
weekly impossible 260    weekly at risk 220
weekly caution 120       health at risk 100
health slipping 80       upcoming anchor 70
upcoming standard 20     sticky preference 160
closing threshold 60 minutes
```

Reason codes are `overdue_anchor`, `anchor_due_now`, `overdue_standard`,
`window_closing`, the three `weekly_frequency_*` states,
`habit_health_slipping`, `habit_health_at_risk`, `standard_due`,
`upcoming_anchor`, `upcoming_standard`, and `nothing_urgent`. Scores are never
shown to users.

Done/partial, intentional skip, excused, missed, and old rescheduled evidence
does not enter the actionable queue. Not-yet-available evidence is considered
only when nothing is actionable; nearest availability wins so a distant bedtime
anchor does not dominate morning.

## Sticky Next Up

The caller may supply `previousNextUpId`. That item remains selected while it
is actionable. It is replaced when it leaves the queue or when a materially
higher urgent anchor (due, overdue, or closing) exceeds the configured interrupt
gap. Stickiness is deterministic and kept only in controller memory—never in
Firestore.

## Time windows

Tests inject `{localDate, localTime}`. The browser controller derives those
values in the effective timezone. Availability, target, and window end are
placed on a local-date minute timeline. If end is at or before availability,
the end is interpreted on the following day, supporting cross-midnight windows.
An item becomes overdue after target time but stays actionable until its window
ends. Expired evidence leaves the queue. Existing opportunity timezone
snapshots always win over current detected timezone.

## Flexible weekly context

Only full `done` sessions reduce frequency count. Materializer signals now add
`slackDays` and `warningState` while preserving Phase 1.5 `state` values:

- `normal`: more than one slack day.
- `caution`: exactly one slack day.
- `at_risk`: zero slack; required opportunities are materialized.
- `impossible`: required count exceeds viable days; commitment is unchanged.

Focus displays neutral count-based notes and never changes evidence.

## Evidence integration

For a flagged user, the controller reads the active v2 Sprint, memberships,
definitions, short-horizon opportunities, active routines, current state, and
optional habitStats. If the pure materializer identifies missing evidence, its
output may appear as clearly labeled `plannedNotPersisted` preview rows plus an
alert; Focus does not persist them.

If the test user has no active v2 Sprint, Focus uses the deterministic legacy
adapter and labels the page “Legacy preview.” Legacy schedule precision is not
invented; inferred items are marked. The adapter remains non-mutating and no
scoring parity is implied.

## UI and accessibility

Flagged users receive a fourth Focus tab; disabling the flag hides it and
immediately returns an active Focus page to legacy Today. The compact page has:

- Semantic page/header/section headings.
- A neutral Angela context line.
- One high-contrast Next Up card with visible Anchor text.
- Progress counts, current-plan rows, weekly notes, and collapsed completions.
- Nothing-scheduled/on-track and read-only closeout states.
- A disabled “I need help” placeholder with an explicit future label.

All navigation uses native buttons, timing/status has screen-reader text, color
is never the sole anchor/status signal, and existing light/dark variables are
reused. There are no completion or closeout event handlers.

## Feature flag and rollback

Enable one test UID by setting:

```js
{ schemaVersion: 2, habitEngineV2: true,
  migrationState: "test", updatedAt: Timestamp }
```

Set `habitEngineV2: false` and `migrationState: "legacy"` to disable. The Focus
tab disappears and legacy Today is restored immediately. V2 data remains inert.

## Simulation

Run `node scripts/simulate-focus-week.js`. The representative week covers
Strength Training 4x/week (anchor), daily Water, Journal 3x/week, and daily
Screens Off (anchor). It reports normal Monday, caution Thursday, at-risk
Saturday, impossible Sunday, and an overdue Screens Off anchor taking priority
Sunday evening. Tests also cover completion removal, full pause, routine-shifted
bedtime, zero-opportunity state, and stable timezone snapshots.

## Known limits

- V2 reads are refreshed on Focus navigation; the minute timer recomputes time
  state without adding continuous Firestore listeners.
- Legacy evidence has no precise historical schedule windows.
- Preview opportunities diagnose missing persistence but are not authoritative.
- Copy is deterministic and neutral; coaching personalities are deferred.
- Focus has no actions and does not close days.
