const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const dist=path.resolve(__dirname,fs.existsSync(path.resolve(__dirname,'../dist/index.html'))?'../dist':'../docs');
require(path.join(dist,'sim.js'));require(path.join(dist,'circuit.js'));
const arena=GarageCircuit,sim=GarageSim.create(arena),car=sim.cars[0],remote={1:{},2:{},3:{}};
function cross(gate,direction=1){
  const g=arena.gates[gate];
  Object.assign(car,{x:g.x-.04*g.dx*direction,z:g.z-.04*g.dz*direction,y:0,yaw:Math.atan2(g.dx,g.dz),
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
for(let t=0;t<90*160&&sim.winner<0;t++)sim.step(1/90,{});
assert(sim.winner>0);assert.equal(sim.cars[sim.winner].gatesPassed,3*arena.gates.length);
console.log('PASS ordered gates, wrong direction, three laps, reset and autonomous race in '+sim.time.toFixed(1)+'s.');

const boosts=arena.pickups.filter(p=>p.type==='boost'),cannons=arena.pickups.filter(p=>p.type==='cannon');
assert.equal(boosts.length,4);assert.equal(cannons.length,4);
for(const [i,p] of arena.pickups.entries()){
  assert(!arena.railContact(p.x,p.z,p.y,1.3));
  assert.equal(p.y,arena.height(p.x,p.z));
  for(const other of arena.pickups.slice(i+1))assert(Math.hypot(p.x-other.x,p.z-other.z)>39);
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
