const test=require('node:test');
const assert=require('node:assert/strict');
require('../docs/sim.js');
require('../docs/attic.js');

function run(model=0){
  const course=GarageAttic.createCourse();
  return course.createRun().reset([model]);
}
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const steer=delta=>Math.abs(delta)<.012?0:Math.sign(delta);

// Unit tests can start at an obstacle. A real retry must always go to the start.
function place(s,id,overrides={}){
  const {x,z,yaw}=GarageAttic.checkpoints[id];
  s.checkpoint=id;
  Object.assign(s.cars[0],{x,z,yaw,boostCharges:Number(id===4),cannonReady:id===5,...overrides});
}

function assertAtStart(s){
  const c=s.cars[0],start=GarageAttic.checkpoints[0];
  assert.equal(s.checkpoint,0);
  assert.deepEqual([c.x,c.z,c.yaw,c.y],[start.x,start.z,start.yaw,0]);
  assert.equal(c.grounded,true);
  assert.ok(s.time<.03,'only time since the restart counts');
  assert.equal(c.boostCharges,0);
  assert.equal(c.cannonReady,false);
  assert.equal(s.passed,0);
  assert.equal(s.opened.wall,false);
  assert.equal(s.bridge,0);
  assert.equal(s.remaining,0);
  assert.equal(s.ferry,'waiting');
  assert.equal(s.balance,0);
  assert.equal(s.climb,0);
  assert.equal(s.gateLift,0);
  assert.equal(s.winner,-1);
}

// Only keyboard inputs, including a full stop before each tight corner.
// The test never writes to the driver, physics or checkpoints.
function drive(sim,x,z,action=()=>({})){
  const c=sim.cars[0];
  for(let i=0;i<900;i++){
    const d=Math.hypot(x-c.x,z-c.z);
    if((d<.5&&Math.abs(c.speed)<.8)||sim.winner===0)return;
    const err=angle(Math.atan2(x-c.x,z-c.z)-c.yaw);
    const brake=d<.27+c.speed*c.speed/100||Math.abs(err)>.31;
    sim.step(1/60,{steer:steer(err),brake,throttle:brake?0:1,...action(c)});
    assert.equal(sim.falls,0,'fell at '+c.x+','+c.z+' en route to '+x+','+z);
    assert.equal(sim.timeouts,0,'timed out en route to '+x+','+z);
  }
  assert.fail('stuck at '+c.x+','+c.z+' en route to '+x+','+z);
}

function face(s,x,z){
  const c=s.cars[0];
  for(let i=0;i<180;i++){
    const delta=angle(Math.atan2(x-c.x,z-c.z)-c.yaw);
    s.step(1/60,{steer:steer(delta),brake:true});
    if(Math.abs(delta)<.035&&Math.abs(c.steer)<.1)return;
  }
  assert.fail('could not face '+x+','+z);
}

function waitFor(s,ready,seconds){
  for(let i=0;i<seconds*60&&!ready();i++)s.step(1/60,{brake:true});
  assert.ok(ready(),'mechanism not ready after '+seconds+'s at checkpoint '+s.checkpoint);
}

function openBridge(s){
  const c=s.cars[0];
  assert.equal(s.checkpoint,5);
  assert.equal(c.cannonReady,true);
  assert.equal(GarageAttic.targets.length,1);
  const target=GarageAttic.targets[0];
  face(s,target.x,target.z);
  assert.equal(c.aimTarget,0);
  s.step(1/60,{fire:true});
  assert.equal(c.cannonReady,false);
  assert.equal(s.shots.length,1);
  waitFor(s,()=>s.opened.wall,1);
  assert.ok(s.bridge<1);
  assert.equal(s.remaining,0,'clock must wait for the bridge to lower');
  waitFor(s,()=>s.bridge===1,1.5);
  assert.ok(s.remaining>GarageAttic.sprint.limit-.04&&s.remaining<=GarageAttic.sprint.limit);
}

