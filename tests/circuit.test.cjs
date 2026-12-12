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
