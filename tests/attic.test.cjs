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
  }
  assert.fail('stuck at '+c.x+','+c.z+' en route to '+x+','+z);
}

for(const shortcut of [false,true])test('complete Attic Run via '+(shortcut?'beams and latch':'wide roads and wall')+' in every truck',()=>{
  for(let model=0;model<4;model++){
    const s=run(model),c=s.cars[0];
    const go=(...points)=>points.forEach(p=>drive(s,...p));
    assert.equal(s.cars.length,1);
    go([-72,32],[-59,18],[-59,4]);
    if(!shortcut)go([-80,2],[-82,-31],[-80,-38]);
    go([-59,-40]);
    assert.equal(s.checkpoint,2);
    go([-13,-40,c=>({jump:c.x>-40.7})]);
    assert.equal(s.checkpoint,3);
    if(shortcut)go([-13,10],[-22,11]);
    else go([-15,-14],[-33,-14],[-33,9],[-23,12]);
    go([-22,39]);
    assert.equal(c.boostCharges,1);
    go([49,39,c=>({boostUse:c.x>=-8})]);
    assert.equal(s.checkpoint,5);
    assert.equal(c.cannonReady,true);
    const target=GarageAttic.targets[Number(shortcut)];
    for(let i=0;i<120;i++){
      const delta=angle(Math.atan2(target.x-c.x,target.z-c.z)-c.yaw);
      s.step(1/60,{steer:steer(delta),brake:true});
      if(Math.abs(delta)<.06)break;
    }
    assert.equal(c.aimTarget,Number(shortcut));
    s.step(1/60,{fire:true});
    for(let i=0;i<90;i++)s.step(1/60);
    assert.equal(s.opened[target.kind],true);
    assert.equal(s.opened[shortcut?'wall':'bridge'],false);
    assert.equal(c.cannonReady,false);
    if(shortcut)go([59,39],[59,-7]);
    else go([39,39],[37,18],[21,14],[21,-5]);
    go([52,-7],[50,-24],[45,-26],[15,-26,c=>({jump:c.x<37.65})],[13,-48]);
    assert.equal(s.checkpoint,7);
    go([36,-48]);
    for(let i=0;i<30;i++)s.step(1/60,{brake:true});
    assert.equal(s.balance,1);
    go([63,-48]);
    assert.equal(s.winner,0);
    assert.equal(s.falls,0);
    assert.deepEqual(s.events.filter(e=>e.type==='checkpoint').map(e=>e.number),[1,2,3,4,5,6,7]);
    const time=s.clearTime;
    assert.ok(time>0);
    s.step(.2,{throttle:1});
    assert.equal(s.time,time);
    assert.equal(s.recover(),false);
    s.reset([model]);
    assert.equal(s.checkpoint,0);
    assert.equal(s.time,0);
    assert.equal(s.opened[target.kind],false);
  }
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

test('closed exits are solid and opened routes survive a retry',()=>{
  for(const [x,kind] of [[39,'wall'],[59,'bridge']]){
    const s=run();
    s.checkpoint=5;s.recover();
    const c=s.cars[0];
    c.x=x;
    for(let i=0;i<110;i++)s.step(1/60,{throttle:1,jump:i===22});
    assert.equal(c.z,30);
    assert.equal(s.opened[kind],false);
    s.step(.05,{fire:true});
    for(let i=0;i<90;i++)s.step(1/60);
    assert.equal(s.opened[kind],true);
    s.recover();
    assert.equal(s.opened[kind],true);
    assert.equal(s.cars[0].cannonReady,true);
    assert.equal(s.falls,0);
  }
});

test('the flag cannot skip checkpoints and the balance gate prevents a full-speed finish',()=>{
  const s=run();
  Object.assign(s.cars[0],{x:63,z:-48});
  s.step(.1);
  assert.equal(s.winner,-1);
  assert.equal(s.checkpoint,0);
  s.checkpoint=7;s.recover();
  for(let i=0;i<210;i++)s.step(1/60,{throttle:1});
  assert.equal(s.winner,-1);
  assert.equal(s.balance,0);
  assert.ok(s.cars[0].x<GarageAttic.tilt.gate);
  while(s.cars[0].x>36&&s.time<8)s.step(1/60,{throttle:-1});
  for(let i=0;i<60;i++)s.step(1/60,{brake:true});
  assert.equal(s.balance,1);
  drive(s,63,-48);
  assert.equal(s.winner,0);
});
