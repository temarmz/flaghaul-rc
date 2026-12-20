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

for(let model=0;model<4;model++)test('complete the entire single route with '+GarageSim.models[model].name,t=>{
  const s=run(model),c=s.cars[0];
  const go=(...points)=>points.forEach(p=>drive(s,...p));
  assert.equal(s.cars.length,1);
  go([-72,32],[-59,18],[-59,4]);
  go([-60.6,-10.4],[-78.4,-13.6],[-80,-21],[-80,-31],[-78.4,-38.4],[-59,-40]);
  assert.equal(s.checkpoint,2);
  go([-13,-40,c=>({jump:c.x>-40.7})]);
  assert.equal(s.checkpoint,3);
  function cross(i){
    const w=GarageAttic.weights[i];
    go([w.x,w.z-7.5]);
    face(s,w.x,w.z+6);
    waitFor(s,()=>s.signals&(1<<i),w.period);
    go([w.x,w.z+5.5]);
  }
  cross(0);
  go([-15,-16],[-33,-15]);
  cross(1);
  go([-33,9],[-23,12]);
  cross(2);
  go([-22,39]);
  assert.equal(c.boostCharges,1);
  go([49,39,c=>({boostUse:c.x>=-8})]);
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
  go([59,-48],[66.5,-54.4],[69.5,-54.4],[76,-48],[84,-48]);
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
  assert.equal(s.checkpoint,0);
  assert.equal(s.time,0);
  assert.equal(s.opened.wall,false);
  assert.equal(s.bridge,0);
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

test('a pendulum strike knocks the truck off and retries the same section',()=>{
  const s=run(),p=GarageAttic.weights[1];
  s.checkpoint=3;s.recover();
  Object.assign(s.cars[0],{x:p.x,z:p.z});
  s.step(1/60);
  assert.equal(s.falls,1);
  assert.equal(s.struck,true);
  assert.equal(s.cars[0].grounded,false);
  waitFor(s,()=>!s.fall,1);
  assert.equal(s.checkpoint,3);
  assert.equal(s.events.at(-1).reason,'swing');
  assert.equal(s.cars[0].x,GarageAttic.checkpoints[3].x);
});

test('ferry needs a stop, carries the car, and returns after a fall',()=>{
  const course=GarageAttic.createCourse(),s=course.createRun();
  const {x,near,far,travel}=course.slider,z=(near+far)/2;
  s.checkpoint=6;s.recover();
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
  assert.equal(s.ferry,'waiting');
  assert.equal(s.checkpoint,6);
});

test('a straight run across the ferry falls short of checkpoint seven',()=>{
  const s=run();s.checkpoint=6;s.recover();
  Object.assign(s.cars[0],{x:13,z:-25,yaw:Math.PI});
  waitFor(s,()=>s.ferry==='boarding',4);
  for(let i=0;i<110;i++)s.step(1/60,{throttle:1});
  assert.equal(s.falls,1);
  assert.equal(s.checkpoint,6);
});

test('falling at any checkpoint restores its safe heading, equipment and position',()=>{
  const s=run();
  for(const p of GarageAttic.checkpoints.slice(0,8)){
    s.checkpoint=p.id;
    const c=s.cars[0];
    Object.assign(c,{x:0,z:0,grounded:true,boostCharges:0,cannonReady:false});
    for(let i=0;i<80;i++)s.step(1/60);
    assert.equal(s.falls,p.id+1);
    const restored=s.cars[0];
    assert.equal(restored.x,p.x);
    assert.equal(restored.z,p.z);
    assert.equal(restored.yaw,p.yaw);
    assert.equal(restored.grounded,true);
    assert.equal(restored.speed,0);
    assert.equal(restored.boostCharges,Number(p.id===4));
    assert.equal(restored.cannonReady,p.id===5);
  }
  assert.equal(s.events.filter(e=>e.type==='retry').length,8);
});

test('missing a jump or the turbo run resets only the current section',()=>{
  for(const cp of [2,4]){
    const s=run();
    s.checkpoint=cp;
    s.recover();
    for(let i=0;i<330&&s.falls===0;i++)s.step(1/60,{throttle:1});
    assert.equal(s.falls,1);
    for(let i=0;i<60;i++)s.step(1/60);
    assert.equal(s.checkpoint,cp);
    assert.equal(s.cars[0].x,GarageAttic.checkpoints[cp].x);
    assert.equal(s.cars[0].boostCharges,Number(cp===4));
  }
});

test('an early turbo press in the wrong direction keeps the charge',()=>{
  const s=run();
  s.checkpoint=4;s.recover();
  s.cars[0].yaw=0;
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
  s.checkpoint=5;s.recover();
  for(let i=0;i<110;i++)s.step(1/60,{throttle:1,jump:i===22});
  assert.equal(s.checkpoint,5);
  assert.equal(s.opened.wall,false);
  assert.equal(s.bridge,0);
  assert.ok(s.cars[0].z>=29);
  assert.ok(s.cars[0].cannonReady);
});

test('missing the deadline resets only the timed section and restores the shot',()=>{
  const s=run();
  s.checkpoint=5;s.recover();
  for(let i=0;i<13*60;i++)s.step(1/60);
  assert.equal(s.timeouts,0);
  openBridge(s);
  const start=s.time;
  waitFor(s,()=>s.timeouts===1,GarageAttic.sprint.limit+1);
  assert.ok(Math.abs(s.time-start-GarageAttic.sprint.limit)<.04);
  assert.equal(s.falls,0);
  assert.equal(s.checkpoint,5);
  assert.equal(s.opened.wall,false);
  assert.equal(s.bridge,0);
  assert.equal(s.cars[0].cannonReady,true);
  assert.equal(s.events.at(-1).reason,'timeout');
  openBridge(s);
  assert.equal(s.recover(),true);
  assert.equal(s.timeouts,1);
  assert.equal(s.cars[0].cannonReady,true);
  assert.equal(s.bridge,0);
  s.reset();
  assert.equal(s.timeouts,0);
});

test('the flag cannot skip checkpoints and the balance gate prevents a full-speed finish',()=>{
  const s=run();
  Object.assign(s.cars[0],{x:84,z:-48});
  s.step(.1);
  assert.equal(s.winner,-1);
  assert.equal(s.checkpoint,0);
  s.checkpoint=7;s.recover();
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

test('both ends of each green signal allow a standing start with reaction time',()=>{

  for(let model=0;model<4;model++){
    for(const [i,w] of GarageAttic.weights.entries()){
      const s=run(model),green=()=>s.signals&(1<<i);
      const period=w.period;
      let first=-1,last=-1;
      for(let tick=0;tick<period*90;tick++){
        s.step(1/90);
        if(!green()){
          if(first!==-1)break;
          continue;
        }
        if(first===-1)first=tick+1;
        last=tick+1;
      }
      assert.ok(last-first>=45,'green must last at least half a second');
      for(const start of [first,last])for(const offset of [-1,1]){
        s.reset([model]);
        s.checkpoint=3;
        s.recover();
        const c=s.cars[0],x=w.x+offset;
        Object.assign(c,{x,z:w.z-8.4,yaw:0});
        for(let i=0;i<start;i++)s.step(1/90);
        assert.ok(green());
        s.step(.2,{brake:true});
        for(let i=0;i<115;i++)s.step(1/90,{throttle:1});
        assert.equal(s.falls,0,JSON.stringify({model,i,start,offset,x:c.x,z:c.z,time:s.time}));
        assert.ok(c.z>w.z+3);
        assert.ok(Math.abs(c.x-x)<.1);
      }
    }
  }
});

test('two hanging wheels allow a brief correction but cannot ride the edge',()=>{
  const s=run();
  s.checkpoint=7;s.recover();
  const c=s.cars[0];
  Object.assign(c,{x:39,z:-46.8});
  s.step(.1);
  assert.ok(s.edgeTime>0&&!s.fall);
  c.z=-48;
  s.step(.1);
  assert.equal(s.edgeTime,0);
  c.z=-46.8;
  s.step(.2);
  assert.equal(s.falls,1);
  waitFor(s,()=>!s.fall,1);
  assert.equal(s.checkpoint,7);
  assert.equal(s.edgeTime,0);
});

test('moving out of the balance plate cancels partial progress',()=>{
  const s=run();
  s.checkpoint=7;s.recover();
  const c=s.cars[0],t=GarageAttic.tilt;
  c.x=t.x;
  for(let i=0;i<60;i++)s.step(1/60);
  assert.ok(s.balance>.7&&s.balance<1);
  c.x=t.x+t.zone+.05;
  s.step(.1);
  assert.equal(s.balance,0);
  assert.equal(s.gateLift,0);
});
