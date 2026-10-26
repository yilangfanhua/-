const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname, '../main.html'), 'utf8');
const core = html.match(/<script id="game-core">([\s\S]*?)<\/script>/);
assert.ok(core, 'main.html must contain the offline, DOM-independent game simulation');
const context = vm.createContext({ Math, console });
vm.runInContext(core[1], context);
const { World, Game, UPGRADES, METALS, LIMITS } = context.CrystalGame;
const fresh = () => { const g = new Game(42); g.start(); return g; };

test('all special minerals ignore both passive and temporary magnetic attraction',()=>{
 for(const metal of Object.keys(METALS)){
  const g=fresh();g.spawnTimer=999;g.player.upgrades.magnet=4;g.player.buffs.magnet=18;
  const item={id:'mineral',x:90,y:0,r:9,metal,unlock:1};g.pickups=[item];
  for(let i=0;i<8;i++)g.step(.1,{});
  assert.equal(item.x,90,metal+' stayed fixed');assert.ok(!g.consumed.has(item.id));
  g.player.x=70;g.step(.01,{});assert.ok(g.consumed.has(item.id),metal+' collected on contact');
 }
});
test('ordinary fragments remain magnetically attracted',()=>{
 const g=fresh();g.spawnTimer=999;g.player.buffs.magnet=18;const item={id:'fragment',x:90,y:0,r:4,value:1,unlock:1};g.pickups=[item];g.step(.1,{});assert.ok(item.x<90);
});
test('special environments generate stable, safe lairs for matching guardians',()=>{
 const w=new World(42),types=new Set();
 for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++){
  const c=w.chunk(x,y);if(!c.lair)continue;types.add(c.lair.kind);
  assert.ok(c.obstacles.every(o=>Math.hypot(o.x-c.lair.x,o.y-c.lair.y)>o.r+35));
  const before=JSON.stringify(c.lair);w.cache.delete(c.key);assert.equal(JSON.stringify(w.chunk(x,y).lair),before);
 }
 assert.ok(types.has('spider'));assert.ok(types.has('frog'));assert.ok(types.size>=6);
});
test('lair guardian spawns once, pauses, drops rewards, and stays defeated on revisit',()=>{
 const g=fresh();let lair;
 for(let y=-5;y<=5&&!lair;y++)for(let x=-5;x<=5&&!lair;x++)lair=g.world.chunk(x,y).lair;
 assert.ok(lair);g.player.x=lair.x+180;g.player.y=lair.y;g.player.invuln=999;g.loadArea();g.spawnTimer=999;g.step(.01,{});
 const guardian=g.enemies.find(e=>e.lairId===lair.id);assert.ok(guardian);assert.ok(guardian.guardian);assert.ok(guardian.maxHP>200);
 const timer=guardian.timer;g.pause();g.step(10,{});assert.equal(guardian.timer,timer);g.resume();
 guardian.hp=0;g.step(.01,{});assert.ok(g.defeatedLairs.has(lair.id));assert.ok(g.drops.some(d=>d.metal));
 g.enemies=[];g.spawnGuardians();assert.ok(!g.enemies.some(e=>e.lairId===lair.id));
});
test('all existing animals get faster with time while crystal speed stays constant',()=>{
 function distanceAt(time){const g=fresh();g.time=time;g.player.x=300;g.player.upgrades={};g.player.invuln=999;g.pickups=[];g.zones=[];g.obstacles=[];g.spawnTimer=999;
  const e=g.makeEnemy('rat',0,0,0);g.enemies=[e];g.step(.1,{});return Math.hypot(e.x,e.y);}
 assert.ok(distanceAt(900)>distanceAt(0)*1.5);
 const g=fresh();g.time=900;g.step(.1,{x:1});assert.ok(Math.abs(g.player.x-20.5)<.01);
});
test('biome animal pools include at least fourteen distinct species',()=>{
 const g=fresh(),seen=new Set();g.time=300;
 for(let biome=0;biome<7;biome++)for(let i=0;i<100;i++)seen.add(g.chooseAnimal(biome));
 assert.ok(seen.size>=14);for(const name of ['frog','rat','mole','bat','centipede'])assert.ok(seen.has(name));
});
test('frog leap locks a warned landing and avoids solid terrain',()=>{
 const g=fresh();g.player.x=160;g.obstacles=[{x:160,y:0,r:25}];const e=g.makeEnemy('frog',0,0,2,true);e.homeX=0;e.homeY=0;e.state='walk';e.timer=0;
 g.animalMotion(e,.01);assert.equal(e.state,'leapwarn');assert.ok(Math.hypot(e.landX-160,e.landY)>e.r+25);
 const landing=e.landX;g.player.x=-200;g.animalMotion(e,1.1);assert.equal(e.state,'leap');g.animalMotion(e,1);assert.equal(e.x,landing);assert.equal(e.state,'walk');
});
test('spider web patches slow without damage and expire only while playing',()=>{
 const g=fresh();g.player.invuln=0;g.effects=[{kind:'webpatch',x:0,y:0,r:62,life:1,max:6}];g.step(.1,{x:1});assert.ok(g.player.x<11);assert.equal(g.player.shields,1);
 g.pause();g.step(10,{});assert.equal(g.effects[0].life,.9);g.resume();for(let i=0;i<11;i++)g.step(.1,{});assert.ok(!g.effects.some(e=>e.kind==='webpatch'));
});
test('scaled charge warning distances cover the complete attack path',()=>{
 const g=fresh();g.time=900;
 for(const e of [{kind:'boss',state:'warn',timer:1.4},{kind:'charger',state:'warn',timer:.8},{kind:'spider',guardian:true,state:'webwarn',timer:1}]){
  const profile=g.chargeProfile(e);assert.ok(profile.distance>=profile.speed*profile.duration);
 }
 assert.ok(g.chargeProfile({kind:'boss',state:'warn',timer:1.4}).distance>984);
 assert.ok(g.chargeProfile({kind:'charger',state:'warn',timer:.8}).distance>396);
});
test('frog landing remains free when its starting position is close to rock',()=>{
 const g=fresh();g.player.x=100;g.obstacles=[{x:44.6,y:0,r:20}];const e=g.makeEnemy('frog',0,0,2,true);e.homeX=0;e.homeY=0;e.state='walk';e.timer=0;
 g.animalMotion(e,.01);assert.equal(e.state,'leapwarn');assert.ok(Math.hypot(e.landX-44.6,e.landY)>20+e.r);
});
test('a guardian killed over rock drops its touch-only mineral on accessible ground',()=>{
 const g=fresh();g.player.invuln=999;g.player.upgrades={};g.spawnTimer=999;g.pickups=[];g.obstacles=[{x:100,y:0,r:40}];
 const e=g.makeEnemy('frog',100,0,2,true);e.state='leap';e.hp=0;e.lairId='dead-frog';g.enemies=[e];g.step(.01,{});
 const mineral=g.drops.find(d=>d.metal);assert.ok(mineral);assert.ok(Math.hypot(mineral.x-100,mineral.y)>=40+g.player.r+mineral.r);
 g.player.x=mineral.x;g.player.y=mineral.y;g.step(.01,{});assert.ok(!g.drops.some(d=>d.id===mineral.id));
});

