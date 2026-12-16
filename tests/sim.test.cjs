'use strict';
const appDir=require('node:fs').existsSync(require('node:path').join(__dirname,'../dist/index.html'))?'../dist/':'../docs/';
const assert=require('node:assert/strict');
require(appDir+'sim.js');
const arena={height:()=>0,surface:()=>'concrete',obstacles:[],bounds:{x:26,z:22}};
const s=GarageSim.create(arena), dt=1/90;
const run=(steps, action={}, rem={})=>{for(let i=0;i<steps;i++)s.step(dt,action,rem);};
const park=(c,x,z,y=0)=>Object.assign(c,{x,z,y,yaw:0,vx:0,vz:0,vy:0,yawV:0,speed:0,aiDelay:Infinity});
function stage(){
  s.reset();park(s.cars[0],0,0);park(s.cars[1],12,14);
  park(s.cars[2],-12,14);park(s.cars[3],16,-16);run(1);
}
stage();
assert.equal(s.owner,0);assert.equal(s.hold,0);assert.equal(s.protection,2);
assert.equal(s.recover(),false);
run(90);park(s.cars[1],1.3,0);s.cars[1].vx=-3;run(1);
assert.equal(s.owner,0,'a real collision during immunity cannot transfer the flag');
park(s.cars[1],12,14);run(91);
assert.equal(s.protection,0);assert.ok(s.hold>2);
park(s.cars[0],0,0);park(s.cars[1],1.3,0);s.cars[1].vx=-5;run(1);
assert.equal(s.owner,1,'contact after two seconds transfers the flag');
assert.equal(s.hold,0);assert.equal(s.protection,2);
assert.equal(s.events.filter(e=>e.type==='steal').length,1);
park(s.cars[0],-14,-12);park(s.cars[1],8,8);
run(5399);assert.equal(s.winner,-1);run(1);assert.equal(s.winner,1);assert.equal(s.hold,60);
const tt=s.time;run(10);assert.equal(s.time,tt,'winner freezes the match');
stage();run(181);park(s.cars[1],0,-.8,1.3);s.cars[1].vy=-3;s.cars[1].grounded=false;
run(1);assert.equal(s.owner,1,'landing on the carrier can steal the flag');assert.ok(s.cars[1].vy>0);
stage();park(s.cars[0],0,-10);s.step(dt,{jump:true,throttle:1});
let peak=0;for(let i=0;i<140;i++){s.step(dt,{jump:true,throttle:i<25?1:0});peak=Math.max(peak,s.cars[0].y);}
assert.ok(peak>.9&&peak<2.6);assert.ok(s.cars[0].grounded);
assert.equal(s.events.filter(e=>e.car===0&&e.type==='jump').length,1,'holding jump must not auto-hop');
assert.ok(s.events.some(e=>e.type==='land'&&e.car===0));
stage();park(s.cars[0],0,-10);s.step(dt,{jump:true,throttle:1});
let tapPeak=0;for(let i=0;i<140;i++){s.step(dt,{throttle:i<25?1:0});tapPeak=Math.max(tapPeak,s.cars[0].y);}
assert.ok(tapPeak>1&&peak-tapPeak>.14&&peak-tapPeak<.38,'holding extends the ordinary jump slightly');
s.reset();
for(let i=0;i<220/dt && s.winner===-1;i++)s.step(dt,{});
assert.ok(s.winner>0,'unattended bots capture, contest and finish a match');
assert.ok(s.time>=60 && s.hold===60);
console.log('PASS: capture, protected contact, steal, exact win, landing steal, jump edge, bot match');
stage();run(900);
park(s.cars[1],1.3,0);run(1);const bank=s.scores[0];
assert.ok(bank>=9.99&&bank<10.02);
park(s.cars[0],-14,-12);park(s.cars[1],8,8);run(270);
park(s.cars[0],8,8.8);run(1);
assert.equal(s.owner,0);assert.equal(s.hold,bank);
assert.ok(s.scores[1]>=2.99&&s.scores[1]<3.02);
park(s.cars[0],2,-6);park(s.cars[1],16,8);
run(4499);assert.equal(s.winner,-1);run(1);assert.equal(s.winner,0);
assert.deepEqual(s.scores.map(Math.round),[60,3,0,0]);
console.log('PASS: split possessions add to an exact cumulative 60');
// Park cars for deterministic contacts but deploy every fixture through a real
// local or remote input. Leave the played clock, guard and score untouched.
for(const type of ['mine','oil']){
  for(const guarded of [true,false]){
    stage();if(!guarded)run(190);
    const rig=s.cars[1],victim=s.cars[0];park(rig,11,9);
    run(1,{}, {1:{[type]:true}});const trap=s.hazards[0];
    assert.ok(trap&&!trap.armed);assert.equal(trap.owner,1);assert.equal(trap.type,type);
    assert.ok(rig[type+'Cd']>7);
    park(rig,-11,11);park(victim,trap.x,trap.z);
    const holdBefore=s.scores[0];run(45);
    assert.ok(s.events.some(e=>e.type==='trap'+type&&e.car===0&&e.from===1&&e.flagResult===(guarded?'guarded':'dropped')));
    if(type==='mine')assert.ok(victim.vy>0);else assert.ok(victim.skid>0&&Math.abs(victim.yawV)>1);
    if(guarded){assert.equal(s.owner,0);assert.ok(s.scores[0]>holdBefore);}
    else{
      assert.equal(s.owner,-1);assert.equal(s.hold,0);
      assert.ok(s.events.some(e=>e.type==='drop' && e.car===0 && e.from===1));
      assert.ok(Math.hypot(s.flag.x-trap.x,s.flag.z-trap.z)<.5);
      const frozen=s.scores.slice();park(victim,s.flag.x,s.flag.z);run(35);
      assert.deepEqual(s.scores,frozen);assert.equal(s.owner,-1,'former carrier cannot insta-reclaim');
      park(s.cars[2],s.flag.x,s.flag.z);run(1);
      assert.equal(s.owner,2,'a different truck can pick up the dropped flag immediately');
      assert.equal(s.protection,2);
    }
  }
}
stage();run(1,{mine:true,oil:true});assert.equal(s.hazards.length,2);
run(4,{mine:true,oil:true});assert.equal(s.hazards.length,2,'held buttons do not spam tools');
run(1);run(1,{mine:true});assert.equal(s.hazards.length,2,'cooldown blocks new presses');
s.reset();assert.deepEqual(s.scores,[0,0,0,0]);assert.deepEqual(s.flag,{x:0,y:0,z:0});assert.equal(s.owner,-1);
assert.equal(s.hazards.length,0);assert.equal(s.time,0);assert.equal(s.events.length,0);
assert.ok(s.cars.every(c=>c.mineCd===0&&c.oilCd===0&&!c.boosting));
console.log('PASS: real deployment, trap effect, immunity, local drop and reclaim, cooldown, reset');
const remote={1:{},2:{},3:{}};
const net=GarageSim.create(arena), initially=net.cars.map(c=>[c.x,c.z]);
for(let i=0;i<180;i++)net.step(dt,{},{1:{},3:{}});
assert.deepEqual([net.cars[1].x,net.cars[1].z],initially[1]);
assert.ok(Math.hypot(net.cars[2].x-initially[2][0],net.cars[2].z-initially[2][1])>2,'missing remote slot runs AI');
net.step(dt/2,{}, {1:{jump:true,mine:true,oil:true},3:{}});
net.step(dt/2,{}, {1:{},3:{}});
assert.ok(['jump','mine','oil'].every(type=>net.events.some(e=>e.car===1&&e.type===type)),'remote press survives substep between packets');
for(let i=0;i<115;i++)net.step(dt,{}, {1:{throttle:1,steer:.25},3:{}});
assert.ok(Math.hypot(net.cars[1].x-initially[1][0],net.cars[1].z-initially[1][1])>1.5);
console.log('PASS: human remote commands, pause/AI fallback, remote action edges');
// The garage's designed take-off must launch a loaded suspension without the jump button.
global.window=global;
require(appDir+'arena.js');
const a=GarageSim.create(GarageArena), truck=a.cars[0];
const takeoff=GarageArena.jumps.find(j=>j.type==='kick'),axis=takeoff.a;
Object.assign(truck,{x:takeoff.x-Math.sin(axis)*8.2,z:takeoff.z-Math.cos(axis)*8.2,
  yaw:axis,vx:Math.sin(axis)*10,vz:Math.cos(axis)*10});
