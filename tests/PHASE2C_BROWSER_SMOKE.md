# Phase 2C deterministic browser smoke plan

Run only against an isolated Firebase emulator project or designated pilot UID.
Never use an unflagged production account.

1. Keyboard-sign in as a legacy user. Verify Today is selected and Focus is
   absent.
2. Sign in as the flagged pilot. Verify Focus loads and persisted rows receive
   actions only after trusted materialization.
3. Activate Done using keyboard. Verify saving announcement, disabled button,
   listener reconciliation, and Completed placement.
4. Open Partial. Enter a valid target threshold and verify visible “Partial.”
   Verify a binary habit has no Partial control.
5. Open value entry. Check heading, label/unit, invalid numeric error association,
   Escape cancellation, Save, focus restoration, and live announcement.
6. Open Excuse. Verify only approved categories, explicit confirmation, optional
   note, Escape cancellation, and `excused` evidence.
7. Open Reschedule. Verify 2–4 engine slots, original context, suggested-slot
   success, invalid custom weekday/time rejection, and focus restoration.
8. Resolve expired items as Missed/Skip/Excuse. Confirm Close Day stays disabled
   until no unresolved or preview evidence remains.
9. Disconnect network. Activate Close Day and verify the explicit offline message,
   unchanged day document, and no closed-result rendering.
10. Reconnect. Verify listeners restart once and authoritative state returns.
11. Close the resolved day. Verify frozen score/No score, separate anchors, and
   repeated request returning the same result.
12. From a second session, resolve an item first. Verify the original session
   reports a neutral conflict and reconciles without overwrite.
13. Choose Correct day, select evidence/status, provide a reason, and save.
   Verify one revision, updated displayed result, unchanged base summary, and
   unchanged historical rule snapshots.
14. Disable the flag. Verify Focus immediately disappears and legacy Today and
   Check-In remain functional.
