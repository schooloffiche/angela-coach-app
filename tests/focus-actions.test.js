const test=require('node:test');
const assert=require('node:assert/strict');
const Actions=require('../docs/js/v2/focus-actions');
const Focus=require('../docs/js/v2/focus-view-model');
const Days=require('../docs/js/v2/day-summary');
const Live=require('../docs/js/v2/focus-live-store');

function fakeDb(seed){
  let data=new Map(Object.entries(seed||{}));
  class Ref{constructor(path){this.path=path;this.id=path.split('/').at(-1);}collection(name){return new Collection(`${this.path}/${name}`);}}
  class Collection{constructor(path){this.path=path;}doc(id){return new Ref(`${this.path}/${id}`);}where(field,op,value){return new Query(this.path,field,value);}}
  class Query{constructor(path,field,value){this.path=path;this.field=field;this.value=value;}async get(){const prefix=`${this.path}/`,rows=[];for(const [path,value] of data)if(path.startsWith(prefix)&&!path.slice(prefix.length).includes('/')&&value[this.field]===this.value)rows.push({id:path.split('/').at(-1),ref:new Ref(path),exists:true,data:()=>structuredClone(value)});return {docs:rows};}}
  const snap=(ref,map)=>({id:ref.id,ref,exists:map.has(ref.path),data:()=>structuredClone(map.get(ref.path))});
  const db={collection:name=>new Collection(name),async runTransaction(work){const next=new Map([...data].map(([k,v])=>[k,structuredClone(v)])),tx={get:ref=>Promise.resolve(snap(ref,next)),update(ref,patch){if(!next.has(ref.path))throw Error('missing');next.set(ref.path,Object.assign({},next.get(ref.path),structuredClone(patch)));},set(ref,value){next.set(ref.path,structuredClone(value));}};const out=await work(tx);if(out&&out.ok)data=next;return out;},read:path=>structuredClone(data.get(path)),paths:()=>[...data.keys()]};return db;
}

