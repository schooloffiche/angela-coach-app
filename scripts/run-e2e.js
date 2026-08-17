'use strict';
const {spawnSync}=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..'),command='node ../scripts/seed-e2e.js && node ../scripts/seed-progress-e2e.js && node ../scripts/seed-weekly-e2e.js && npx playwright test -c ../playwright.config.js';
const functionsDir=path.join(root,'functions'),env=Object.assign({},process.env,{GCLOUD_PROJECT:'demo-angela-v2d',FIREBASE_CONFIG:JSON.stringify({projectId:'demo-angela-v2d'})}),javaHome=path.join(root,'.tools','temurin-jre'),pathKey=Object.keys(env).find(k=>k.toUpperCase()==='PATH')||'PATH';
if(fs.existsSync(path.join(javaHome,'bin',process.platform==='win32'?'java.exe':'java'))){env.JAVA_HOME=javaHome;env[pathKey]=path.join(javaHome,'bin')+path.delimiter+(env[pathKey]||'');}
const firebaseCli=path.join(functionsDir,'node_modules','firebase-tools','lib','bin','firebase.js');
const out=spawnSync(process.execPath,[firebaseCli,'emulators:exec','--project','demo-angela-v2d','--only','auth,firestore,functions,hosting',command],{cwd:functionsDir,stdio:'inherit',env});
process.exit(out.status===null?1:out.status);
