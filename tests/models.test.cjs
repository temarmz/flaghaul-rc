'use strict';
const assert=require('node:assert/strict');
require('../docs/sim.js');
const {models,create,lineup}=GarageSim;
assert.deepEqual(lineup(2,{1:3,3:2}),[2,3,0,2]);

// No boosts, slope, opponents or pickups on the test straight.
const sim=create({height:()=>0,bounds:{x:200,z:200}});
const results=models.map((model,id)=>{
  sim.reset(lineup(id));
  const car=sim.cars[0];
  const move=(ticks,input)=>{for(let i=0;i<ticks;i++)sim.previewDrive(car,input,1/90);};
  move(1,{throttle:1});
  assert(Math.abs(car.speed*90-model.drive)<1e-6);
  move(44,{throttle:1});
  const launch=car.speed;
  move(225,{throttle:1});
  const speed=car.speed;
  assert(Math.abs(speed-model.speed)<.3);
  assert(speed>23.5&&launch>13,model.name+" meets the new pace on level ground");
  // Start every truck at the same speed to isolate steering response.
  car.vz=10;
  move(23,{steer:1});
  return {launch,speed,turn:car.yaw};
});
for(const key of ['launch','speed','turn']){
  const order=results.map((_,i)=>i).sort((a,b)=>results[b][key]-results[a][key]);
  const expected={launch:[3,0,1,2],speed:[2,0,1,3],turn:[1,0,3,2]};
  assert.deepEqual(order,expected[key],key);
}
console.table(results);
