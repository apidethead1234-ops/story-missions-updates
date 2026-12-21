const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright-core');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const base=fs.mkdtempSync(path.join(process.env.RUNNER_TEMP,'story-general-')),exe=path.join(base,'StoryMissionsGeneral.exe'),override=path.join(base,'general-update-url.txt'),env={...process.env,LOCALAPPDATA:path.join(base,'appdata')};
 fs.mkdirSync(env.LOCALAPPDATA);
 fs.writeFileSync(exe,Buffer.from(fs.readFileSync('general/Windows-launcher.exe.b64','utf8'),'base64'));fs.writeFileSync(override,'offline\n');
 const root=path.join(env.LOCALAPPDATA,'KruApidet','StoryMissionsGeneral'),app=path.join(root,'StoryMissionsGeneral.html'),marker=path.join(root,'StoryMissionsGeneral_UpdateStatus.js');
 // Validate the current distribution independently before checking the older launcher's online transport.
 const currentPath=path.join(base,'Current-preflight.exe'),preflightData=path.join(base,'preflight');fs.mkdirSync(preflightData);
 fs.copyFileSync('general/web/StoryMissions_General_v1.7.7.exe',currentPath);
 execFileSync(currentPath,['--check-update-once'],{env:{...env,LOCALAPPDATA:preflightData},timeout:60000,windowsHide:true});
 assert.match(fs.readFileSync(path.join(preflightData,'KruApidet','StoryMissionsGeneral','StoryMissionsGeneral_UpdateStatus.js'),'utf8'),/10707/);
 console.log('PASS current general distribution signed baseline installation');
 const raw='https://raw.githubusercontent.com/apidethead1234-ops/story-missions-updates/main/general/StoryMissionsGeneral.kruupdate.b64';
 const localUpdate=fs.readFileSync('general/StoryMissionsGeneral.kruupdate.b64');
 try{const response=execFileSync('curl.exe',['--fail','--silent','--show-error','--max-time','12',raw],{maxBuffer:4000000});const decoded=Buffer.from(response.toString().replace(/^KASM64V1\s*/,''),'base64');console.log('DIAG raw data size',response.length,'version',decoded.readUInt32LE(8),'magic',decoded.subarray(0,8).toString(),'matches checkout',response.equals(localUpdate));}
 catch(e){console.log('DIAG raw download failed',String(e.message).slice(0,300))}
 
 const launch=()=>execFileSync(exe,['--check-update-once'],{env,timeout:60000,windowsHide:true});
 const ver=()=>fs.readFileSync(marker,'utf8').trim();
 launch();assert.equal(ver(),'window.KruApidetStoryGeneralUpdateVersion=10504;');assert.match(fs.readFileSync(app,'utf8'),/Windows ครูทั่วไป v1\.5\.4/);
 assert.equal(fs.existsSync(path.join(env.LOCALAPPDATA,'KruApidet','StoryMissions')),false);console.log('PASS offline real Windows baseline v1.5.4, isolated path and BCrypt');
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const p=await browser.newPage({reducedMotion:'reduce'});let errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(pathToFileURL(app).href);
 if(await p.locator('#tutorialDialog').isVisible())await p.locator('#tutorialClose').click();
 assert.equal(await p.locator('#rosterCount').innerText(),'0 คน');await p.locator('.roster-manage > summary').click();
 const roster=Array.from({length:12},(_,i)=>(i+1)+'\tDemo Student '+(i+1)).join('\n');
 await p.locator('#rosterInput').fill(roster);await p.locator('#saveRoster').click();assert.equal(await p.locator('#rosterCount').innerText(),'12 คน');
 await p.locator('#groupValue').fill('3');await p.locator('#generateGroup').click();assert.equal(await p.locator('.group-card').count(),3);
 const h=await p.evaluate(()=>room().history.length);assert.ok(h>=1);await p.locator('.roster-manage > summary').click();
 await p.locator('#autoSaveResults').uncheck();
 await p.locator('#groupValue').fill('4');await p.locator('#generateGroup').click();assert.equal(await p.locator('.group-card').count(),4);
 if(!(await p.locator('#rosterInput').isVisible()))await p.locator('.roster-manage > summary').click();
 const draft=roster+'\n13\tDraft Demo';await p.locator('#rosterInput').fill(draft);
 const before=await p.evaluate(()=>JSON.stringify(result.groups));
 fs.writeFileSync(path.join(root,'synthetic-data.txt'),'preserve-demo-data');
 fs.unlinkSync(override);
 for(let i=0;i<3&&ver()!=='window.KruApidetStoryGeneralUpdateVersion=10707;';i++){launch();if(ver()!=='window.KruApidetStoryGeneralUpdateVersion=10707;')await delay(8000)}
 if(ver()!=='window.KruApidetStoryGeneralUpdateVersion=10707;'){
  // The mutable main URL may be cached by GitHub's CDN after a release.
  // Test the exact SAME repository package through a content-addressed release URL;
  // do not accept a different payload or bypass code signature validation.
  const pinned=raw.replace('/main/','/'+process.env.GITHUB_SHA+'/');
  const freshResponse=execFileSync('curl.exe',['--fail','--silent','--show-error','--max-time','12',pinned],{maxBuffer:4000000});
  assert.deepEqual(freshResponse,localUpdate);
  console.log('NOTICE mutable update URL returned older content; testing exact signed package through same GitHub raw service, commit-pinned URL');
  fs.writeFileSync(override,pinned);
  for(let i=0;i<3&&ver()!=='window.KruApidetStoryGeneralUpdateVersion=10707;';i++){launch();if(ver()!=='window.KruApidetStoryGeneralUpdateVersion=10707;')await delay(4000)}
 }else console.log('PASS default update URL delivered v1.7.7');
 
 assert.equal(ver(),'window.KruApidetStoryGeneralUpdateVersion=10707;');
 const expected=Buffer.from(fs.readFileSync('general/StoryMissionsGeneral.kruupdate.b64','utf8').replace(/^KASM64V1\s*/,''),'base64');
 assert.deepEqual(fs.readFileSync(path.join(root,'current.kruupdate')),expected);assert.ok(fs.existsSync(path.join(root,'previous.kruupdate')));assert.equal(fs.readFileSync(path.join(root,'synthetic-data.txt'),'utf8'),'preserve-demo-data');
 await p.waitForFunction(()=>document.querySelector('.footer')?.textContent.includes('v1.7.7'),null,{timeout:60000});
 assert.equal(await p.locator('#rosterInput').inputValue(),draft);assert.equal(await p.evaluate(()=>room().students.length),12);assert.equal(await p.evaluate(()=>room().history.length),h);
 assert.equal(await p.evaluate(()=>JSON.stringify(result.groups)),before);console.log('PASS actual WinHTTP update and Edge forced reload preserve roster, history and unsaved draft/result');
 if(!(await p.locator('#rosterInput').isVisible()))await p.locator('.roster-manage > summary').click();
 await p.locator('#rosterInput').fill(roster);await p.locator('#saveRoster').click();
 await p.locator('[data-tab=duty]').click();
 for(const width of [390,768,1280]){
  await p.setViewportSize({width,height:900});
  for (const selector of ['#days .chip','#periods .chip']){
   const b=p.locator(selector).first(),before=await b.getAttribute('aria-pressed');
   assert.ok((await b.boundingBox()).height>=48);
   await b.click();assert.notEqual(await b.getAttribute('aria-pressed'),before);
   await b.click();assert.equal(await b.getAttribute('aria-pressed'),before);
   assert.ok(await b.evaluate(el=>getComputedStyle(el,'::before').content!=='none'));
  }
  await p.locator('#week').fill('2026-12-21'); assert.match(await p.locator('#weekRange').innerText(),/21/);
  assert.match(await p.locator('#daySelection').innerText(),/เลือก/);assert.match(await p.locator('#periodSelection').innerText(),/เลือก/);
  console.log('PASS readable manual day/period controls and week range at '+width+'px');
 }
 await p.emulateMedia({reducedMotion:'no-preference'});
 for(const theme of ['blade','arcane','toybox']){
  await p.locator('.app-settings summary').click();await p.locator('#themeChoice').selectOption(theme);await p.locator('#effectsChoice').check();
  if(theme==='arcane'){await p.locator('[data-tab=duty]').click();await p.locator('#generateDuty').click()}else{await p.locator('[data-tab=group]').click();await p.locator('#generateGroup').click()}
  await p.locator('#missionReveal').waitFor({state:'visible'});assert.equal(await p.locator('#missionReveal').getAttribute('data-fx'),theme);
  if(theme==='toybox')await p.locator('.fx-skip').click();
  await p.locator('#missionReveal').waitFor({state:'hidden',timeout:8000});
  assert.ok(await p.locator(theme==='arcane'?'.day-card':'.group-card').count()>0);
  console.log('PASS Edge theme reveal '+theme);
 }
 assert.deepEqual(errors,[]);
 await p.reload();assert.equal(await p.locator('#themeChoice').inputValue(),'toybox');
 await p.emulateMedia({reducedMotion:'reduce'});await p.locator('[data-tab=group]').click();await p.locator('#generateGroup').click();assert.equal(await p.locator('#missionReveal').isVisible(),false);console.log('PASS reduced motion, preferences and immediate result');
 // Authentic logo and deliberate opt-in when the device reduces motion.
 assert.equal(await p.locator('.kru-logo img').evaluate(el=>el.complete&&el.naturalWidth>0),true);
 assert.equal(await p.locator('#motionToggle').getAttribute('aria-pressed'),'false');
 await p.locator('#motionToggle').click();
 assert.equal(await p.locator('#motionToggle').getAttribute('aria-pressed'),'true');
 await p.locator('[data-play-mode=theme]').click();
 await p.locator('#generateGroup').click();await p.locator('#missionReveal').waitFor({state:'visible'});
 assert.notEqual(await p.locator('.fx-glyph').evaluate(el=>getComputedStyle(el).animationName),'none');
 await p.locator('.fx-skip').click();await p.locator('#missionReveal').waitFor({state:'hidden'});
 await p.locator('#motionToggle').click();await p.locator('#generateGroup').click();assert.equal(await p.locator('#missionReveal').isVisible(),false);
 console.log('PASS authentic logo, explicit reduced-motion override, skip and disable controls');
 // Existing history stays intact and the two list types never mix.
 if(await p.locator('#saveResult').isEnabled())await p.locator('#saveResult').click();
 await p.locator('[data-tab=duty]').click();await p.locator('#week').fill('2027-01-04');await p.locator('#generateDuty').click();
 if(await p.locator('#saveResult').isEnabled())await p.locator('#saveResult').click();
 const historyBefore=await p.evaluate(()=>JSON.stringify(room().history));
 const counts=await p.evaluate(()=>({group:room().history.filter(h=>h.type==='group').length,duty:room().history.filter(h=>h.type==='duty').length}));
 assert.ok(counts.group>0 && counts.duty>0);
 await p.locator('[data-tab=history]').click();
 for(const [id,type] of [['historyGroup','group'],['historyDuty','duty']]){
  await p.locator('#'+id).click();assert.equal(await p.locator('#'+id).getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('#historyList .history-row').count(),counts[type]);
  assert.equal(await p.locator('#historyList [data-history-type="'+type+'"]').count(),counts[type]);
  assert.ok((await p.locator('#'+id+'Count').innerText()).includes(String(counts[type])));
  await p.locator('#historyList .history-row').first().getByText('ดูผล',{exact:true}).click();assert.equal(await p.evaluate(()=>result.type),type);
 }
 assert.equal(await p.evaluate(()=>JSON.stringify(room().history)),historyBefore);
 await p.reload();await p.locator('[data-tab=history]').click();assert.equal(await p.locator('#historyDuty').getAttribute('aria-pressed'),'true');
 console.log('PASS separate history lists, counts, result reopening, existing history preserved and last tab restored');