a.cars.slice(1).forEach((other,i)=>park(other,18+i*2,-17));
let alt=0,flight=0,longest=0;
for(let i=0;i<140;i++){a.step(dt,{throttle:1});alt=Math.max(alt,truck.y);
  flight=truck.grounded?0:flight+dt;longest=Math.max(longest,flight);}
assert.ok(alt>2.1&&longest>.28,'plywood ramp creates unassisted airtime');
assert.ok(a.events.some(e=>e.type==='land'&&e.car===0),'the truck settles after the jump');
console.log('PASS: garage plywood launch and landing');
function crossingFixture(){
  const race=GarageSim.create(GarageArena);
  race.cars.forEach((car,i)=>park(car,52,20+4*i));
  return race;
}
// Use the shipped item layout and the public inputs for every inventory change.
const courseItems=GarageArena.pickups;
const nitro=courseItems.filter(p=>p.type==='boost'), cannons=courseItems.filter(p=>p.type==='cannon');
assert.ok(nitro.length>=4&&cannons.length>=2);
const gear=crossingFixture(),driver=gear.cars[0];
const collectAt=(car,item)=>park(car,item.x,item.z,item.y);
for(let n=0;n<3;n++){
  collectAt(driver,nitro[n]);gear.step(dt,{},remote);
  assert.equal(driver.boostCharges,n+1);
  assert.equal(driver.boosting,false,'collection stores the charge');
}
collectAt(driver,nitro[3]);gear.step(dt,{},remote);
assert.equal(driver.boostCharges,3);assert.equal(gear.pickups.find(p=>p.id===nitro[3].id).cooldown,0);
park(driver,0,-13);gear.step(dt/2,{boostUse:true},remote);gear.step(dt/2,{},remote);
assert.equal(driver.boostCharges,2);assert.ok(driver.boosting&&driver.speed>8);
gear.step(dt,{boostUse:true},remote); // pressing during an active boost cannot waste a second charge
for(let i=0;i<184;i++)gear.step(dt,{},remote);
assert.equal(driver.boostCharges,2);assert.equal(driver.boostTime,0);
gear.step(dt,{},remote);gear.step(dt,{boostUse:true},remote);assert.equal(driver.boostCharges,1);
collectAt(driver,cannons[0]);gear.step(dt,{},remote);assert.equal(driver.cannonReady,true);
collectAt(driver,cannons[1]);gear.step(dt,{},remote);
assert.equal(gear.pickups.find(p=>p.id===cannons[1].id).cooldown,0,'a full socket leaves the next cannon for others');
park(driver,0,-13);
for(let i=0;i<12*90;i++)gear.step(dt,{},remote);
assert.equal(gear.pickups.find(p=>p.id===cannons[0].id).cooldown,0,'the cannon respawns');
assert.equal(gear.pickups.find(p=>p.id===nitro[0].id).cooldown,0,'the boost respawns');
gear.reset();assert.equal(gear.cars[0].boostCharges,0);assert.equal(gear.cars[0].cannonReady,false);
assert.ok(gear.pickups.every(p=>p.cooldown===0));assert.equal(gear.shots.length,0);
// A player can tap with empty inventory and tap again one rendered frame
// later after crossing a pickup. The controller emits two independent pulses.
for(const [field,item,eventType] of [['boostUse',nitro[0],'boost'],['fire',cannons[0],'fire']]){
  const trial=crossingFixture(),car=trial.cars[0];
  if(field==='fire'){
    trial.step(dt,{fire:true},remote);
    collectAt(car,item);trial.step(dt,{fire:true},remote);
  }else{
    collectAt(car,item);trial.step(dt,{boostUse:true},remote);
    trial.step(dt,{boostUse:true},remote);
  }
  assert.equal(trial.events.filter(e=>e.type===eventType&&e.car===car.id).length,1,
    'the available ability responds to the second adjacent '+field+' pulse');
}
const prediction=crossingFixture(),copy=prediction.cars[0];
collectAt(copy,cannons[0]);prediction.step(dt,{},remote);
collectAt(copy,nitro[0]);prediction.step(dt,{},remote);
const detached={...copy,wheelY:copy.wheelY.slice()},before=JSON.stringify(prediction);
prediction.previewDrive(detached,{jump:true,boostUse:true,fire:true,throttle:1},.09);
assert.equal(JSON.stringify(prediction),before);
assert.equal(detached.cannonReady,true);assert.equal(detached.boostCharges,1);
assert.ok(detached.y<copy.y+.1,'prediction alone cannot launch the truck');
park(copy,0,-13);prediction.step(dt,{jump:true},remote);
const lifted={...copy,wheelY:copy.wheelY.slice()},released={...copy,wheelY:copy.wheelY.slice()};
prediction.previewDrive(lifted,{jump:true},.12);prediction.previewDrive(released,{},.12);
assert.ok(lifted.y>released.y+.03,'prediction preserves an already-confirmed held jump');
const tierItem=courseItems.find(p=>GarageArena.height(p.x,p.z)-GarageArena.height(p.x,p.z,-Infinity)>2);
assert.ok(tierItem,'the published layout offers a pickup inside a crossing');
const under=GarageArena.height(tierItem.x,tierItem.z,-Infinity),over=GarageArena.height(tierItem.x,tierItem.z);
const layered=crossingFixture();
park(layered.cars[0],tierItem.x,tierItem.z,tierItem.y===over?under:over);
layered.step(dt,{},remote);assert.equal(layered.pickups.find(p=>p.id===tierItem.id).cooldown,0);
collectAt(layered.cars[0],tierItem);layered.step(dt,{},remote);
assert.ok(layered.pickups.find(p=>p.id===tierItem.id).cooldown>0,'item is picked up on its own level');

