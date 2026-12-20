/* Presentation only. Scores, contacts, traps and the flag always come from the host. */
(() => {
  'use strict';
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const angle = x => Math.atan2(Math.sin(x), Math.cos(x));
  const linear = (a,b,f) => a+(b-a)*f;
  const blendFields = ['x','y','z','vx','vy','vz','speed','pitch','roll','steer'];

  function create() {
    let packets=[], controls=[], phase='', round=-1, cursor=0, spacing=.065;
    let predicted=null, shown=null, pending=false, offset=null;
    function receive(world, arrival, applied, fresh) {
      if (fresh || world.round!==round || world.phase!==phase) {
        round=world.round; phase=world.phase; packets=[]; controls=[];
        predicted=shown=offset=null; cursor=world.t; spacing=.065;
      }
      const last=packets.at(-1);
      if (last && world.t<last.world.t) return;
      if (last && world.t===last.world.t) packets.pop();
      else if(last) spacing=linear(spacing,clamp(world.t-last.world.t,.025,.25),.25);
      packets.push({world,arrival,applied});
      if(packets.length>12) packets.shift();
      pending=true;
    }
    function remember(time, input) {
      const prev=controls.at(-1);
      if(!prev || prev.steer!==input.steer || prev.throttle!==input.throttle || prev.brake!==input.brake || prev.jump!==!!input.jump)
        controls.push({time,steer:input.steer||0,throttle:input.throttle||0,brake:!!input.brake,jump:!!input.jump});
      while(controls.length>1 && controls[1].time<time-500) controls.shift();
    }
    function replay(car,from,to,sim) {
      let current={},t=from;
      for(const input of controls) {
        if(input.time>to) break;
        if(input.time>t) {sim.previewDrive(car,current,(input.time-t)/1000);t=input.time;}
        current=input;
      }
      sim.previewDrive(car,current,(to-t)/1000);
    }
    function sampleRemote(id,lo,hi) {
      const a=lo.world.cars[id], b=hi.world.cars[id],span=hi.world.t-lo.world.t;
      const f=span>0?clamp((cursor-lo.world.t)/span,0,1):1;
      if(Math.hypot(a.x-b.x,a.z-b.z)>5) return b;
      const car={...b};
      for(const field of blendFields) car[field]=linear(a[field],b[field],f);
      car.yaw=a.yaw+angle(b.yaw-a.yaw)*f;
      car.turretYaw=a.turretYaw+angle(b.turretYaw-a.turretYaw)*f;
      car.wheelSpin=a.wheelSpin+angle(b.wheelSpin-a.wheelSpin)*f;
      car.wheelY=a.wheelY.map((y,i)=>linear(y,b.wheelY[i],f));
      const extra=clamp(cursor-hi.world.t,0,.15);
      car.x+=b.vx*extra; car.z+=b.vz*extra;
      if(!b.grounded) car.y+=b.vy*extra;
      return car;
    }
    // Sample the beach ball on the same timeline as the other three trucks.
    function ball(){
      if(phase!=='play')return null;
      const i=packets.findIndex(p=>p.world.t>=cursor);
      if(i<=0)return (i===0?packets[0]:packets.at(-1))?.world.ball;
      const a=packets[i-1].world,b=packets[i].world,f=(cursor-a.t)/(b.t-a.t);
      const point={};
      for(const field of ['x','y','z','spinX','spinZ'])point[field]=linear(a.ball[field],b.ball[field],f);
      return point;
    }
    function frame(sim,id,input,time,dt) {
      const latest=packets.at(-1);
      if(!latest || phase!=='play') return sim.cars;
      remember(time,input);
      const age=Math.max(0,(time-latest.arrival)/1000);
      const target=latest.world.t+Math.min(age,.3)-clamp(spacing*1.35,.055,.16);
      cursor=clamp(cursor+dt*clamp(1+(target-cursor)*5,.75,1.3),packets[0].world.t,latest.world.t+.15);
      let i=packets.findIndex(p=>p.world.t>=cursor);
      if(i<0) i=packets.length-1;
      const hi=packets[i],lo=packets[Math.max(0,i-1)];
      const cars=sim.cars.map((_,j)=>j===id?null:sampleRemote(j,lo,hi));
      if(pending) {
        predicted={...sim.cars[id],wheelY:sim.cars[id].wheelY.slice()};
        const from=clamp(latest.applied||latest.arrival,time-280,time);
        replay(predicted,from,time,sim);
        offset=shown&&Math.hypot(shown.x-predicted.x,shown.z-predicted.z)<3
          ? {x:shown.x-predicted.x,y:shown.y-predicted.y,z:shown.z-predicted.z,yaw:angle(shown.yaw-predicted.yaw)}
          : {x:0,y:0,z:0,yaw:0};
        pending=false;
      } else if(age<.32) sim.previewDrive(predicted,input,dt);
      const decay=Math.exp(-21*dt);
      shown={...predicted};
      for(const k of ['x','y','z','yaw']) {offset[k]*=decay;shown[k]+=offset[k];}
      cars[id]=shown;
      return cars;
    }
    return {receive,frame,ball};
  }
  window.GarageGuestMotion={create};
})();
