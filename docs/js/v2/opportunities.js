(function(root, factory){ const api=factory(typeof require==='function'?require('./habit-rules'):root.CoachV2HabitRules); if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachV2Opportunities=api; })(typeof self!=='undefined'?self:this,function(HabitRules){
  'use strict';
  const EXCLUDED=new Set(['excused','rescheduled']);
  function completionCredit(opportunity, partialRules){
    if(!opportunity) return {eligible:false,credit:0};
    if(EXCLUDED.has(opportunity.status)) return {eligible:false,credit:0};
    if(opportunity.status==='done') return {eligible:true,credit:1};
    if(opportunity.status==='partial'){
      const policy=HabitRules.partialPolicy(opportunity.ruleSnapshot),override=policy.enabled?policy.credit:(opportunity.ruleSnapshot&&opportunity.ruleSnapshot.partialPolicy?0:undefined);
      const configured=partialRules && partialRules[opportunity.habitId];
      return {eligible:true,credit:Math.max(0,Math.min(1,override===undefined?(configured===undefined?0.5:configured):override))};
    }
    return {eligible:true,credit:0};
  }
  function snapshot(value){ return value === undefined ? undefined : JSON.parse(JSON.stringify(value)); }
  function createOpportunity(input, timestamp){
    input=input||{}; const now=timestamp===undefined?Date.now():timestamp;
    if(input.plannedRest) return null;
    return { schemaVersion:2, opportunityId:input.opportunityId, habitId:input.habitId, membershipId:input.membershipId,
      sprintId:input.sprintId, localDate:input.localDate, effectiveTimezone:input.effectiveTimezone,
      sourceRoutineId:input.sourceRoutineId||null, availableFrom:input.availableFrom||null,scheduledStart:input.scheduledStart||null,targetTime:input.targetTime||null,
      scheduledEnd:input.scheduledEnd||null,originalScheduledStart:input.originalScheduledStart||null,
      originalScheduledEnd:input.originalScheduledEnd||null,status:input.status||'pending',value:input.value===undefined?null:input.value,
      unit:input.unit||null,completedAt:input.completedAt||null,createdAt:input.createdAt===undefined?now:input.createdAt,
      updatedAt:input.updatedAt===undefined?now:input.updatedAt,rescheduledFrom:input.rescheduledFrom||null,
      rescheduledTo:input.rescheduledTo||null,source:input.source||'engine',note:input.note||'',
      ruleSnapshot:snapshot(input.ruleSnapshot||{}),scheduleSnapshot:snapshot(input.scheduleSnapshot||null) };
  }
  function reschedule(original, replacementInput, timestamp){
    if(!original || !original.opportunityId) throw new TypeError('original opportunity required');
    const replacement=createOpportunity(Object.assign({},replacementInput,{rescheduledFrom:original.opportunityId}),timestamp);
    return { original:Object.assign({},original,{status:'rescheduled',rescheduledTo:replacement.opportunityId,updatedAt:timestamp===undefined?Date.now():timestamp}), replacement };
  }
  function generationWindow(localDate, days){
    const count=days||8; const start=new Date(`${localDate}T00:00:00Z`); const result=[];
    for(let i=0;i<count;i++){ const d=new Date(start);d.setUTCDate(d.getUTCDate()+i);result.push(d.toISOString().slice(0,10)); }
    return result;
  }
  return {completionCredit,createOpportunity,reschedule,generationWindow};
});