function equipCannon(race,car){
  collectAt(car,cannons[0]);race.step(dt,{},remote);assert.equal(car.cannonReady,true);
}
function advance(race,n,input={}){for(let i=0;i<n;i++)race.step(dt,input,remote);}
for(const guard of [true,false]){
  const race=crossingFixture(),[gun,closer,carrier]=race.cars;
  equipCannon(race,gun);park(gun,0,-9);park(closer,3.8,-9);park(carrier,0,0);
  race.step(dt,{},remote);assert.equal(race.owner,carrier.id);
  if(!guard)advance(race,182);
  assert.equal(gun.aimTarget,carrier.id,'opponent carrying the flag takes precedence');
  // No hard lock snaps the turret on acquisition, so allow it to slew.
  advance(race,45);assert.ok(Math.abs(gun.turretYaw)<.04);
  race.step(dt/2,{fire:true},remote);race.step(dt/2,{},remote);
  assert.equal(gun.cannonReady,false);assert.equal(race.shots.length,1);
  assert.equal(race.shots[0].target,carrier.id);
  advance(race,50);assert.equal(race.shots.length,0);
  assert.equal(race.events.filter(e=>e.type==='fire').length,1);
  assert.ok(race.events.some(e=>e.type==='shotHit'&&e.car===carrier.id&&e.from===gun.id&&e.flagResult===(guard?'guarded':'dropped')));
  assert.equal(race.owner,guard?carrier.id:-1);assert.ok(carrier.skid>1 && carrier.grip===.19 && Math.abs(carrier.yawV)>1,'oil skid on impact');
}
const lock=crossingFixture(),[gun,near,far]=lock.cars;
equipCannon(lock,gun);park(gun,-5,2);park(near,2,2);park(far,-5,12);
lock.step(dt,{},remote);assert.equal(lock.owner,-1);assert.equal(gun.aimTarget,near.id);
const initialYaw=gun.turretYaw;advance(lock,15);
assert.ok(Math.abs(gun.turretYaw-initialYaw)>.1,'turret visibly turns toward the nearest truck');
advance(lock,45);assert.ok(Math.abs(gun.turretYaw-Math.PI/2)<.04);
park(gun,0,0);lock.step(dt,{},remote);assert.equal(lock.owner,0);assert.equal(gun.aimTarget,near.id);

