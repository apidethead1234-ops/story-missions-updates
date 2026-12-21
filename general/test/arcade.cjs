const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright-core');
const flavor=process.argv[2]||'general',priv=flavor==='private',stem=priv?'StoryMissions':'StoryMissionsGeneral',oldVersion='10708',base=fs.mkdtempSync(path.join(os.tmpdir(),'story179-')),dir=path.resolve('general'),updateFile=priv?'StoryMissions.kruupdate.b64':'StoryMissionsGeneral.kruupdate.b64',override=path.join(base,priv?'update-url.txt':'general-update-url.txt'),exe=path.join(base,'app.exe'),env={...process.env,LOCALAPPDATA:path.join(base,'appdata')};
const root=path.join(env.LOCALAPPDATA,'KruApidet',stem),app=path.join(root,stem+'.html'),marker=path.join(root,stem+'_UpdateStatus.js');
function launch(){execFileSync(exe,['--check-update-once'],{env,timeout:60000,windowsHide:true})}
async function closeTutorial(p){if(await p.locator('#tutorialDialog').isVisible())await p.locator('#tutorialClose').click()}
async function ensureRoster(p){if(!await p.locator('#rosterInput').isVisible())await p.locator('.roster-manage>summary').click()}
async function checkXlsx(p,id){const pending=p.waitForEvent('download');await p.locator(id).click();const dl=await pending;assert.match(dl.suggestedFilename(),/\.xlsx$/);const f=await dl.path(),b=fs.readFileSync(f);assert.equal(b.readUInt32LE(0),0x04034b50);assert.ok(b.includes(Buffer.from('xl/worksheets/sheet1.xml')));assert.ok(b.includes(Buffer.from('Demo Student')));assert.ok(b.includes(Buffer.from('inlineStr')))}
async function runUI(p,label){
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)});p.on('dialog',d=>d.accept());p.setDefaultTimeout(12000);
 await closeTutorial(p);
 await p.evaluate(()=>{state.rooms=[{id:'test178',name:'ทดสอบ',students:Array.from({length:12},(_,i)=>({id:'roll:'+(i+1),roll:String(i+1),name:'Demo Student '+(i+1)})),history:[]}];state.selected='test178';persist();renderRoom();toggleTab('group')});
 await p.locator('#revealQuick').click();await p.locator('#absenceOpen').click();await p.locator('#absenceList input').first().check();await p.locator('#absenceSave').click();
 await p.locator('#groupValue').fill('3');await p.locator('#generateGroup').click();
 assert.equal(await p.locator('#missionReveal').isVisible(),false);assert.equal(await p.evaluate(()=>result.groups.flatMap(g=>g.members).length),11);assert.ok(await p.evaluate(()=>!result.groups.flatMap(g=>g.members).some(s=>s.roll==='1')));
 await p.locator('#projectResult').click();assert.equal(await p.locator('#classroomProjector').isVisible(),true);await p.locator('#projectNext').click();assert.match(await p.locator('#projectCounter').innerText(),/2 \/ 3/);await p.locator('#projectAll').click();assert.equal(await p.locator('#projectGrid article').count(),3);await p.locator('#projectClose').click();
 await checkXlsx(p,'#exportXlsx');await p.locator('#undoLatest').click();assert.equal(await p.evaluate(()=>room().history.length),0);await p.reload();await closeTutorial(p);assert.equal(await p.evaluate(()=>room().history.length),0);assert.equal(await p.evaluate(()=>Object.values(room().absences||{}).flat().length),1);assert.equal(await p.evaluate(()=>result),null);
 await p.locator('[data-tab=duty]').click();await p.locator('#week').fill('2026-12-21');await p.locator('#absenceOpen').click();await p.locator('#absenceDate').fill('2026-12-21');await p.locator('#absenceDate').dispatchEvent('change');await p.locator('#absenceList input').nth(1).check();await p.locator('#absenceSave').click();await p.locator('#generateDuty').click();
 assert.ok(await p.evaluate(()=>result.rows.filter(r=>r.date==='2026-12-21').every(r=>r.members.every(s=>s.roll!=='2'))));
 const old=await p.evaluate(()=>result.id);await p.locator('#generateDuty').click();await p.locator('#saveResult').click();assert.notEqual(await p.evaluate(()=>result.id),old);await p.locator('#undoLatest').click();assert.equal(await p.evaluate(()=>room().history.filter(h=>h.type==='duty')[0].id),old);
 await p.locator('[data-tab=history]').click();await p.locator('#historyDuty').click();await p.locator('#historyStatistics').click();assert.equal(await p.locator('#statsList .student-stat').count(),12);await checkXlsx(p,'#statsXlsx');await p.locator('#statsClose').click();await checkXlsx(p,'#historyXlsx');
 await p.locator('[data-tab=group]').click();await p.locator('#revealFull').click();if(await p.locator('#motionToggle').getAttribute('aria-pressed')==='false')await p.locator('#motionToggle').click();
 for(const mode of ['theme','wheel','snake','blade','spell','fortune']){
   await p.locator('[data-play-mode='+mode+']').click();await p.locator('#generateGroup').click();
   await p.locator('#missionReveal').waitFor({state:'visible'});
   assert.equal(await p.locator('#missionReveal').getAttribute('data-play'),mode);
   const saved=await p.evaluate(()=>JSON.stringify(result.groups)), eligible=await p.evaluate(()=>result.groups.flatMap(g=>g.members).length);
   assert.ok(eligible===10||eligible===11);
   if(mode!=='theme'){
    assert.equal(await p.locator('#drawProgress').innerText(),'จัดเข้ากลุ่มแล้ว 0 / '+eligible+' คน');
    await p.locator('#drawNext').click();
    await p.locator('#drawGroups li').first().waitFor({state:'visible',timeout:5000});
    assert.equal(await p.locator('#drawGroups li').count(),1);
    assert.match(await p.locator('#drawProgress').innerText(),new RegExp('1 / '+eligible));
    const actual=await p.locator('#drawGroups li').first().textContent();
    assert.ok(!actual.includes('Demo Student 1 ')); assert.notEqual(actual,'1 · Demo Student 1');
    assert.ok(await p.evaluate(()=>{const t=document.querySelector('#drawGroups li').textContent,card=document.querySelector('#drawGroups li').closest('article'),i=[...document.querySelectorAll('#drawGroups article')].indexOf(card);return result.groups[i].members.some(s=>fmt(s)===t)}));
    if(mode==='fortune'){
     await p.locator('#drawAuto').click();await p.waitForFunction(n=>document.querySelectorAll('#drawGroups li').length===n,eligible,{timeout:35000});
     assert.ok(await p.evaluate(n=>{const names=[...document.querySelectorAll('#drawGroups li')].map(x=>x.textContent);return new Set(names).size===n},eligible));
     await p.locator('#drawNext').click();
    }else await p.locator('.fx-skip').click();
   }else await p.locator('.fx-skip').click();
   await p.locator('#missionReveal').waitFor({state:'hidden'});
   assert.equal(await p.evaluate(()=>JSON.stringify(result.groups)),saved);
   console.log('PASS individual '+mode+' '+label);
 }
 await p.locator('#revealQuick').click();
 assert.equal(await p.evaluate(()=>{let s=room().students,history=[],weeks=20;for(let i=0;i<weeks;i++){let w=C.dateAdd('2026-01-05',i*7),x=C.dutySchedule(s,w,[0],[1],2,history);history.unshift({type:'duty',...x})}const c=new Map(s.map(x=>[x.id,0]));C.dutyRounds(history).forEach(r=>r.members.forEach(x=>c.set(x.id,c.get(x.id)+1)));return Math.max(...c.values())-Math.min(...c.values())<=1}),true);
 assert.ok(await p.evaluate(()=>{try{C.dutySchedule(room().students,'2026-12-21',[0],[1],2,[],Math.random,null,{'2026-12-21':room().students.map(s=>s.id)});return false}catch(e){return true}}));
 for(const width of [390,768,1280]){await p.setViewportSize({width,height:900});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width)}
 if(priv){await p.evaluate(()=>{room().name='ม.2/1';persist();renderRoom();toggleTab('duty')});await p.locator('#week').fill('2026-12-28');await p.locator('#generateDuty').click();assert.equal(await p.evaluate(()=>result.rows.length),1);assert.equal(await p.evaluate(()=>result.rows[0].periodEnd),6);assert.equal(await p.evaluate(()=>result.rows[0].period),5)}
 assert.deepEqual(errors,[]);console.log('PASS '+label+' individual games, attendance, fairness 20 weeks, no eligible, stats, XLSX, undo incl duty replacement, persistent data, projector, theme/wheel/snake, responsive 390/768/1280');
}
(async()=>{fs.mkdirSync(env.LOCALAPPDATA);fs.copyFileSync(path.join(dir,'web/StoryMissions_General_v1.7.8.exe'),exe);fs.writeFileSync(override,'offline\n');launch();assert.match(fs.readFileSync(marker,'utf8'),new RegExp(oldVersion));
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const old=await browser.newPage({reducedMotion:'reduce'});await old.goto(pathToFileURL(app).href);await closeTutorial(old);await ensureRoster(old);const roster=Array.from({length:12},(_,i)=>(i+1)+'\tDemo Student '+(i+1)).join('\n');await old.locator('#rosterInput').fill(roster);await old.locator('#saveRoster').click();await old.locator('#groupValue').fill('3');await old.locator('#generateGroup').click();const h=await old.evaluate(()=>room().history.length);assert.equal(h,1);
 const pinned='https://raw.githubusercontent.com/'+process.env.GITHUB_REPOSITORY+'/'+process.env.GITHUB_SHA+'/general/'+updateFile;
 // Test exact signed package using a local sidecar after an offline launch. Network stage for the public repo.
 if(priv){fs.writeFileSync(path.join(base,'StoryMissions.kruupdate'),Buffer.from(fs.readFileSync(path.join(dir,updateFile),'utf8').replace(/^KASM64V1\s*/,'') ,'base64'));}else fs.writeFileSync(override,pinned+'\n');
 launch();assert.match(fs.readFileSync(marker,'utf8'),/10709/);
 await old.waitForFunction(()=>document.querySelector('.footer')?.textContent.includes('v1.7.9'),null,{timeout:60000});assert.equal(await old.evaluate(()=>room().history.length),h);assert.equal(await old.evaluate(()=>room().students.length),12);console.log('PASS actual Windows old signed build -> new update, Edge reload preserves existing roster/history');
 await old.close();const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',acceptDownloads:true});await p.goto(pathToFileURL(app).href);await runUI(p,'Windows');await p.close();
 // Validate direct new .exe baseline independently.
 const current=path.join(base,'current.exe'),env2={...env,LOCALAPPDATA:path.join(base,'newdata')};fs.mkdirSync(env2.LOCALAPPDATA);fs.copyFileSync(path.join(dir,'web/StoryMissions_General_v1.7.9.exe'),current);execFileSync(current,['--check-update-once'],{env:env2,timeout:60000,windowsHide:true});assert.match(fs.readFileSync(path.join(env2.LOCALAPPDATA,'KruApidet',stem,stem+'_UpdateStatus.js'),'utf8'),/10709/);console.log('PASS direct new signed executable');
 if(!priv){let server=http.createServer((req,res)=>{const name=req.url.split('?')[0].replace(/^\//,'')||'index.html';if(!['index.html','sw.js','icon-192.png','icon-512.png','manifest.webmanifest'].includes(name)){res.writeHead(404);return res.end()}const b=fs.readFileSync(path.join(dir,'web',name));res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.js')?'application/javascript':name.endsWith('.png')?'image/png':'application/json','Cache-Control':'no-store'});res.end(b)});await new Promise(r=>server.listen(0,'127.0.0.1',r));try{const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',acceptDownloads:true});const web=await ctx.newPage();await web.goto('http://127.0.0.1:'+server.address().port+'/');await web.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:30000});await runUI(web,'PWA online');await ctx.setOffline(true);await web.reload({waitUntil:'domcontentloaded'});assert.ok(await web.evaluate(()=>room().history.length>0));await ctx.setOffline(false);console.log('PASS PWA cached offline reload and data preservation');await ctx.close()}finally{server.close()}}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
