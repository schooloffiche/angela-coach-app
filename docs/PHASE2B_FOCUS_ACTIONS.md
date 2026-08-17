# Phase 2B — Focus actions and Close Day

Phase 2B is additive and test-only. It does not change legacy Today, Check-In,
Sprint behavior, or scoring. Every browser command re-reads
`/users/{uid}/meta/v2` in its transaction and requires exactly:

```js
{ habitEngineV2: true, migrationState: "test" }
```

## Command API

`focus-actions.js` exposes an injected Firestore command repository:

```js
const actions = CoachV2FocusActions.create({ db, timestamp });
actions.markDone(uid, opportunityId, { value, unit });
actions.markPartial(uid, opportunityId, { value, unit });
actions.intentionalSkip(uid, opportunityId, { reason });
actions.excuseOpportunity(uid, opportunityId, { reasonCategory, reason });
actions.resolveExpiredOpportunity(uid, opportunityId, "miss"|"skip"|"excuse", details);
actions.rescheduleOpportunity(uid, opportunityId, newContext);
actions.closeDay(uid, closeout);
actions.reopenDay(); // deliberately returns closed_day_requires_revision
```

Results use `{ok, code, ...details}`. Commands reject previews/inferred evidence,
non-pending state changes, unsupported partials, invalid excuses, missing target
values, invalid reschedule dates, and replacement conflicts. Repeating the same
terminal command is a read-only idempotent success; it does not issue another
write.

Partial is enabled only by a snapshotted `supportsPartial`, `partialEnabled`,
`partial.enabled`, `partialCredit`, or `partialThreshold`. Avoid/limit stays
binary unless explicitly enabled. Partial moves into Completed with the visible
label “Partial”; only full `done` remains a completed weekly frequency session.

## Transactions and evidence

Done, partial, skip, excuse, and miss transactionally read the feature flag,
opportunity, and membership type before updating mutable outcome fields. The
identity, dates, timezone, rule, schedule, and membership snapshots are never
rewritten.

Reschedule reads the original, Sprint, membership, and deterministic replacement
ID in one transaction. It validates Sprint/membership bounds, marks the source
`rescheduled`, links both IDs, and creates the replacement atomically. The ID is
the Phase 1.5 length-prefixed deterministic ID over Sprint, membership, new date,
and `reschedule:{sourceId}:{date}:{time}`. An existing replacement is a conflict;
an already-linked source is an idempotent success.

Close Day queries the behavioral `localDate`, then transactionally re-reads the
flag, day, every discovered opportunity, and memberships. Any `pending` evidence
rejects closure. The summary freezes score, per-opportunity credit and rule
snapshot, consistency, anchor metrics, timezone, Sprint, scoring version,
reflection, and revision zero. A closed day is idempotently returned and cannot
be mutated. Corrections must later append a revision.

Firestore cannot enforce “all opportunities for this date were included” or
partial compatibility relationally. The test-only client closes from its live
evidence set and transaction; a trusted server close command should replace this
before broad rollout to eliminate the narrow concurrent-insert/phantom risk.

## Live Focus and UI

After the exact flag activates, Focus maintains listeners for the active Sprint,
memberships, definitions, today-plus-seven-day opportunities, active routines,
current state, habitStats, and the current day summary. Evidence listeners are
replaced when the Sprint changes and all listeners stop on sign-out/disable.
Snapshots feed the unchanged pure Phase 2A read model after every write.

Persisted pending rows receive compact Done/Partial/More controls. More contains
Intentional Skip, Excuse, and Reschedule. Expired pending evidence stays visible
in a dedicated resolution list with Missed plus the secondary choices. Anchor
skip uses confirmation. Buttons disable while submitting, duplicate submissions
are guarded, and the ARIA live region announces saving, success, conflicts, and
errors. Preview and legacy-adapter rows remain visibly read-only.

Close Day is enabled only when the day is not already closed, there are no
pending/actionable/expired items, and there are no unpersisted previews. A closed
day displays its frozen score or “No score” and separate anchor result. Score is
never shown during the open day.

Cross-midnight behavior uses the opportunity's `localDate` and snapshotted
timezone. A bedtime window may remain actionable after calendar midnight, and
the command API can close the prior behavioral date. Travel does not rewrite an
existing opportunity.

## Controlled pilot

1. Set `/users/TEST_UID/meta/v2` to `schemaVersion: 2`,
   `habitEngineV2: true`, and `migrationState: "test"`.
2. Seed the user-owned definitions, one active v2 Sprint, and memberships using
   the Phase 1/1.5 shapes. Do not alter legacy settings/check-ins.
3. Dry-run materialization from the repository root:

   ```text
   node scripts/materialize-test-user.js --uid TEST_UID --today YYYY-MM-DD
   ```

4. Inspect the proposed IDs/signals, then explicitly persist the horizon:

   ```text
   node scripts/materialize-test-user.js --uid TEST_UID --today YYYY-MM-DD --write
   ```

   This trusted pilot tool was retained instead of a renderer-driven write loop.
5. Open Focus and exercise Done, configured Partial, Skip, Excuse, Reschedule,
   expired resolution, live reconciliation, and Close Day.
6. Inspect `/opportunities/{id}` source/replacement links and snapshots, then
   `/days/{YYYY-MM-DD}` frozen breakdown. Revisions remain infrastructure-only.
7. Disable with `habitEngineV2: false`, `migrationState: "legacy"`. Focus hides
   and legacy Today returns immediately; v2 data remains inert.
8. If test evidence must be removed, target only the known test UID's v2 paths
   and exact seeded IDs after export/inspection. Never delete legacy checkins,
   weights, measurements, or settings.

## Security rules and limitations

Opportunity updates now require the stored status to be `pending`; terminal
same-status rewrites are denied. Excuse updates require a known reason category,
reschedules require `rescheduledTo`, snapshots stay immutable, deletion stays
denied, closed days stay immutable, and revisions stay append-only. Ownership
guards remain unchanged.

Deferred items: no routine editor is exposed (so transactional routine-overlap
serialization is deferred), no correction UI, no automatic materializer, no
backend close callable, no onboarding, no personalities, and no production
enablement. Native compact prompts are suitable for this controlled pilot but
should become in-page accessible value/reschedule sheets before general release.
