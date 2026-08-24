'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const Legacy=require('../docs/js/v2/legacy-adapter');const fixture=require('./fixtures/legacy-v2-cases');
function find(view,date,habit){return view.opportunities.find((o)=>o.localDate===date&&o.habitId===`legacy-${habit}`);}
test('legacy evidence maps side-by-side without source mutation',()=>{
  const source=structuredClone(fixture),before=structuredClone(source),view=Legacy.adapt(source);assert.deepEqual(source,before);assert.deepEqual(view,Legacy.adapt(source));assert.equal(view.readOnly,true);
  assert.equal(find(view,'2026-01-05','mobility').status,'done');assert.equal(find(view,'2026-01-06','mobility').status,'partial');
  assert.equal(view.memberships.find((m)=>m.habitId==='legacy-mobility').rule.targetCount,7);
  assert.equal(find(view,'2026-01-05','workout').status,'done');assert.equal(find(view,'2026-01-06','workout').status,'partial');assert.equal(find(view,'2026-01-07','workout'),undefined);
  assert.equal(find(view,'2026-01-06','steps').status,'partial');assert.equal(find(view,'2026-01-06','water').status,'missed');
  assert.equal(find(view,'2026-01-05','breakfast').status,'done');assert.equal(find(view,'2026-01-06','lunch').status,'pending');
  assert.equal(find(view,'2026-01-05','alcohol').status,'done');assert.equal(find(view,'2026-01-06','alcohol').status,'missed');
  assert.equal(find(view,'2026-01-05','sugar').status,'done');assert.equal(find(view,'2026-01-06','sugar').status,'missed');
  assert.equal(find(view,'2026-01-05','mindful:prayer').status,'done');assert.equal(find(view,'2026-01-06','mindful:prayer').status,'pending');
  assert.equal(view.daySummaries.find((d)=>d.localDate==='2026-01-05').state,'closed');assert.equal(view.daySummaries.find((d)=>d.localDate==='2026-01-06').state,'open');
});
test('legacy frequency mobility retains configured weekly target',()=>{const source=structuredClone(fixture);source.settings.activeGoals.mobilityPerWeek=3;const view=Legacy.adapt(source);assert.equal(view.memberships.find((m)=>m.habitId==='legacy-mobility').rule.targetCount,3);});
