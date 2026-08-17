# Phase 2C — Focus production hardening

Phase 2C remains additive, disabled by default, and limited to authenticated
users whose `/users/{uid}/meta/v2` document contains exactly
`habitEngineV2: true` and `migrationState: "test"`. Nothing in this phase
changes legacy Today, Check-In, scoring, Sprint semantics, or stored legacy
evidence.

## Trusted callables

Three `us-central1` callable functions are exported from `functions/index.js`:

- `v2MaterializeHorizon({localDate})`
- `v2CloseDay({localDate, requestId, rating?, note?})`
- `v2CorrectDay({localDate, requestId, reason, changes})`

The UID always comes from callable authentication context; it is never accepted
from request data. Each backend command independently verifies the exact test
flag. Unauthenticated requests return `authentication_required` and disabled or
non-test users return `v2_test_flag_required`.

Materialization reads the active Sprint, definitions, memberships, settings,
routine, state, and existing horizon itself. It uses deterministic IDs and one
transaction that reads all day locks and target documents before writing.
Reruns create nothing twice. Existing immutable snapshot differences are
reported as conflicts.

Focus may request materialization once per behavioral date when its pure planner
detects missing persisted evidence. The live opportunity listener reconciles the
result. It is not a render-loop writer and does not run globally or on a timer.

## Close locking

Close Day uses a three-stage guard:

1. A transaction verifies the flag and changes `/days/{localDate}` to `closing`
   with a deterministic request ID.
2. The backend queries authoritative opportunities, rejects every `pending`
   item or invalid evidence version, loads membership anchor snapshots, and
   calculates the frozen result.
3. A final transaction writes only if it still owns that same lock.

Firestore rules prevent client opportunity creation when the behavioral day is
`closing` or `closed`. Trusted materialization also reads those locks. This
prevents an opportunity from being inserted between the authoritative query and
the final close. A concurrent close returns `close_in_progress`; a closed day
returns `already_closed` with the stored result. Failed validation releases its
own lock.

Zero-opportunity days derive timezone and Sprint context from authoritative
settings/active Sprint and close with `score: null`.

## Partial policy

The canonical rule snapshot shape is:

```js
partialPolicy: {
  enabled: true | false,
  mode: "fixed_credit" | "threshold",
  credit: 0.5,      // required/defaulted for enabled policies
  threshold: 0.75   // threshold mode only
}
```

Examples:

```js
// workout
{ enabled: true, mode: "fixed_credit", credit: 0.5 }

// water
{ enabled: true, mode: "threshold", threshold: 0.75, credit: 0.5 }

// alcohol avoidance
{ enabled: false }
```

The materializer snapshots the complete rule, including this policy, into each
opportunity. Focus actions and frozen scoring read the opportunity snapshot.
Habit type is not used to infer support. Existing pilot records receive a
conservative compatibility fallback only when an old explicit partial marker
(`partialCredit`, `partialThreshold`, `supportsPartial`, or `partialEnabled`)
already exists. A missing marker means partial is disabled.

## Valid reschedule slots

`reschedule-slots.js` is pure and deterministic. It evaluates today through the
configured seven-day horizon and:

- Applies Sprint and membership effective bounds.
- Resolves temporary routine override, membership schedule, then definition.
- Rejects planned rest and invalid specific weekdays.
- Rejects malformed, elapsed, before-window, and after-window times.
- Rejects equivalent existing membership/date/time evidence.
- Snapshots the effective schedule, rule, routine ID, and timezone.
- Sorts the earliest valid slots and returns at most four suggestions.

“Other valid time” is passed through the same validator before the reschedule
transaction. No arbitrary Tomorrow write remains in the UI.

## Sheets and accessibility

Native value, excuse, and reschedule prompts were replaced by in-page native
`dialog` sheets. They provide headings, labels, associated validation errors,
44px controls, visible focus, Escape/Cancel handling, modal focus containment,
ARIA result announcements, and focus restoration.

The excuse sheet exposes only the six approved user reasons and requires user
confirmation. No system/Angela path changes evidence to `excused`.

## Corrections

“Correct day” calls the trusted backend. The original closed day and terminal
opportunities are not changed. A deterministic append-only revision stores:

- Previous/current revision number
- Previous and new score/breakdown
- Previous and new consistency/anchor metrics
- Historical scoring version
- Evidence overrides and changed IDs
- Reason, source, and timestamp

The new calculation uses the same opportunity rule snapshots. Focus listens to
the latest revision and overlays its result for display. The immutable base day
remains the revision-zero historical record; this intentionally avoids mutating
`currentRevision` on the closed base document.

## Offline and conflicts

All current Focus mutations use transactions or callables and therefore require
connectivity. Focus does not claim success or queue a misleading local outcome
while offline. Close Day and trusted materialization explicitly return
`backend_requires_connection`. Online/offline events announce state, clear the
one-shot materialization guard, and restart authoritative listeners on reconnect.

Double submissions are guarded by action/request IDs. Terminal conflicts,
already-closed days, replacement conflicts, and transaction conflicts are
translated to stable codes; the live listeners reconcile the authoritative
state without destructive overwrite or raw Firestore errors.

## Pilot procedure

1. Set the single pilot UID meta document to `habitEngineV2: true`,
   `migrationState: "test"`.
2. Seed user-owned definitions, active Sprint, and memberships. New partial
   rules must use `partialPolicy`.
3. Open Focus online. Confirm the trusted materialization callable persists the
   eight-day horizon and preview rows disappear.
4. Test Done, Partial, numeric target entry, Intentional Skip, user-confirmed
   Excuse, suggested reschedule, custom valid reschedule, and invalid rejection.
5. Resolve expired evidence and confirm backend Close Day rejects any remaining
   pending evidence.
6. Close the resolved day and inspect the frozen summary and request ID.
7. Create a correction and inspect the append-only revision; verify the base day
   and opportunity rule snapshots remain unchanged.
8. Repeat Close Day and correction request IDs to confirm idempotency.
9. Go offline: verify no mutation or Close Day success is shown. Reconnect and
   verify listeners reconcile.
10. Simulate a second device terminal action and confirm the first device shows
    a neutral conflict then authoritative state.
11. Set `habitEngineV2: false`, `migrationState: "legacy"`; confirm Focus hides,
    all listeners stop, and legacy Today returns immediately.

## Deferred boundaries

- No routine editor exists. Server-serialized overlap enforcement remains a
  launch requirement for any future routine-write UI.
- Full callable transport E2E automation is deferred until the repository has
  an isolated Auth + Functions emulator browser bootstrap. Tests must never use
  the configured production Firebase project.
- Correction supports explicit status/value overrides but is not a broad
  History redesign.
- No deployment or production enablement is included.