const chaseShot=crossingFixture(),[shooter,runner]=chaseShot.cars;
equipCannon(chaseShot,shooter);park(shooter,0,-8);park(runner,0,0);
advance(chaseShot,65);runner.yaw=Math.PI/2;runner.vx=9;
for(let f=0;f<40;f++)chaseShot.step(dt,{fire:f===0},{...remote,1:{throttle:1}});
assert.ok(chaseShot.events.some(e=>e.type==='shotHit'&&e.car===runner.id),'short-range guidance follows a moving opponent');

// A transverse shot in the viaduct passes under the deck. A shot aimed from
// the same floor to the top is stopped by its underside.
const viaduct=GarageArena.crossings.find(j=>j.type==='viaduct');
for(const level of [0,viaduct.h]){
  const race=crossingFixture(),[gun,victim]=race.cars;
  equipCannon(race,gun);
  park(gun,viaduct.x-2,viaduct.z);park(victim,viaduct.x+2,viaduct.z,level);
  Object.assign(race.flag,{x:victim.x,y:level,z:victim.z});
  advance(race,65);race.step(dt,{fire:true},remote);advance(race,90);
  assert.equal(race.shots.length,0);
  assert.equal(race.events.some(e=>e.type==='shotHit'&&e.car===victim.id),level===0);
}
// The open service lane at the far wall gives a stationary target a clear
// 40 m line. The same launch must miss when the driver steers out of it.
for(const dodge of [false,true]){
  const race=crossingFixture(),[gun,victim]=race.cars, lane=GarageArena.bounds.z-4;
  equipCannon(race,gun);park(gun,-20,lane);park(victim,20,lane);victim.yaw=Math.PI;
  Object.assign(race.flag,{x:victim.x,y:0,z:victim.z});
  advance(race,65);race.step(dt,{fire:true},remote);
  for(let i=0;i<165;i++)race.step(dt,{}, {...remote,1:{throttle:dodge&&i>=38?1:0}});
  assert.equal(race.shots.length,0);
  assert.equal(race.events.some(e=>e.type==='shotHit'&&e.car===victim.id),!dodge,
    dodge?'crossing the line late evades a distant orb':'a long shot reaches a stationary flag carrier');
}
const bots=crossingFixture(),botDriver=bots.cars[2];
collectAt(botDriver,nitro[0]);bots.step(dt,{},remote);
collectAt(botDriver,cannons[0]);bots.step(dt,{},remote);
park(botDriver,0,-13);botDriver.aiDelay=0;
park(bots.cars[1],0,0);
for(let f=0;f<360;f++)bots.step(dt,{}, {1:{},3:{}});
assert.ok(['boost','fire'].every(type=>bots.events.some(e=>e.type===type&&e.car===botDriver.id)),'a bot activates both collected abilities');
console.log('PASS: charge inventory, finite respawn, held inputs, tiered pickups, turret targeting, shot impact and shielding');
for(const bridge of GarageArena.crossings){
  const {x,z,w,l,h}=bridge;
  for(const upper of [true,false]){
    const race=crossingFixture(),car=race.cars[0];
    const axis=upper?'z':'x',span=upper?l:w;
    park(car,x-(upper?0:w/2+5),z-(upper?l/2+5:0));
    car.yaw=upper?0:Math.PI/2;
    const start=car[axis];let peak=0;
    for(let i=0;i<600&&car[axis]-start<span+10;i++){
      race.step(dt,{throttle:1},remote);peak=Math.max(peak,car.y);
    }
    assert.ok(car[axis]-start>=span+10,bridge.type+' route is clear from entrance to exit');
    assert.ok(upper?peak>=h-.1:peak<.25,'truck follows the intended tier');

    // Drop and retrieve through ordinary drive inputs, with a second car
    // occupying the opposite tier at exactly the same map coordinates.
    const contest=crossingFixture(),[carrier,rig,challenger]=contest.cars;
    const tier=upper?h:0,other=upper?0:h,type=upper?'mine':'oil';
    Object.assign(contest.flag,{x,z,y:tier});park(carrier,x,z,other);
    contest.step(dt,{},remote);assert.equal(contest.owner,-1,'flag cannot be collected through deck');
    park(carrier,x,z,tier);contest.step(dt,{},remote);assert.equal(contest.owner,0);
    park(carrier,x,z,other);park(rig,x,z+1.77,tier);
    contest.step(dt,{}, {...remote,1:{[type]:true}});
    assert.equal(contest.hazards[0].y,tier);park(rig,45,20);
    for(let i=0;i<195;i++)contest.step(dt,{},remote);
    assert.equal(contest.owner,0,'armed trap cannot hit through deck');
    assert.equal(contest.hazards[0].hits,0);
    park(carrier,x,z,tier);contest.step(dt,{},remote);
    assert.equal(contest.owner,-1);assert.equal(contest.flag.y,tier);
    park(challenger,x,z,other);contest.step(dt,{},remote);assert.equal(contest.owner,-1);
    park(challenger,x,z,tier);contest.step(dt,{},remote);assert.equal(contest.owner,2);

    // Ask an unattended bot to retrieve a stationary flag from the other route.
    const chase=crossingFixture(),bot=chase.cars[2];
    park(bot,x,z+(upper?0:-l/2-1));bot.aiDelay=0;bot.yaw=upper?Math.PI/2:0;
    Object.assign(chase.flag,{x,z,y:tier});
    for(let i=0;i<2400&&chase.owner<0;i++)chase.step(dt,{},{1:{},3:{}});
    assert.equal(chase.owner,2,'bot reaches '+bridge.type+' flag on '+(upper?'deck':'floor'));
  }
  const lowZ=z+l*(2.65/h*bridge.approach-.5),roof=GarageArena.ceiling(x,lowZ,0);
  const race=crossingFixture(),car=race.cars[0];park(car,x,lowZ);
  let peak=0;for(let i=0;i<100;i++){race.step(dt,{jump:i===0},remote);peak=Math.max(peak,car.y);}
  assert.ok(peak>.25 && peak+1.64<=roof,'jump hits underside of low approach beam');
  assert.equal(car.grounded,true);
}
console.log('PASS: both decks and underpasses, overhead contact, tier-correct traps, flags and bot pursuit');
// A truck hit by another driver beside a low approach must still be able to leave.
const trappedAt=[];
for(const bridge of GarageArena.crossings){
  const name=bridge.type, isTunnel=name==='tunnel', heading=isTunnel?Math.PI/2:0;
  const x=bridge.x+(isTunnel?-bridge.w/2-.05:-.40);
  const z=bridge.z+(isTunnel?-bridge.l/2+3.67:bridge.l/2-5.55);
  const race=crossingFixture(),[truck,other]=race.cars;
  const dx=Math.sin(heading),dz=Math.cos(heading);
  park(truck,x,z);truck.yaw=heading+Math.PI;
  park(other,x-5*dx,z-5*dz);other.yaw=heading;
  let startX,startZ,blocked=false;
  for(let f=0;f<6*90;f++){
    if(f===225){startX=truck.x;startZ=truck.z;}
    race.step(dt,{throttle:f>=225?1:0},{...remote,1:{throttle:f<99?1:-1}});
    const roof=GarageArena.ceiling(truck.x,truck.z,truck.y);
    if(roof<GarageArena.height(truck.x,truck.z,truck.y)+1.65)blocked=true;
  }
  assert.ok(race.events.some(e=>e.type==='hit'&&e.car===0&&e.from===1),name+' trucks made contact');
  if(blocked || (startX-truck.x)*dx+(startZ-truck.z)*dz<2)trappedAt.push(name);
}
assert.deepEqual(trappedAt,[],'both trucks can drive away after being pushed against a low approach');
console.log('PASS: side impacts at both low approaches leave the exit clear');
// End-to-end balance: a 12 Hz "keyboard" driver sees only truck positions, makes
// digital steering/throttle decisions, and never writes to the simulation state.
function driveMatch(config,model=0){
  const sim=GarageSim.create(GarageArena);
  sim.reset(GarageSim.lineup(model));
  const clip=(v,l,h)=>Math.max(l,Math.min(v,h));
  const [rx,rz,dir,top]=config||[];
  let inp={},headingTarget=null,steals=0,peakHold=0,firstWonBy=-1;
  for(let f=0;f<60*230&&sim.winner===-1;f++){
    if(config&&f%5===0){
      const car=sim.cars[0],leader=sim.cars[sim.owner],mine=sim.owner===0;
      let tx=sim.flag.x,tz=sim.flag.z;
      if(mine){
        if(sim.protection>.95){
          if(!headingTarget)headingTarget=[car.x+Math.sin(car.yaw)*12,car.z+Math.cos(car.yaw)*12];
          [tx,tz]=headingTarget;
        }else{
          const th=Math.atan2(car.z/rz,car.x/rx)+dir*.59;
          tx=rx*Math.cos(th);tz=rz*Math.sin(th);
        }
      }else{
        headingTarget=null;
        if(leader){
          const lead=clip((Math.hypot(leader.x-car.x,leader.z-car.z)-1.6)/14,0,.95);
          tx=leader.x+leader.vx*lead;tz=leader.z+leader.vz*lead;
        }
      }
      const raw=Math.atan2(tx-car.x,tz-car.z)-car.yaw;
      const err=Math.atan2(Math.sin(raw),Math.cos(raw));
      const danger=sim.cars.slice(1).some(b=>Math.hypot(b.x-car.x,b.z-car.z)<6);
      inp={steer:Math.abs(err*1.9)<.22?0:Math.sign(err),
        throttle:Math.abs(err)>1.65&&car.speed>7?0:(car.speed<top||!mine?1:0),
        brake:Math.abs(err)>1.3&&car.speed>9,
        mine:danger&&mine&&car.mineCd<=0,oil:danger&&car.mineCd>3&&car.oilCd<=0};
    }
    sim.step(1/60,inp);
    if(sim.owner===0)peakHold=Math.max(peakHold,sim.hold);
    for(const ev of sim.events.splice(0)){
      if(ev.type==='capture'&&firstWonBy===-1)firstWonBy=ev.car;
      if(ev.type==='steal')steals++;
    }
  }
  return {winner:sim.winner,seconds:Math.round(sim.time),steals,bestPlayerHold:Math.round(peakHold),firstWonBy};
}
const idleMatch=driveMatch(null);
assert.ok(idleMatch.winner>0 && idleMatch.steals>=1,'real arena AI contests and completes an idle match');
const routeShapes=[[.68,.67],[.62,.62],[.58,.59]].map(([x,z])=>[GarageArena.bounds.x*x,GarageArena.bounds.z*z]);
const playerMatch=driveMatch([...routeShapes[0],-1,14.5]);
assert.equal(playerMatch.winner,0,'ordinary keyboard driving can rack up a winning score');
assert.ok(playerMatch.steals>=1,'this route wins despite a real contest');
console.log('PASS: input-only garage matches',{idleMatch,playerMatch});
if(process.env.GARAGE_BALANCE==='1'){
  for(const [model,{name}] of GarageSim.models.entries()){
    let wins=0;
    for(const d of [1,-1])for(const shape of routeShapes)for(const top of [14.5,17]){
      const res=driveMatch([...shape,d,top],model);
      if(res.winner===0)wins++;
    }
    console.log(name,wins,'player wins in 12 configurations (230 s match budget).');
    assert.ok(wins>=5,'different plausible driving lines should lead to wins');
  }
}