// Follow the centre line with short taps of the arrow keys. The truck has
// to stay on its current deck even when the next turn is directly overhead.
function climbSpiral(s){
  const c=s.cars[0],p=GarageAttic.spiral;
  for(let i=0;i<60*25&&s.climb<.99;i++){
    const a=s.climb*p.arc+3/p.r;
    const dx=p.x+p.r*Math.sin(a)-c.x,dz=p.z-p.r*Math.cos(a)-c.z;
    const err=angle(Math.atan2(dx,dz)-c.yaw);
    s.step(1/60,{steer:steer(err),throttle:c.speed<8?1:0});
    assert.equal(s.falls,0,'fell at '+c.x+','+c.z+' on the spiral');
    assert.ok(Math.abs(c.y-s.climb*p.rise)<.3,'height should follow the turn');
  }
  assert.ok(s.climb>=.99,'spiral exit');
  assert.ok(c.y>=p.rise-.3);
}

for(let model=0;model<4;model++)test('complete the entire single route with '+GarageSim.models[model].name,t=>{
  const s=run(model),c=s.cars[0];
  const go=(...points)=>points.forEach(p=>drive(s,...p));
  assert.equal(s.cars.length,1);
  go([-72,32],[-59,18],[-59,4]);
  go([-60.6,-10.4],[-78.4,-13.6],[-80,-21],[-80,-31],[-78.4,-38.4],[-59,-40]);
  assert.equal(s.checkpoint,2);
  go([-13,-40,c=>({jump:c.x>-40.7})]);
  assert.equal(s.checkpoint,3);
  function cross(i,exit){
    const w=GarageAttic.weights[i];
    go([w.x,w.z-7.1]);
    face(s,w.x,exit);
    waitFor(s,()=>s.signals&(1<<i),w.period);
    go([w.x,exit]);
  }
  cross(0,-19.5);
  go([-16,-18],[-33,-17]);
  cross(1,10.7);
  assert.equal(s.passed,0b01111);
  go([-32,13.6],[-24,14.4]);
  cross(4,31);
  go([-22,39]);
  assert.equal(s.passed,0b11111);
  assert.equal(c.boostCharges,1);
  let apex=0;
  go([49,39,c=>{
    if(!c.grounded)apex=Math.max(apex,c.y);
    return {boostUse:c.x>=-11};
  }]);
  assert.ok(apex>7,'turbo jump should clear the high lip');
  openBridge(s);
  go([51,6],[78,2],[78,-18],[52,-20]);
  assert.equal(s.checkpoint,6);
  assert.ok(s.sprintTime>0&&s.sprintTime<GarageAttic.sprint.limit);
  assert.equal(s.remaining,0);
  t.diagnostic('Timed section: '+s.sprintTime.toFixed(2)+' s');
  go([15,-21.5,c=>({jump:c.x<37.7})],[13,-25]);
  face(s,13,-48);
  waitFor(s,()=>s.ferry==='boarding',4);
  go([13,-34]);
  waitFor(s,()=>s.ferry==='docked',4);
  go([25,-48]);
  assert.equal(s.checkpoint,7);
  go([45,-48]);
  waitFor(s,()=>s.balance===1,2);
  go([59,-48],[67,-53],[70,-53]);
  face(s,80,-53);
  climbSpiral(s);
  go([s.flag.x,s.flag.z]);
  assert.equal(s.winner,0);
  assert.equal(s.falls,0);
  assert.equal(s.timeouts,0);
  assert.deepEqual(s.events.filter(e=>e.type==='checkpoint').map(e=>e.number),[1,2,3,4,5,6,7]);
  const time=s.clearTime;
  assert.ok(time>0);
  s.step(.2,{throttle:1});
  assert.equal(s.time,time);
  assert.equal(s.recover(),false);
  s.reset([model]);
  assertAtStart(s);
});

