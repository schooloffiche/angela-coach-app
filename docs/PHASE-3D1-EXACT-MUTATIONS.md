# Phase 3D.1 — Exact plan mutations

Phase 3D.1 remains restricted to users whose v2 metadata contains both
`habitEngineV2: true` and `migrationState: "test"`. It does not alter legacy
paths or enable v2 globally.

## Applicability contract

A recommendation is applicable only when it contains `applicable: true` and a
complete `mutation`. The shared `weekly-coach` engine validates mutation type,
shape, current membership identity, exact relevant `before` state, proposed
values, and effective-date policy. Category-only advice retains
`applicable: false` and `mutation: null`.

Supported exact mutations:

- `schedule_change` for `move_schedule`
- `frequency_change` for `reduce_frequency` and `increase_frequency`
- `target_change` for `change_target`
- `anchor_membership_change` for `change_anchor`
- `active_state_change` for `remove_from_active_focus`
- `habit_graduation` for `graduate_habit`
- `sprint_membership_batch` for `simplify_sprint`

The canonical engine may derive a weekly frequency decrement/increment of one,
an exact non-anchor removal, or an Established graduation when the complete
current membership snapshot is present. Schedule, target, anchor swaps, and
Sprint batches require an explicit candidate. Vague copy never supplies these
details.

## Trusted application

`v2ApplyMeetingRecommendation` reloads the exact test flag, approved meeting,
active Sprint, and complete active membership set in one Firestore transaction.
It reruns exact-before validation and all anchor constraints before any write.
Graduation additionally reloads `habitStats` and requires `Established`.

Each affected membership is ended the day before the effective date and a new
version is created. Past, resolved, and closed-day evidence is untouched. Only
future pending opportunities belonging to superseded memberships are removed;
active successor memberships receive deterministic replacement evidence with
new rule and schedule snapshots. Inactive/graduated successors receive no
replacement obligations.

Non-frequency mutations use the next user-local day derived from the trusted
backend clock and Sprint timezone. Weekly frequency changes use the following
Monday boundary. Client-supplied dates are not authoritative. An explicit batch containing a changed weekly quota must use
`next_week_boundary`; mixed next-day semantics are rejected.

One append-only Sprint change records the exact mutation, membership versions,
effective date, meeting/request identifiers, and calculation version. Only the
same transaction sets `planMutationApplied`, `appliedChangeId`, and the applied
mutation type. Retries return the existing application.

## Security and rollback

Client rules reject direct changes to membership commitments (active, anchor,
rule, schedule, effective range, or graduation), reject client-authored Sprint
changes whose source claims `weekly_coach`, and prevent client mutation of
completed meeting snapshots/application markers. Admin Functions remain the
trusted write owner.

Disabling either exact test flag immediately hides v2 Focus, Progress, and the
meeting workflow. Versioned v2 evidence remains inert; legacy data and behavior
are unchanged.
