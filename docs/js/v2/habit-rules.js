(function(root, factory){
  const api = factory(); if(typeof module === 'object' && module.exports) module.exports = api; else root.CoachV2HabitRules = api;
})(typeof self !== 'undefined' ? self : this, function(){
  'use strict';
  const COMPARISONS = { '>=':(v,t)=>v>=t, '<=':(v,t)=>v<=t, '>':(v,t)=>v>t, '<':(v,t)=>v<t, '==':(v,t)=>v===t };
  function minutes(hhmm){ const m=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm||''); if(!m) return null; return Number(m[1])*60+Number(m[2]); }
  function clamp(n){ return Math.max(0,Math.min(1,n)); }
  function partialPolicy(rule){
    rule=rule||{};const p=rule.partialPolicy;
    if(p&&p.enabled===true&&['fixed_credit','threshold'].includes(p.mode))return {enabled:true,mode:p.mode,credit:clamp(Number.isFinite(Number(p.credit))?Number(p.credit):0.5),threshold:p.mode==='threshold'&&Number.isFinite(Number(p.threshold))?Number(p.threshold):null,compatibility:false};
    if(p&&p.enabled===false)return {enabled:false,mode:null,credit:0,threshold:null,compatibility:false};
    if(rule.supportsPartial===true||rule.partialEnabled===true||(rule.partial&&rule.partial.enabled===true)||Number.isFinite(rule.partialCredit)||Number.isFinite(rule.partialThreshold))return {enabled:true,mode:Number.isFinite(rule.partialThreshold)?'threshold':'fixed_credit',credit:clamp(Number.isFinite(rule.partialCredit)?rule.partialCredit:0.5),threshold:Number.isFinite(rule.partialThreshold)?rule.partialThreshold:null,compatibility:true};
    return {enabled:false,mode:null,credit:0,threshold:null,compatibility:false};
  }
  function thresholdCredit(value, target, config){
    if(!Number.isFinite(Number(value)) || !Number.isFinite(Number(target)) || Number(target) <= 0) return 0;
    const ratio=Number(value)/Number(target); const partial=(config && config.partialThreshold) || 0.75;
    const partialCredit=(config && Number.isFinite(config.partialCredit)) ? config.partialCredit : 0.5;
    return ratio>=1 ? 1 : ratio>=partial ? clamp(partialCredit) : 0;
  }
  function evaluate(input){
    input=input||{}; const type=input.type; const rule=input.rule||{}; const value=input.value; const partial=input.partialCredit || {};
    if(type==='avoid') return { credit:value === rule.prohibitedValue ? 0 : 1, status:value === rule.prohibitedValue?'missed':'done' };
    if(type==='time'){
      const actual=minutes(value), target=minutes(rule.targetTime); if(actual===null||target===null) return {credit:0,status:'missed'};
      const tolerance=Number(rule.toleranceMinutes)||0; const ok=rule.comparison==='>=' ? actual+tolerance>=target : actual<=target+tolerance;
      return {credit:ok?1:0,status:ok?'done':'missed'};
    }
    if(type==='target'){
      const compare=COMPARISONS[rule.comparison||'>=']; if(!compare) throw new TypeError('unsupported comparison');
      if(compare(Number(value),Number(rule.targetValue))) return {credit:1,status:'done'};
      const policy=partialPolicy(rule),legacyInput=partial&&(partial.enabled===true||Number.isFinite(partial.partialThreshold)||Number.isFinite(partial.partialCredit)),config=policy.enabled&&policy.mode==='threshold'?{partialThreshold:policy.threshold,partialCredit:policy.credit}:partial;
      const credit=(policy.enabled||legacyInput)&&(rule.comparison||'>=').startsWith('>') ? thresholdCredit(value,rule.targetValue,config) : 0;
      return {credit,status:credit>0?'partial':'missed'};
    }
    if(type==='limit'){
      const periodValue=Number(value); const ok=periodValue<=Number(rule.maxValue);
      return {credit:ok?1:0,status:ok?'done':'missed'};
    }
    if(type==='frequency'){
      const count=Number(value)||0, target=Number(rule.targetCount)||1;
      const credit=partial.enabled ? clamp(count/target) : (count>=target?1:0);
      return {credit,status:credit>=1?'done':credit>0?'partial':'missed'};
    }
    if(type==='do'||type==='routine'){
      const done=value===true||value==='done'||value==='yes'; return {credit:done?1:0,status:done?'done':'missed'};
    }
    throw new TypeError(`unsupported habit type: ${type}`);
  }
  return { minutes,thresholdCredit,partialPolicy,evaluate };
});
