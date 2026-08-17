'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const Model=require('../docs/js/v2/model');const Rules=require('../docs/js/v2/habit-rules');
const Ops=require('../docs/js/v2/opportunities');const Consistency=require('../docs/js/v2/consistency');
const Days=require('../docs/js/v2/day-summary');const Health=require('../docs/js/v2/habit-health');
const Routines=require('../docs/js/v2/routines');const Legacy=require('../docs/js/v2/legacy-adapter');
const Flags=require('../docs/js/v2/feature-flags');

const op=(id,date,status,extra)=>Object.assign({opportunityId:id,habitId:'h',localDate:date,status,anchor:false},extra);
function series(count,doneCount,startDay=1){return Array.from({length:count},(_,i)=>{const d=new Date(Date.UTC(2026,0,startDay+i));return op(`o${startDay}-${i}`,d.toISOString().slice(0,10),i<count-doneCount?'missed':'done');});}

test('model separates definition from sprint membership snapshot',()=>{
  const d=Model.createHabitDefinition({habitId:'water',name:'Water',pillar:'fuel',type:'target'},1);
  assert.equal(d.schemaVersion,2);assert.equal(d.anchor,undefined);assert.equal(d.schedule,undefined);
  const m=Model.createMembership({membershipId:'m1',habitId:'water',habitNameSnapshot:'Water',pillarSnapshot:'fuel',typeSnapshot:'target',anchor:true,effectiveFrom:'2026-01-01',rule:{targetValue:80}},1);
  assert.equal(m.anchor,true);assert.equal(m.rule.targetValue,80);
  const s=Model.createSprint({startDate:'2026-01-01',endDate:'2026-01-30',timezoneAtStart:'America/Chicago'},1);
  assert.equal(s.plannedDurationDays,30);assert.throws(()=>Model.createSprint({startDate:'2026-02-01',endDate:'2026-01-01',timezoneAtStart:'UTC'}));
  const copied=Model.copySystemTemplate({templateId:'water-v1',name:'Water',pillar:'fuel',type:'target',definitionVersion:3},'my-water',1);assert.equal(copied.presentation.templateVersion,3);assert.equal(copied.habitId,'my-water');
  assert.equal(Model.createUserState({status:'paused',policy:'anchors_only'},1).policy,'anchors_only');
  assert.throws(()=>Model.graduateHabit(d,{approvedByUser:false},2));assert.equal(Model.graduateHabit(d,{approvedByUser:true,graduationReason:'established'},2).graduation.status,'graduated');
});

test('all habit types evaluate with configured rules',()=>{
  assert.deepEqual(Rules.evaluate({type:'do',value:true,rule:{}}),{credit:1,status:'done'});
  assert.deepEqual(Rules.evaluate({type:'routine',value:false,rule:{}}),{credit:0,status:'missed'});
  assert.equal(Rules.evaluate({type:'frequency',value:3,rule:{targetCount:4},partialCredit:{enabled:true}}).credit,.75);
  assert.equal(Rules.evaluate({type:'target',value:80,rule:{targetValue:80,comparison:'>='}}).credit,1);
  assert.equal(Rules.evaluate({type:'target',value:60,rule:{targetValue:80,comparison:'>='},partialCredit:{partialThreshold:.75}}).credit,.5);
  assert.equal(Rules.evaluate({type:'time',value:'21:10',rule:{targetTime:'21:00',comparison:'<=',toleranceMinutes:10}}).credit,1);
  assert.equal(Rules.evaluate({type:'time',value:'21:11',rule:{targetTime:'21:00',comparison:'<=',toleranceMinutes:10}}).credit,0);
  assert.equal(Rules.evaluate({type:'limit',value:2,rule:{maxValue:2}}).credit,1);
  assert.equal(Rules.evaluate({type:'limit',value:3,rule:{maxValue:2}}).credit,0);
  assert.equal(Rules.evaluate({type:'avoid',value:false,rule:{prohibitedValue:true}}).credit,1);
  assert.equal(Rules.evaluate({type:'avoid',value:true,rule:{prohibitedValue:true}}).credit,0);
});

test('completion credit handles skips, excuses, reschedules and overrides',()=>{
  assert.deepEqual(Ops.completionCredit(op('1','2026-01-01','done')),{eligible:true,credit:1});
  assert.deepEqual(Ops.completionCredit(op('2','2026-01-01','partial')),{eligible:true,credit:.5});
  assert.deepEqual(Ops.completionCredit(op('3','2026-01-01','intentional_skip')),{eligible:true,credit:0});
  assert.deepEqual(Ops.completionCredit(op('4','2026-01-01','excused')),{eligible:false,credit:0});
  assert.deepEqual(Ops.completionCredit(op('5','2026-01-01','rescheduled')),{eligible:false,credit:0});
  assert.equal(Ops.completionCredit(op('6','2026-01-01','partial',{ruleSnapshot:{partialCredit:.25}})).credit,.25);
});

test('reschedule excludes source and links replacement',()=>{
  const pair=Ops.reschedule(op('old','2026-01-01','pending'),{opportunityId:'new',habitId:'h',localDate:'2026-01-02',effectiveTimezone:'UTC'},10);
  assert.equal(pair.original.status,'rescheduled');assert.equal(pair.original.rescheduledTo,'new');assert.equal(pair.replacement.rescheduledFrom,'old');
});

