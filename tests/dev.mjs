import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import net from 'node:net';

// Read-only smoke test against an already running local development server.
const origin=process.env.TEST_BASE_URL||'http://localhost:3000';const url=new URL(origin);
assert.ok(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname),'TEST_BASE_URL harus HTTP loopback.');
const binary=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(file=>file&&existsSync(file));
assert.ok(binary,'Chrome tidak tersedia. Atur CHROME_BIN.');
assert.equal((await fetch(origin+'/api/health')).status,200,'Jalankan pnpm dev sebelum test:dev.');
const profile=mkdtempSync(path.join(tmpdir(),'teater-dev-stability-'));
const port=await new Promise(resolve=>{const server=net.createServer();server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});});
const chrome=spawn(binary,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',...(process.getuid?.()===0?['--no-sandbox']:[]),'--remote-debugging-address=127.0.0.1',`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));let socket;let logs='';
chrome.stderr.on('data',chunk=>logs=(logs+chunk).slice(-2000));
try {
  const debug='http://127.0.0.1:'+port;let target;
  for(let i=0;i<100;i++){try{target=(await(await fetch(debug+'/json/list')).json()).find(page=>page.type==='page');if(target)break;}catch{}await pause(100);}
  assert.ok(target,logs);socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let id=0;let navigations=0;let restarts=0;let hmrFrames=0;const pending=new Map();const errors=[];
  socket.onmessage=event=>{
    const message=JSON.parse(event.data);
    if(message.id){const item=pending.get(message.id);if(!item)return;pending.delete(message.id);clearTimeout(item.timer);if(message.error)item.reject(new Error(message.error.message));else item.resolve(message.result);}
    if(message.method==='Page.frameNavigated'&&!message.params.frame.parentId)navigations++;
    if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.exception?.description??message.params.exceptionDetails.text);
    if(message.method==='Network.webSocketFrameReceived'){
      hmrFrames++;
      try{const frame=JSON.parse(message.params.response.payloadData);if(['reloadPage','serverComponentChanges'].includes(frame.type)||frame.data?.some?.(item=>item.type==='restart'))restarts++;}catch{}
    }
  };
  const call=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;const timer=setTimeout(()=>{pending.delete(key);reject(new Error('CDP timeout: '+method));},15000);pending.set(key,{resolve,reject,timer});socket.send(JSON.stringify({id:key,method,params}));});
  const evaluate=async expression=>{const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);return result.result.value;};
  await call('Page.enable');await call('Network.enable');await call('Runtime.enable');
  for(const route of ['/','/galeri?kategori=writing','/admin/login']){
    await call('Page.navigate',{url:origin+route});
    let ready=false;
    for(let i=0;i<150;i++){await pause(100);if(await evaluate('document.readyState==="complete" && !!document.querySelector("#main-content")')){ready=true;break;}}
    assert.ok(ready,'Page readiness: '+route);await evaluate('document.fonts.ready.then(()=>true)');await pause(1000);
    if(route==='/admin/login')await evaluate('document.querySelector("input[name=login]").value="uji-stabilitas"');
    const baseline={navigations,restarts,timeOrigin:await evaluate('performance.timeOrigin')};
    await pause(8000);
    assert.equal(navigations-baseline.navigations,0,'Unexpected document reloads: '+route);
    assert.equal(restarts-baseline.restarts,0,'Unexpected HMR restart: '+route);
    assert.equal(await evaluate('performance.timeOrigin'),baseline.timeOrigin,'Document replaced: '+route);
    if(route.startsWith('/galeri'))assert.equal(await evaluate('document.querySelector(".filter[aria-pressed=true]").textContent'),'Sastra');
    if(route==='/admin/login')assert.equal(await evaluate('document.querySelector("input[name=login]").value'),'uji-stabilitas');
    console.log('PASS: '+route+' — 8 detik tanpa reload atau restart HMR');
  }
  assert.ok(hmrFrames>0,'HMR socket harus terhubung selama pemeriksaan.');assert.deepEqual(errors,[]);
}finally {
  socket?.close();chrome.kill('SIGTERM');await new Promise(resolve=>{if(chrome.exitCode!==null)return resolve();chrome.once('exit',resolve);});rmSync(profile,{recursive:true,force:true});
}
