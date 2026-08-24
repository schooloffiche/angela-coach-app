(function(root,factory){const api=factory(typeof require==='function'?require('../../../shared/v2/engine'):root.CoachV2Shared);if(typeof module==='object'&&module.exports)module.exports=api;else root.CoachV2RescheduleSlots=api;})(typeof self!=='undefined'?self:this,function(Shared){
'use strict';
function validDate(date,sprint,membership){return /^\d{4}-\d{2}-\d{2}$/.test(date||'')&&date>=sprint.startDate&&date<=sprint.endDate&&date>=(membership.effectiveFrom||sprint.startDate)&&date<=(membership.effectiveTo||sprint.endDate);}
function generate(input){const out=Shared.rescheduleSlots(input);out.constraints.membershipFrom=input.membership.effectiveFrom||input.sprint.startDate;out.constraints.membershipTo=input.membership.effectiveTo||input.sprint.endDate;return out;}
return {minutes:Shared.minutes,validDate,validateSlot:Shared.validateSlot,generate};
});