test('weekly and anchor consistency use eligible opportunities only',()=>{
  const items=[op('1','2026-01-05','done',{anchor:true}),op('2','2026-01-06','partial',{anchor:true}),op('3','2026-01-07','intentional_skip'),op('4','2026-01-08','excused'),op('5','2026-01-09','rescheduled')];
  assert.deepEqual(Consistency.weeklyConsistency(items,'2026-01-05'),{earned:1.5,possible:3,percentage:50});
  assert.deepEqual(Consistency.weeklyConsistency(items,'2026-01-05',{anchorsOnly:true}),{earned:1.5,possible:2,percentage:75});
  assert.deepEqual(Consistency.flexibleFrequency(items,4),{earned:1.5,possible:4,percentage:37.5,targetCount:4});
});

test('planned rest creates no opportunity and horizon stays short',()=>{
  assert.equal(Ops.createOpportunity({plannedRest:true}),null);assert.equal(Ops.generationWindow('2026-01-29').length,8);assert.equal(Ops.generationWindow('2026-01-29')[3],'2026-02-01');
});

test('routine override wins over membership and definition, with timezone snapshot',()=>{
  const routine=Routines.createRoutine({routineId:'travel',name:'Travel',status:'active',startDate:'2026-01-01',endDate:'2026-01-05',timezoneMode:'fixed',timezone:'Europe/Paris',habitOverrides:{h:{schedule:{targetTime:'09:00'},rule:{targetValue:50}}}},1);
  const ctx=Routines.effectiveContext({routines:[routine],localDate:'2026-01-02',habitId:'h',homeTimezone:'America/Chicago',currentTimezone:'Europe/London',membership:{schedule:{targetTime:'08:00'},rule:{targetValue:80}},definition:{defaultSchedule:{targetTime:'07:00'},defaultRule:{targetValue:100}}});
  assert.equal(ctx.schedule.targetTime,'09:00');assert.equal(ctx.rule.targetValue,50);assert.equal(ctx.effectiveTimezone,'Europe/Paris');
  const created=Ops.createOpportunity({opportunityId:'o',habitId:'h',localDate:'2026-01-02',effectiveTimezone:ctx.effectiveTimezone,ruleSnapshot:ctx.rule,scheduleSnapshot:ctx.schedule},1);
  ctx.rule.targetValue=99;assert.equal(created.ruleSnapshot.targetValue,50);assert.equal(created.effectiveTimezone,'Europe/Paris');
});

test('closed day score is stable and revisions preserve prior result',()=>{
  const input={localDate:'2026-01-01',effectiveTimezone:'UTC',opportunities:[op('1','2026-01-01','done'),op('2','2026-01-01','missed')],closedAt:5};
  const closed=Days.close(null,input);assert.equal(closed.score,5);assert.equal(closed.state,'closed');
  input.opportunities[1].status='done';assert.equal(Days.close(closed,input).score,5);
  const rev=Days.revision(closed,'correction','user',10);assert.equal(rev.priorScore,5);assert.equal(rev.scoringVersion,closed.scoringVersion);
});

test('habit health covers new, stable, slipping, at risk, established and recovery',()=>{
  assert.equal(Health.classify({activeDays:20,opportunities:series(6,6)}).currentState,'New');
  assert.equal(Health.classify({activeDays:30,opportunities:series(20,18)}).currentState,'Stable');
  const decline=series(28,28).concat(series(8,4,29));assert.equal(Health.classify({activeDays:40,opportunities:decline}).currentState,'Slipping');
  assert.equal(Health.classify({activeDays:30,opportunities:series(12,3)}).currentState,'At Risk');
  assert.equal(Health.classify({activeDays:60,opportunities:series(56,52)}).currentState,'Established');
  const recovering=series(28,8).concat(series(8,7,29));assert.equal(Health.classify({activeDays:40,opportunities:recovering,previousState:'At Risk'}).recoveryTrend,true);
});

test('legacy adapter is deterministic, read-only, and treats rest as no opportunity',()=>{
  const input={uid:'u',sprintId:'s',effectiveTimezone:'America/Chicago',settings:{sprintStart:'2026-01-01',workoutDaysPerWeek:4,stepGoal:10000,waterGoal:90,activeGoals:{alcohol:true,sugar:false,mobility:false,workout:true,steps:true,meals:false,water:true}},checkins:{'2026-01-02':{closed:true,alcohol:'no',workout:'rest',stepsFinal:'8000',waterOz:'90'}}};
  const a=Legacy.adapt(input),b=Legacy.adapt(input);assert.deepEqual(a,b);assert.equal(a.readOnly,true);assert.equal(a.opportunities.some((o)=>o.habitId==='legacy-workout'),false);assert.equal(a.opportunities[0].effectiveTimezone,'America/Chicago');
  assert.equal(a.opportunities.find((o)=>o.habitId==='legacy-steps').status,'partial');assert.equal(a.daySummaries[0].state,'closed');
  assert.equal(input.checkins['2026-01-02'].workout,'rest');
});

test('v2 feature flag defaults off and requires explicit true',()=>{assert.equal(Flags.isEnabled(),false);assert.equal(Flags.isEnabled({habitEngineV2:1}),false);assert.equal(Flags.isEnabled({habitEngineV2:true}),true);});
