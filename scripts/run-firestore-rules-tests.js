'use strict';
const path=require('node:path');const fs=require('node:fs');const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),functionsDir=path.join(root,'functions');
const localJavaHome=path.join(root,'.tools','temurin-jre');const env=Object.assign({},process.env);const pathKey=Object.keys(env).find((key)=>key.toUpperCase()==='PATH')||'PATH';
if(fs.existsSync(path.join(localJavaHome,'bin',process.platform==='win32'?'java.exe':'java'))){env.JAVA_HOME=localJavaHome;env[pathKey]=path.join(localJavaHome,'bin')+path.delimiter+(env[pathKey]||'');}
const firebaseCli=path.join(functionsDir,'node_modules','firebase-tools','lib','bin','firebase.js');
const result=spawnSync(process.execPath,[firebaseCli,'emulators:exec','--only','firestore','node --test ../tests/firestore-rules.test.js && node --test ../tests/v2-backend-emulator.test.js'],{cwd:functionsDir,env,stdio:'inherit'});
process.exit(result.status===null?1:result.status);
