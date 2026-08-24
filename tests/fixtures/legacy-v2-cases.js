'use strict';
module.exports={
  uid:'pilot-user',sprintId:'legacy-current',effectiveTimezone:'America/Chicago',
  settings:{sprintStart:'2026-01-01',workoutDaysPerWeek:4,stepGoal:10000,waterGoal:90,mindfulPractices:['prayer'],
    activeGoals:{alcohol:true,sugar:true,mobility:true,mobilityPerWeek:7,workout:true,steps:true,meals:true,water:true}},
  checkins:{
    '2026-01-05':{closed:true,closedAt:100,mobility:'yes',workout:'full',stepsFinal:'10000',waterOz:'90',breakfast:'yes',lunch:'yes',dinner:'yes',alcohol:'no',sugar:'no',mindfulDone:['prayer']},
    '2026-01-06':{closed:false,mobility:'partial',workout:'partial',stepsFinal:'7500',waterOz:'45',breakfast:'yes',lunch:'',dinner:'',alcohol:'yes',sugar:'yes',mindfulDone:[]},
    '2026-01-07':{closed:true,closedAt:300,mobility:'',workout:'rest',stepsFinal:'0',waterOz:'0',breakfast:'',lunch:'',dinner:'',alcohol:'no',sugar:'no',mindfulDone:['prayer']}
  }
};
