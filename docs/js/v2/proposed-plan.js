(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachProposedPlan=api;})(typeof self!=='undefined'?self:this,function(){
'use strict';
const VERSION='v2-setup-proposal-1';
const LABELS={strength:'Strength Training',cardio:'Cardio',water:'Water',screens_off:'Screens Off',sleep:'Sleep',journaling:'Journaling',mobility:'Mobility',meal_logging:'Meal Logging'};
const PILLARS={strength:'move',cardio:'move',water:'fuel',screens_off:'rest',sleep:'rest',journaling:'mind',mobility:'move',meal_logging:'fuel'};
const TIMES={morning:'07:00',midday:'12:00',afternoon:'17:00',evening:'19:00',flexible:null};
const clone=v=>JSON.parse(JSON.stringify(v));
function dateAdd(value,days){const d=new Date(`${value}T00:00:00Z`);if(Number.isNaN(d.getTime()))return null;d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function validDate(v){return /^\d{4}-\d{2}-\d{2}$/.test(v||'')&&dateAdd(v,0)===v;}
function validTime(v){return /^([01]\d|2[0-3]):[0-5]\d$/.test(v||'');}
function validTimezone(v){if(typeof v!=='string'||!v.trim())return false;try{Intl.DateTimeFormat('en-US',{timeZone:v}).format();return true;}catch(_){return false;}}
function issue(list,code,field,message,habitId){list.push({code,field,message,habitId:habitId||null});}
function frequency(id,count,preferred){return {type:'frequency',rule:{targetCount:Number(count),period:'week',partialPolicy:{enabled:false}},schedule:{mode:'flexible',targetTime:Object.prototype.hasOwnProperty.call(TIMES,preferred)?TIMES[preferred]:null}};}
function habitContract(id,draft,resolutions,issues){const answers=draft.answers||{},r=resolutions.habits?.[id]||{},routine=answers.routine||{},result={};
 if(id==='strength'||id==='cardio'){const a=answers[id],count=Number(a?.timesPerWeek);if(!a||draft.skipped?.includes(id)||!Number.isInteger(count)||count<1||count>7){issue(issues,'unresolved_activity_frequency',`answers.${id}.timesPerWeek`,`${LABELS[id]} frequency must be from 1 to 7.`,id);return null;}if(a.preferredTime&&!Object.prototype.hasOwnProperty.call(TIMES,a.preferredTime)){issue(issues,'invalid_schedule',`answers.${id}.preferredTime`,`${LABELS[id]} has an invalid preferred time.`,id);return null;}Object.assign(result,frequency(id,count,a.preferredTime));}
 else if(id==='water'){const value=Number(r.targetValue);if(!Number.isFinite(value)||value<=0){issue(issues,'unresolved_target',`habits.${id}.targetValue`,'Water needs a positive daily target.',id);return null;}Object.assign(result,{type:'target',rule:{targetValue:value,unit:r.unit||'oz',comparison:'>=',period:'day',partialPolicy:{enabled:false}},schedule:{mode:'daily',targetTime:null}});}
 else if(id==='screens_off'){if(!validTime(r.targetTime)){issue(issues,'unresolved_time',`habits.${id}.targetTime`,'Screens Off needs a valid target time.',id);return null;}Object.assign(result,{type:'time',rule:{targetTime:r.targetTime,comparison:'<=',period:'day',partialPolicy:{enabled:false}},schedule:{mode:'daily',targetTime:r.targetTime}});}
 else if(id==='sleep'){const target=r.targetTime||routine.bedTime;if(!validTime(target)){issue(issues,'unresolved_time',`habits.${id}.targetTime`,'Sleep needs a valid bedtime.',id);return null;}Object.assign(result,{type:'time',rule:{targetTime:target,comparison:'<=',period:'day',partialPolicy:{enabled:false}},schedule:{mode:'daily',targetTime:target}});}
 else if(id==='journaling'||id==='mobility'){const count=Number(r.timesPerWeek);if(!Number.isInteger(count)||count<1||count>7){issue(issues,'unresolved_frequency',`habits.${id}.timesPerWeek`,`${LABELS[id]} needs a weekly frequency from 1 to 7.`,id);return null;}Object.assign(result,frequency(id,count,'flexible'));}
 else if(id==='meal_logging')Object.assign(result,{type:'do',rule:{period:'day',partialPolicy:{enabled:false}},schedule:{mode:'daily',targetTime:null}});
 return result;
}
function build(input){input=input||{};const draft=clone(input.draft||{}),resolutions=clone(input.resolutions||{}),issues=[],warnings=[],selected=Array.isArray(draft.answers?.habits)?[...new Set(draft.answers.habits)]:[],core=Array.isArray(draft.answers?.core_habits)?[...new Set(draft.answers.core_habits)]:[],s=resolutions.sprint||{},duration=Number(s.plannedDurationDays),start=s.startDate,timezone=s.timezoneAtStart;
 if(!selected.length)issue(issues,'unresolved_habits','answers.habits','At least one habit must be selected.');
 if(!validDate(start))issue(issues,'unresolved_start_date','sprint.startDate','Choose a valid Sprint start date.');
 if(!Number.isInteger(duration)||duration<1||duration>365)issue(issues,'unresolved_duration','sprint.plannedDurationDays','Choose a Sprint duration from 1 to 365 days.');
 if(!validTimezone(timezone))issue(issues,'unresolved_timezone','sprint.timezoneAtStart','Choose a valid IANA timezone.');
 if(core.length<1||core.length>2)issue(issues,'invalid_core_habit_count','answers.core_habits','Choose one or two Core Habits.');
 for(const id of core)if(!selected.includes(id))issue(issues,'invalid_core_habit','answers.core_habits',`${LABELS[id]||id} is not selected for this Sprint.`,id);
 const definitions=[],memberships=[];
 for(const id of selected){if(!LABELS[id]){issue(issues,'unknown_habit','answers.habits',`Unknown habit: ${id}.`,id);continue;}const contract=habitContract(id,draft,resolutions,issues);if(!contract)continue;const habitId=`setup_${id}`,membershipId=`setup_${id}`;definitions.push({schemaVersion:2,habitId,name:LABELS[id],pillar:PILLARS[id],type:contract.type,source:'user',definitionVersion:1,graduation:{status:'active',approvedByUser:false,graduationVersion:1}});memberships.push({schemaVersion:2,membershipId,habitId,habitDefinitionVersion:1,habitNameSnapshot:LABELS[id],pillarSnapshot:PILLARS[id],typeSnapshot:contract.type,active:true,anchor:core.includes(id),priority:core.includes(id)?1:2,effectiveFrom:validDate(start)?start:null,effectiveTo:null,graduation:{status:'active'},rule:contract.rule,schedule:contract.schedule});}
 const end=validDate(start)&&Number.isInteger(duration)&&duration>0?dateAdd(start,duration-1):null,sprintId=validDate(start)?`setup-${start.replaceAll('-','')}`:'setup-unresolved';
 const sprint={schemaVersion:2,sprintId,name:String(s.name||'My Habit Sprint').trim()||'My Habit Sprint',status:'active',startDate:validDate(start)?start:null,endDate:end,plannedDurationDays:Number.isInteger(duration)?duration:null,timezoneAtStart:validTimezone(timezone)?timezone:null};
 if(memberships.length!==selected.length)warnings.push('Only fully specified habits appear in the document preview.');
 return {schemaVersion:2,proposalVersion:VERSION,sourceDraftId:draft.draftId||'v2',ready:issues.length===0,issues,warnings,sprint,habitDefinitions:definitions,memberships,routines:[],writePlan:{sprintDocuments:1,habitDefinitionDocuments:definitions.length,membershipDocuments:memberships.length,routineDocuments:0,opportunityDocuments:0,totalDocuments:1+definitions.length+memberships.length}};
}
function stable(input){return JSON.stringify(build(input));}
return {VERSION,LABELS,PILLARS,TIMES,dateAdd,validDate,validTime,validTimezone,build,stable};
});
