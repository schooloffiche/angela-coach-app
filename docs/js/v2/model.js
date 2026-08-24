(function(root, factory){
  const api = factory();
  if(typeof module === 'object' && module.exports) module.exports = api;
  else root.CoachV2Model = api;
})(typeof self !== 'undefined' ? self : this, function(){
  'use strict';

  const SCHEMA_VERSION = 2;
  const SCORING_VERSION = 'v2-opportunity-credit-1';
  const CALCULATION_VERSION = 'v2-habit-health-1';
  const DEFAULT_SPRINT_DAYS = 30;
  const OPPORTUNITY_HORIZON_DAYS = 8;
  const PILLARS = Object.freeze(['move','fuel','rest','mind']);
  const HABIT_TYPES = Object.freeze(['do','frequency','target','time','limit','avoid','routine']);
  const SPRINT_STATUSES = Object.freeze(['draft','active','paused','completed','cancelled']);
  const OPPORTUNITY_STATUSES = Object.freeze(['pending','done','partial','missed','intentional_skip','rescheduled','excused']);
  const DAY_STATES = Object.freeze(['open','closed']);
  const USER_STATES = Object.freeze(['normal','paused','limited','traveling','recovering']);
  const HABIT_HEALTH_STATES = Object.freeze(['New','Building','Stable','Slipping','At Risk','Established']);
  const GRADUATION_STATUSES = Object.freeze(['active','graduated']);
  const PAUSE_POLICIES = Object.freeze(['full_pause','anchors_only','reduced_plan','excused_period']);
  const FEATURE_FLAG = 'habitEngineV2';

  function assertEnum(value, values, name){
    if(!values.includes(value)) throw new TypeError(`${name} must be one of: ${values.join(', ')}`);
    return value;
  }
  function requiredString(value, name){
    if(typeof value !== 'string' || !value.trim()) throw new TypeError(`${name} is required`);
    return value.trim();
  }
  function isoDate(value, name){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) throw new TypeError(`${name} must be YYYY-MM-DD`);
    return value;
  }
  function cleanUndefined(value){
    if(Array.isArray(value)) return value.map(cleanUndefined);
    if(value && typeof value === 'object'){
      return Object.keys(value).reduce((out, key) => {
        if(value[key] !== undefined) out[key] = cleanUndefined(value[key]);
        return out;
      }, {});
    }
    return value;
  }
  function createHabitDefinition(input, timestamp){
    input = input || {};
    const now = timestamp === undefined ? Date.now() : timestamp;
    return cleanUndefined({
      schemaVersion: SCHEMA_VERSION,
      habitId: requiredString(input.habitId, 'habitId'),
      name: requiredString(input.name, 'name'),
      pillar: assertEnum(input.pillar, PILLARS, 'pillar'),
      type: assertEnum(input.type, HABIT_TYPES, 'type'),
      unit: input.unit || null,
      description: input.description || '',
      source: assertEnum(input.source || 'user', ['system','user'], 'source'),
      definitionVersion: Number.isInteger(input.definitionVersion) ? input.definitionVersion : 1,
      presentation: input.presentation || {},
      graduation: input.graduation || { status:'active', graduatedAt:null, graduationReason:null, approvedByUser:false, graduationVersion:1 },
      createdAt: input.createdAt === undefined ? now : input.createdAt,
      updatedAt: input.updatedAt === undefined ? now : input.updatedAt,
      archivedAt: input.archivedAt || null
    });
  }
  function copySystemTemplate(template, habitId, timestamp){
    template=template||{};
    return createHabitDefinition(Object.assign({},template,{habitId,source:'system',definitionVersion:template.definitionVersion||1,
      presentation:Object.assign({},template.presentation||{},{templateId:template.templateId||null,templateVersion:template.definitionVersion||1})}),timestamp);
  }
  function createSprint(input, timestamp){
    input = input || {};
    const now = timestamp === undefined ? Date.now() : timestamp;
    const startDate = isoDate(input.startDate, 'startDate');
    const endDate = isoDate(input.endDate, 'endDate');
    if(endDate < startDate) throw new RangeError('endDate cannot be before startDate');
    return cleanUndefined({ schemaVersion:SCHEMA_VERSION, name:input.name || '30-Day Sprint',
      status:assertEnum(input.status || 'draft', SPRINT_STATUSES, 'status'), startDate, endDate,
      plannedDurationDays:input.plannedDurationDays || DEFAULT_SPRINT_DAYS,
      timezoneAtStart:requiredString(input.timezoneAtStart, 'timezoneAtStart'), goalSummary:input.goalSummary || '',
      notes:input.notes || '', createdAt:input.createdAt === undefined ? now : input.createdAt,
      startedAt:input.startedAt || null, completedAt:input.completedAt || null });
  }
  function createMembership(input, timestamp){
    input = input || {};
    const now = timestamp === undefined ? Date.now() : timestamp;
    return cleanUndefined({ schemaVersion:SCHEMA_VERSION, membershipId:requiredString(input.membershipId,'membershipId'),
      habitId:requiredString(input.habitId,'habitId'), habitDefinitionVersion:input.habitDefinitionVersion || 1,
      habitNameSnapshot:requiredString(input.habitNameSnapshot,'habitNameSnapshot'),
      pillarSnapshot:assertEnum(input.pillarSnapshot,PILLARS,'pillarSnapshot'),
      typeSnapshot:assertEnum(input.typeSnapshot,HABIT_TYPES,'typeSnapshot'), active:input.active !== false,
      anchor:input.anchor === true, priority:Number.isFinite(input.priority) ? input.priority : 0,
      order:Number.isFinite(input.order) ? input.order : 0, why:input.why || '', rule:input.rule || {},
      schedule:input.schedule || null, effectiveFrom:isoDate(input.effectiveFrom,'effectiveFrom'),
      effectiveTo:input.effectiveTo ? isoDate(input.effectiveTo,'effectiveTo') : null,
      createdAt:input.createdAt === undefined ? now : input.createdAt,
      updatedAt:input.updatedAt === undefined ? now : input.updatedAt });
  }
  function createSprintChange(input, timestamp){
    input=input||{};return cleanUndefined({schemaVersion:SCHEMA_VERSION,type:requiredString(input.type,'type'),
      effectiveDate:isoDate(input.effectiveDate,'effectiveDate'),before:input.before||null,after:input.after||null,
      reason:input.reason||'',createdAt:input.createdAt===undefined?(timestamp===undefined?Date.now():timestamp):input.createdAt,
      source:input.source||'user'});
  }
  function createUserState(input, timestamp){
    input=input||{};return cleanUndefined({schemaVersion:SCHEMA_VERSION,status:assertEnum(input.status||'normal',USER_STATES,'status'),
      reason:input.reason||'',startedAt:input.startedAt===undefined?(timestamp===undefined?Date.now():timestamp):input.startedAt,
      expectedEndAt:input.expectedEndAt||null,policy:input.policy?assertEnum(input.policy,PAUSE_POLICIES,'policy'):null});
  }
  function graduateHabit(definition, input, timestamp){
    input=input||{};if(input.approvedByUser!==true)throw new TypeError('habit graduation requires user approval');
    return Object.assign({},definition,{graduation:{status:'graduated',graduatedAt:timestamp===undefined?Date.now():timestamp,
      graduationReason:input.graduationReason||'',approvedByUser:true,graduationVersion:input.graduationVersion||1},updatedAt:timestamp===undefined?Date.now():timestamp});
  }
  function paths(uid){
    requiredString(uid,'uid');
    const user = `users/${uid}`;
    return Object.freeze({ user, habitDefinitions:`${user}/habitDefinitions`, sprints:`${user}/sprints`,
      opportunities:`${user}/opportunities`, days:`${user}/days`, habitStats:`${user}/habitStats`,
      routines:`${user}/routines`, state:`${user}/state/current`, v2Config:`${user}/meta/v2` });
  }
  return { SCHEMA_VERSION,SCORING_VERSION,CALCULATION_VERSION,DEFAULT_SPRINT_DAYS,OPPORTUNITY_HORIZON_DAYS,
    PILLARS,HABIT_TYPES,SPRINT_STATUSES,OPPORTUNITY_STATUSES,DAY_STATES,USER_STATES,HABIT_HEALTH_STATES,
    GRADUATION_STATUSES,PAUSE_POLICIES,FEATURE_FLAG,assertEnum,isoDate,cleanUndefined,createHabitDefinition,copySystemTemplate,
    createSprint,createMembership,createSprintChange,createUserState,graduateHabit,paths };
});
