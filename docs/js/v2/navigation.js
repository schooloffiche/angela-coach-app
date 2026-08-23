(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachV2Navigation=api;})(typeof self!=='undefined'?self:this,function(){
'use strict';
const V2_ORDER=Object.freeze(['focus','checkin','progress','weight']);
const LEGACY_ORDER=Object.freeze(['today','checkin','weight','focus','progress']);
function exactGate(flag){return !!flag&&flag.habitEngineV2===true&&flag.migrationState==='test';}
function create(options){
 let enabled=null,userDestination=null;
 const doc=options.document;
 function tab(id){return doc.getElementById(`${id}NavTab`);}
 function reorder(order){const container=doc.querySelector('.nav-tabs');if(!container)return;for(const id of order){const item=tab(id);if(item)container.appendChild(item);}}
 function setVisibility(v){const today=tab('today'),focus=tab('focus'),progress=tab('progress');if(today)today.hidden=v;if(focus)focus.hidden=!v;if(progress)progress.hidden=!v;}
 function apply(flag){
  const next=exactGate(flag),changed=enabled!==next,first=enabled===null;enabled=next;setVisibility(next);reorder(next?[...V2_ORDER,'today']:LEGACY_ORDER);
  if(next){if(first||changed||!userDestination)options.show('focus',tab('focus'),{reason:'v2-default'});}
  else if(first||changed||['focus','progress','weekly-coach'].includes(options.activePage())){userDestination=null;options.show('today',tab('today'),{reason:'legacy-default'});}
  return next;
 }
 function noteUserNavigation(id){if(enabled===true&&V2_ORDER.includes(id))userDestination=id;}
 function reset(){enabled=null;userDestination=null;setVisibility(false);reorder(LEGACY_ORDER);}
 return {apply,noteUserNavigation,reset,isEnabled:()=>enabled===true,userDestination:()=>userDestination};
}
return {V2_ORDER,LEGACY_ORDER,exactGate,create};
});