test('the first shelf rises to the beam, which descends to the jump approach',()=>{
  const course=GarageAttic.createCourse();
  for(const [x,z,height] of [[-60,-12,0],[-80,-20,2.6],[-80,-26,1.3],[-80,-32,0]]){
    assert.ok(Math.abs(course.height(x,z)-height)<.01);
  }
});

test('the full ribbon width supports tyres, even in tight concave bends',()=>{
  const course=GarageAttic.createCourse();
  for(const road of course.roads){
    if(road.type==='bridge'||road.type==='slider')continue;
    for(const [[x,z],[a,b]] of road.sections){
      for(const t of [.1,.5,.9]){
        const u=x+t*(a-x),v=z+t*(b-z);
        assert.notEqual(course.height(u,v),course.voidY,'hole at '+u+','+v);
      }
    }
  }
});

test('a passed weight cannot strike again until the restart',()=>{
  const s=run(),w=GarageAttic.weights[0];
  place(s,3,{x:w.x,z:w.z+2.7,speed:14});
  s.step(1/90,{throttle:1});
  assert.equal(s.passed,1);
  place(s,3,{x:w.x,z:w.z,speed:0});
  for(let i=0;i<90*w.period;i++)s.step(1/90);
  assert.equal(s.falls,0);
  assert.equal(s.passed,1);
  assert.equal(s.recover(),true);
  assertAtStart(s);
  place(s,3,{x:w.x,z:w.z});
  s.step(1/90);
  assert.equal(s.falls,1);
  assert.equal(s.struck,true);
  assert.equal(s.cars[0].grounded,false);
  waitFor(s,()=>!s.fall,1);
  assertAtStart(s);
  assert.equal(s.events.at(-1).reason,'swing');
});

test('ferry needs a stop, carries the car, and returns after a fall',()=>{
  const course=GarageAttic.createCourse(),s=course.createRun();
  const {x,near,far,travel}=course.slider,z=(near+far)/2;
  place(s,6);
  const c=s.cars[0];
  Object.assign(c,{x,z:near+2,yaw:Math.PI});
  waitFor(s,()=>s.ferry==='boarding',4);
  c.z=z+3;
  for(let i=0;i<90;i++)s.step(1/60);
  assert.equal(s.park,0);
  c.z=z;
  waitFor(s,()=>s.ferry==='moving',1);
  assert.equal(s.slide<.01,true);
  waitFor(s,()=>s.ferry==='docked',4);
  assert.ok(Math.abs(c.x-x-travel)<.001);
  assert.equal(course.height(c.x,z),0);
  assert.equal(course.height(x,z),course.voidY);
  c.x=x;
  waitFor(s,()=>s.falls===1&&!s.fall,2);
  assertAtStart(s);
});

test('driving across the ferry without parking ends the run',()=>{
  const s=run();
  place(s,6,{x:13,z:-25,yaw:Math.PI});
  waitFor(s,()=>s.ferry==='boarding',4);
  for(let i=0;i<120&&!s.falls;i++)s.step(1/60,{throttle:1});
  assert.equal(s.falls,1);
  waitFor(s,()=>!s.fall,1);
  assertAtStart(s);
});

test('falling anywhere returns to the start, preserving only the car and failure counts',()=>{
  const s=run(2);
  for(const p of GarageAttic.checkpoints.slice(0,8)){
    place(s,p.id,{x:0,z:0});
    s.time=50;
    s.step(.2);
    waitFor(s,()=>s.falls===p.id+1&&!s.fall,2);
    assertAtStart(s);
    assert.equal(s.models[0],2);
    assert.equal(s.cars[0].speed,0);
  }
  assert.equal(s.events.filter(e=>e.type==='retry').length,8);
});

