'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../docs/pool.js');
require('../docs/sim.js');
const pool=GaragePool,game=()=>GarageSim.create(pool),parked={1:{},2:{},3:{}};
function place(car,x,z,speed=0,yaw=Math.PI/2){
  Object.assign(car,{x,z,y:pool.height(x,z),speed,yaw,vx:speed*Math.sin(yaw),vz:speed*Math.cos(yaw)});
}
test('four equally distant starts, no pickup collisions, continuous sloped banks and rounded corners',()=>{
  const sim=game();
  for(const c of sim.cars){
    assert.equal(Math.hypot(c.x,c.z),15);
    assert.equal(c.y,0);
    assert.ok(c.x*Math.sin(c.yaw)+c.z*Math.cos(c.yaw)<-14.99);
  }
  for(const p of sim.pickups){
    assert.equal(p.y,pool.height(p.x,p.z));
    assert.ok(!pool.railContact(p.x,p.z,p.y,2));
    for(const o of pool.obstacles)assert.ok(Math.hypot(o.x-p.x,o.z-p.z)>o.r+2);
  }
  assert.equal(pool.height(-58,0)-pool.height(58,0,0),4);
  assert.ok(pool.slope(0,30,0,1)>.48);
  for(const x of [-98,98])for(const z of [-54,54]){
    const hit=pool.railContact(x,z,0,1);
    assert.ok(hit.depth>0&&hit.nx*x<0&&hit.nz*z<0);
  }
});
test('all four timber launchers clear the crest and land inside the basin without manual jump',()=>{
  for(const r of pool.ramps){
    const s=game(),c=s.cars[0];
    place(c,Math.max(-97,r.x-22*r.dir),r.z,23,r.dir*Math.PI/2);
    let air=0;
    for(let i=0;i<210;i++){
      s.step(1/90,{throttle:1},parked);
      air=Math.max(air,c.y-pool.height(c.x,c.z));
      assert.ok(!pool.railContact(c.x,c.z,c.y,.90));
    }
    assert.ok(air>3);
    for(const event of ['jump','land'])assert.ok(s.events.some(e=>e.car===0&&e.type===event));
  }
});
test('a fast banked pass earns one turbo, an impact or driving on the flat earns none',()=>{
  for(const [z,yaw,expected] of [[30,Math.PI/2,1],[0,Math.PI/2,0],[27,0,0]]){
    const s=game(),c=s.cars[0];
    s.pickups.length=0;
    place(c,-25,z,21,yaw);
    for(let i=0;i<150;i++)s.step(1/90,{throttle:1},parked);
    assert.equal(s.events.filter(e=>e.type==='carve').length,expected);
    assert.equal(c.boostCharges,expected);
    if(expected){
      s.step(1/90,{boostUse:true},parked);
      assert.ok(c.boosting&&c.boostCharges===0);
    }
  }
});
test('floats rebound, block pulses and release a truck landing from above',()=>{
  const s=game(),c=s.cars[0],o=pool.obstacles[1];
  place(c,20,o.z,20);
  s.step(.08,{},parked);
  assert.ok(c.vx< -10&&s.events.some(e=>e.type==='bounce'));
  place(c,15,o.z);place(s.cars[1],41,o.z);
  Object.assign(c,{cannonReady:true,turretYaw:c.yaw,aimTarget:1});
  s.owner=1;s.step(1/90,{fire:true},parked);
  assert.equal(s.shots.length,1);
  s.step(.2,{},parked);assert.equal(s.shots.length,0);assert.equal(s.owner,1);
  place(c,o.x,o.z);Object.assign(c,{y:3.34,vy:-5,grounded:false});
  for(let i=0;i<175;i++)s.step(1/90,{},parked);
  assert.ok(Math.hypot(c.x-o.x,c.z-o.z)>o.r);
});
test('beach ball kick and restart are local to the match, guest prediction cannot push it',()=>{
  const a=game(),b=game(),c=a.cars[0];
  place(c,-56,0,20,-Math.PI/2);
  a.previewDrive({...c,wheelY:[...c.wheelY]},{throttle:1},.2);
  assert.deepEqual(a.ball,b.ball);
  a.step(.15,{throttle:1},parked);
  assert.ok(a.ball.vx< -10&&a.ball.vy>0&&a.ball.spinZ>0);
  assert.notDeepEqual(a.ball,b.ball);
  a.reset();assert.deepEqual(a.ball,b.ball);
  assert.equal(a.owner,-1);
});
test('all four starting lineups finish contested CTF matches and keep the ball in play',()=>{
  for(let model=0;model<4;model++){
    const s=game();s.reset(GarageSim.lineup(model));
    let steals=0;
    for(let i=0;i<270*30&&s.winner<0;i++){
      s.step(1/30,{});
      for(const e of s.events.splice(0))if(e.type==='steal')steals++;
      assert.ok(Object.values(s.ball).every(Number.isFinite));
      assert.ok(!pool.railContact(s.ball.x,s.ball.z,s.ball.y,pool.ballRadius-.01));
    }
    assert.ok(s.winner>0&&steals>0);
    assert.equal(s.scores[s.winner],60);
  }
});
test('dropping above cover leaves the flag within reach on the tiles',()=>{
  const s=game(),c=s.cars[0],o=pool.obstacles[1];
  place(c,o.x,o.z);Object.assign(c,{y:4,grounded:false});s.owner=0;
  s.hazards.push({id:1,owner:3,type:'mine',x:c.x,y:4,z:c.z,life:1,arm:0,hits:0});
  s.step(1/90,{},parked);
  assert.equal(s.owner,-1);
  assert.ok(Math.hypot(s.flag.x-o.x,s.flag.z-o.z)>o.r+1);
  place(s.cars[2],s.flag.x,s.flag.z);s.step(1/90,{},parked);
  assert.equal(s.owner,2);
});
test('the four marked banks lead onto the terrace under throttle',()=>{
  assert.equal(pool.exits.length,4);
  for(const [x,side] of pool.exits){
    const s=game(),c=s.cars[0];
    place(c,x,side*8,14,side>0?0:Math.PI);
    for(let i=0;i<220;i++){
      s.step(1/90,{throttle:1},parked);
      if(pool.radius(c.x,c.z)>pool.lip&&c.grounded)break;
    }
    assert.ok(c.grounded&&side*c.z>Math.abs(pool.contour(x,34*side)[1]));
    assert.ok(Math.abs(c.y-pool.deck)<.6);
    assert.ok(!s.events.some(e=>e.car===0&&e.type==='hit'));
  }
});
test('a truck can complete a clean lap of the rim past both takeoffs',()=>{
  const s=game(),c=s.cars[0];
  place(c,0,49);
  for(const [x,z] of [[85,49],[95,39],[95,-39],[85,-49],[-85,-49],[-95,-39],[-95,39],[-85,49],[0,49]]){
    const distance=()=>Math.hypot(x-c.x,z-c.z);
    for(let i=0;i<1350&&distance()>5;i++){
      const a=Math.atan2(x-c.x,z-c.z)-c.yaw;
      const steer=Math.max(-1,Math.min(1,1.65*Math.atan2(Math.sin(a),Math.cos(a))));
      s.step(1/90,{steer,throttle:c.speed<12?.65:.12},parked);
      assert.ok(Math.abs(c.y-pool.deck)<.05);
    }
    assert.ok(distance()<=5);
  }
  assert.ok(!s.events.some(e=>e.car===0&&e.type==='hit'));
});
test('each model leaves only at the tip, clears the hoop for two charges and lands in the deep end',()=>{
  for(let model=0;model<4;model++)for(const turbo of [false,true]){
    const s=game();s.reset(GarageSim.lineup(model));
    const c=s.cars[0];
    place(c,97,0,0,-Math.PI/2);
    let used=false;
    for(let i=0;i<370;i++){
      const boostUse=turbo&&!used&&c.x<81;
      used||=boostUse;
      s.step(1/90,{throttle:1,boostUse},parked);
      if(c.x<pool.board.start&&c.x>pool.board.tip)assert.ok(Math.abs(c.y-pool.boardY(c.x))<.4);
      if(c.x<pool.hoop.x&&c.grounded)break;
    }
    const events=s.events.filter(e=>e.car===0);
    assert.deepEqual(events.map(e=>e.type),['pickup',...(turbo?['boost']:[]),'jump','hoop','land']);
    assert.equal(events.at(-2).strength,2);
    assert.equal(c.boostCharges,turbo?2:3);
    assert.ok(c.grounded&&c.x>17&&c.x<pool.hoop.x&&Math.abs(c.y)<.5);
  }
});
test('the lower path passes under the board and hoop without collecting their bonuses',()=>{
  const s=game(),c=s.cars[0];
  s.pickups.length=0;
  place(c,76,0,0,-Math.PI/2);c.y=pool.deck;
  assert.ok(pool.ceiling(c.x,c.z,c.y)>c.y+1.65);
  assert.ok(pool.height(c.x,c.z)>c.y+3);
  assert.equal(pool.surface(c.x,c.z,c.y),'concrete');
  for(let i=0;i<245;i++){
    s.step(1/90,{throttle:1},parked);
    assert.ok(c.y+1.65<=pool.ceiling(c.x,c.z,c.y)+.001);
  }
  assert.ok(c.x<pool.hoop.x&&c.boostCharges===0);
  assert.ok(!s.events.some(e=>e.car===0&&['jump','hoop','hit'].includes(e.type)));
});
test('a loose flag on either side of the board is reachable by pursuing bots',()=>{
  for(const z of [-4,0,4]){
    const s=game(),x=62;
    Object.assign(s.flag,{x,z,y:pool.height(x,z)});
    for(let i=0;i<900&&s.owner<0;i++)s.step(1/30,{});
    assert.ok(s.owner>0&&s.cars[s.owner].y>pool.board.top-1);
  }
});