const base={schemaVersion:2,opportunityId:'o1',habitId:'h1',membershipId:'m1',sprintId:'s1',localDate:'2026-08-16',effectiveTimezone:'America/Chicago',status:'pending',source:'materializer',ruleSnapshot:{},scheduleSnapshot:{}};
test('done succeeds, is idempotent, and rejects conflicting terminal evidence',()=>{
  const done=Actions.planTransition(base,'done',{},100,'do');assert.equal(done.ok,true);assert.equal(done.update.status,'done');assert.equal(done.update.completedAt,100);
  assert.equal(Actions.planTransition({...base,status:'done'},'done',{},101,'do').idempotent,true);
  assert.equal(Actions.planTransition({...base,status:'done'},'skip',{},101,'do').code,'terminal_state_conflict');
});
test('partial requires explicit snapshotted support and remains distinct',()=>{
  assert.equal(Actions.planTransition(base,'partial',{},100,'avoid').code,'partial_not_supported');
  const partial=Actions.planTransition({...base,ruleSnapshot:{targetValue:80,comparison:'>=',partialThreshold:.5,partialCredit:.4}},'partial',{value:40},100,'target');assert.equal(partial.update.status,'partial');assert.equal(partial.update.value,40);
});
test('skip, excuse, and missed resolution preserve separate outcomes',()=>{
  assert.equal(Actions.planTransition(base,'skip',{},100,'do').update.status,'intentional_skip');
  assert.equal(Actions.planTransition(base,'miss',{},100,'do').update.status,'missed');
  assert.equal(Actions.planTransition(base,'excuse',{},100,'do').code,'excuse_reason_required');
  const excused=Actions.planTransition(base,'excuse',{reasonCategory:'travel'},100,'do');assert.equal(excused.update.resolution.reasonCategory,'travel');
});
test('preview and inferred evidence cannot be acted upon',()=>{
  assert.equal(Actions.planTransition({...base,plannedNotPersisted:true},'done',{},100,'do').code,'persisted_evidence_required');
  assert.equal(Actions.planTransition({...base,inferred:true},'done',{},100,'do').code,'persisted_evidence_required');
});
test('target completion requires a finite value',()=>{
  assert.equal(Actions.planTransition(base,'done',{},100,'target').code,'value_required');
  assert.equal(Actions.planTransition({...base,ruleSnapshot:{targetValue:80,comparison:'>='}},'done',{value:80,unit:'oz'},100,'target').update.value,80);
  assert.equal(Actions.planTransition({...base,ruleSnapshot:{targetValue:80,comparison:'>='}},'done',{value:40},100,'target').code,'target_not_met');
});
test('exact Phase 2B gate admits test only',()=>{
  assert.equal(Actions.exactTestFlag({habitEngineV2:true,migrationState:'test'}),true);
  assert.equal(Actions.exactTestFlag({habitEngineV2:true,migrationState:'legacy'}),false);
  assert.equal(Actions.exactTestFlag({habitEngineV2:false,migrationState:'test'}),false);
});
test('close score freezes partial, skip, excuse, anchors, and zero evidence',()=>{
  const ops=[{...base,status:'done',anchor:true},{...base,opportunityId:'o2',status:'partial',ruleSnapshot:{partialCredit:.5}},{...base,opportunityId:'o3',status:'intentional_skip'},{...base,opportunityId:'o4',status:'excused'}];
  const summary=Days.close(null,{localDate:base.localDate,effectiveTimezone:base.effectiveTimezone,sprintId:'s1',opportunities:ops,closedAt:123});assert.equal(summary.score,5);assert.equal(summary.consistencyPossible,3);assert.equal(summary.anchorEarned,1);assert.equal(summary.anchorPossible,1);assert.equal(summary.scoreBreakdown[1].credit,.5);
  const frozen=Days.close(summary,{localDate:base.localDate,opportunities:[]});assert.deepEqual(frozen,summary);
  assert.equal(Days.close(null,{localDate:base.localDate,opportunities:[]}).score,null);
});
test('expired pending evidence remains visible and blocks closeout',()=>{
  const model=Focus.buildFocus({source:'v2',clock:{localDate:base.localDate,localTime:'23:00'},effectiveTimezone:base.effectiveTimezone,memberships:[{membershipId:'m1',habitNameSnapshot:'Bedtime',typeSnapshot:'time'}],opportunities:[{...base,targetTime:'21:00',scheduledEnd:'22:00'}]});
  assert.equal(model.unresolvedExpired.length,1);assert.equal(model.canCloseDay,false);assert.equal(model.nextUp,null);
});
test('partial is completed but does not remain actionable',()=>{
  const model=Focus.buildFocus({source:'v2',clock:{localDate:base.localDate,localTime:'12:00'},effectiveTimezone:base.effectiveTimezone,memberships:[{membershipId:'m1',habitNameSnapshot:'Water',typeSnapshot:'target'}],opportunities:[{...base,status:'partial',ruleSnapshot:{partialCredit:.5}}]});
  assert.equal(model.completed[0].status,'partial');assert.equal(model.remaining.length,0);assert.equal(model.nextUp,null);
});
test('listener registry and double-submit guard clean up deterministically',()=>{
  const registry=Live.createRegistry();let stopped=0;registry.set('opps',()=>stopped++);registry.set('opps',()=>stopped++);assert.equal(stopped,1);registry.clear();assert.equal(stopped,2);assert.equal(registry.size(),0);
  const guard=Live.createSubmissionGuard();assert.equal(guard.begin('o1'),true);assert.equal(guard.begin('o1'),false);guard.end('o1');assert.equal(guard.begin('o1'),true);
});
test('transaction command writes done once and rejects later mutation',async()=>{
  const db=fakeDb({'users/u/meta/v2':{schemaVersion:2,habitEngineV2:true,migrationState:'test'},'users/u/opportunities/o1':base,'users/u/sprints/s1/habits/m1':{typeSnapshot:'do'}}),commands=Actions.create({db,now:()=>100,timestamp:x=>x});
  assert.equal((await commands.markDone('u','o1',{})).ok,true);assert.equal(db.read('users/u/opportunities/o1').status,'done');assert.equal((await commands.markDone('u','o1',{})).idempotent,true);assert.equal((await commands.intentionalSkip('u','o1',{})).code,'terminal_state_conflict');
});
test('reschedule transaction links deterministic pair and rejects invalid date',async()=>{
  const seed={'users/u/meta/v2':{habitEngineV2:true,migrationState:'test'},'users/u/opportunities/o1':base,'users/u/sprints/s1':{startDate:'2026-08-01',endDate:'2026-08-31'},'users/u/sprints/s1/habits/m1':{effectiveFrom:'2026-08-01',effectiveTo:'2026-08-31'}},db=fakeDb(seed),commands=Actions.create({db,now:()=>100,timestamp:x=>x});
  assert.equal((await commands.rescheduleOpportunity('u','o1',{localDate:'2026-09-01'})).code,'reschedule_date_out_of_range');const result=await commands.rescheduleOpportunity('u','o1',{localDate:'2026-08-17',targetTime:'18:00',effectiveTimezone:'America/Chicago'});assert.equal(result.ok,true);assert.equal(db.read('users/u/opportunities/o1').rescheduledTo,result.replacementId);assert.equal(db.read(`users/u/opportunities/${result.replacementId}`).rescheduledFrom,'o1');assert.equal((await commands.rescheduleOpportunity('u','o1',{localDate:'2026-08-17'})).idempotent,true);
});
test('close transaction rejects unresolved, then freezes behavioral day',async()=>{
  const seed={'users/u/meta/v2':{habitEngineV2:true,migrationState:'test'},'users/u/opportunities/o1':base,'users/u/sprints/s1/habits/m1':{anchor:true}},db=fakeDb(seed),commands=Actions.create({db,now:()=>200,timestamp:x=>x});assert.equal((await commands.closeDay('u',{localDate:base.localDate,effectiveTimezone:base.effectiveTimezone,sprintId:'s1'})).code,'unresolved_opportunities');await commands.markDone('u','o1',{});const closed=await commands.closeDay('u',{localDate:base.localDate,effectiveTimezone:base.effectiveTimezone,sprintId:'s1'});assert.equal(closed.ok,true);assert.equal(closed.summary.score,10);assert.equal(closed.summary.anchorEarned,1);assert.equal((await commands.closeDay('u',{localDate:base.localDate})).idempotent,true);
});
