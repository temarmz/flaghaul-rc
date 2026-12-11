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
    assert.ok(s.events.some(e=>e.type==='trap'+type&&e.car===0&&e.from===1));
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
s.reset();assert.deepEqual(s.scores,[0,0,0,0]);assert.deepEqual(s.flag,{x:0,z:0});assert.equal(s.owner,-1);
assert.equal(s.hazards.length,0);assert.equal(s.time,0);assert.equal(s.events.length,0);
assert.ok(s.cars.every(c=>c.mineCd===0&&c.oilCd===0&&!c.boosting));
console.log('PASS: real deployment, trap effect, immunity, local drop and reclaim, cooldown, reset');
const padArena={...arena,pads:[{x:0,z:-5,w:3,l:2,yaw:0}]}, on=GarageSim.create(padArena), off=GarageSim.create(arena);
const remote={1:{},2:{},3:{}};
let seen=false;
for(let i=0;i<110;i++){
  on.step(dt,{throttle:1},remote);off.step(dt,{boost:true,throttle:1},remote);
  if(on.events.some(e=>e.type==='pad')){seen=true;break;}
  assert.equal(off.cars[0].boosting,false,'manual boost is unavailable');
}
assert.ok(seen&&on.cars[0].boosting&&on.cars[0].speed>off.cars[0].speed+3);
for(let i=0;i<175;i++)on.step(dt,{},remote);
assert.equal(on.events.filter(e=>e.type==='pad').length,1);assert.equal(on.cars[0].boosting,false);
const net=GarageSim.create(arena), initially=net.cars.map(c=>[c.x,c.z]);
for(let i=0;i<180;i++)net.step(dt,{},{1:{},3:{}});
assert.deepEqual([net.cars[1].x,net.cars[1].z],initially[1]);
assert.ok(Math.hypot(net.cars[2].x-initially[2][0],net.cars[2].z-initially[2][1])>2,'missing remote slot runs AI');
net.step(dt/2,{}, {1:{jump:true,mine:true,oil:true},3:{}});
net.step(dt/2,{}, {1:{},3:{}});
assert.ok(['jump','mine','oil'].every(type=>net.events.some(e=>e.car===1&&e.type===type)),'remote press survives substep between packets');
for(let i=0;i<115;i++)net.step(dt,{}, {1:{throttle:1,steer:.25},3:{}});
assert.ok(Math.hypot(net.cars[1].x-initially[1][0],net.cars[1].z-initially[1][1])>1.5);
console.log('PASS: automatic pads only, human remote commands, pause/AI fallback, remote action edges');
// The garage's designed take-off must launch a loaded suspension without the jump button.
global.window=global;
require(appDir+'arena.js');
const a=GarageSim.create(GarageArena), truck=a.cars[0], axis=.66;
Object.assign(truck,{x:-8.7-Math.sin(axis)*8.2,z:-6.2-Math.cos(axis)*8.2,
  yaw:axis,vx:Math.sin(axis)*10,vz:Math.cos(axis)*10});
a.cars.slice(1).forEach((other,i)=>park(other,18+i*2,-17));
let alt=0,flight=0,longest=0;
for(let i=0;i<140;i++){a.step(dt,{throttle:1});alt=Math.max(alt,truck.y);
  flight=truck.grounded?0:flight+dt;longest=Math.max(longest,flight);}
assert.ok(alt>2.1&&longest>.28,'plywood ramp creates unassisted airtime');
assert.ok(a.events.some(e=>e.type==='land'&&e.car===0),'the truck settles after the jump');
console.log('PASS: garage plywood launch and landing');
// End-to-end balance: a 12 Hz "keyboard" driver sees only truck positions, makes
// digital steering/throttle decisions, and never writes to the simulation state.
function driveMatch(config){
  const sim=GarageSim.create(GarageArena);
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
const playerMatch=driveMatch([19.1,14.4,1,14.5]);
assert.equal(playerMatch.winner,0,'ordinary keyboard driving can rack up a winning score');
assert.ok(playerMatch.steals>=1,'this route wins despite a real contest');
console.log('PASS: input-only garage matches',{idleMatch,playerMatch});
if(process.env.GARAGE_BALANCE==='1'){
  let wins=0;
  for(const d of [1,-1])for(const shape of [[23.4,18.3],[22,17.4],[19.1,14.4]])for(const top of [14.5,17]){
    const cfg=[...shape,d,top],res=driveMatch(cfg);
    console.log('route',JSON.stringify(cfg),JSON.stringify(res));if(res.winner===0)wins++;
  }
  assert.ok(wins>=5,'different plausible driving lines should lead to wins');
  console.log('Full route sweep:',wins,'player wins in 12 configurations (230 s match budget).');
}
