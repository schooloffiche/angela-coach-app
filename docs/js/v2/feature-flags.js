(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachV2FeatureFlags=api;})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  const DEFAULTS=Object.freeze({schemaVersion:2,habitEngineV2:false,migrationState:'legacy',updatedAt:null});
  function normalize(data){return Object.assign({},DEFAULTS,data||{},{habitEngineV2:data&&data.habitEngineV2===true});}
  function isEnabled(data){return normalize(data).habitEngineV2===true;}
  return {DEFAULTS,normalize,isEnabled};
});