// Review without jumping to the result panel: exact roll number, date, class filter.
 await p.locator('#historyGroup').click();
 assert.equal(await p.locator('.review-card').first().locator('details').getAttribute('open'),'');
 assert.ok(await p.locator('.review-card').first().locator('.review-student').count()>0);
 const reviewBefore=await p.evaluate(()=>JSON.stringify(room().history));
 await p.locator('#historySearch').fill('1');
 assert.ok(await p.locator('.review-hit').count()>0);
 assert.ok((await p.locator('.review-hit').allTextContents()).every(x=>x.startsWith('1 · ')));
 await p.locator('#historySearch').fill('Not A Student');
 assert.equal(await p.locator('.review-card').count(),0);
 await p.locator('#historyReset').click();assert.ok(await p.locator('.review-card').count()>0);
 await p.locator('#historyDuty').click();
 const firstDate=await p.evaluate(()=>room().history.filter(h=>h.type==='duty').sort((a,b)=>String(b.created).localeCompare(String(a.created)))[0].rows[0].date);
 await p.locator('#historyDate').fill(firstDate);
 assert.ok(await p.locator('.review-card').count()>0);
 assert.ok(await p.locator('.review-label').count()>0);
 await p.locator('#historyReset').click();
 for(const width of [390,768,1280]){await p.setViewportSize({width,height:900});assert.ok(await p.locator('#historyRoom').isVisible());assert.ok(await p.locator('#historySearch').isVisible());assert.ok(await p.locator('#historyDate').isVisible());assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2))}
 assert.equal(await p.evaluate(()=>JSON.stringify(room().history)),reviewBefore);
 assert.deepEqual(errors,[]);console.log('PASS inline history details, exact student number, no-match, date filters and responsive widths without changing history');
 
 launch();assert.equal(ver(),'window.KruApidetStoryGeneralUpdateVersion=10707;');console.log('PASS repeated online check');
 // Test current public executable too, independent user directory.
 const fresh=path.join(base,'fresh'),currentExe=path.join(base,'Current.exe');
 fs.mkdirSync(fresh);fs.copyFileSync('general/web/StoryMissions_General_v1.7.7.exe',currentExe);fs.writeFileSync(override,'offline');
 execFileSync(currentExe,['--check-update-once'],{env:{...env,LOCALAPPDATA:fresh},timeout:60000,windowsHide:true});
 assert.match(fs.readFileSync(path.join(fresh,'KruApidet','StoryMissionsGeneral','StoryMissionsGeneral_UpdateStatus.js'),'utf8'),/10707/);
 console.log('PASS current distributed EXE installs verified baseline v1.7.7'); 
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