test('upgrade requirements are exactly ten times the original rounded costs',()=>{
 const g=fresh();
 for(const expected of [140,190,250,300,360,410,470,520,580,630]){
  assert.equal(g.player.nextXP,expected);
  g.gainXP(expected);while(g.mode==='upgrade')g.chooseUpgrade(g.choices[0].id);
 }
});
test('tenfold requirements preserve threshold boundaries, overflow and queued upgrades',()=>{
 const g=fresh();g.gainXP(139);assert.equal(g.player.level,1);assert.equal(g.mode,'playing');
 g.gainXP(1);assert.equal(g.player.level,2);assert.equal(g.player.xp,0);assert.equal(g.player.nextXP,190);
 g.chooseUpgrade(g.choices[0].id);g.gainXP(190+250+7);
 assert.equal(g.player.level,4);assert.equal(g.player.xp,7);assert.equal(g.pendingLevels,2);assert.equal(g.player.nextXP,300);
 while(g.mode==='upgrade')g.chooseUpgrade(g.choices[0].id);assert.equal(g.mode,'playing');
});

test('seeded chunks regenerate identically including negative coordinates', () => {
  const w = new World(32), a = JSON.stringify(w.chunk(-3, 2));
  w.cache.clear();
  assert.equal(JSON.stringify(w.chunk(-3, 2)), a);
  assert.notEqual(JSON.stringify(new World(33).chunk(-3, 2)), a);
  assert.equal(w.chunkAt(-1, -1).cx, -1);
});
test('all seven biomes exist and the spawn has resources and safe exits', () => {
  const w = new World(42), seen = new Set();
  for (let y=-12;y<=12;y++) for(let x=-12;x<=12;x++) seen.add(w.biomeAt(x*480+240,y*480+240));
  assert.equal(seen.size, 7);
  const blocks = [];
  for(let y=-1;y<=0;y++) for(let x=-1;x<=0;x++) blocks.push(...w.chunk(x,y).obstacles);
  assert.ok(blocks.every(o => Math.hypot(o.x,o.y) > o.r + 200));
  assert.ok(w.chunk(0,0).pickups.some(p=>Math.hypot(p.x,p.y)<160));
});
test('diagonal motion is normalized and release stops motion', () => {
  const a=fresh(),b=fresh(); a.step(.1,{x:1,y:0});b.step(.1,{x:1,y:1});
  assert.ok(Math.abs(Math.hypot(a.player.x,a.player.y)-Math.hypot(b.player.x,b.player.y))<.01);
  const x=a.player.x;a.step(.1,{});assert.equal(a.player.x,x);
});
test('swept collisions prevent tunneling and simultaneous hits consume one shield', () => {
  const g=fresh();g.player.invuln=0;g.obstacles=[{x:50,y:0,r:8,kind:'rock'}];g.player.speed=2000;
  g.move(.1,1,0);assert.equal(g.player.shields,0);assert.equal(g.mode,'playing');
  assert.ok(g.player.x<50);g.hurt('second');assert.equal(g.mode,'playing');
  g.player.invuln=0;g.hurt('硬质矿石');assert.equal(g.mode,'result');assert.equal(g.deathCause,'硬质矿石');
});
test('pause and level selection freeze time and temporary effects', () => {
  const g=fresh();g.collectMetal('magnet');g.pause();g.step(10,{x:1});
  assert.equal(g.time,0);assert.equal(g.player.buffs.magnet,18);
  g.resume();g.gainXP(1000);assert.equal(g.mode,'upgrade');
  const xp=g.player.xp;g.step(3,{});assert.equal(g.time,0);assert.equal(g.player.xp,xp);
  while(g.mode==='upgrade')g.chooseUpgrade(g.choices[0].id);
  assert.equal(g.pendingLevels,0);assert.equal(g.mode,'playing');
});
test('maxed upgrades do not appear, and exhausted pools still allow progression', () => {
  const g=fresh();for(const u of UPGRADES)g.player.upgrades[u.id]=u.max;
  g.gainXP(1000);assert.equal(g.mode,'upgrade');assert.ok(g.choices.length>0);
  assert.equal(g.choices.length,3);assert.equal(new Set(g.choices.map(u=>u.id)).size,3);
  assert.ok(g.choices.every(u=>!Number.isFinite(u.max)));
  g.chooseUpgrade(g.choices[0].id);assert.ok(['playing','upgrade'].includes(g.mode));
});
test('a full shield and exhausted pool still provide three distinct choices',()=>{
  const g=fresh();g.player.shields=3;for(const u of UPGRADES)if(Number.isFinite(u.max))g.player.upgrades[u.id]=u.max;
  g.gainXP(g.player.nextXP);assert.equal(g.choices.length,3);assert.equal(new Set(g.choices.map(u=>u.id)).size,3);
  assert.ok(g.choices.every(u=>u.id!=='restore'));
});
test('underground boss cannot be targeted or damaged',()=>{
 const g=fresh();g.startBoss();g.boss.state='burrow';g.boss.x=50;g.boss.y=0;
 const hp=g.boss.hp;g.hit(g.boss,100);assert.equal(g.boss.hp,hp);assert.equal(g.nearest(0,0,500),null);
});
test('hidden boss cannot steal arcs or intercept projectiles',()=>{
 const g=fresh();g.startBoss();g.boss.state='burrow';g.boss.timer=99;g.boss.x=100;g.boss.y=0;g.player.upgrades={arc:1};g.player.cooldowns.arc=0;
 const enemy={id:1,x:300,y:0,r:15,hp:100,maxHP:100,speed:0,kind:'beetle',biome:5,timer:100,flash:0,phase:0,state:'walk'};g.enemies=[enemy];g.step(.01,{});assert.ok(enemy.hp<100,'arc should select visible enemy');
 g.projectiles=[{x:80,y:0,vx:510,vy:0,r:4,life:1,damage:25,pierce:0,hit:new Set()}];g.step(.01,{});assert.equal(g.projectiles.length,1,'hidden boss cannot consume projectile');
});
test('retired dynamic drops do not accumulate in collection history',()=>{
 const g=fresh();g.pickups=[];g.spawnTimer=999;
 for(let i=0;i<100;i++){g.drops=[{id:'d'+i,x:0,y:0,r:4,value:0,unlock:1}];g.step(.01,{});}
 assert.equal(g.drops.length,0);assert.equal(g.consumed.size,0);
});
test('water and webs slow movement without consuming shield',()=>{
 const g=fresh();g.player.invuln=0;g.zones=[{x:0,y:0,r:100,kind:'water'}];g.step(.1,{x:1});
 assert.ok(g.player.x>0&&g.player.x<20.5);assert.equal(g.player.shields,1);
});
test('metal buffs expire fully and pause never catches up elapsed damage',()=>{
 const g=fresh();g.collectMetal('haste');g.player.invuln=999;
 for(let i=0;i<160;i++)g.step(.1,{});assert.equal(g.player.buffs.haste,0);
 g.pause();const t=g.time;g.step(300,{});g.resume();g.step(1/60,{});assert.ok(g.time-t<.02);
});
test('metals expire on simulation time, cap and convert excess to experience', () => {
  const g=fresh();g.collectMetal('magnet');g.step(1,{});assert.ok(g.player.buffs.magnet<18);
  for(let i=0;i<METALS.conduct.max;i++)g.collectMetal('conduct');
  assert.equal(g.player.metals.conduct,METALS.conduct.max);
  const before=g.player.xp;g.collectMetal('conduct');assert.ok(g.player.xp>before||g.pendingLevels>0);
  const h=fresh();assert.equal(h.player.metals.conduct,0);assert.equal(h.player.shields,1);
});
test('boss starts at fifteen minutes, clears local hard terrain and halts reinforcements', () => {
  const g=fresh();g.time=899.99;g.step(.02,{});assert.ok(g.boss);
  const count=g.enemies.length;g.spawnTimer=0;g.step(.1,{});assert.equal(g.enemies.length,count);
  assert.ok(g.obstacles.every(o=>Math.hypot(o.x-g.arena.x,o.y-g.arena.y)>g.arena.r+o.r));
  g.boss.hp=0;g.step(.01,{});assert.equal(g.mode,'result');assert.equal(g.won,true);
  g.continueEndless();assert.equal(g.mode,'playing');assert.equal(g.endless,true);assert.equal(g.boss,null);
});
test('continuing endless preserves cleared terrain and never traps player in a restored rock',()=>{
 const g=fresh();g.player.y=-300;g.loadArea();const rock=g.obstacles.find(o=>Math.hypot(o.x-g.player.x,o.y-g.player.y)<400);
 assert.ok(rock);g.startBoss();g.player.x=rock.x;g.player.y=rock.y;g.boss.hp=0;g.updateBoss(.01);g.continueEndless();
 assert.ok(g.obstacles.every(o=>Math.hypot(o.x-g.player.x,o.y-g.player.y)>o.r+g.player.r));
 const x=g.player.x;g.step(.1,{x:1});assert.ok(g.player.x>x);
});
test('each automatic weapon damages its intended targets',()=>{
 for(const weapon of ['dart','orbit','arc','pulse']){
  const g=fresh();g.obstacles=[];g.pickups=[];g.spawnTimer=999;g.player.upgrades={[weapon]:1};g.player.cooldowns[weapon]=0;
  const enemy={id:1,x:weapon==='orbit'?66:95,y:0,r:15,hp:500,maxHP:500,speed:0,kind:'beetle',biome:5,timer:100,flash:0,phase:0,state:'walk'};
  g.enemies=[enemy];for(let i=0;i<30;i++)g.step(1/60,{});assert.ok(enemy.hp<500,weapon+' dealt damage');
 }
});
test('active entities remain capped and far-away entities are recycled', () => {
  const g=fresh();g.player.invuln=99999;
  for(let i=0;i<1800;i++){g.step(1/30,{x:1});while(g.mode==='upgrade')g.chooseUpgrade(g.choices[0].id);}
  assert.ok(g.enemies.length<=LIMITS.enemies);assert.ok(g.projectiles.length<=LIMITS.projectiles);
  assert.ok(g.particles.length<=LIMITS.particles);assert.ok(g.world.cache.size<100);
});
