(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachV2FocusLiveStore=api;})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  function createRegistry(){const entries=new Map();return {set(key,unsubscribe){if(entries.has(key))entries.get(key)();entries.set(key,typeof unsubscribe==='function'?unsubscribe:()=>{});},remove(key){if(entries.has(key)){entries.get(key)();entries.delete(key);}},clear(){for(const unsubscribe of entries.values())unsubscribe();entries.clear();},size(){return entries.size;},keys(){return [...entries.keys()];}};}
  function createSubmissionGuard(){const active=new Set();return {begin(id){if(active.has(id))return false;active.add(id);return true;},end(id){active.delete(id);},has(id){return active.has(id);},clear(){active.clear();}};}
  return {createRegistry,createSubmissionGuard};
});
