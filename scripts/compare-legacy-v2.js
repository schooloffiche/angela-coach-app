'use strict';
const Legacy=require('../docs/js/v2/legacy-adapter');const fixture=require('../tests/fixtures/legacy-v2-cases');
const view=Legacy.adapt(structuredClone(fixture));
const statuses=view.opportunities.reduce((out,o)=>{out[o.status]=(out[o.status]||0)+1;return out;},{});
console.log(JSON.stringify({sourceDates:Object.keys(fixture.checkins).length,definitions:view.definitions.length,memberships:view.memberships.length,opportunities:view.opportunities.length,statuses,days:view.daySummaries.map((d)=>({localDate:d.localDate,state:d.state,score:d.score}))},null,2));
