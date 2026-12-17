const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const dist=path.resolve(__dirname,fs.existsSync(path.resolve(__dirname,'../dist/index.html'))?'../dist':'../docs');
require(path.join(dist,'sim.js'));require(path.join(dist,'circuit.js'));
const arena=GarageCircuit,sim=GarageSim.create(arena),car=sim.cars[0],remote={1:{},2:{},3:{}};
function cross(gate,direction=1){
  const g=arena.gates[gate];
  Object.assign(car,{x:g.x-.04*g.dx*direction,z:g.z-.04*g.dz*direction,y:g.y,yaw:Math.atan2(g.dx,g.dz),
    vx:12*g.dx*direction,vz:12*g.dz*direction,vy:0});
  sim.step(1/90,{},remote);
}
cross(0);cross(4);cross(1,-1);assert.equal(car.gatesPassed,0);
for(let lap=0;lap<3;lap++)for(let gate=1;gate<=arena.gates.length;gate++){
  assert.equal(sim.winner,-1);cross(gate%arena.gates.length);
  assert.equal(car.gatesPassed,lap*arena.gates.length+gate);
}
assert.equal(sim.winner,0);assert.equal(sim.scores[0],3);assert.equal(sim.owner,-1);
sim.reset();assert(sim.cars.every(c=>c.gatesPassed===0));
for(let t=0;t<90*240&&sim.winner<0;t++)sim.step(1/90,{});
assert(sim.winner>0);assert.equal(sim.cars[sim.winner].gatesPassed,3*arena.gates.length);
console.log('PASS ordered gates, wrong direction, three laps, reset and autonomous race in '+sim.time.toFixed(1)+'s.');

const boosts=arena.pickups.filter(p=>p.type==='boost'),cannons=arena.pickups.filter(p=>p.type==='cannon');
assert.equal(boosts.length,4);assert.equal(cannons.length,4);
for(const [i,p] of arena.pickups.entries())for(const pos of p.spots){
  assert(!arena.railContact(pos.x,pos.z,pos.y,1.3));
  assert.equal(pos.y,arena.height(pos.x,pos.z));
  assert.equal(arena.surface(pos.x,pos.z),'rubber');
  assert(arena.obstacles.every(o=>Math.hypot(pos.x-o.x,pos.z-o.z)>3));
  for(const other of arena.pickups.slice(i+1))for(const alt of other.spots)
    assert(Math.hypot(pos.x-alt.x,pos.z-alt.z)>39);
}
// No instant refill, even if a driver waits on the next position.
for(const type of ['boost','cannon']){
  const session=GarageSim.create(arena),driver=session.cars[0];
  const item=session.pickups.find(p=>p.type===type);
  assert(session.pickups.every(v=>v.cooldown>0));
  const advance=n=>{for(let i=0;i<n;i++)session.step(1/90,{},remote);};
  advance(90*8);
  const old={...item};
  Object.assign(driver,{x:item.x,z:item.z,y:item.y});
  advance(1);
  assert(item.cooldown>=(type==='boost'?11:15));
  assert(Math.hypot(item.x-old.x,item.z-old.z)>12);
  for(let i=0;i<20;i++){
    Object.assign(driver,{x:item.x,z:item.z,y:item.y,vx:0,vz:0});
    advance(90);
    assert(item.cooldown>0);
  }
  Object.assign(driver,{...arena.grid[0],vx:0,vz:0});
  advance(90);
  assert.equal(item.cooldown,0);
  session.reset();
  assert.notEqual(session.pickups[old.id].slot,old.slot);
}
// Three armed bots cannot lock the same car. A nearer bot beats a distant human.
{
  const session=GarageSim.create(arena);
  for(const c of session.cars.slice(1))c.cannonReady=true;
  session.cars[0].z+=16;
  session.step(1/90,{});
  const targets=session.cars.slice(1).map(c=>c.aimTarget);
  assert.notEqual(targets[0],0);
  assert.equal(new Set(targets.filter(id=>id>=0)).size,targets.filter(id=>id>=0).length);
}
for(const side of [-1,1]){
  sim.reset();
  const c=sim.cars[0],p=arena.line[4],yaw=Math.atan2(p.dx,p.dz)+side*Math.PI/2;
  const nx=p.dz*side,nz=-p.dx*side;
  Object.assign(c,{x:p.x+nx*(p.width-2.1),z:p.z+nz*(p.width-2.1),yaw,vx:23*nx,vz:23*nz});
  for(let i=0;i<36;i++){
    sim.step(1/90,{},remote);
    assert((c.x-p.x)*nx+(c.z-p.z)*nz<p.width+.25,'guardrail prevents crossing at boost speed');
  }
  assert(sim.events.some(e=>e.type==='hit'&&e.car===0),'rail produces an impact');
}
sim.reset();
const escaped=sim.cars[0],lastGate=arena.gates[5];
Object.assign(escaped,{x:0,z:0,gatesPassed:5});
for(let i=0;i<150;i++)sim.step(1/90,{},remote);
assert.equal(escaped.gatesPassed,5);
assert(Math.hypot(escaped.x-lastGate.x,escaped.z-lastGate.z)<5);
console.log('PASS both rails, eight separated collectibles and checkpoint recovery without lap credit.');
const r=arena.rails[15],span=Math.sqrt(r.squared),nx=-r.side*r.dz/span,nz=r.side*r.dx/span;
for(const y of [.7,2.4]){
  sim.reset();
  sim.shots.push({id:1,owner:0,target:1,x:r.x+r.dx*.5+nx*.8,z:r.z+r.dz*.5+nz*.8,y,
    yaw:Math.atan2(-nx,-nz),pitch:0,life:.8});
  sim.step(.06,{},remote);
  assert.equal(sim.shots.length,Number(y>r.h),'low pulse stops, raised pulse clears rail');
}

