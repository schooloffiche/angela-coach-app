(function(root,factory){const api=factory(typeof require==='function'?require('./day-summary'):root.CoachV2DaySummary);if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachV2LegacyAdapter=api;})(typeof self!=='undefined'?self:this,function(DaySummary){
  'use strict';
  const SPECS={
    mobility:{name:'Mobility',pillar:'move',type:'frequency',unit:'session'},
    alcohol:{name:'No alcohol',pillar:'mind',type:'avoid',unit:'drink'},
    sugar:{name:'Avoid added sugar',pillar:'fuel',type:'avoid',unit:null},
    workout:{name:'Workout',pillar:'move',type:'frequency',unit:'session'},
    steps:{name:'Steps',pillar:'move',type:'target',unit:'steps'},
    breakfast:{name:'Log breakfast',pillar:'fuel',type:'do',unit:null},
    lunch:{name:'Log lunch',pillar:'fuel',type:'do',unit:null},
    dinner:{name:'Log dinner',pillar:'fuel',type:'do',unit:null},
    water:{name:'Water',pillar:'fuel',type:'target',unit:'oz'}
  };
  function specsFor(settings){const specs=Object.assign({},SPECS);(settings.mindfulPractices||[]).forEach((key)=>{specs[`mindful:${key}`]={name:key,pillar:'mind',type:'do',unit:null};});if(settings.mindfulCustomLabel)specs['mindful:custom']={name:settings.mindfulCustomLabel,pillar:'mind',type:'do',unit:null};return specs;}
  function enabledKeys(settings,specs){const a=Object.assign({alcohol:true,sugar:true,mobility:true,workout:true,steps:true,meals:true,water:true},settings.activeGoals||{});return Object.keys(specs).filter((k)=>k.startsWith('mindful:')?true:(k==='breakfast'||k==='lunch'||k==='dinner'?a.meals:a[k]));}
  function ruleFor(key,settings){if(key==='mobility')return {targetCount:Number(settings.activeGoals&&settings.activeGoals.mobilityPerWeek)||7,period:'week'};if(key==='workout')return {targetCount:Number(settings.workoutDaysPerWeek)||4,period:'week'};if(key==='steps')return {targetValue:Number(settings.stepGoal)||10000,unit:'steps',comparison:'>='};if(key==='water')return {targetValue:Number(settings.waterGoal)||90,unit:'oz',comparison:'>='};if(key==='alcohol')return {prohibitedValue:true};if(key==='sugar')return {prohibitedValue:true};return {};
  }
  function statusValue(key,c){
    if(key.startsWith('mindful:')){const practice=key.slice(8),done=(c.mindfulDone||[]).includes(practice);return {status:done?'done':'pending',value:done};}
    if(key==='mobility')return {status:c.mobility==='yes'?'done':c.mobility==='partial'?'partial':'missed',value:c.mobility};
    if(key==='alcohol')return {status:c.alcohol==='no'?'done':c.alcohol==='yes'?'missed':'pending',value:c.alcohol==='yes'};
    if(key==='sugar')return {status:c.sugar==='no'?'done':c.sugar==='yes'?'missed':'pending',value:c.sugar==='yes'};
    if(key==='workout'){if(c.workout==='rest')return null;return {status:c.workout==='full'?'done':c.workout==='partial'?'partial':'missed',value:c.workout};}
    if(key==='steps'){const value=Number(c.stepsFinal)||0,target=Number(c._stepGoal)||10000;return {status:value>=target?'done':value>=target*.75?'partial':value?'missed':'pending',value};}
    if(key==='water'){const value=Number(c.waterOz)||0,target=Number(c._waterGoal)||90;return {status:value>=target?'done':value?'missed':'pending',value};}
    return {status:c[key]==='yes'?'done':c[key]?'missed':'pending',value:c[key]==='yes'};
  }
  function adapt(input){
    input=input||{};const settings=input.settings||{};const checkins=input.checkins||{};const uid=input.uid||'legacy';const sprintId=input.sprintId||'legacy-current';const timezone=input.effectiveTimezone||settings.notifTimezone||'UTC';
    const specs=specsFor(settings),keys=enabledKeys(settings,specs);const definitions=keys.map((key)=>Object.assign({schemaVersion:2,habitId:`legacy-${key}`,source:'system',definitionVersion:1},specs[key]));
    const memberships=keys.map((key)=>({schemaVersion:2,membershipId:`${sprintId}-${key}`,habitId:`legacy-${key}`,habitDefinitionVersion:1,habitNameSnapshot:specs[key].name,pillarSnapshot:specs[key].pillar,typeSnapshot:specs[key].type,active:true,anchor:false,rule:ruleFor(key,settings),schedule:null,effectiveFrom:settings.sprintStart||input.asOfDate,source:'legacy-adapter'}));
    const opportunities=[];
    Object.keys(checkins).sort().forEach((date)=>keys.forEach((key)=>{const source=Object.assign({_stepGoal:Number(settings.stepGoal)||10000,_waterGoal:Number(settings.waterGoal)||90},checkins[date]||{});const mapped=statusValue(key,source);if(!mapped)return;const snapshot=ruleFor(key,settings);if(key==='steps')snapshot.partialCredit=.5;opportunities.push({schemaVersion:2,opportunityId:`legacy:${uid}:${date}:${key}`,habitId:`legacy-${key}`,membershipId:`${sprintId}-${key}`,sprintId,localDate:date,effectiveTimezone:timezone,status:mapped.status,value:mapped.value,unit:specs[key].unit,anchor:false,source:'legacy-adapter',ruleSnapshot:snapshot});}));
    const daySummaries=Object.keys(checkins).sort().map((date)=>DaySummary.calculate({localDate:date,effectiveTimezone:timezone,sprintId,state:checkins[date].closed?'closed':'open',closedAt:checkins[date].closedAt||null,opportunities}));
    return {schemaVersion:2,source:'legacy-adapter',readOnly:true,definitions,memberships,opportunities,daySummaries};
  }
  return {SPECS,specsFor,adapt};
});
