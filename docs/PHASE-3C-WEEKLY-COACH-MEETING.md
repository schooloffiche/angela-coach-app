# Phase 3C — Weekly Coach Meeting

## Scope

The Weekly Coach Meeting is an exact-test-v2, deterministic conversation entered
from Progress. It uses a completed-week Progress snapshot and does not recompute
behavior metrics. Legacy users receive no meeting UI or meeting evidence listener.

## Flow

1. Summarize completed Monday–Sunday consistency and anchors.
2. Surface one primary evidence-based pattern.
3. Ask one deterministic context question.
4. Accept one structured context category and an optional private note.
5. Produce one deterministic recommendation with current/proposed preview.
6. Require Approve, Keep current plan, Not now, or Skip.
7. Store the stable meeting snapshot under
   `/users/{uid}/weeklyMeetings/{sprintId}_{weekStart}`.

Partial weeks and periods with fewer than three eligible opportunities cannot
produce a final recommendation. Completed and skipped meetings do not reappear as
unfinished work.

## Recommendation boundary

Phase 3C records approval but deliberately does not mutate Sprint commitments.
Every record includes `planMutationApplied: false`. Membership versioning,
future-effective changes, Sprint change-history append, and rematerialization are
deferred to Phase 3D, where they can be implemented as one trusted transaction.
No past opportunity or current membership is rewritten here.

Anchor changes have a shared pre-mutation guard. The complete post-change set
must contain one or two active anchors. Atomic swaps are evaluated together. A
change that leaves zero required anchors or more than two is rejected with a
structured code. Only an explicit product-policy override may leave that range;
the future trusted Phase 3D command must call this guard inside its transaction.

## Record shape

Records include schema/calculation versions, week and Sprint identity, status,
summary and primary-pattern snapshots, selected structured context, optional user
note, recommendation snapshot, approval decision, timestamps, and the explicit
non-mutation marker. Terminal records are immutable under Firestore rules.

Free text is stored only in the user-owned record. No meeting note, reflection, or
context text is sent to operational diagnostics or telemetry.

## Test commands

From `functions/`:

```text
npm test
npm run test:rules
npm run test:e2e
```

The E2E seeder creates isolated approve, keep, not-now, skip, and accessibility
users by cloning deterministic Progress evidence inside emulators only.
