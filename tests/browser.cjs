// Run with PLAYWRIGHT_MODULE pointing to a local Playwright installation if needed.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
 const out=path.join(__dirname,'artifacts');fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-background-networking']});
 const context=await browser.newContext({viewport:{width:1440,height:900},offline:true});
 const page=await context.newPage(),errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
 await page.goto(pathToFileURL(path.join(__dirname,'../main.html')).href);
 await page.screenshot({path:path.join(out,'01-menu.png')});
 await page.click('#start');await page.waitForTimeout(300);
 await page.keyboard.down('KeyD');await page.waitForTimeout(600);await page.keyboard.up('KeyD');
 assert.ok(await page.evaluate(()=>Undercrystal.game.player.x)>50,'keyboard movement');
 await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>Undercrystal.game.mode),'paused');
 const frozen=await page.evaluate(()=>Undercrystal.game.time);await page.waitForTimeout(300);
 assert.equal(await page.evaluate(()=>Undercrystal.game.time),frozen,'pause freezes simulation');
 await page.click('#resume');await page.screenshot({path:path.join(out,'02-game.png')});
 await page.evaluate(()=>Undercrystal.game.gainXP(1000));await page.waitForTimeout(150);
 await page.screenshot({path:path.join(out,'03-upgrade.png')});
 while(await page.evaluate(()=>Undercrystal.game.mode)==='upgrade'){await page.locator('#cards button').first().click();await page.waitForTimeout(120);}
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));assert.equal(await page.evaluate(()=>Undercrystal.game.mode),'paused','blur pauses');
 await page.click('#resume');
 const biomes=await page.evaluate(()=>{
  const g=Undercrystal.game,found={};for(let y=-12;y<=12;y++)for(let x=-12;x<=12;x++){const px=x*480+240,py=y*480+240,b=g.world.chunkAt(px,py).biome;if(!found[b])found[b]={x:px,y:py};}return found;
 });
 assert.equal(Object.keys(biomes).length,7);
 for(const [id,pos]of Object.entries(biomes)){
  await page.evaluate(p=>{const g=Undercrystal.game;g.player.x=p.x;g.player.y=p.y;g.player.invuln=99;g.loadArea();},pos);
  await page.waitForTimeout(500);await page.screenshot({path:path.join(out,'biome-'+id+'.png')});
 }
 await page.evaluate(()=>{
  const g=Undercrystal.game;g.player.x=0;g.player.y=0;g.loadArea();g.time=450;g.player.level=18;g.player.xp=0;g.player.nextXP=1070;
  g.player.upgrades={dart:3,orbit:3,arc:3,pulse:2,damage:2,rate:2,count:2,magnet:2};g.player.metals={conduct:1,pierce:1,toxin:1};g.enemies=[];
  for(let i=0;i<38;i++){g.spawnEnemy();const e=g.enemies.at(-1);if(e){const a=i*2.4,r=180+(i%6)*48;e.x=Math.cos(a)*r;e.y=Math.sin(a)*r;}}
 });
 await page.waitForTimeout(500);await page.screenshot({path:path.join(out,'08-combat.png')});
 const frameTimes=await page.evaluate(()=>new Promise(resolve=>{const times=[];let last=performance.now();function f(now){times.push(now-last);last=now;if(times.length<60)requestAnimationFrame(f);else resolve(times);}requestAnimationFrame(f);}));
 frameTimes.sort((a,b)=>a-b);
 await page.evaluate(()=>{const g=Undercrystal.game;g.player.x=0;g.player.y=0;g.loadArea();g.time=899.99;});await page.waitForTimeout(200);
 assert.ok(await page.evaluate(()=>!!Undercrystal.game.boss));await page.screenshot({path:path.join(out,'04-boss-warning.png')});
 await page.waitForTimeout(2900);await page.screenshot({path:path.join(out,'05-boss.png')});
 await page.evaluate(()=>Undercrystal.game.boss.hp=0);await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>Undercrystal.game.won),true);await page.screenshot({path:path.join(out,'06-victory.png')});
 await page.click('#endless');assert.equal(await page.evaluate(()=>Undercrystal.game.endless),true);
 await page.evaluate(()=>{const g=Undercrystal.game;g.player.invuln=0;g.player.shields=0;g.hurt('浏览器测试碰撞');});await page.waitForTimeout(150);
 assert.equal(await page.locator('#resultcause').textContent(),'本局结束 · 浏览器测试碰撞');
 await page.click('#restart');assert.equal(await page.evaluate(()=>Undercrystal.game.player.level),1);assert.equal(await page.evaluate(()=>Undercrystal.game.player.shields),1);
 await page.keyboard.press('Escape');await page.click('#pausesettings');await page.uncheck('#shakeoption');await page.click('#closesettings');
 await page.reload();assert.equal(await page.evaluate(()=>Undercrystal.preferences.shake),false);assert.ok(await page.evaluate(()=>Undercrystal.records.wins)>=1);
 await page.setViewportSize({width:1024,height:768});await page.screenshot({path:path.join(out,'07-small-desktop.png')});
 assert.equal(requests.length,0,'no network dependencies');assert.deepEqual(errors,[],'no browser exceptions');
 console.log(JSON.stringify({passed:true,offline:true,browserErrors:errors,networkRequests:requests,biomes:Object.keys(biomes).length,medianFrameMs:frameTimes[30].toFixed(1),p95FrameMs:frameTimes[57].toFixed(1),screenshots:out},null,2));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
