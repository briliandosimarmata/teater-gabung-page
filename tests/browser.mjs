import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import net from 'node:net';

const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const entryData=entry=>Object.fromEntries(Object.entries(entry).filter(([key])=>!['id','version','updatedAt'].includes(key)));

// Called by runtime.mjs: all changes use its temporary DB and genuine admin sessions.
export async function runBrowserQA({origin,password,login,apiRequest}) {
  const chromePath=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(p=>p&&existsSync(p));
  assert.ok(chromePath,'Chrome tidak tersedia. Isi CHROME_BIN untuk menjalankan QA browser.');
  const profile=mkdtempSync(path.join(tmpdir(),'teater-browser-'));
  const port=await new Promise(resolve=>{const server=net.createServer();server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});});
  const debugging=`http://127.0.0.1:${port}`;const results='tests/results/ux';mkdirSync(results,{recursive:true});
  const initial=await (await apiRequest('/api/content')).json();
  const mediaBefore=new Set((await (await apiRequest('/api/admin/media')).json()).map(m=>m.id));
  const originals=new Map();const added=new Set();const connections=[];const exceptions=[];
  let chrome;let page;let heldUpload;let holdUploads=false;let chromeLogs='';

  async function request(resource,method='GET',body) {
    const response=await apiRequest('/api/admin/'+resource,method,body);const data=await response.json();
    assert.ok(response.ok,`${method} ${resource}: ${data.error}`);return data;
  }
  async function update(work,patch) {
    if(!originals.has(work.id))originals.set(work.id,work);
    return request('works/'+work.id,'PUT',{version:work.version,data:{...entryData(work),...patch}});
  }
  async function connect(target) {
    const socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
    const pending=new Map();let id=0;
    const call=(method,params={})=>new Promise((resolve,reject)=>{
      const key=++id;const timer=setTimeout(()=>{pending.delete(key);reject(new Error('CDP timeout: '+method));},20000);
      pending.set(key,{resolve,reject,timer});socket.send(JSON.stringify({id:key,method,params}));
    });
    socket.onmessage=event=>{
      const message=JSON.parse(event.data);
      if(message.id){const item=pending.get(message.id);if(!item)return;pending.delete(message.id);clearTimeout(item.timer);if(message.error)item.reject(new Error(JSON.stringify(message.error)));else item.resolve(message.result);}
      if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails.text);
      if(message.method==='Page.javascriptDialogOpening')void call('Page.handleJavaScriptDialog',{accept:true});
      if(message.method==='Fetch.requestPaused'){
        if(holdUploads)heldUpload=message.params.requestId;
        else void call('Fetch.continueRequest',{requestId:message.params.requestId});
      }
    };
    const channel={call,close:()=>socket.close()};connections.push(channel);
    await call('Page.enable');await call('Runtime.enable');return channel;
  }
  async function evaluate(expression,channel=page) {
    const result=await channel.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
    return result.result.value;
  }
  async function waitFor(expression,label,channel=page) {
    for(let i=0;i<100;i++){if(await evaluate(expression,channel))return;await pause(100);}
    throw new Error('Browser timeout: '+label);
  }
  async function navigate(url) {
    await page.call('Page.navigate',{url:origin+url});
    await waitFor('document.readyState==="complete" && !!document.querySelector("#main-content")','page '+url);
    await evaluate('document.fonts.ready.then(()=>true)');await pause(150);
  }
  async function viewport(width,height=844) {await page.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=600});}
  async function click(selector,channel=page) {
    let point;
    for(let i=0;i<20;i++){
      await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center',behavior:'instant'})`,channel);await pause(100);
      point=await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});const r=el.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const hit=document.elementFromPoint(x,y);return {x,y,hit:!!hit&&(hit===el||el.contains(hit)),hitTag:hit?.tagName,viewport:innerHeight,scrollY}})()`,channel);
      if(point.hit)break;
    }
    assert.ok(point.hit,`Control obscured: ${selector} ${JSON.stringify(point)}`);point={x:point.x,y:point.y};
    await channel.call('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
    await channel.call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
    await channel.call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
  }
  async function clickText(selector,text) {
    const index=await evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].findIndex(e=>e.textContent.trim()===${JSON.stringify(text)})`);
    assert.ok(index>=0,`Control not found: ${text}`);
    await evaluate(`document.querySelectorAll(${JSON.stringify(selector)})[${index}].click()`);
  }
  async function fill(selector,value,channel=page) {
    await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});const proto=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`,channel);await pause(60);
  }
  async function escape(){for(const type of ['keyDown','keyUp'])await page.call('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await pause(80);}
  async function keyPress(key,code,windowsVirtualKeyCode){
    // Enter needs its character in CDP to trigger native button activation.
    const text=key==='Enter'?'\r':key===' '?' ':undefined;
    for(const type of ['keyDown','keyUp'])await page.call('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,...(type==='keyDown'&&text?{text}:{})});
  }
  async function unobscuredTargets(selector) {
    return evaluate(`(()=>{const failures=[];for(const el of document.querySelectorAll(${JSON.stringify(selector)})){const r=el.getBoundingClientRect();if(!r.width||!r.height||el.disabled)continue;for(const [fx,fy] of [[.5,.5],[.1,.5],[.9,.5],[.5,.1],[.5,.9]]){const x=r.left+r.width*fx,y=r.top+r.height*fy;if(x<0||x>=innerWidth||y<0||y>=innerHeight)continue;const hit=document.elementFromPoint(x,y);if(hit!==el&&!el.contains(hit))failures.push({label:el.getAttribute('aria-label')||el.textContent.trim(),hit:hit?.className,x,y});}}return failures})()`);
  }
  async function screenshot(name){await evaluate('window.scrollTo({top:0,behavior:"instant"})');await pause(100);const image=await page.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});writeFileSync(path.join(results,name+'.png'),Buffer.from(image.data,'base64'));}
  async function upload(bytes,name='browser.png') {
    await evaluate(`(()=>{const input=document.querySelector('.media-field input[type="file"]');const transfer=new DataTransfer();transfer.items.add(new File([Uint8Array.from(atob(${JSON.stringify(bytes.toString('base64'))}),c=>c.charCodeAt(0))],${JSON.stringify(name)},{type:'image/png'}));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  }
  async function save(){await click('form button[type="submit"]');}
  async function loginForm(channel=page) {
    await waitFor('!!document.querySelector("input[name=login]")','login form',channel);
    await fill('input[name="login"]',login,channel);await fill('input[name="password"]',password,channel);
    await click('form button',channel);await waitFor('!!document.querySelector(".admin-side")','authenticated CMS',channel);
  }

  try {
    chrome=spawn(chromePath,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',...(process.getuid?.()===0?['--no-sandbox']:[]),'--remote-debugging-address=127.0.0.1',`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']});
    chrome.stderr.on('data',data=>chromeLogs=(chromeLogs+data).slice(-3000));
    let targets;for(let i=0;i<100;i++){try{targets=await(await fetch(debugging+'/json/list')).json();break;}catch{}await pause(100);}
    assert.ok(targets,chromeLogs);const target=targets.find(t=>t.type==='page');page=await connect(target);

    const controlMeasurements=[];
    for(const width of [320,390,600,601,768,820,1024,1025,1440]) {
      await viewport(width);await navigate('/');
      assert.equal(await evaluate('document.documentElement.scrollWidth'),width,'Beranda overflow '+width);
      assert.match(await evaluate('getComputedStyle(document.body).fontFamily'),/Plus Jakarta Sans/);
      assert.equal(await evaluate('document.querySelectorAll("a[href^=\'/admin\']").length'),0);
      assert.deepEqual(await unobscuredTargets('.brand,.menu-btn,.nav-links>a,.hero-actions>a'),[],'Header/hero hit targets '+width);
      assert.ok(await evaluate('(()=>{const container=document.querySelector(".hero-inner").getBoundingClientRect();return [...document.querySelectorAll(".hero-actions>a")].every(el=>{const r=el.getBoundingClientRect();return r.left>=container.left-1&&r.right<=container.right+1})})()'),'Hero keeps page margins '+width);
      assert.ok(await evaluate('(()=>{const text=document.querySelector(".hero h1").firstChild;const end=text.length;if(!/[.!?]$/.test(text.textContent))return true;const range=document.createRange();range.setStart(text,end-2);range.setEnd(text,end-1);const previous=range.getBoundingClientRect();range.setStart(text,end-1);range.setEnd(text,end);return Math.abs(previous.top-range.getBoundingClientRect().top)<1})()'),'Hero punctuation stays on its text line '+width);
      controlMeasurements.push(await evaluate('({width:innerWidth,controls:[...document.querySelectorAll(".nav-links>a,.menu-btn,.hero .action,.filter,.circle-button,.work-open,.slider-bottom>.text-link")].map(el=>{const r=el.getBoundingClientRect();return {label:el.getAttribute("aria-label")||el.textContent.trim(),font:getComputedStyle(el).fontSize,width:r.width,height:r.height}}).filter(e=>e.width&&e.height)})'));
      if(width<=1024){
        const outside=await evaluate('(()=>{const r=document.querySelector(".menu-btn").getBoundingClientRect();return {x:r.left-12,y:r.top+r.height/2}})()');
        for(const type of ['mousePressed','mouseReleased'])await page.call('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...outside});
        assert.equal(await evaluate('document.querySelector(".menu-btn").getAttribute("aria-expanded")'),'false','Click outside menu '+width);
        await click('.menu-btn');await waitFor('document.querySelector(".menu-btn").getAttribute("aria-expanded")==="true"','menu opens '+width);
        assert.deepEqual(await unobscuredTargets('.brand,.menu-btn,.nav-links>a'),[],'Open menu hit targets '+width);
        if(width===390)await screenshot('mobile-menu');
        await escape();
      }
      await evaluate('document.querySelector(".filters").scrollIntoView({block:"center",behavior:"instant"})');
      assert.deepEqual(await unobscuredTargets('.filter'),[],'Adjacent filter hit targets '+width);
      if(width===1440)await screenshot('home-desktop');
      if(width===390)await screenshot('home-mobile');
    }
    writeFileSync(path.join(results,'controls.json'),JSON.stringify(controlMeasurements,null,2));
    await viewport(820);await navigate('/galeri');await click('.brand');await waitFor('location.pathname==="/" && !!document.querySelector(".hero")','tablet logo opens home');
    assert.equal(await evaluate('document.querySelector(".menu-btn").getAttribute("aria-expanded")'),'false');
    await viewport(1440);await navigate('/');
    await click('[aria-label="Karya berikutnya"]');await waitFor('document.querySelector(".slider-track").scrollLeft>0','slider arrow');
    // 1440×1000 physical pixels at 2× scale: verify reflow at 720 CSS pixels.
    await page.call('Emulation.setDeviceMetricsOverride',{width:720,height:500,deviceScaleFactor:2,mobile:false});
    for(const route of ['/','/galeri','/prestasi']){await navigate(route);assert.equal(await evaluate('document.documentElement.scrollWidth'),720,'200% reflow '+route);}
    await screenshot('reflow-200');
    await viewport(390);await navigate('/');
    for(const focusSelector of ['.menu-btn','#site-navigation a']) {
      await click('.menu-btn');await evaluate(`document.querySelector(${JSON.stringify(focusSelector)}).focus()`);await escape();
      assert.equal(await evaluate('document.querySelector(".menu-btn").getAttribute("aria-expanded")'),'false');
      assert.equal(await evaluate('document.activeElement.className'),'menu-btn');
    }
    await keyPress('Tab','Tab',9);
    assert.equal(await evaluate('!!document.activeElement.closest(".hero-actions")'),true,'Closed menu is skipped by Tab');
    for(const [key,code,keyCode] of [['Enter','Enter',13],[' ','Space',32]]){
      await evaluate('document.querySelector(".menu-btn").focus()');await keyPress(key,code,keyCode);
      await waitFor('document.querySelector(".menu-btn").getAttribute("aria-expanded")==="true"','keyboard opens menu: '+code);await escape();
    }
    await page.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await navigate('/');
    assert.equal(await evaluate('document.getAnimations().length'),0,'Reduced motion: hero');
    await click('.menu-btn');await waitFor('document.querySelector(".menu-btn").getAttribute("aria-expanded")==="true"','reduced motion menu');
    assert.equal(await evaluate('document.getAnimations().length'),0,'Reduced motion: menu');await escape();
    await click('[aria-label="Karya berikutnya"]');await waitFor('document.querySelector(".slider-track").scrollLeft>0','reduced motion slider');
    await page.call('Emulation.setEmulatedMedia',{features:[]});
    await page.call('Network.enable');await page.call('Network.setBlockedURLs',{urls:[new URL(initial.settings.heroImage,origin).href]});await navigate('/');
    assert.equal(await evaluate('document.querySelector(".hero-background").naturalWidth'),0,'Hero image unavailable');
    assert.deepEqual(await unobscuredTargets('.hero-actions>a'),[],'Hero actions available before image');
    await click('.hero-actions>a');await waitFor('location.pathname==="/galeri" && !!document.querySelector(".works-grid")','hero action works without image');
    await page.call('Network.setBlockedURLs',{urls:[]});
    await page.call('Emulation.setScriptExecutionDisabled',{value:true});await navigate('/');
    assert.ok(await evaluate('document.querySelector(".hero h1").getBoundingClientRect().height>0 && getComputedStyle(document.querySelector(".hero-copy")).opacity==="1"'),'SSR hero remains visible without JavaScript');
    assert.deepEqual(await unobscuredTargets('.hero-actions>a'),[],'SSR hero actions available');
    await page.call('Emulation.setScriptExecutionDisabled',{value:false});

    await navigate('/galeri');await clickText('.filter','Musik');await waitFor('location.search==="?kategori=music"','music URL');
    await clickText('.filter','Sastra');await waitFor('document.querySelectorAll(".work-card").length===3','writing filter');
    await evaluate('history.back()');await waitFor('document.querySelector(".filter[aria-pressed=true]").textContent==="Musik"','filter Back');
    await evaluate('history.forward()');await waitFor('document.querySelector(".filter[aria-pressed=true]").textContent==="Sastra"','filter Forward');
    await page.call('Page.reload');await waitFor('document.querySelectorAll(".work-card").length===3','filter reload');
    await screenshot('gallery-mobile');
    const slug=await evaluate('document.querySelector(".work-card").id.replace("karya-","")');
    await click('.work-card h3 a');await waitFor('!!document.querySelector(".reading-back")','detail');
    assert.equal(await evaluate('location.search'),'?kategori=writing');await screenshot('detail-mobile');
    await click('.reading-back');await waitFor('!!document.querySelector(".works-grid")','return to gallery');
    assert.equal(await evaluate('location.hash'),'#karya-'+slug);
    await waitFor('document.activeElement.id==="karya-'+slug+'"','focus returned card');
    assert.ok(await evaluate('(()=>{const r=document.activeElement.getBoundingClientRect();return r.top>=document.querySelector(".site-header").offsetHeight&&r.top<innerHeight})()'),'Returned card visible below sticky header');
    assert.equal(await evaluate('document.querySelector(".filter[aria-pressed=true]").textContent'),'Sastra');

    const stage=initial.works.find(w=>w.kind==='stage');await update(stage,{images:[stage.cover,stage.cover]});
    for(const work of initial.works) {
      await navigate('/karya/'+work.slug);
      assert.equal(await evaluate('document.documentElement.scrollWidth'),390,'Detail overflow '+work.kind);
      assert.match(await evaluate('getComputedStyle(document.querySelector(".reading-body")).fontFamily'),/Source Serif 4/);
    }
    await navigate('/karya/'+stage.slug);await click('.album-grid button');
    const ax=await page.call('Accessibility.getFullAXTree');assert.ok(ax.nodes.some(node=>node.role?.value==='dialog'&&node.name?.value===stage.title));
    await page.call('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight'});
    await waitFor('document.querySelector("dialog [role=status]").textContent==="Foto 2 dari 2"','album next');
    await escape();assert.equal(await evaluate('document.querySelector("dialog").open'),false);
    assert.equal(await evaluate('document.activeElement===document.querySelector(".album-grid button")'),true);
    await page.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await click('.album-grid button');assert.equal(await evaluate('document.getAnimations().length'),0,'Reduced motion: lightbox');await escape();
    await page.call('Emulation.setEmulatedMedia',{features:[]});

    const music=initial.works.find(w=>w.kind==='music');await update(music,{featured:false});
    await navigate('/');await clickText('.filter','Musik');await waitFor('!!document.querySelector(".empty-state")','featured empty');
    assert.match(await evaluate('document.querySelector(".empty-state").textContent'),/karya pilihan/);
    await click('.empty-state a');await waitFor('document.querySelectorAll(".work-card").length===1','archive contains unfeatured music');
    const broken=await request('works','POST',{data:{...entryData(stage),slug:'qa-broken-cover',title:'QA sampul gagal',cover:'/images/qa-missing.png',images:[],featured:false}});added.add(broken.id);
    await navigate('/galeri?kategori=stage');await evaluate('document.querySelector("#karya-qa-broken-cover").scrollIntoView()');
    await waitFor('!!document.querySelector("#karya-qa-broken-cover .cover-placeholder")','broken image fallback');
    assert.ok(await evaluate('document.querySelector("#karya-qa-broken-cover .work-cover").getBoundingClientRect().height>100'));
    await request('works/'+broken.id+'?version='+broken.version,'DELETE');added.delete(broken.id);
    const emptyMusic=await update({...music,version:music.version+1},{status:'draft'});
    await navigate('/galeri?kategori=music');await waitFor('!!document.querySelector(".empty-state button")','empty archive reset');
    await click('.empty-state button');await waitFor('document.querySelectorAll(".work-card").length===5','reset all works');
    await request('works/'+music.id,'PUT',{data:entryData(music),version:emptyMusic.version});originals.delete(music.id);

    await navigate('/admin/login');await screenshot('login-mobile');await loginForm();
    await fill('textarea[name=heroDescription]','x'.repeat(601));await save();
    await waitFor('document.activeElement.name==="heroDescription" && document.activeElement.getAttribute("aria-invalid")==="true"','profile validation');
    await fill('textarea[name=heroDescription]',initial.settings.heroDescription);
    await clickText('.admin-side button','Prestasi');await pause(80);if(await evaluate('!!document.querySelector(".cms-dialog")'))await clickText('.cms-dialog button','Buang perubahan');await clickText('.cms-toolbar button','Tambah prestasi');await fill('input[name=title]','QA prestasi belum disimpan');
    assert.match(await evaluate('document.querySelector(".cms-dirty-status").textContent'),/Perubahan belum disimpan/);
    await click('.back-button');
    await clickText('.admin-side button','Galeri & Karya');await clickText('.cms-toolbar button','Tambah karya');
    await fill('input[name=title]','QA browser draft');
    await waitFor('document.querySelector(".cms-dirty-status").textContent.includes("Perubahan belum disimpan")','unsaved work indicator');
    await page.call('Fetch.enable',{patterns:[{urlPattern:origin+'/api/admin/media',requestStage:'Request'}]});holdUploads=true;
    await upload(readFileSync('tests/fixtures/media/00000000-0000-4000-8000-000000000001.png'));
    for(let i=0;i<100&&!heldUpload;i++)await pause(50);assert.ok(heldUpload,'Upload request paused');
    assert.equal(await evaluate('document.querySelector("form button[type=submit]").matches(":disabled")'),true);
    assert.equal(await evaluate('[...document.querySelectorAll(".admin-side button")].every(b=>b.disabled)'),true);
    holdUploads=false;await page.call('Fetch.continueRequest',{requestId:heldUpload});heldUpload=null;
    await waitFor('document.querySelector("input[name=cover]").value.startsWith("/media/")','uploaded cover');
    await page.call('Fetch.disable');await save();await waitFor('!!document.querySelector(".form-success")','saved draft');
    const created=(await request('works')).find(w=>w.slug==='qa-browser-draft');added.add(created.id);
    await fill('input[name=slug]','Slug Tidak Valid');await save();
    await waitFor('document.activeElement.name==="slug" && document.activeElement.getAttribute("aria-invalid")==="true"','field error focus');
    await fill('input[name=slug]','kursi-terakhir');await save();await waitFor('document.querySelector(".cms-error")?.textContent.includes("Slug sudah dipakai")','slug conflict');
    assert.equal(await evaluate('!!document.querySelector(".cms-recovery")'),false);
    await fill('input[name=slug]','qa-browser-draft');await save();await waitFor('!!document.querySelector(".form-success")','corrected slug');
    await upload(Buffer.from('<svg/>'),'invalid.png');await waitFor('!!document.querySelector(".media-field .form-error")','upload failure feedback');
    assert.equal(await evaluate('document.querySelector("form button[type=submit]").matches(":disabled")'),false);
    const cover=await evaluate('document.querySelector("input[name=cover]").value');await fill('input[name=albumUrl]',cover);await save();
    await waitFor('document.activeElement.name==="albumUrl"','pending album photo warning');
    await clickText('.album-editor button.action','Tambahkan foto');await save();await waitFor('!!document.querySelector(".form-success")','saved album');
    await screenshot('cms-mobile');
    for(const width of [320,390,600,601,768,820,1024,1025,1440]){
      await viewport(width,1000);await evaluate('window.scrollTo({top:0,behavior:"instant"})');
      assert.equal(await evaluate('document.documentElement.scrollWidth'),width,'CMS overflow '+width);
      assert.deepEqual(await unobscuredTargets('.admin-side button,.admin-user>a'),[],'CMS menu hit targets '+width);
    }
    await screenshot('cms-desktop');
    await click('.back-button');
    for(const width of [320,390,820,1024,1440]){
      await viewport(width,1000);await evaluate('document.querySelector(".cms-list").scrollIntoView({block:"start",behavior:"instant"})');
      assert.equal(await evaluate('document.documentElement.scrollWidth'),width,'CMS list overflow '+width);
      assert.deepEqual(await unobscuredTargets('.cms-list-row>.icon-button'),[],'CMS row action hit targets '+width);
    }
    await viewport(390);await screenshot('cms-list-mobile');await click('[aria-label="Edit QA browser draft"]');

    const latest=(await request('works')).find(w=>w.id===created.id);await request('works/'+created.id,'PUT',{version:latest.version,data:{...entryData(latest),body:'Versi sesi lain'}});
    await fill('textarea[name=body]','Perubahan lokal belum tersimpan');await save();await waitFor('!!document.querySelector(".cms-recovery")','version conflict recovery');
    assert.equal(await evaluate('document.querySelector("textarea[name=body]").value'),'Perubahan lokal belum tersimpan');
    await evaluate('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async()=>{throw Error("Denied")}}})');
    await clickText('.cms-recovery button','Salin isian');await waitFor('!!document.querySelector(".cms-error textarea")','copy fallback');
    assert.match(await evaluate('document.querySelector(".cms-error textarea").value'),/Perubahan lokal belum tersimpan/);
    await navigate('/admin');await clickText('.admin-side button','Galeri & Karya');await click('[aria-label="Edit QA browser draft"]');
    await fill('textarea[name=body]','Isian setelah sesi berakhir');
    await evaluate('fetch("/api/auth/logout",{method:"POST"}).then(r=>r.ok)');await save();
    await waitFor('!!document.querySelector(".cms-recovery a[target=_blank]")','expired session recovery');
    assert.equal(await evaluate('document.querySelector("textarea[name=body]").value'),'Isian setelah sesi berakhir');
    await click('.cms-recovery a');let loginTarget;
    for(let i=0;i<100;i++){loginTarget=(await(await fetch(debugging+'/json/list')).json()).find(t=>t.type==='page'&&t.id!==target.id&&t.url===origin+'/admin/login');if(loginTarget)break;await pause(100);}
    assert.ok(loginTarget,'Recovery login opens a new tab');const loginPage=await connect(loginTarget);await loginForm(loginPage);
    loginPage.close();await page.call('Target.closeTarget',{targetId:loginTarget.id});await page.call('Page.bringToFront');
    await save();await waitFor('!!document.querySelector(".form-success")','save after reauthentication');
    assert.equal(await evaluate('document.querySelector("textarea[name=body]").value'),'Isian setelah sesi berakhir');
    assert.deepEqual(exceptions,[]);
    rmSync(path.join(results,'failure.png'),{force:true});
    console.log('PASS: Chrome responsive layouts, independent hit targets, keyboard menus, reduced motion, SSR/failed-image hero, filter history/return, lightbox/focus, real CMS login, uploads, validation, 409 recovery and reauthentication');
  }catch(error){if(page)try{await screenshot('failure');}catch{}throw error;}
  finally {
    if(heldUpload&&page)try{holdUploads=false;await page.call('Fetch.continueRequest',{requestId:heldUpload});await pause(200);}catch{}
    for(const connection of connections)connection.close();
    if(chrome){chrome.kill('SIGTERM');await new Promise(resolve=>{if(chrome.exitCode!==null)return resolve();chrome.once('exit',resolve);});}
    rmSync(profile,{recursive:true,force:true});
    // Restore only fixtures in the temporary integration database.
    const works=await request('works');
    for(const work of works){if(added.has(work.id)||work.slug==='qa-browser-draft')await request('works/'+work.id+'?version='+work.version,'DELETE');else if(originals.has(work.id))await request('works/'+work.id,'PUT',{version:work.version,data:entryData(originals.get(work.id))});}
    for(const media of await request('media'))if(!mediaBefore.has(media.id))await request('media/'+media.id,'DELETE');
  }
}
