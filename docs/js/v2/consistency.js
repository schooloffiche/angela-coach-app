(function(root,factory){const api=factory(typeof require==='function'?require('../../../shared/v2/engine'):root.CoachV2Shared);if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachV2Consistency=api;})(typeof self!=='undefined'?self:this,function(Shared){
'use strict';
function summarize(items,options){return Shared.summarize(items,options);}
function weeklyConsistency(items,start,options){return Shared.weeklyConsistency(items,start,options);}
function flexibleFrequency(items,targetCount,options){const s=summarize(items,options),target=Math.max(0,Number(targetCount)||0);return {earned:Math.min(s.earned,target),possible:target,percentage:target?Math.round(Math.min(s.earned,target)/target*10000)/100:null,targetCount:target};}
return {summarize,weeklyConsistency,flexibleFrequency};
});
