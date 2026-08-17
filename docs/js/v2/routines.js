(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachV2Routines=api;})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  function activeRoutine(routines,localDate){
    return (routines||[]).find((r)=>r.type==='temporary'&&r.status==='active'&&r.startDate<=localDate&&r.endDate>=localDate)||null;
  }
  function rangesOverlap(a,b){return a.startDate<=b.endDate&&b.startDate<=a.endDate;}
  function validateNoActiveOverlap(candidate,existing){
    if(!candidate||candidate.type!=='temporary'||candidate.status!=='active')return {ok:true};
    const conflict=(existing||[]).find((r)=>r.routineId!==candidate.routineId&&r.type==='temporary'&&r.status==='active'&&rangesOverlap(candidate,r));
    return conflict?{ok:false,error:{code:'active_temporary_routine_overlap',routineId:candidate.routineId,conflictingRoutineId:conflict.routineId,startDate:candidate.startDate,endDate:candidate.endDate}}:{ok:true};
  }
  function assertNoActiveOverlap(candidate,existing){const result=validateNoActiveOverlap(candidate,existing);if(!result.ok){const error=new Error('Active temporary routine overlaps an existing active temporary routine');error.code=result.error.code;error.details=result.error;throw error;}return candidate;}
  function effectiveContext(input){
    input=input||{}; const routine=activeRoutine(input.routines,input.localDate);
    const override=routine&&routine.habitOverrides&&routine.habitOverrides[input.habitId];
    const definition=input.definition||{},membership=input.membership||{};
    const schedule=(override&&override.schedule)||membership.schedule||definition.defaultSchedule||null;
    const rule=(override&&override.rule)||membership.rule||definition.defaultRule||{};
    let timezone=input.currentTimezone||input.homeTimezone;
    if(routine){ if(routine.timezoneMode==='home')timezone=input.homeTimezone;else if(routine.timezoneMode==='fixed')timezone=routine.timezone; }
    return {rule,schedule,effectiveTimezone:timezone,sourceRoutineId:override?routine.routineId:null};
  }
  function createRoutine(input,timestamp){ input=input||{};const now=timestamp===undefined?Date.now():timestamp;return {schemaVersion:2,routineId:input.routineId,name:input.name,type:input.type||'temporary',status:input.status||'active',startDate:input.startDate,endDate:input.endDate,timezoneMode:input.timezoneMode||'current_location',timezone:input.timezone||null,wakeTime:input.wakeTime||null,bedTime:input.bedTime||null,quietHours:input.quietHours||null,habitOverrides:input.habitOverrides||{},createdAt:input.createdAt===undefined?now:input.createdAt,expiresAt:input.expiresAt||null}; }
  return {activeRoutine,rangesOverlap,validateNoActiveOverlap,assertNoActiveOverlap,effectiveContext,createRoutine};
});
