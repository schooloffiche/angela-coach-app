# Phase 3D — Trusted Plan Application

## Command

`v2ApplyMeetingRecommendation` is an authenticated callable backed by
`applyMeetingRecommendation()` in `functions/v2-backend.js`. It requires the
exact test-only v2 flag, a completed approved weekly meeting, the matching active
Sprint, and a future effective date inside Sprint bounds.

The deterministic application ID is derived from meeting ID and effective date.
Repeating an already-applied request returns `already_applied`; it does not create
another membership version or Sprint change.

## Transaction boundary

One Firestore transaction reads, before any write:

- exact v2 test flag;
- meeting record;
- authoritative active Sprint;
- every authoritative active Sprint membership;
- relevant Sprint opportunities.

It then constructs the complete proposed membership set in memory and invokes
the canonical shared `validateAnchorChange()` once for the whole set. No
membership is validated or committed independently.

A conversational recommendation category is never executable by itself. The
approved recommendation must also contain `applicable: true` and a typed
`mutation` with exact per-membership `before` and `after` `{active, anchor}`
values. The transaction compares every `before` value to the authoritative
membership snapshot. Missing mutations fail with `exact_mutation_required`;
malformed or stale mutations fail with `invalid_mutation_shape` or
`mutation_before_mismatch`. Only the verified `after` values are passed into the
full-set anchor validator.

Only after successful final-set validation does the same transaction stage:

- closure of replaced membership versions;
- creation of future-effective membership versions;
- atomic future pending-opportunity reconciliation;
- one append-only Sprint change record;
- `planMutationApplied: true` on the meeting.

Any validation failure, transaction retry conflict, membership-version conflict,
opportunity conflict, or change-record conflict rolls back every staged write.

## Anchor policy

Default policy is one to two active anchors when the Sprint requires one. Atomic
swaps are valid because all changes are applied in memory before validation.
Unknown/inactive targets, invalid boolean values, zero required anchors, and more
than two anchors use the canonical structured rejection codes.

Zero anchors require `anchorPolicy.requiresOne === false` on the authoritative
Sprint. Values outside 1–2 require
`anchorPolicy.allowOutsideProductLimit === true` on that Sprint; a client input
cannot grant the override.

## Historical safety

Past opportunities are never rewritten. Replaced membership versions remain for
historical references. Only pending opportunities on or after the future
effective date are reconciled, inside the application transaction, to the new
membership snapshot.

Phase 3D currently applies concrete `change_anchor` recommendations and
`keep_plan`/`no_change`. Recommendation types without a fully specified,
validated mutation payload return `recommendation_type_not_applicable` rather
than inventing a plan change.
