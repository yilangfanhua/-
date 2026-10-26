// Accelerated 15-minute integration run. Invulnerability isolates long-run logic
// from bot skill; ordinary lethal collisions are covered in game.test.cjs.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../main.html'),'utf8');
const context=vm.createContext({Math,console});vm.runInContext(html.match(/<script id="game-core">([\s\S]*?)<\/script>/)[1],context);
const {Game,LIMITS}=context.CrystalGame,g=new Game(20261022);g.start();g.player.invuln=99999;
const counts={enemies:0,projectiles:0,particles:0,drops:0,chunks:0};
let choices=0,steps=0;
function evolve(){
 while(g.mode==='upgrade'){
  const preference=['orbit','arc','pulse','magnet','damage','count','rate','dart','range','speed','surge','magnetize','ward','restore'];
  const best=[...g.choices].sort((a,b)=>preference.indexOf(a.id)-preference.indexOf(b.id))[0];g.chooseUpgrade(best.id);choices++;
 }
}
const began=performance.now();
while(g.time<900&&steps++<12000){
 const p=g.player;
 let nearest=null,d=Infinity;
 for(const q of [...g.drops,...g.pickups]){if(g.consumed.has(q.id)||q.unlock>p.level)continue;const dd=Math.hypot(q.x-p.x,q.y-p.y);if(dd<d&&g.obstacles.every(o=>Math.hypot(o.x-q.x,o.y-q.y)>o.r+30)){nearest=q;d=dd;}}
 let dx=nearest?nearest.x-p.x:Math.cos(g.time*.03),dy=nearest?nearest.y-p.y:Math.sin(g.time*.03);
 const l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;
 for(const o of g.obstacles){const dd=Math.hypot(o.x-p.x,o.y-p.y),clear=dd-o.r-p.r;if(clear<55){dx+=(p.x-o.x)/dd*(55-clear)/15;dy+=(p.y-o.y)/dd*(55-clear)/15;}}
 g.step(.1,{x:dx,y:dy});evolve();
 counts.enemies=Math.max(counts.enemies,g.enemies.length);counts.projectiles=Math.max(counts.projectiles,g.projectiles.length);counts.particles=Math.max(counts.particles,g.particles.length);counts.drops=Math.max(counts.drops,g.drops.length);counts.chunks=Math.max(counts.chunks,g.world.cache.size);
}
assert.ok(g.boss,'boss spawned naturally at 900 seconds');assert.ok(choices>0,'collected resources and evolved during the run');
const bossStart=g.time;
while(g.mode==='playing'&&g.time<bossStart+240){const p=g.player,b=g.boss,d=Math.hypot(b.x-p.x,b.y-p.y);g.step(.1,d>210?{x:b.x-p.x,y:b.y-p.y}:{});evolve();}
assert.equal(g.won,true,'automatic weapons can defeat the boss');assert.equal(g.mode,'result');
g.continueEndless();assert.equal(g.mode,'playing');const enemies=g.enemies.length;g.spawnTimer=0;g.step(.1,{});assert.ok(g.enemies.length>enemies||enemies===LIMITS.enemies,'reinforcements return in endless');
assert.ok(counts.enemies<=LIMITS.enemies);assert.ok(counts.projectiles<=LIMITS.projectiles);assert.ok(counts.particles<=LIMITS.particles);assert.ok(counts.drops<=LIMITS.drops);assert.ok(counts.chunks<100);
console.log(JSON.stringify({passed:true,simulatedSeconds:Math.round(g.time),level:g.player.level,kills:g.kills,upgradeSelections:choices,bossFightSeconds:Math.round(g.time-bossStart),maxActive:counts,wallSeconds:((performance.now()-began)/1000).toFixed(2)},null,2));