assert(arena.length>890);
const summit=arena.line.reduce((a,b)=>a.y>b.y?a:b);
assert(summit.y>=14);
assert.equal(arena.height(summit.x,summit.z),summit.y);
assert.equal(arena.surface(summit.x,summit.z),'rubber');
const rail=arena.rails[summit.i];
assert(arena.railContact(rail.x,rail.z,summit.y+.7,.5));
assert(!arena.railContact(rail.x,rail.z,summit.y+2,.5));

for(const j of arena.jumps){
  sim.reset();
  const c=sim.cars[0],dx=Math.sin(j.a),dz=Math.cos(j.a);
  Object.assign(c,{x:j.x-10*dx,z:j.z-10*dz,yaw:j.a,vx:16*dx,vz:16*dz});
  let cleared=false;
  for(let i=0;i<165;i++){
    sim.step(1/90,{throttle:1},remote);
    for(const o of arena.obstacles)if(o.barrier&&Math.hypot(c.x-o.x,c.z-o.z)<.5){
      assert(!c.grounded&&c.y>o.h);
      cleared=true;
    }
  }
  assert(cleared&&c.grounded,'clear the tyres and land without a manual jump');
  assert(!sim.events.some(e=>e.type==='hit'&&e.car===0));
}
sim.reset();
const victim=sim.cars[1];
sim.shots.push({id:1,owner:0,target:1,x:victim.x,z:victim.z-1,y:.8,yaw:0,pitch:0,life:1});
sim.step(1/90,{},remote);
assert.equal(victim.skid,1.55);
assert.equal(victim.grip,.19);
assert.equal(sim.cars[0].skid,0);
console.log('PASS elevated rails, unassisted jumps over tyres and circuit skid.');

// Downhill spring damping must preserve tyre contact with and without turbo.
// The separate jump test above guards against gluing the wheels to the road.
for(const [start,end] of [[40,63],[81,99],[120,136],[188,214],[241,256]]){
  for(const turbo of [false,true]){
    sim.reset();
    const c=sim.cars[0],p=arena.line[start];
    Object.assign(c,{x:p.x,z:p.z,y:p.y,vx:p.dx*16,vz:p.dz*16,yaw:Math.atan2(p.dx,p.dz),
      gatesPassed:Math.floor(start/5)});
    // Check distance, since turbo reduces the number of frames on each slope.
    let downhillMetres=0;
    for(let i=0;i<600;i++){
      const here=arena.nearest(c.x,c.z);
      if(here.i>=end)break;
      const aim=arena.line[(here.i+3)%arena.line.length];
      const err=Math.atan2(aim.x-c.x,aim.z-c.z)-c.yaw;
      sim.step(1/90,{throttle:1,steer:Math.atan2(Math.sin(err),Math.cos(err))*2.2,boostUse:turbo&&i===60},remote);
      if(here.grade>=-.05)continue;
      downhillMetres+=c.speed/90;
      assert(c.grounded&&c.speed>15,'downhill traction at '+here.i);
      assert(Math.abs(c.y-arena.height(c.x,c.z))<.1,'chassis follows road at '+here.i);
    }
    assert(downhillMetres>27&&arena.nearest(c.x,c.z).i>=end);
    assert.equal(sim.events.some(e=>e.type==='boost'&&e.car===0),turbo);
    assert(!sim.events.some(e=>e.type==='hit'&&e.car===0));
  }
}
console.log('PASS five descents at normal and boosted speed.');
