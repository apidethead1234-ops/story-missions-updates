const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),https=require('node:https'),http=require('node:http'),os=require('node:os'),{pathToFileURL}=require('node:url'),{spawn,execFileSync}=require('node:child_process'),{chromium}=require('playwright-core');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(f,desc,ms=65000){let e;const t=Date.now();while(Date.now()-t<ms){try{const v=await f();if(v)return v}catch(err){e=err}await delay(200)}throw Error('TIMEOUT '+desc+(e?' '+e.message:''))}
const base=fs.mkdtempSync(path.join(process.env.RUNNER_TEMP||os.tmpdir(),'story-reconnect-'));
const dir=__dirname,keys=['general'];
const fixture=k=>fs.readFileSync(path.join(dir,k+'-candidate.b64'));
const phases={},hits={},bytes={};let server,webServer,browser;const kids=[];
const roster=Array.from({length:12},(_,i)=>(i+1)+'\tDemo Student '+(i+1)).join('\n');
const draft=roster+'\n13\tDraft not yet confirmed';
async function prepare(page){
 if(await page.locator('#tutorialDialog').isVisible())await page.locator('#tutorialClose').click();
 if(!await page.locator('#rosterInput').isVisible())await page.locator('.roster-manage>summary').click();
 await page.locator('#rosterInput').fill(roster);await page.locator('#saveRoster').click();assert.equal(await page.locator('#rosterCount').innerText(),'12 คน');
 await page.locator('#groupValue').fill('3');await page.locator('#generateGroup').click();
 assert.equal(await page.locator('.group-card').count(),3);let saved=await page.evaluate(()=>room().history.length);assert.ok(saved>=1);
 if(!await page.locator('#rosterInput').isVisible())await page.locator('.roster-manage>summary').click();
 await page.locator('#autoSaveResults').uncheck();
 await page.locator('#groupValue').fill('4');await page.locator('#generateGroup').click();
 if(!await page.locator('#rosterInput').isVisible())await page.locator('.roster-manage>summary').click();
 await page.locator('#rosterInput').fill(draft);
 const before={saved,groups:await page.evaluate(()=>JSON.stringify(result.groups))};
 return before
}
async function unchanged(p,before){
 assert.equal(await p.locator('#rosterInput').inputValue(),draft);
 assert.equal(await p.evaluate(()=>room().students.length),12);
 assert.equal(await p.evaluate(()=>room().history.length),before.saved);
 assert.equal(await p.evaluate(()=>JSON.stringify(result.groups)),before.groups);
 assert.equal(await p.evaluate(()=>!!result.saved),false)
}
function launch(k){
 const work=path.join(base,k);fs.mkdirSync(work,{recursive:true});
 const exe=path.join(work,k+'.exe');fs.copyFileSync(path.join(dir,k+'.exe'),exe);
 const env={...process.env,LOCALAPPDATA:path.join(work,'local')};fs.mkdirSync(env.LOCALAPPDATA);
 const stem='StoryMissionsGeneral';
 const override=path.join(work,'general-update-url.txt'),root=path.join(env.LOCALAPPDATA,'KruApidet',stem),marker=path.join(root,stem+'_UpdateStatus.js'),state=path.join(root,stem+'_NetworkStatus.js'),app=path.join(root,stem+'.html');
 fs.writeFileSync(override,'offline\n');
 execFileSync(exe,['--check-update-once'],{env,timeout:30000,windowsHide:true});
 const stamp=()=>fs.readFileSync(marker,'utf8');
 assert.match(stamp(),/10701/);assert.match(fs.readFileSync(app,'utf8'),/v1\.7\.1/);
 fs.writeFileSync(path.join(root,'synthetic-data.txt'),'preserved-'+k);
 // Offline launch must not need connectivity. Simulate established roster from the app while offline.
 return {k,exe,env,root,override,marker,state,app,stamp,old:fs.readFileSync(app)}
}
async function native(){
 server=https.createServer({pfx:fs.readFileSync(process.env.ARCADE_TEST_PFX),passphrase:process.env.ARCADE_TEST_PFX_PASSWORD},(req,res)=>{
  const k=req.url.slice(1);if(!keys.includes(k)){res.writeHead(404);return res.end()}
  const data=fixture(k);hits[k]=(hits[k]||0)+1;
  const phase=phases[k];
  if(phase==='cut'){
   // Actual socket termination after bytes reach WinHTTP. Declared Content-Length intentionally not fulfilled.
   res.writeHead(200,{'Content-Type':'text/plain','Content-Length':data.length,'Connection':'close'});
   res.write(data.subarray(0,8192));bytes[k]=8192;setTimeout(()=>res.socket?.destroy(),300);
  }else if(phase==='offline'){req.socket.destroy()}
  else{res.writeHead(200,{'Content-Type':'text/plain','Content-Length':data.length,'Connection':'close'});res.end(data)}
 });
 await new Promise((r,j)=>{server.on('error',j);server.listen(443,'::',r)});
 let cases=[];
 for(const k of keys){
  const c=launch(k);const p=await browser.newPage({reducedMotion:'reduce'});c.p=p;await p.goto(pathToFileURL(c.app).href);c.before=await prepare(p);cases.push(c);
  phases[k]='cut';hits[k]=0;fs.writeFileSync(c.override,'https://localhost/'+k+'\n');
 }
 for(const c of cases){let proc=spawn(c.exe,['--watch-update-only'],{env:c.env,windowsHide:true,stdio:'ignore'});kids.push(proc)}
 await Promise.all(cases.map(async c=>{
   await until(()=>hits[c.k]>=1&&/state:(2|5),retrySeconds:15/.test(fs.readFileSync(c.state,'utf8')),c.k+' mid-transfer rejection',30000);
   assert.equal(bytes[c.k],8192);assert.match(c.stamp(),/10701/);assert.deepEqual(fs.readFileSync(c.app),c.old);assert.equal(fs.existsSync(path.join(c.root,'previous.kruupdate')),false);await unchanged(c.p,c.before);
   console.log('PASS '+c.k+' actual WinHTTP connection dropped after 8192 bytes; v1.7.1 and unsaved work remain usable');
   phases[c.k]='offline';
 }));
 await Promise.all(cases.map(async c=>{
   await until(()=>hits[c.k]>=2&&/state:(2|5),retrySeconds:30/.test(fs.readFileSync(c.state,'utf8')),c.k+' offline retry',35000);
   assert.match(c.stamp(),/10701/);assert.deepEqual(fs.readFileSync(c.app),c.old);await unchanged(c.p,c.before);
   console.log('PASS '+c.k+' automatic 15s retry fails while disconnected; no forced reload');
   phases[c.k]='online';
 }));
 await Promise.all(cases.map(async c=>{
  await until(()=>/10702/.test(c.stamp())&&/state:3,retrySeconds:0/.test(fs.readFileSync(c.state,'utf8')),c.k+' reconnect automatic install',55000);
  assert.ok(hits[c.k]>=3);const expected=Buffer.from(fixture(c.k).toString().replace(/^KASM64V1\s*/,''),'base64');
  assert.deepEqual(fs.readFileSync(path.join(c.root,'current.kruupdate')),expected);
  assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(c.root,'previous.kruupdate'))).digest('hex'),fs.readFileSync(path.join(dir,'baseline.sha256'),'utf8').trim());
  assert.equal(fs.readFileSync(path.join(c.root,'synthetic-data.txt'),'utf8'),'preserved-'+c.k);
  await c.p.waitForFunction(()=>document.querySelector('.footer')?.textContent.includes('v1.7.2'),null,{timeout:35000});await unchanged(c.p,c.before);
  console.log('PASS '+c.k+' reconnect automatic 30s retry, BCrypt signed update, rollback package, Edge forced reload and all data preserved');
 }));
 for(const c of cases){await c.p.close()}
}
async function pwa(){
 let version='1.7.1',broken=false,attempts=0;
 const web=path.resolve(dir,'..','web');
 webServer=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost'),name=u.pathname==='/'?'index.html':u.pathname.slice(1);
  if(!['index.html','sw.js','manifest.webmanifest','icon-192.png','icon-512.png'].includes(name)){res.writeHead(404);return res.end()}
  let d=fs.readFileSync(path.join(web,name));if(name.endsWith('.html')||name.endsWith('.js'))d=Buffer.from(d.toString().replaceAll('1.7.1',version));
  const type=name.endsWith('.js')?'application/javascript':name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.png')?'image/png':'application/json';
  res.writeHead(200,{'Content-Type':type,'Content-Length':d.length,'Cache-Control':'no-store'});
  if(broken&&name==='index.html'&&version==='1.7.2'){attempts++;res.write(d.subarray(0,4096));return setTimeout(()=>res.socket?.destroy(),100)}
  res.end(d)
 });
 await new Promise(r=>webServer.listen(0,'127.0.0.1',r));
 const ctx=await browser.newContext({reducedMotion:'reduce'}),p=await ctx.newPage();await p.goto('http://127.0.0.1:'+webServer.address().port+'/');
 await p.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:25000});
 const before=await prepare(p);
 version='1.7.2';broken=true;
 if(!await p.locator('#webUpdateStatus').isVisible())await p.locator('.app-settings>summary').click();
 await p.locator('#webUpdateStatus').click();
 await until(()=>attempts>0,'PWA partial asset download',30000);
 await p.waitForFunction(()=>!document.querySelector('#webUpdateStatus')?.textContent.includes('กำลังอัปเดต'),null,{timeout:30000});
 await unchanged(p,before);assert.match(await p.locator('.footer').innerText(),/v1\.7\.1/);
 await ctx.setOffline(true);await p.reload({waitUntil:'domcontentloaded'});await unchanged(p,before);assert.match(await p.locator('.footer').innerText(),/v1\.7\.1/);
 console.log('PASS PWA partial install rejected; cached old page opens offline and draft survives reload');
 broken=false;await ctx.setOffline(false);await p.waitForFunction(()=>document.querySelector('.footer')?.textContent.includes('v1.7.2'),null,{timeout:60000});await unchanged(p,before);
 console.log('PASS PWA online event automatic safe activation and full data continuity');
 await ctx.close()
}
(async()=>{try{
 browser=await chromium.launch({channel:'msedge',headless:true});await native();await pwa();
}finally{for(const k of kids)k.kill();if(browser)await browser.close();server?.close();webServer?.close();}})().catch(e=>{console.error(e);process.exit(1)});
