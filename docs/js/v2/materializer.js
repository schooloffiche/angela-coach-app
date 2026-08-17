(function(root,factory){const api=factory(typeof require==='function'?require('../../../shared/v2/engine'):root.CoachV2Shared);if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachV2Materializer=api;})(typeof self!=='undefined'?self:this,function(Shared){
'use strict';const CONFIG=Object.freeze({horizonDays:8,weekStartsOn:1});
function stateApplies(s,d){if(!s||s.status==='normal')return false;return d>=(s.startDate||s.startedLocalDate||'0000-00-00')&&d<=(s.endDate||s.expectedEndDate||'9999-99-99');}
function policyAllows(s,m,d){if(!stateApplies(s,d))return true;if(['full_pause','excused_period'].includes(s.policy))return false;if(s.policy==='anchors_only')return m.anchor===true;if(s.policy==='reduced_plan')return (s.activeMembershipIds||s.reducedMembershipIds||[]).includes(m.membershipId);return true;}
function materialize(input){if(!input||!input.today||!input.sprintId||!input.sprint)throw new TypeError('today, sprintId, and sprint are required');return Shared.materialize(input);}
return {CONFIG,dateAdd:Shared.dateAdd,dayKey:Shared.dayKey,mondayOf:Shared.mondayOf,opportunityId:Shared.opportunityId,policyAllows,materialize};
});
