// Isolated project and volume. Never touches the normal staging volume.
import {spawnSync,spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
const suffix=randomBytes(4).toString('hex');const project='teater-qa-'+suffix;const hostPort=process.env.TEST_HOST_PORT||'3199';
const env={...process.env,APP_IMAGE:process.env.TEST_APP_IMAGE||'teater-gabung-vps:qa-'+suffix,SITE_URL:'http://localhost:'+hostPort,ALLOW_HTTP_LOCAL:'true',TRUST_PROXY:'none',HOST_PORT:hostPort,DB_PASSWORD:randomBytes(24).toString('hex')};
function compose(...args){const r=spawnSync('docker',['compose','-p',project,...args],{env,encoding:'utf8'});assert.equal(r.status,0,r.stderr||r.stdout);return r.stdout;}
async function ready(){for(let i=0;i<90;i++){try{if((await fetch(`http://127.0.0.1:${hostPort}/api/health`)).ok)return;}catch{}await new Promise(r=>setTimeout(r,1000));}throw new Error('Container tidak siap.');}
// Ephemeral test credentials travel on stdin, never in process arguments or logs.
async function setup(){
 const password=randomBytes(24).toString('base64url');
 const code="import {createConnection} from 'mysql2/promise';import {readFileSync} from 'node:fs';import {scryptSync,randomBytes,randomUUID} from 'node:crypto';const password=readFileSync(0,'utf8');const db=await createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});const salt=randomBytes(16);const hash=scryptSync(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864});await db.execute('INSERT INTO admins VALUES (?,?,?,?)',[randomUUID(),'qa-admin','scrypt$32768$8$3$'+salt.toString('hex')+'$'+hash.toString('hex'),new Date().toISOString()]);await db.end();";
 const child=spawn('docker',['compose','-p',project,'exec','-T','app','node','--input-type=module','-e',code],{env,stdio:['pipe','pipe','pipe']});let err='';child.stderr.on('data',b=>err+=b);child.stdin.end(password);await new Promise((res,rej)=>child.on('exit',c=>c===0?res():rej(new Error(err))));return password;
}
let started=false;
try{
 compose('config','--quiet');compose('build');compose('up','-d');started=true;await ready();
 const password=await setup();const base='http://127.0.0.1:'+hostPort;const origin='http://localhost:'+hostPort;
 const cover=await fetch(base+'/_next/image?url=%2Fimages%2Fcover-poem.png&w=640&q=75',{headers:{Accept:'image/webp'}});assert.equal(cover.status,200);assert.equal(cover.headers.get('content-type'),'image/webp');assert.ok((await cover.arrayBuffer()).byteLength<1024*1024);
 const logged=await fetch(base+'/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({login:'qa-admin',password})});assert.equal(logged.status,200);const cookie=logged.headers.get('set-cookie').split(';')[0];
 const identity=await (await fetch(base+'/api/admin/me',{headers:{cookie}})).json();assert.equal(typeof identity.generation,'string');
 const mutationHeaders={Origin:origin,cookie,'X-CMS-Generation':identity.generation};
 const form=new FormData();form.set('file',new Blob(['%PDF-1.4\n%%EOF']),'persistent.pdf');const uploaded=await fetch(base+'/api/admin/media',{method:'POST',headers:mutationHeaders,body:form});assert.equal(uploaded.status,201);const media=await uploaded.json();
 const settings=await (await fetch(base+'/api/admin/settings',{headers:{cookie}})).json();
 assert.equal((await fetch(base+'/api/admin/settings',{method:'PUT',headers:{...mutationHeaders,'Content-Type':'application/json'},body:JSON.stringify({version:settings.version,data:{...settings.data,tagline:project}})})).status,200);
 compose('stop');compose('rm','-f','app','db');compose('up','-d');await ready();
 assert.equal((await (await fetch(base+'/api/content')).json()).settings.tagline,project);assert.equal((await fetch(base+media.url)).status,200);assert.equal((await fetch(base+'/api/admin/me',{headers:{cookie}})).status,200);
 console.log('PASS: image startup, health, CMS, upload and session persist after container recreation');
 const startedBackup = await fetch(base + '/api/admin/backups', {method: 'POST', headers: mutationHeaders});
 assert.equal(startedBackup.status, 202, await startedBackup.clone().text());
 const {id: backupId} = await startedBackup.json();
 let backup;
 for (let attempt = 0; attempt < 120; attempt++) {
  const status = await fetch(base + '/api/admin/transfers/' + backupId, {headers: {cookie}});
  assert.equal(status.status, 200);
  backup = await status.json();
  if (!['queued', 'running'].includes(backup.status)) break;
  await new Promise(resolve => setTimeout(resolve, 250));
 }
 assert.equal(backup?.status, 'ready', backup?.message);
 const zip = await fetch(base + backup.downloadUrl, {headers: {cookie}});
 assert.equal(zip.status, 200);
 assert.match(zip.headers.get('content-type') ?? '', /^application\/zip/);
 assert.equal(Buffer.from(await zip.arrayBuffer()).readUInt32LE(), 0x04034b50);
 console.log('PASS: image creates and downloads a CMS ZIP backup');
}finally{
 // Leave the isolated QA volume for inspection. No volume deletion.
 if(started){try{compose('down');console.log('Volume QA dipertahankan: '+project+'_teater_data dan '+project+'_teater_mysql');}catch(e){console.error('Cleanup QA gagal:',e.message);process.exitCode=1;}}
}
