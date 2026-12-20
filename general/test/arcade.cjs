const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),{pathToFileURL}=require('url'),path=require('path');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true,args:['--no-sandbox']});
for(const [w,h] of [[1440,900],[1024,768],[390,844]]){
const p=await browser.newPage({viewport:{width:w,height:h}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(pathToFileURL(path.resolve('general/web/index.html')).href);if(await p.locator('#tutorialDialog').isVisible())await p.locator('#tutorialClose').click();
if(!await p.locator('#rosterInput').isVisible())await p.locator('.roster-manage>summary').click();
await p.locator('#rosterInput').fill(Array.from({length:20},(_,i)=>(i+1)+'\tDemo '+(i+1)).join('\n'));await p.locator('#saveRoster').click();
if(await p.locator('#rosterInput').isVisible())await p.locator('.roster-manage>summary').click();
await p.locator('.app-settings>summary').click();await p.locator('#themeChoice').selectOption('arcane');await p.locator('#effectsChoice').check();await p.locator('.app-settings>summary').click();
await p.locator('#groupValue').fill('4');
await p.locator('[data-play-mode=wheel]').click();await p.screenshot({path:'preview-'+w+'.png',fullPage:true});
await p.locator('#generateGroup').click();await p.locator('#missionReveal[data-play=wheel]').waitFor({state:'visible'});assert.equal(await p.locator('.group-card').count(),4);let original=await p.evaluate(()=>JSON.stringify(result.groups));await p.screenshot({path:'wheel-'+w+'.png'});await p.locator('#missionReveal').waitFor({state:'hidden',timeout:7500});assert.equal(await p.evaluate(()=>JSON.stringify(result.groups)),original);assert.equal(await p.locator('.arcade-highlight').count(),1);
await p.locator('[data-play-mode=snake]').click();await p.locator('[data-tab=duty]').click();await p.locator('#generateDuty').click();await p.locator('#missionReveal[data-play=snake]').waitFor({state:'visible'});await p.screenshot({path:'snake-'+w+'.png'});original=await p.evaluate(()=>JSON.stringify(result));await p.locator('.roll-dice').click();await p.waitForTimeout(1500);assert.match(await p.locator('.fx-status').innerText(),/ช่อง|เส้นชัย/);await p.locator('.fx-skip').click();assert.equal(await p.evaluate(()=>JSON.stringify(result)),original);assert.ok(await p.locator('.day-card').count()>0);
await p.reload();assert.equal(await p.locator('[data-play-mode=snake]').getAttribute('aria-pressed'),'true');await p.emulateMedia({reducedMotion:'reduce'});await p.locator('[data-tab=group]').click();await p.locator('#generateGroup').click();assert.equal(await p.locator('#missionReveal').isVisible(),false);
assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);assert.deepEqual(errors,[]);console.log('PASS',w,h,'wheel, snake roll, skip, unchanged results, persistence, reduced motion, responsive');await p.close()}
await browser.close()})().catch(e=>{console.error(e);process.exit(1)});