test('skipping the jump, missing turbo or engaging it too late causes a fall',()=>{
  for(const [cp,late] of [[2,false],[4,false],[4,true]]){
    const s=run(2);
    place(s,cp);
    for(let i=0;i<330&&s.falls===0;i++)s.step(1/60,{throttle:1,boostUse:late&&s.cars[0].x>=-2});
    assert.equal(s.events.some(e=>e.type==='boost'),late);
    assert.equal(s.falls,1);
    waitFor(s,()=>!s.fall,1);
    assertAtStart(s);
  }
});

test('an early turbo press in the wrong direction keeps the charge',()=>{
  const s=run();
  place(s,4,{yaw:0});
  s.step(.05,{boostUse:true});
  assert.equal(s.cars[0].boostCharges,1);
  assert.equal(s.events.at(-1).type,'lineup');
});

test('old shortcuts have no deck and the untriggered bridge cannot be jumped',()=>{
  const course=GarageAttic.createCourse();
  const s=course.createRun();
  for(const [x,z] of [[-59,-24],[-13,0],[39,20],[59,20],[49,20]]){
    assert.equal(course.height(x,z),course.voidY);
  }
  place(s,5);
  for(let i=0;i<110;i++)s.step(1/60,{throttle:1,jump:i===22});
  assert.equal(s.checkpoint,5);
  assert.equal(s.opened.wall,false);
  assert.equal(s.bridge,0);
  assert.ok(s.cars[0].z>=29);
  assert.ok(s.cars[0].cannonReady);
});

test('deadline and manual retry both rewind the whole course and disarm the cannon',()=>{
  const s=run();
  place(s,5);
  for(let i=0;i<13*60;i++)s.step(1/60);
  assert.equal(s.timeouts,0);
  openBridge(s);
  waitFor(s,()=>s.timeouts===1,GarageAttic.sprint.limit+1);
  assert.equal(s.falls,0);
  assertAtStart(s);
  assert.equal(s.events.at(-1).reason,'timeout');
  place(s,5);
  openBridge(s);
  assert.equal(s.recover(),true);
  assert.equal(s.timeouts,1);
  assertAtStart(s);
  s.reset();
  assert.equal(s.timeouts,0);
});

test('neither a skipped stage nor an unfinished ascent can trigger the flag',()=>{
  const s=run(),{x,y,z}=s.flag;
  assert.equal(y,GarageAttic.spiral.rise);
  for(const id of [0,7]){
    place(s,id,{x,y,z});
    s.balance=1;
    s.step(.1);
    assert.equal(s.winner,-1);
  }
});

test('the balance gate prevents a full-speed finish',()=>{
  const s=run();
  place(s,7);
  for(let i=0;i<210;i++)s.step(1/60,{throttle:1});
  assert.equal(s.winner,-1);
  assert.equal(s.balance,0);
  assert.ok(s.cars[0].x<GarageAttic.tilt.gate);
  while(s.cars[0].x>45&&s.time<8)s.step(1/60,{throttle:-1});
  for(let i=0;i<60;i++)s.step(1/60,{brake:true});
  assert.ok(s.balance<1);
  waitFor(s,()=>s.balance===1,1);
  for(let i=0;i<150;i++)s.step(1/60,{throttle:1});
  assert.equal(s.falls,1);
});

test('the three consecutive pendulums can be cleared in one burst on green',()=>{
  const weights=GarageAttic.weights;
  assert.equal(weights.length,5);
  assert.ok(weights.every(w=>w.period<4.6));
  for(const i of [0,1,4]){
    const w=weights[i],last=i===1?weights[3]:w;
    const runUp={x:w.x,z:w.z-7.1,yaw:0};
    const s=run();
    place(s,3,runUp);
    const green=()=>s.signals&(1<<i);
    // Find a complete pulse even when the signal starts out green.
    let first=0,end=0;
    for(let tick=1;tick<=90*w.period*2;tick++){
      s.step(1/90);
      if(green()){
        if(!first)first=tick;
      }else if(first){end=tick;break;}
    }
    assert.ok(end-first>15,'green must last long enough to react');
    for(let model=0;model<4;model++)for(const start of [first,end-1]){
      s.reset([model]);
      place(s,3,runUp);
      for(let j=0;j<start;j++)s.step(1/90);
      assert.ok(green());
      s.step(.15,{brake:true});
      const c=s.cars[0];
      for(let j=0;j<180&&c.z<last.z+3.1;j++)s.step(1/90,{throttle:1});
      assert.equal(s.falls,0,JSON.stringify({model,i,start,z:c.z,time:s.time}));
      assert.ok(c.z>=last.z+3);
      if(i===1)assert.equal(s.passed&0b01110,0b01110);
    }
  }
});

