# Phase 2E final Focus pilot validation

Validated 2026-08-16 against the isolated `demo-angela-v2d` Firebase project. No production endpoint, deployment, migration, or global feature enablement is part of this phase.

## Release gates

- Unit/shared-engine contract: `npm test` — 68 passed.
- Firestore rules: `npm run test:rules` — 11 passed.
- Backend emulator integration: included in `test:rules` — 4 passed.
- Browser action/regression suite: `npm run test:e2e` — 13 passed.
- CI: `.github/workflows/v2-validation.yml` runs the gates on Node 20 with Java 21 and isolated Firebase emulators.
- Local Functions emulator used host Node 24 because Node 20 is not installed on this workstation. The package continues to declare Node 20; CI is the authoritative Node 20 release gate.

The Firebase emulator prints an available `firebase-functions` upgrade warning. No upgrade was made: the validation found no callable/runtime defect requiring a breaking dependency change. Track this as routine dependency maintenance in a separate, isolated change.

## Browser action matrix

The browser suite exercises real UI events and authoritative emulator persistence for:

- Done: standard, anchor, target/value, live regrouping, and repeated-action safety.
- Partial: fixed-credit workout and threshold target; binary habits do not expose Partial.
- Intentional Skip: standard and confirmed anchor; evidence remains distinct from Missed.
- Excuse: illness, injury, travel, life event, plan adjustment, and other; reason validation and optional note handling.
- Reschedule: ranked suggestion, atomic source/replacement linkage, invalid custom rejection, and a valid alternate time on the same day/period.
- Expired evidence: blocks Close Day until explicitly resolved as Missed.
- Zero-opportunity day: backend Close Day freezes `score: null` and `consistencyPossible: 0` and renders “No score.”

Phase 2D coverage remains the regression gate for callable transport, correction/revision overlay, offline/reconnect, multi-client conflict handling, live feature-flag rollback, and the legacy-user path.

## Accessibility and contrast

- Sheets retain labelled headings/fields, Escape cancellation, validation error association, focus restoration, and keyboard submission.
- Focus action feedback now has a persistent polite live region outside the snapshot-rerendered content, preventing announcements from being erased during listener reconciliation.
- Empty value/reason fields use the custom accessible validation path (`aria-invalid` and `aria-describedby`) instead of browser-native validation bubbles.
- Disabled controls retain readable opacity.
- Focus muted text uses `--focus-muted` with separate light/dark values; dark anchor labels receive a high-contrast amber treatment. Status meaning remains textual, not color-only.

This is a targeted Focus review, not a full-app WCAG audit. A manual real-device screen-reader pass remains appropriate before expanding beyond the controlled pilot.

## Diagnostics privacy

Pilot diagnostics accept only known operational event types and rebuild payloads from an allow-list. Tests verify that habit names, values, notes, reflections, weight, and unknown event payload fields are not emitted. Allowed fields are event type, timestamp, client/schema version, safe UID hash, operation, local date, and error code.

## PWA/service worker

The service-worker cache version is `coach-angela-v21`. The shared engine and Focus diagnostics module are included in the static cache. Browser-emulator runs verify registration/fetch without expanding this phase into offline product work. Perform install/update behavior on the preproduction origin before pilot distribution.

## Feature flag and rollback

Focus still requires both `habitEngineV2 === true` and `migrationState === "test"`. Disabling either flag returns the user to legacy Today and stops v2 listeners; v2 evidence remains inert. Default and legacy users are unchanged.

## Known limitations and pilot recommendation

- Automated browser execution on this workstation used Node 24 for Functions emulation; Node 20 validation is enforced by CI.
- The targeted contrast review does not replace full assistive-technology and device coverage.
- Service-worker update/install behavior requires a preproduction-origin smoke test.
- Temporary-routine editing remains intentionally absent; server-serialized overlap protection is still required before such UI exists.

Recommendation: freeze Focus scope and begin a tightly controlled single-test-user pilot only after the Node 20 CI workflow is green and the short preproduction PWA/accessibility smoke pass is recorded. Do not enable production users globally.
