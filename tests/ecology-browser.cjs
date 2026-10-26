const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const out=path.join(__dirname,'artifacts');fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:900},offline:true});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.join(__dirname,'../main.html')).href);await page.click('#start');
 await page.evaluate(()=>{
  const g=Undercrystal.game;g.spawnTimer=999;g.player.buffs.magnet=18;g.player.upgrades.magnet=4;
  g.pickups=[{id:'testmetal',x:90,y:0,r:9,metal:'shield',unlock:1,phase:0},{id:'testfragment',x:0,y:90,r:4,value:1,unlock:1,phase:0}];
 });
 await page.waitForTimeout(500);
 assert.equal(await page.evaluate(()=>Undercrystal.game.pickups[0].x),90);
 assert.ok(await page.evaluate(()=>Undercrystal.game.pickups[1].y)<90);
 await page.keyboard.down('KeyD');
 try{await page.waitForFunction(()=>Undercrystal.game.player.shields===2,null,{timeout:5000});}
 catch(e){console.error(await page.evaluate(()=>({mode:Undercrystal.game.mode,x:Undercrystal.game.player.x,y:Undercrystal.game.player.y,time:Undercrystal.game.time,shields:Undercrystal.game.player.shields,pickups:Undercrystal.game.pickups.slice(0,2),hidden:document.hidden})));await page.screenshot({path:path.join(out,'ecology-pickup-debug.png')});throw e;}
 await page.keyboard.up('KeyD');
 assert.equal(await page.evaluate(()=>Undercrystal.game.player.shields),2,'touch pickup worked');
 const lairs=await page.evaluate(()=>{
  const g=Undercrystal.game,found={};for(let y=-10;y<=10;y++)for(let x=-10;x<=10;x++){const l=g.world.chunk(x,y).lair;if(l&&!found[l.kind])found[l.kind]=l;}return found;
 });
 for(const kind of ['spider','frog']){
  assert.ok(lairs[kind]);await page.evaluate(l=>{
   const g=Undercrystal.game;g.enemies=[];g.effects=[];g.defeatedLairs.clear();g.player.x=l.x+120;g.player.y=l.y;g.player.invuln=999;g.player.upgrades={dart:1};g.time=180;g.spawnTimer=999;g.loadArea();
   for(const c of g.chunks)if(c.lair&&c.lair.id!==l.id)g.defeatedLairs.add(c.lair.id);
  },lairs[kind]);
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(id=>Undercrystal.game.enemies.filter(e=>e.lairId===id).length,lairs[kind].id),1);
  await page.evaluate(id=>{const e=Undercrystal.game.enemies.find(e=>e.lairId===id);e.state='walk';e.timer=0;},lairs[kind].id);
  await page.waitForFunction(({id,state})=>Undercrystal.game.enemies.some(e=>e.lairId===id&&e.state===state),{id:lairs[kind].id,state:kind==='frog'?'leapwarn':'webwarn'});
  await page.screenshot({path:path.join(out,'ecology-'+kind+'-warning.png')});
  await page.waitForFunction(type=>Undercrystal.game.effects.some(e=>e.kind===type),kind==='frog'?'landing':'webpatch');
  await page.screenshot({path:path.join(out,'ecology-'+kind+'-ability.png')});
  await page.evaluate(id=>{const g=Undercrystal.game,e=g.enemies.find(e=>e.lairId===id),q=g.freePoint(e.x+150,e.y,g.player.r+8);if(q){g.player.x=q.x;g.player.y=q.y;}e.hp=0;},lairs[kind].id);
  await page.waitForTimeout(150);assert.ok(await page.evaluate(id=>Undercrystal.game.defeatedLairs.has(id),lairs[kind].id));
  assert.ok(await page.evaluate(()=>Undercrystal.game.drops.some(d=>d.metal)));
 }
 await page.evaluate(()=>{
  const g=Undercrystal.game;g.player.x=0;g.player.y=0;g.loadArea();g.enemies=[];g.effects=[];g.time=600;
  Object.keys(CrystalGame.ANIMALS).forEach((k,i)=>{const a=i*Math.PI/8,r=210+(i%2)*60,e=g.makeEnemy(k,Math.cos(a)*r,Math.sin(a)*r,i%7);e.baseSpeed=0;e.timer=999;g.enemies.push(e);});
 });
 await page.waitForTimeout(600);await page.screenshot({path:path.join(out,'ecology-animals.png')});
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,minibosses:['spider','frog'],animals:16,browserErrors:errors,screenshots:out},null,2));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
