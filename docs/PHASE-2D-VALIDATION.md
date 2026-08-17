# Phase 2D — shared engine and isolated browser validation

## Architecture

`shared/v2/engine.js` is the canonical Firebase/DOM-free business-rule module. It is UMD/CommonJS so the same source runs in a plain browser and Functions. `npm run build:shared` copies that exact file to `docs/js/v2/shared-engine.js` and `functions/generated/shared-engine.js`; those copies are deployment artifacts, not independent implementations.

The browser materializer, consistency, day-summary, habit-health, and reschedule-slot modules are compatibility adapters around the shared engine. Functions uses the shared materializer and exports shared scoring/rule helpers. The old compact pure functions still present in `functions/v2-backend.js` are deprecated parity archaeology and are not exported; removing those dead definitions after a formatting-only cleanup is safe but was kept out of this behavioral phase.

Environment-specific code remains in the Firestore transactions/listeners, callable handlers, DOM renderer/sheets, Auth bootstrap, and emulator seeder.

## Production-safe emulator bootstrap

Use `?emulator=1` only on `localhost` or `127.0.0.1`. The app initializes Firebase with project `demo-angela-v2d` and immediately connects Auth (9099), Firestore (8080), and Functions (5001). A loopback check throws on any other host. Firebase's demo project convention also rejects access to non-emulated services. A visible `LOCAL EMULATOR — TEST DATA` badge confirms isolation. Messaging and Firestore persistence are disabled in emulator mode.

The deterministic reset creates:

- `legacy@angela.test` (`legacy-e2e`), v2 disabled with legacy settings
- `focus@angela.test` (`focus-e2e`), exact test flag plus Sprint/memberships/evidence
- `conflict@angela.test` (`conflict-e2e`), concurrent/close fixtures
- `correction@angela.test` (`correction-e2e`), revision fixture

Password: `Pilot123!` (emulator only). The seeder deletes only the demo emulator Auth/Firestore state and can never address production.

## Commands

Run from `functions/`:

```text
npm test
npm run test:rules
npm run test:backend
npm run test:e2e
npm run test:all
```

`npm run test:e2e` is the from-scratch command: it builds the shared copies, starts Auth/Firestore/Functions/Hosting emulators with the demo project ID, clears and reseeds, runs Playwright, and shuts everything down. Playwright Chromium must be installed once with `npx playwright install chromium`.

## Browser coverage

The suite verifies real browser authentication, real callable transport for materialize/close/correct, materialization retry/idempotency, live persisted evidence, reload stability, frozen closed score after membership changes, immutable revision zero plus appended revision, legacy navigation/no-v2-write regression, live flag rollback/re-enable, offline callable failure/reconnect, keyboard focus, serious/critical axe checks, and two-client terminal evidence contention.

The immutable base closed summary remains revision zero. Corrections append under `days/{localDate}/revisions`; the latest revision is overlaid by the existing Focus listener. No mutable pointer document was introduced.

## Diagnostics and privacy

`focus-diagnostics.js` emits allow-listed structured console events and a `coach:v2-diagnostic` browser event for materialization, Close Day, correction, conflicts, listener recovery, and offline blocks. Fields are limited to event type, time, client/schema version, error/operation code, and local date. It never logs notes, reflections, values, habit names, or raw health evidence.

## Results (2026-08-16)

- Pure/unit/parity: 66 passed
- Firestore rules: 11 passed
- Backend emulator: 4 passed
- Browser E2E: 6 passed
- Total: 87 passed, 0 failed

The browser run also found and fixed two integration-only defects: compat Functions region initialization and an Admin SDK timestamp assumption in callable wrappers.

## Known limitations

- The E2E day resolves representative evidence through authenticated Firestore operations and exercises action-sheet behavior primarily in unit/contract tests; a longer screenshot-driven matrix for every individual sheet choice remains useful before broad pilot expansion.
- Axe runs serious/critical checks with color contrast disabled because headless theme rendering is not stable enough for a useful contrast gate; contrast still needs a manual light/dark review.
- Functions emulator warns that the repository's `firebase-functions` is behind latest and uses host Node 24 while production declares Node 20. No dependency/runtime upgrade was mixed into this phase.
- Service-worker caching is exercised incidentally, not as a dedicated offline-PWA cache test.
- Temporary-routine write overlap remains intentionally deferred because no routine editor exists.

## Next recommendation

Run a short controlled pilot with the four diagnostic event categories reviewed daily. Before expanding beyond test UIDs, add the exhaustive action-sheet browser matrix, test production-declared Node 20 in CI, upgrade Firebase Functions in an isolated compatibility phase, and then define the Phase 3 read model for Progress/weekly coaching without changing legacy scoring.