test('launching into the triple sweep at the wrong phase knocks every model off',()=>{
  const w=GarageAttic.weights[1];
  for(let model=0;model<4;model++){
    const s=run(model);
    place(s,3,{x:w.x,z:w.z-7.1,yaw:0});
    for(let i=0;i<90*w.period/4;i++)s.step(1/90);
    assert.equal(s.signals&2,0);
    for(let i=0;i<180&&!s.falls;i++)s.step(1/90,{throttle:1});
    assert.equal(s.struck,true);
    assert.equal(s.falls,1);
    waitFor(s,()=>!s.fall,1);
    assertAtStart(s);
  }
});

test('a fall from the upper spiral resets the climb, even above a lower turn',()=>{
  const s=run(),p=GarageAttic.spiral;
  s.climb=5/6;s.balance=1;s.gateLift=1;
  place(s,7,{x:p.x+p.r,z:p.z,y:s.climb*p.rise,yaw:Math.PI/2});
  for(let j=0;j<180&&!s.falls;j++)s.step(1/60,{throttle:1});
  assert.equal(s.falls,1);
  waitFor(s,()=>!s.fall,1);
  assertAtStart(s);
});

test('both decks of the spiral provide contact at the same planar position',()=>{
  const course=GarageAttic.createCourse(),p=course.spiral;
  for(const a of [Math.PI/2,Math.PI*2.5]){
    const height=p.rise*a/p.arc;
    assert.ok(Math.abs(course.height(p.x+p.r,p.z,height)-height)<.01);
  }
});

test('a short jump onto the next part of the spiral still counts towards the ascent',()=>{
  const s=run(),p=GarageAttic.spiral;
  s.balance=1;s.gateLift=1;
  place(s,7,{x:p.x,z:p.z-p.r,speed:14,yaw:Math.PI/2-.392});
  s.step(1/90,{jump:true,throttle:1});
  const c=s.cars[0];
  assert.equal(c.grounded,false);
  for(let i=0;i<90&&!c.grounded;i++)s.step(1/90,{throttle:1});
  assert.equal(c.grounded,true);
  assert.ok(c.y>1);
  assert.ok(Math.abs(s.climb*p.rise-c.y)<.05);
});

test('two hanging wheels allow a brief correction but cannot ride the edge',()=>{
  const s=run();
  place(s,7,{x:39,z:-46.8,y:GarageAttic.tilt.pivot/2});
  const c=s.cars[0];
  s.step(.1);
  assert.ok(s.edgeTime>0&&!s.fall);
  c.z=-48;
  s.step(.1);
  assert.equal(s.edgeTime,0);
  c.z=-46.8;
  s.step(.2);
  assert.equal(s.falls,1);
  waitFor(s,()=>!s.fall,1);
  assertAtStart(s);
  assert.equal(s.edgeTime,0);
});

test('moving out of the balance plate cancels partial progress',()=>{
  const s=run();
  const c=s.cars[0],t=GarageAttic.tilt;
  place(s,7,{x:t.x,y:t.pivot});
  for(let i=0;i<60;i++)s.step(1/60);
  assert.ok(s.balance>.7&&s.balance<1);
  c.x=t.x+t.zone+.05;
  s.step(.1);
  assert.equal(s.balance,0);
  assert.equal(s.gateLift,0);
});
