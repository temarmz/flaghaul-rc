'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const dist=path.resolve(__dirname,fs.existsSync(path.resolve(__dirname,'../dist/index.html'))?'../dist':'../docs');
require(path.join(dist,'sim.js'));
require(path.join(dist,'circuit.js'));
const track=GarageCircuit;

// Sweep the road, including the inside and outside lines, at 18 m/s and 60 Hz.
for(const lane of [-3,0,3]){
  let previous=0,peak=0;
  for(let step=0;step<track.length/.3;step++){
    const u=step*.3*track.line.length/track.length;
    const p=track.line[Math.floor(u)],q=track.line[(p.i+1)%track.line.length];
    const blend=k=>p[k]+(q[k]-p[k])*(u-p.i);
    const dx=blend('dx'),dz=blend('dz');
    const grade=track.slope(blend('x')+lane*dz,blend('z')-lane*dx,dx,dz);
    assert(Math.abs(grade-previous)<.012,'continuous grade on lane '+lane+' at '+u);
    previous=grade;
    peak=Math.max(peak,Math.abs(grade));
  }
  assert(peak>.25);
}

// Drive via inputs only. Vary lateral position, ramp choice and retaliation.
function run(style,advanced,model,layout){
  const sim=GarageSim.create(track);
  sim.reset(GarageSim.lineup(model));
  for(let i=0;i<layout;i++)sim.reset();
  const car=sim.cars[0];
  const ace={pickups:0,boosts:0,shots:0,hits:0,traps:0,maxDeficit:0};
  const stats={shots:0,duels:0,hits:0,bumps:0,traps:0,ace};
  const launched=new Set();
  for(let tick=0;tick<90*240&&sim.winner<0;tick++){
    const p=track.nearest(car.x,car.z),q=track.line[(p.i+3)%track.line.length];
    let lane=style%3-1;
    for(const j of track.jumps){
      const x=j.x-car.x,z=j.z-car.z,lead=x*p.dx+z*p.dz,side=x*p.dz-z*p.dx;
      if(lead>=-8&&lead<19&&Math.abs(side)<10)lane=style%2?-Math.sign(side)*2.8:side;
    }
    let tx=q.x+q.dz*lane,tz=q.z-q.dx*lane,jump=false;
    if(advanced){
      for(const v of sim.pickups){
        const dx=v.x-car.x,dz=v.z-car.z,lead=dx*p.dx+dz*p.dz;
        if(v.cooldown||v.type==='cannon'&&car.cannonReady||lead<3||lead>14||Math.hypot(dx,dz)>15)continue;
        tx=v.x;tz=v.z;
      }
      jump=sim.shots.some(s=>{
        const d=Math.hypot(s.x-car.x,s.z-car.z);
        return s.target===0&&d>4&&d<13;
      })||sim.hazards.some(h=>{
        const dx=h.x-car.x,dz=h.z-car.z,d=dx*p.dx+dz*p.dz;
        return h.owner!==0&&d>3&&d<7&&Math.abs(dx*p.dz-dz*p.dx)<2;
      });
    }
    const raw=Math.atan2(tx-car.x,tz-car.z)-car.yaw,error=Math.atan2(Math.sin(raw),Math.cos(raw));
    const gap=Math.min(...sim.cars.slice(1).map(b=>Math.hypot(b.x-car.x,b.z-car.z)));
    sim.step(1/90,{
      jump,throttle:Math.abs(error)>1&&car.speed>9?0:1,brake:Math.abs(error)>1.35&&car.speed>7,
      steer:Math.max(-1,Math.min(1,error*(advanced?2+style*.06:2.2))),boostUse:Math.abs(error)<.19,
      fire:style>=3&&gap<14&&tick%30===0,mine:style>=3&&gap<9,oil:style>=3&&gap<9&&car.mineCd<5
    });
    ace.maxDeficit=Math.max(ace.maxDeficit,(sim.scores[0]-sim.scores[3])*track.length);
    const locks=sim.cars.slice(1).map(b=>b.aimTarget).filter(i=>i>=0);
    assert.equal(new Set(locks).size,locks.length,'one bot per target');
    for(const e of sim.events.splice(0)){
      if(e.type==='fire'&&e.car>0&&e.from>0)stats.duels++;
      if(e.type==='boost'&&e.car>0)launched.add(e.car);
      if(e.car===3){
        if(e.type==='pickup'&&e.item==='cannon')ace.pickups++;
        if(e.type==='boost')ace.boosts++;
        if(e.type==='fire'&&e.from===0)ace.shots++;
        if(e.type==='mine'||e.type==='oil')ace.traps++;
      }
      if(e.type==='shotHit'&&e.car===0&&e.from===3)ace.hits++;
      if(e.type==='fire'&&e.from===0)stats.shots++;
      if(e.type==='shotHit'&&e.car===0)stats.hits++;
      if(e.type==='hit'&&e.from>=0&&(e.from===0||e.car===0))stats.bumps++;
      if(e.type.startsWith('trap')&&e.car===0)stats.traps++;
    }
  }
  assert.equal(launched.size,3,'every rival uses turbo');
  assert.notEqual(sim.winner,-1);
  return {...stats,winner:sim.winner};
}
const races=GarageSim.models.flatMap((_,model)=>Array.from({length:18},(_,i)=>run(i%6,false,model,Math.floor(i/6))));
const total=k=>races.reduce((sum,r)=>sum+r[k],0);
console.log('Circuit pressure',Object.fromEntries(['shots','duels','hits','bumps','traps'].map(k=>[k,total(k)])));
assert(races.filter(r=>r.winner!==0).length>=48,'full throttle alone should rarely win');
assert(total('duels')>total('shots'),'bots fight each other more than the lone human');
assert(total('shots')>0,'the player is still a valid rival');
// Aggression must survive the change of car without requiring the bots to
// land a shot on a specific opponent in every race.
for(const [model,{name}] of GarageSim.models.entries()){
  const group=races.slice(model*18,model*18+18);
  const count=key=>group.reduce((sum,r)=>sum+r[key],0);
  assert(count('hits')>=9&&count('bumps')>=30&&count('traps')>=15,name+' faces shots, body contact and traps');
  console.log(name, count('hits'), 'hits', count('bumps'), 'bumps', count('traps'), 'traps');
}
if(process.env.CIRCUIT_BALANCE==='1'){
  const results=GarageSim.models.map(({name},model)=>{
    const advanced=Array.from({length:18},(_,i)=>run(i+3,true,model,i%3));
    assert(advanced.some(r=>r.winner===3||r.ace.hits>0),'Shmel remains competitive');
    assert(advanced.reduce((sum,r)=>sum+r.duels,0)>advanced.reduce((sum,r)=>sum+r.shots,0));
    return {name,wins:advanced.filter(r=>r.winner===0).length};
  });
  console.table(results);
  const wins=results.map(r=>r.wins);
  assert(Math.min(...wins)>0&&Math.max(...wins)<18&&Math.max(...wins)-Math.min(...wins)<=5);
}
