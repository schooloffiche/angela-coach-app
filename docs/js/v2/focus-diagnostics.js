(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachV2Diagnostics=api;})(typeof self!=='undefined'?self:this,function(){
'use strict';
const ALLOWED=new Set(['materialization_failure','materialization_conflict','close_day_failure','close_conflict','reschedule_conflict','correction_failure','listener_recovery','offline_blocked_action']);
function emit(type,fields){if(!ALLOWED.has(type))return false;const safe=fields||{},event={eventType:type,timestamp:new Date().toISOString(),clientVersion:'phase-2d',schemaVersion:2,errorCode:safe.errorCode||null,operationType:safe.operationType||null,localDate:safe.localDate||null};if(typeof console!=='undefined')console.info('[v2-diagnostic]',event);if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('coach:v2-diagnostic',{detail:event}));return true;}
return {emit,ALLOWED};
});
