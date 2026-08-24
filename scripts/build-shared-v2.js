'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),copies=[
  ['engine.js','docs/js/v2/shared-engine.js'],
  ['engine.js','functions/generated/shared-engine.js'],
  ['progress.js','docs/js/v2/progress.js'],
  ['progress.js','functions/generated/progress.js'],
  ['weekly-coach.js','docs/js/v2/weekly-coach.js'],
  ['weekly-coach.js','functions/generated/weekly-coach.js'],
  ['../../docs/js/v2/proposed-plan.js','functions/generated/proposed-plan.js']
];
for(const [source,target] of copies){
  const destination=path.join(root,target);
  fs.mkdirSync(path.dirname(destination),{recursive:true});
  fs.copyFileSync(path.join(root,'shared','v2',source),destination);
}
console.log('Built shared v2 engine for browser and Functions.');
