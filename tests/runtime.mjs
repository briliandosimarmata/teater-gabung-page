import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,cpSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import net from 'node:net';
import {testDatabase} from './mysql-fixture.ts';
import {createAdmin} from '../lib/sessions.ts';
const databaseFixture=await testDatabase(false);
const {db}=databaseFixture;
const testDatabases=[databaseFixture];
const root=process.cwd();const data=mkdtempSync(path.join(tmpdir(),'teater-runtime-'));
const serverPort=await new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
const origin=`http://localhost:${serverPort}`;const base=`http://127.0.0.1:${serverPort}`;
const env={...process.env,...databaseFixture.env,DATA_DIR:data,SITE_URL:origin,ALLOW_HTTP_LOCAL:'true',TRUST_PROXY:'none',NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1'};
let server;let logs='';
const cli=(...args)=>{const r=spawnSync(process.execPath,['dist/cli.mjs',...args],{cwd:root,env,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout;};
let cookie='';let generation='';
async function request(url,method='GET',body,options={}){
 const headers={...(cookie?{cookie}:{}),...(method!=='GET'?{Origin:origin,'X-CMS-Generation':generation}:{}),...options.headers};
 let payload=body;if(body&&!(body instanceof FormData)){headers['Content-Type']='application/json';payload=JSON.stringify(body);}
 return fetch(base+url,{method,headers,body:payload,redirect:'manual'});
}
async function expect(url,status,method='GET',body,options){const r=await request(url,method,body,options);assert.equal(r.status,status,`${method} ${url}: ${await r.clone().text()}`);return r;}
try{
 cli('migrate');cli('seed');
 const password=randomBytes(24).toString('base64url');await createAdmin(db,'integration',password);
 if(process.env.TEST_STANDALONE==='true'){
  cpSync('public','.next/standalone/public',{recursive:true});cpSync('.next/static','.next/standalone/.next/static',{recursive:true});
  server=spawn(process.execPath,['.next/standalone/server.js'],{env:{...env,HOSTNAME:'127.0.0.1',PORT:String(serverPort)},cwd:root,stdio:['ignore','pipe','pipe']});
 }else server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(serverPort)],{env,cwd:root,stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',b=>logs=(logs+b).slice(-12000));server.stderr.on('data',b=>logs=(logs+b).slice(-12000));
 let ready=false;for(let i=0;i<150;i++){try{if((await fetch(base+'/api/health')).ok){ready=true;break;}}catch{}if(server.exitCode!==null)break;await new Promise(r=>setTimeout(r,200));}assert.ok(ready,logs);
 const homepage=await (await expect('/',200)).text();assert.match(homepage,/Tempat cerita menemukan panggungnya/);assert.doesNotMatch(homepage,/href="\/admin"/);assert.doesNotMatch(homepage,/Awal perjalanan sebagai UKM/);
 const sections=['<section class="hero"','id="tentang"','class="gallery-section section"','class="section achievements container"','id="kontak"'].map(marker=>homepage.indexOf(marker));
 assert.ok(sections.every((position,index)=>position>=0&&(index===0||position>sections[index-1])),'Urutan section beranda');
 await expect('/galeri',200);await expect('/prestasi',200);assert.match((await expect('/robots.txt',200)).headers.get('x-robots-tag'),/noindex/);
 const filtered=await (await expect('/galeri?kategori=writing',200)).text();
 assert.equal((filtered.match(/class="work-card"/g)||[]).length,3);assert.ok(/3 karya ditampilkan/.test(filtered.replace(/<!--.*?-->/g,'')),'Filtered result count');assert.ok(/kursi-terakhir\?kategori=writing/.test(filtered),'Filtered work link');
 for(const query of ['unknown','stage&kategori=music'])assert.equal(((await (await expect('/galeri?kategori='+query,200)).text()).match(/class="work-card"/g)||[]).length,6);
 const detail=await (await expect('/karya/kursi-terakhir?kategori=writing',200)).text();assert.match(detail,/\/galeri\?kategori=writing#karya-kursi-terakhir/);
 const original=Buffer.from(await (await expect('/images/cover-poem.png',200)).arrayBuffer());
 const optimized=await expect('/_next/image?url=%2Fimages%2Fcover-poem.png&w=640&q=75',200,'GET',undefined,{headers:{Accept:'image/webp'}});
 assert.equal(optimized.headers.get('content-type'),'image/webp');const optimizedBytes=(await optimized.arrayBuffer()).byteLength;assert.ok(optimizedBytes<original.length/2);
 await expect('/_next/image?url=%2Fadmin%2Fpreview%2Fsample-story&w=640&q=75',400);
 console.log(`PASS: responsive cover ${original.length} → ${optimizedBytes} bytes; archive SSR and category links`);
 const content=await (await expect('/api/content',200)).json();assert.equal(content.works.length,6);for(const work of content.works)await expect('/karya/'+work.slug,200);
 await expect('/api/admin/settings',401);await expect('/api/admin/me',401,'GET',undefined,{headers:{'cf-access-jwt-assertion':'fake','x-chatgpt-user-id':'fake'}});await expect('/admin',307);await expect('/admin/preview/sample-story',307);
 await expect('/api/auth/login',403,'POST',{login:'integration',password},{headers:{Origin:'https://evil.example'}});
 await expect('/api/auth/login',401,'POST',{login:'integration',password:'wrong'});
 const logged=await expect('/api/auth/login',200,'POST',{login:'integration',password});const setCookie=logged.headers.get('set-cookie');assert.match(setCookie,/HttpOnly; SameSite=Strict/);cookie=setCookie.split(';')[0];
 await expect('/admin',200);generation=(await (await expect('/api/admin/me',200)).json()).generation;
 if(process.env.TEST_BROWSER==='true'){
  const {runBrowserQA}=await import('./browser.mjs');
  await runBrowserQA({origin,password,login:'integration',apiRequest:request});
 }
 if(process.env.TEST_CMS_BROWSER==='true'){const {runCMSBrowserQA}=await import('./cms-browser.mjs');await runCMSBrowserQA({origin,password,login:'integration',apiRequest:request});}
 const settings=await (await expect('/api/admin/settings',200)).json();const changed={...settings.data,tagline:'Uji staging persisten'};
 await expect('/api/admin/settings',403,'PUT',{data:changed,version:settings.version},{headers:{Origin:'https://evil.example'}});
 await expect('/api/admin/settings',403,'PUT',{data:changed,version:settings.version},{headers:{Origin:''}});
 await expect('/api/admin/settings',200,'PUT',{data:changed,version:settings.version});assert.equal((await (await expect('/api/admin/settings',409,'PUT',{data:changed,version:settings.version})).json()).code,'VERSION_CONFLICT');
 const sample={...content.works.find(w=>w.kind==='story')};delete sample.id;delete sample.version;delete sample.updatedAt;
 const draft={...sample,title:'Draf privat uji',slug:'draf-privat-uji',status:'draft'};
 const invalidEntry=await (await expect('/api/admin/works',400,'POST',{data:{...draft,slug:'Slug Tidak Valid',title:''}})).json();
 assert.equal(invalidEntry.code,'VALIDATION_ERROR');assert.ok(invalidEntry.fieldErrors.slug);assert.deepEqual(invalidEntry.fieldErrors.title,['Kolom ini wajib diisi.']);
 const oversizedAlbum=await (await expect('/api/admin/works',400,'POST',{data:{...sample,images:Array(51).fill('invalid')}})).json();
 assert.equal(oversizedAlbum.code,'VALIDATION_ERROR');
 assert.deepEqual(oversizedAlbum.fieldErrors.images,['Maksimal 50 berkas.']);
 const duplicate=await (await expect('/api/admin/works',409,'POST',{data:sample})).json();assert.equal(duplicate.code,'SLUG_CONFLICT');assert.ok(duplicate.fieldErrors.slug);
 const created=await (await expect('/api/admin/works',201,'POST',{data:draft})).json();
 await expect('/karya/'+draft.slug,404);await expect('/admin/preview/'+created.id,200);
 assert.ok(!(await (await expect('/api/content',200)).json()).works.some(w=>w.id===created.id));
 const png=readFileSync('tests/fixtures/media/00000000-0000-4000-8000-000000000001.png');const form=new FormData();form.set('file',new Blob([png],{type:'text/html'}),'spoof.html');
 const media=await (await expect('/api/admin/media',201,'POST',form)).json();assert.equal(media.mime,'image/png');
 const read=await expect(media.url,200);assert.equal(read.headers.get('content-type'),'image/png');assert.equal(read.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await read.arrayBuffer()),png);
 await expect(media.url,304,'GET',undefined,{headers:{'If-None-Match':read.headers.get('etag')}});
 const invalid=new FormData();invalid.set('file',new Blob(['<svg/>']),'image.png');await expect('/api/admin/media',415,'POST',invalid);
 const big=new FormData();big.set('file',new Blob([new Uint8Array(10*1024*1024+1)]),'large.png');await expect('/api/admin/media',413,'POST',big);
 const pdf=new FormData();pdf.set('file',new Blob(['%PDF-1.4\n%%EOF']),'test.pdf');const document=await (await expect('/api/admin/media',201,'POST',pdf)).json();assert.match((await expect(document.url,200)).headers.get('content-disposition'),/^attachment/);
 const attachedData={...draft,cover:media.url,attachment:document.url};
 const attached=await (await expect('/api/admin/works/'+created.id,200,'PUT',{version:created.version,data:attachedData})).json();
 await expect('/api/admin/media/'+media.id,409,'DELETE');await expect('/karya/'+draft.slug,404);
 const updated=await (await expect('/api/admin/works/'+created.id,200,'PUT',{version:attached.version,data:{...attachedData,status:'published'}})).json();
 await expect('/karya/'+draft.slug,200);await expect('/api/admin/media/'+media.id,409,'DELETE');
 await expect('/api/admin/works/'+created.id+'?version=1',409,'DELETE');
 await expect('/api/admin/works/'+created.id,400,'DELETE');
 const awardData={...content.achievements[0],title:'Prestasi contoh uji',status:'draft'};delete awardData.id;delete awardData.version;delete awardData.updatedAt;
 const award=await (await expect('/api/admin/achievements',201,'POST',{data:awardData})).json();
 assert.ok(!(await (await expect('/api/content',200)).json()).achievements.some(a=>a.id===award.id));
 const awardPublished=await (await expect('/api/admin/achievements/'+award.id,200,'PUT',{data:{...awardData,status:'published'},version:award.version})).json();
 await expect('/api/admin/achievements/'+award.id+'?version='+award.version,409,'DELETE');
 await expect('/api/admin/achievements/'+award.id+'?version='+awardPublished.version,200,'DELETE');
 const exported=await (await expect('/api/admin/export',200)).json();assert.equal(exported.media.length,2);assert.equal(exported.settings.data.tagline,changed.tagline);
 const exportFile=path.join(data,'export.json');const {writeFileSync}=await import('node:fs');writeFileSync(exportFile,JSON.stringify(exported));
 const importedDir=path.join(data,'imported');
 const imported=await testDatabase(false);testDatabases.push(imported);
 const runImport=(args)=>{const result=spawnSync(process.execPath,['dist/cli.mjs',...args],{env:{...env,...imported.env,DATA_DIR:importedDir},encoding:'utf8'});assert.equal(result.status,0,result.stderr);};
 runImport(['migrate']);runImport(['import',exportFile,path.join(data,'uploads'),'--dry-run']);runImport(['import',exportFile,path.join(data,'uploads')]);runImport(['seed']);
 assert.equal((await imported.db.one('SELECT count(*) n FROM media')).n,2);
 const backupDir=path.join(data,'backup');cli('backup',backupDir);
 const restored=await testDatabase(false);testDatabases.push(restored);
 await restored.importGeneratedSql(readFileSync(path.join(backupDir,'teater.sql'),'utf8'));
 assert.equal((await restored.db.one('SELECT count(*) n FROM media')).n,2);
 assert.deepEqual(readFileSync(path.join(backupDir,'uploads',media.id)),png);
 await expect('/api/admin/works/'+created.id+'?version='+updated.version,200,'DELETE');await expect('/api/admin/media/'+media.id,200,'DELETE');await expect(media.url,404);await expect('/api/admin/media/'+document.id,200,'DELETE');
 const {runTransferQA}=await import('./transfers.mjs');generation=await runTransferQA({base,origin,db,cookie,generation,request});
 await expect('/api/auth/logout',200,'POST');await expect('/api/admin/me',401);await expect('/admin/preview/sample-story',307);
 // Seed never repopulates a deleted entry after reopening the database.
 await db.run('DELETE FROM entries WHERE id=?','sample-story');cli('seed');
 assert.ok(!(await (await expect('/api/content',200)).json()).works.some(w=>w.id==='sample-story'));
 console.log('PASS: SSR, auth/session, CMS, drafts, CSRF, conflicts, media, export/import, seed, backup/restore');
}catch(e){
 // Report below, after deterministic cleanup.
 console.error(e);process.exitCode=1;
}finally{
 if(server){server.kill('SIGTERM');await new Promise(r=>{if(server.exitCode!==null)return r();const timer=setTimeout(()=>server.kill('SIGKILL'),5000);server.once('exit',()=>{clearTimeout(timer);r();});});}
 await Promise.all(testDatabases.map(fixture=>fixture.close()));
 rmSync(data,{recursive:true,force:true});
}
