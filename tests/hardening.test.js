'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../docs/js/legacy-core');
const notification = require('../functions/notification-helpers');

test('local date helpers preserve calendar-date behavior', () => {
  assert.equal(core.todayStr(new Date(2026, 0, 2, 23, 59)), '2026-01-02');
  assert.equal(core.yesterdayStr('2026-03-01'), '2026-02-28');
  assert.equal(core.todayStr(core.parseDateStr('2026-11-08')), '2026-11-08');
});

test('client schedule normalization removes exact duplicates and invalid rows', () => {
  const schedule = core.normalizeNotificationSchedule([
    { time: '07:00', type: 'mobility' },
    { time: '07:00', type: 'mobility' },
    { time: '25:00', type: 'mobility' },
    { time: '08:00', type: 'unknown' },
    { time: '08:00', type: 'breakfast' }
  ], ['mobility', 'breakfast'], 7);
  assert.deepEqual(schedule, [
    { time: '07:00', type: 'mobility' },
    { time: '08:00', type: 'breakfast' }
  ]);
});

test('backend schedule normalization independently prevents duplicate sends', () => {
  assert.deepEqual(notification.normalizeSchedule([
    { time: '17:00', type: 'workout' },
    { time: '17:00', type: 'workout' },
    { time: '17:00', type: 'dinner' }
  ], ['workout', 'dinner']), [
    { time: '17:00', type: 'workout' },
    { time: '17:00', type: 'dinner' }
  ]);
});

test('data-only payload contains strings required by FCM', () => {
  assert.deepEqual(notification.dataPayload({ title: 'Coach', body: 'Move.' }, 'event-1'), {
    title: 'Coach', body: 'Move.', eventId: 'event-1', url: './index.html'
  });
  assert.ok(Object.values(notification.dataPayload({}, 123)).every((value) => typeof value === 'string'));
});

test('foreground and background content accepts data-only and legacy notification payloads', () => {
  assert.equal(core.getPushContent({ data: { title: 'Data title', body: 'Data body' } }).title, 'Data title');
  assert.equal(core.getPushContent({ notification: { title: 'Legacy title' } }).title, 'Legacy title');
});

test('token reader supports legacy document IDs, prepared token fields, and deduplicates values', () => {
  const legacyRef = { id: 'legacy-ref' };
  const preparedRef = { id: 'prepared-ref' };
  const records = notification.tokenRecordsFromSnapshotDocs([
    { id: 'legacy-token', ref: legacyRef, data: () => ({}) },
    { id: 'installation-a', ref: preparedRef, data: () => ({ token: 'prepared-token' }) },
    { id: 'duplicate', ref: {}, data: () => ({ token: 'prepared-token' }) }
  ]);
  assert.deepEqual(records, [
    { token: 'legacy-token', ref: legacyRef },
    { token: 'prepared-token', ref: preparedRef }
  ]);
});

test('extracted legacy scorer preserves perfect-day score and rule details', () => {
  const activeGoals = { alcohol:true, sugar:true, mobility:true, mobilityPerWeek:7, workout:true, steps:true, meals:true, water:true };
  const result = core.calculateLegacyScore({
    mobility:'yes', alcohol:'no', sugar:'no', workout:'full', stepsFinal:'10000',
    breakfast:'yes', lunch:'yes', dinner:'yes', waterOz:'90'
  }, {
    activeGoals,
    goalWeights: { mobility:1.5, alcohol:2, sugar:1, workout:2, steps:1.5, meals:1.5, water:0.5 },
    workoutDaysPerWeek:4, stepGoal:10000, waterGoal:90,
    mobilityMissesThisWeek:() => 0, restDaysThisWeek:() => 0
  });
  assert.equal(result.score, 10);
  assert.ok(result.details.includes('All meals logged ✅'));
  assert.deepEqual(result.missed, []);
});

test('legacy scorer preserves proportional weights and frequency/rest allowances', () => {
  const activeGoals = { alcohol:false, sugar:false, mobility:true, mobilityPerWeek:5, workout:true, steps:false, meals:false, water:false };
  const context = {
    activeGoals,
    goalWeights: { mobility:1.5, alcohol:2, sugar:1, workout:2, steps:1.5, meals:1.5, water:0.5 },
    workoutDaysPerWeek:4, stepGoal:10000, waterGoal:90,
    mobilityMissesThisWeek:() => 2, restDaysThisWeek:() => 3
  };
  const allowed = core.calculateLegacyScore({ mobility:'', workout:'rest' }, context);
  assert.equal(allowed.score, 10);
  assert.ok(allowed.details.includes('Mobility — within your 5x/week plan ✅'));
  assert.ok(allowed.details.includes('Planned rest day ✅'));

  const overPlan = core.calculateLegacyScore({ mobility:'partial', workout:'rest' }, {
    ...context, mobilityMissesThisWeek:() => 3, restDaysThisWeek:() => 4
  });
  assert.equal(overPlan.score, 3.6);
  assert.equal(overPlan.missed.length, 2);
});
