/* Garage CTF — fixed-step local simulation; metres, seconds, radians. */
(function (root) {
  "use strict";
  const H = 1 / 90, G = 27.5, GOAL = 60, GUARD = 2, TAU = Math.PI * 2;
  const RULES = Object.freeze({goal:GOAL, protection:GUARD, mineCd:8, oilCd:11, mineLife:19, oilLife:13, padBoost:1.15, repick:1.15});
  const LX = [.82, -.82, .82, -.82], LZ = [.80, .80, -.82, -.82], R = .43;
  const HOME = [[0,-11],[-11,-3],[11,4],[-6,13]];
  const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
  const decay = (v,target,rate,dt) => target + (v-target)*Math.exp(-rate*dt);
  const ang = a => Math.atan2(Math.sin(a),Math.cos(a));
  const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
  const EMPTY = Object.freeze({});
  function create(arena, opts) {
    opts = opts || {};
    const floor = (x,z) => arena.height(x,z);
    const surf = (x,z) => arena.surface ? arena.surface(x,z) : "concrete";
    const bx=arena.bounds.x, bz=arena.bounds.z, obstacles=arena.obstacles||[];
    const pads=arena.pads||[];
    const sim = {cars:[], scores:[0,0,0,0], hazards:[], flag:{x:0,z:0}, owner:-1, hold:0, protection:0, winner:-1, time:0, events:[], step, reset, recover, previewDrive};
    let debt=0, contacts=new Float64Array(16), nextHazard=1, humanMask=1;
    const held=new Uint8Array(4), queued=new Uint8Array(4);
    const edgeBits=i=>(i.jump?1:0)|(i.mine?2:0)|(i.oil?4:0);
    let previewing=false;
    function event(type, car, from, strength) {
      if(previewing)return;
      if(sim.events.length > 200) sim.events.splice(0,100);
      sim.events.push({type,car,from:from===undefined?-1:from,strength:strength||0});
    }
    function makeCar(id) {
      const [x,z]=HOME[id], yaw=Math.atan2(-x,-z), y=floor(x,z);
      return {id,x,z,y,yaw,pitch:0,roll:0,steer:0,speed:0,wheelSpin:0,
        wheelY:[R,R,R,R],vx:0,vz:0,vy:0,grounded:true,boost:0,boosting:false,boostTime:0,padIndex:-1,
        vPitch:0,vRoll:0,yawV:0,air:0,jumpDelay:0,impactDelay:0,mineCd:0,oilCd:0,skid:0,skidDir:1,repick:0,weaponGap:0,
        evadeDir:1,evadePhase:id*1.72,aiJump:0,aiDelay:.32+id*.20,reverseFor:0,
        stuckTime:0,grip:1,recoveryDelay:0,airImpact:0,surface:"concrete"};
    }
    function reset(){
      sim.owner=-1; sim.hold=sim.protection=sim.time=0; sim.winner=-1;
      sim.cars.splice(0,sim.cars.length,...HOME.map((_,i)=>makeCar(i)));
      sim.events.length=0; sim.hazards.length=0;sim.scores.fill(0);
      sim.flag.x=arena.spawn?arena.spawn.x:0;sim.flag.z=arena.spawn?arena.spawn.z:0;
      contacts.fill(-10); debt=0;nextHazard=1;humanMask=1;held.fill(0);queued.fill(0);
      return sim;
    }
    function changeOwner(id) {
      const previous=sim.owner, c=sim.cars[id];
      sim.owner=id; sim.hold=sim.scores[id]; sim.protection=GUARD;
      const theta=Math.hypot(c.x,c.z)>2 ? Math.atan2(c.z/15,c.x/19) : c.evadePhase;
      const tx=-19*Math.sin(theta), tz=15*Math.cos(theta);
      c.evadeDir=(tx*Math.sin(c.yaw)+tz*Math.cos(c.yaw)>=0)?1:-1;
      c.evadePhase=theta;
      event(previous===-1?'capture':'steal',id,previous);
    }
    function drop(c,from) {
      if(sim.owner!==c.id||sim.protection>0)return;
      sim.owner=-1;sim.hold=0;sim.protection=0;
      sim.flag.x=c.x;sim.flag.z=c.z;c.repick=RULES.repick;event('drop',c.id,from);
    }
    function deploy(c,type) {
      const cd=type==='mine'?'mineCd':'oilCd';
      if(c[cd]>0)return;
      const back=1.77, x=clamp(c.x-Math.sin(c.yaw)*back,-bx+1,bx-1),
        z=clamp(c.z-Math.cos(c.yaw)*back,-bz+1,bz-1);
      const h={id:nextHazard++,type,x,z,owner:c.id,armed:false,life:type==='mine'?RULES.mineLife:RULES.oilLife,
        arm:type==='mine'?.42:.27, hits:0};
      sim.hazards.push(h);c[cd]=RULES[cd];c.weaponGap=1.25;event(type,c.id);
    }
    function hazards(dt) {
      for(let i=sim.hazards.length-1;i>=0;i--){
        const h=sim.hazards[i];h.life-=dt;h.arm-=dt;h.armed=h.arm<=0;
        if(h.armed&&h.life>0){
          const mine=h.type==='mine',r=mine?1.26:1.58,ground=floor(h.x,h.z);
          for(const c of sim.cars){
            if(c.id===h.owner||h.hits&(1<<c.id)||Math.abs(c.y-ground)>.55||distance(c,h)>r)continue;
            h.hits|=1<<c.id;const sign=((c.id+h.id)%2)?1:-1;
            if(mine){
              c.vy=Math.max(c.vy,9.75);c.vPitch+=.65;c.vRoll+=sign*.88;c.grounded=false;c.air=.02;
              c.grip=.58;h.life=0;
            }else{
              c.skid=1.55;c.skidDir=sign;c.grip=.19;c.yawV=sign*2.7;
              const lateral=clamp(Math.abs(c.speed)*.27,1.75,4.2);
              c.vx+=Math.cos(c.yaw)*lateral*sign;c.vz-=Math.sin(c.yaw)*lateral*sign;
            }
            event(mine?'trapmine':'trapoil',c.id,h.owner,mine?.95:.65);drop(c,h.owner);
            if(mine)break;
          }
        }
        if(h.life<=0)sim.hazards.splice(i,1);
      }
    }
    // Constant-turn-rate intercept: velocities are integrated around the carrier's
    // observed yaw rate, so the ambusher cuts across a turn instead of tailgating.
    function predict(e,t,curved) {
      const w=curved?clamp(e.yawV,-2.05,2.05):0;
      if(Math.abs(w)<.08)return {x:e.x+e.vx*t,z:e.z+e.vz*t};
      const u=Math.sin(w*t)/w,v=(1-Math.cos(w*t))/w;
      return {x:e.x+e.vx*u+e.vz*v,z:e.z+e.vz*u-e.vx*v};
    }
    function botWeapon(c) {
      if(c.weaponGap>0||!c.grounded||sim.time<2.1)return 0;
      const px=c.x-Math.sin(c.yaw)*1.77,pz=c.z-Math.cos(c.yaw)*1.77;
      let danger=Infinity,tail=false;
      for(const e of sim.cars)if(e!==c){
        const dx=e.x-c.x,dz=e.z-c.z,dd=Math.hypot(dx,dz);
        if(dd>17)continue;
        if(dd<6.1 && (dx*Math.sin(c.yaw)+dz*Math.cos(c.yaw))<-.24*dd)tail=true;
        const ts=c.id===3?[.32,.56,.81,1.11]:[.40,.73];
        for(const t of ts){
          const q=predict(e,t,c.id===3);
          danger=Math.min(danger,Math.hypot(q.x-px,q.z-pz));
        }
      }
      if(!(danger<(c.id===3?2.45:1.9)||(tail&&(sim.owner===c.id||c.id===2))))return 0;
      if(c.id===2&&c.oilCd<=0)return 2;
      if(c.mineCd<=0&&(c.id!==3||danger<1.6||c.oilCd>0))return 1;
      if(c.oilCd<=0)return 2;
      return c.mineCd<=0?1:0;
    }
    function pad(c) {
      let on=-1;
      if(c.grounded)for(let i=0;i<pads.length;i++){
        const p=pads[i],co=Math.cos(p.yaw||0),si=Math.sin(p.yaw||0),dx=c.x-p.x,dz=c.z-p.z;
        if(Math.abs(dx*co-dz*si)<=p.w/2&&Math.abs(dx*si+dz*co)<=p.l/2){on=i;break;}
      }
      if(on>=0&&on!==c.padIndex&&c.boostTime<=.15){
        const speed=Math.hypot(c.vx,c.vz),tx=speed>1?c.vx/speed:Math.sin(c.yaw),
          tz=speed>1?c.vz/speed:Math.cos(c.yaw),speed2=Math.min(23,Math.max(8.7,speed+6.6));
        c.vx=tx*speed2;c.vz=tz*speed2;c.boostTime=RULES.padBoost;event('pad',c.id);
      }
      c.padIndex=on;c.boosting=c.boostTime>0;c.boost=c.boostTime/RULES.padBoost;
    }
    // Recovery puts a truck back on its wheels within the same local patch.
    // The carrier cannot use it to teleport with the flag or cancel a chase.
    function recover(id=0) {
      const c=sim.cars[id];
      if(!c || sim.winner!==-1 || c.recoveryDelay>0 || sim.owner===id) return false;
      const sx=clamp(c.x,-bx+2,bx-2), sz=clamp(c.z,-bz+2,bz-2);
      let best=null, bestCost=Infinity;
      for(let ring=0;ring<=4;ring++) for(let k=0;k<(ring?12:1);k++){
        const a=TAU*k/12, x=clamp(sx+ring*Math.sin(a),-bx+2,bx-2),
          z=clamp(sz+ring*Math.cos(a),-bz+2,bz-2);
        if(obstacles.some(o=>Math.hypot(o.x-x,o.z-z)<o.r+1.6)) continue;
        const h=floor(x,z), slope=Math.max(Math.abs(floor(x+1,z)-h),Math.abs(floor(x,z+1)-h));
        const cost=ring*.22+slope*3;if(cost<bestCost){best={x,z,h};bestCost=cost;}
      }
      if(!best) return false;
      c.x=best.x;c.z=best.z;c.y=best.h+.16;
      c.vx=c.vz=c.vy=c.vPitch=c.vRoll=c.pitch=c.roll=c.yawV=c.speed=0;
      c.yaw=Math.atan2(-c.x,-c.z); c.grounded=false;c.air=0;c.stuckTime=0;
      c.recoveryDelay=2;return true;
    }
    function bot(c,dt) {
      const id=c.id, t=sim.time, owner=sim.owner;
      if(t<c.aiDelay) return EMPTY;
      let tx=sim.flag.x,tz=sim.flag.z,targetSpeed=12.4+id*.26, dist,hop=false,avoid=.96;
      if(owner===id) {
        const rx=bx*.73, rz=bz*.72;
        const theta=Math.hypot(c.x,c.z)>2.6 ? Math.atan2(c.z/rz,c.x/rx) : c.evadePhase;
        c.evadePhase=theta;
        const ahead=theta+c.evadeDir*(.62 + .035*id);
        tx=rx*Math.cos(ahead);tz=rz*Math.sin(ahead);
        let danger=Infinity, sideX=0,sideZ=0;
        for(const e of sim.cars) if(e.id!==id){
          const dx=c.x-e.x,dz=c.z-e.z,d=Math.hypot(dx,dz)||.01;
          danger=Math.min(danger,d);
          if(d<9) {const w=(9-d)*.75/d;sideX+=dx*w;sideZ+=dz*w;}
        }
        tx=clamp(tx+sideX,-bx+3,bx-3);tz=clamp(tz+sideZ,-bz+3,bz-3);
        targetSpeed=14.1;avoid=1.15;
      } else if(owner>=0) {
        const e=sim.cars[owner];dist=distance(c,e);
        // One direct tackler, two wider lines. Swerving out of a pincer must be possible.
        let rank=0;
        for(const other of sim.cars) if(!(humanMask&(1<<other.id)) && other.id!==owner && other.id!==id && distance(other,e)<dist-.45)rank++;
        const lead=clamp((dist-1.6)*(.034+id*.004),0,.67);
        // Wide runners cut a corner; close chasers aim for the truck itself.
        let predicted=predict(e,lead,false);
        if(id===3 && dist>4){
          // Choose the earliest curved interception reachable at normal pace.
          for(let t=.28;t<1.78;t+=.18){
            predicted=predict(e,t,true);
            if(distance(c,predicted)<2+t*Math.max(10.3,Math.abs(c.speed)))break;
          }
        }
        const etx=predicted.x,etz=predicted.z;
        const flank=clamp((dist-2.0)*.20,0,1)*(id===3?0:rank===1?5.2:rank===2?-7.0:0);
        tx=clamp(etx+Math.cos(e.yaw)*flank,-bx+1.6,bx-1.6);
        tz=clamp(etz-Math.sin(e.yaw)*flank,-bz+1.6,bz-1.6);
        if(sim.protection>0.4 && dist<4) {tx+=Math.cos(e.yaw)*((id%2)?2.4:-2.4);tz-=Math.sin(e.yaw)*((id%2)?2.4:-2.4);}
        hop=dist<6.4 && dist>3.1 && c.speed>7 && c.aiJump<=0 &&
          Math.cos(ang(Math.atan2(e.x-c.x,e.z-c.z)-c.yaw))>.91 &&
          (id===2 || Math.sin(t*.6+id)>0.6);
        if(hop)c.aiJump=4.8+id*.8;
        targetSpeed=10.5+id*.43-rank*.27;avoid=.73;
      }
      let dx=tx-c.x,dz=tz-c.z; dist=Math.hypot(dx,dz)||.001;dx/=dist;dz/=dist;
      // Local steering around solid props; ramps remain intentional driveable routes.
      for(const o of obstacles){
        const ox=o.x-c.x,oz=o.z-c.z,ahead=ox*dx+oz*dz,side=ox*dz-oz*dx;
        if(ahead<-.15||ahead>o.r+3.7||Math.abs(side)>o.r+1.65)continue;
        const sign=side===0?(id%2?1:-1):Math.sign(side);
        const w=avoid*(1-Math.max(0,ahead)/(o.r+3.7))*(1-Math.abs(side)/(o.r+1.65))*2.7;
        const oxDir=dx;dx-=dz*w*sign;dz+=oxDir*w*sign;
      }
      let error=ang(Math.atan2(dx,dz)-c.yaw);
      // A three-point turn prevents spinning the wheels forever against a barrier.
      c.stuckTime=(Math.abs(c.speed)<1.6 && t>2)?c.stuckTime+dt:Math.max(0,c.stuckTime-3*dt);
      if(c.stuckTime>1.0&&c.reverseFor<=0){c.reverseFor=.66;c.stuckTime=0;}
      if(c.reverseFor>0){c.reverseFor-=dt;return {steer:-clamp(error*1.8,-1,1),throttle:-.88};}
      targetSpeed*=1-.42*clamp((Math.abs(error)-.28)/1.35,0,1);
      const throttle=clamp(.19+(targetSpeed-c.speed)*.43,-.35,1);
      const weapon=botWeapon(c);
      return {throttle,steer:clamp(error*1.7,-1,1),mine:weapon===1,oil:weapon===2,
        jump:hop,brake:Math.abs(error)>1.3&&c.speed>8};
    }
    // Advance a detached guest truck against the same terrain and chassis physics.
    // Contacts with other trucks, jumps, traps and pickups wait for the host.
    function previewDrive(car,input,seconds) {
      const motion={throttle:input.throttle,steer:input.steer,brake:input.brake};
      previewing=true;
      try {
        for(let left=Math.min(.28,seconds); left>1e-6; left-=H) drive(car,motion,Math.min(H,left));
      } finally {previewing=false;}
    }
    function drive(c,input,dt){
      const ps=c.pitch,rs=c.roll,theta=c.yaw,cs=Math.cos(theta),sn=Math.sin(theta);
      const fx=sn,fz=cs,lx=cs,lz=-sn;
      const steer=clamp(Number(input.steer)||0,-1,1), throttle=clamp(Number(input.throttle)||0,-1,1);
      const brake=!!input.brake;
      c.steer=decay(c.steer,steer,10.5,dt);
      c.jumpDelay=Math.max(0,c.jumpDelay-dt);c.aiJump=Math.max(0,c.aiJump-dt);
      c.impactDelay=Math.max(0,c.impactDelay-dt);c.recoveryDelay=Math.max(0,c.recoveryDelay-dt);
      c.mineCd=Math.max(0,c.mineCd-dt);c.oilCd=Math.max(0,c.oilCd-dt);
      c.repick=Math.max(0,c.repick-dt);c.skid=Math.max(0,c.skid-dt);
      c.boostTime=Math.max(0,c.boostTime-dt);c.weaponGap=Math.max(0,c.weaponGap-dt);
      if(input.mine)deploy(c,'mine');if(input.oil)deploy(c,'oil');
      // Four unilateral damped springs. Each acts at its actual corner of the
      // wheelbase, so a diagonal log, lopsided landing or bank twists the body.
      let supports=0, fy=-G, ap=0, ar=0;
      const bodyP=Math.sin(ps),bodyR=Math.sin(rs);
      for(let i=0;i<4;i++){
        const wx=c.x+LX[i]*lx+LZ[i]*fx,wz=c.z+LX[i]*lz+LZ[i]*fz;
        const h=floor(wx,wz),base=c.y+LX[i]*bodyR+LZ[i]*bodyP, d=h-base;
        const normalV=c.vy+LX[i]*c.vRoll+LZ[i]*c.vPitch;
        if(d>-.23){
          // Do not suck the wheels into a slope after leaving its lip.
          const f=clamp(G*.25 + d*75 - normalV*4.55,0,68);
          supports+=d>-.135&&f>0.7?1:0;fy+=f;ap+=f*LZ[i]*1.18;ar+=f*LX[i]*1.21;
        }
        c.wheelY[i]=clamp(h+R-c.y,R+LX[i]*bodyR+LZ[i]*bodyP-.235,R+LX[i]*bodyR+LZ[i]*bodyP+.255);
      }
      const wasGround=c.grounded; c.grounded=supports>0;
      if(!c.grounded){c.air+=dt;c.airImpact=Math.max(c.airImpact,-c.vy);}
      else{
        if(!wasGround && c.air>.15 && c.airImpact>2.65){
          event('land',c.id,-1,Math.min(1,c.airImpact/9));c.grip=.78;
        }
        c.air=0;c.airImpact=0;
      }
      pad(c);
      const groundBlend=c.grounded?clamp(supports/2,0,1):0;
      let fwd=c.vx*fx+c.vz*fz, side=c.vx*lx+c.vz*lz;
      c.grip=c.skid>0?.19:decay(c.grip,1,2.1,dt);
      c.surface=surf(c.x,c.z);
      const grip=(c.surface==='gravel'? .74:c.surface==='wood'?.91:c.surface==='rubber'?1.09:1);
      const forwardBefore=fwd;
      const cap=c.boosting?22.5:15.9;
      let driveForce=throttle>=0?throttle*(c.boosting?29:19):throttle*(fwd>1?31:12);
      if(fwd<-.6 && throttle>.1)driveForce*=1.33;
      if((fwd>cap&&driveForce>0)||(fwd< -6.5&&driveForce<0))driveForce=0;
      if(fwd>cap-.2 && driveForce>0)driveForce*=clamp((cap-fwd)*3,0,1);
      const drag=(c.grounded?.37:.065)*fwd+.019*fwd*Math.abs(fwd);
      fwd+=(driveForce*groundBlend-drag)*dt;
      if(brake&&c.grounded)fwd=decay(fwd,0,1.36,dt);
      if(Math.abs(throttle)<.03&&c.grounded)fwd=decay(fwd,0,.37,dt);
      const lateral=(brake?2.45:9.1)*grip*c.grip*groundBlend + .045;
      side=decay(side,0,lateral,dt);
      c.vx=fx*fwd+lx*side;c.vz=fz*fwd+lz*side;
      const steerResponse=(1.03+1.43/(1+Math.abs(fwd)*.085)) * (brake?1.38:1);
      const desiredYaw=c.steer*steerResponse*clamp(fwd/3.5,-1,1)*grip*(c.skid>0?.3:1)+(c.skid>0?c.skidDir*1.9*clamp(c.skid/.55,0,1):0);
      c.yawV=decay(c.yawV,desiredYaw,dt>0?(c.grounded?6.0:1.55):0,dt);
      c.yaw=ang(c.yaw+c.yawV*dt);
      const acc=clamp((fwd-forwardBefore)/dt,-26,24),lat=fwd*c.yawV;
      ap+=acc*.074*groundBlend; ar+=lat*.12*groundBlend;
      if(!c.grounded){
        ap+=throttle*.9-ps*2.35;ar-=rs*2.35; // small amount of air control
      }
      c.vPitch+=(ap-2.55*c.vPitch)*dt; c.vRoll+=(ar-2.25*c.vRoll)*dt;
      c.pitch=clamp(c.pitch+c.vPitch*dt,-.80,.80);c.roll=clamp(c.roll+c.vRoll*dt,-.83,.83);
      if((Math.abs(c.pitch)>.79&&c.vPitch*c.pitch>0))c.vPitch*=.45;
      if((Math.abs(c.roll)>.82&&c.vRoll*c.roll>0))c.vRoll*=.45;
      if(input.jump&&c.grounded&&c.jumpDelay<=0){
        c.vy=Math.max(0,c.vy)+8.15+Math.min(1.0,Math.abs(fwd)*.048);
        c.vPitch+=.34; c.jumpDelay=1.30;c.grounded=false;c.air=.02;fy=-G;
        event('jump',c.id,-1,.72);
      }
      c.vy+=fy*dt;c.y+=c.vy*dt;c.x+=c.vx*dt;c.z+=c.vz*dt;
      const hh=floor(c.x,c.z);
      // Chassis skid plate is the last line of support at hard crests.
      if(c.y<hh-.42){c.y=hh-.42;c.vy=Math.max(0,c.vy);}
      c.speed=c.vx*Math.sin(c.yaw)+c.vz*Math.cos(c.yaw);
      c.wheelSpin=(c.wheelSpin+(c.grounded?fwd:decay(fwd,throttle*8,1,dt))*dt/R)%TAU;
      collideScenery(c);
    }
    function sceneryImpact(c,nx,nz,penetration){
      c.x+=nx*penetration;c.z+=nz*penetration;
      const vn=c.vx*nx+c.vz*nz;
      if(vn>=0)return;
      c.vx-=1.31*vn*nx;c.vz-=1.31*vn*nz;
      if(vn< -3&&c.impactDelay<=0){event('hit',c.id,-1,Math.min(1,-vn/14));c.impactDelay=.37;}
      c.yawV+=clamp((nx*Math.cos(c.yaw)-nz*Math.sin(c.yaw))*(-vn)*.11,-1.2,1.2);
      c.grip=.73;
    }
    function collideScenery(c) {
      const ex=bx-1.12,ez=bz-1.12;
      if(c.x>ex)sceneryImpact(c,-1,0,c.x-ex);else if(c.x< -ex)sceneryImpact(c,1,0,-ex-c.x);
      if(c.z>ez)sceneryImpact(c,0,-1,c.z-ez);else if(c.z< -ez)sceneryImpact(c,0,1,-ez-c.z);
      for(const o of obstacles){
        const dx=c.x-o.x,dz=c.z-o.z,min=o.r+.92,d2=dx*dx+dz*dz;
        if(d2>=min*min || (Number.isFinite(o.h)&&c.y>floor(o.x,o.z)+o.h+.03))continue;
        const d=Math.sqrt(d2);sceneryImpact(c,d?dx/d:1,d?dz/d:0,min-d);
      }
    }
    // Separating-axis contact for two oriented pickup footprints.
    function collide(a,b) {
      const dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y;
      if(dx*dx+dz*dz>10.9||Math.abs(dy)>1.38)return;
      const afx=Math.sin(a.yaw),afz=Math.cos(a.yaw),bfx=Math.sin(b.yaw),bfz=Math.cos(b.yaw);
      const axes=[[afx,afz],[afz,-afx],[bfx,bfz],[bfz,-bfx]];
      let depth=Infinity,nx=0,nz=0;
      for(const [x,z] of axes){
        const sep=dx*x+dz*z;
        const ext=1.28*(Math.abs(afx*x+afz*z)+Math.abs(bfx*x+bfz*z))
          +.94*(Math.abs(afz*x-afx*z)+Math.abs(bfz*x-bfx*z))-Math.abs(sep);
        if(ext<=0)return;
        if(ext<depth){depth=ext;const s=sep<0?-1:1;nx=x*s;nz=z*s;}
      }
      const key=a.id*4+b.id,fresh=sim.time-contacts[key]>.17;
      const top=dy>0?b:a, lower=dy>0?a:b;
      const stomp=Math.abs(dy)>.72 && !top.grounded && top.vy-lower.vy<-.55;
      if(!stomp && Math.abs(dy)>1.03)return;
      contacts[key]=sim.time;
      const vrel=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;
      const push=Math.max(0,vrel)*.73+(fresh?.40:0)+(stomp?2:0);
      a.vx-=nx*push;a.vz-=nz*push;b.vx+=nx*push;b.vz+=nz*push;
      const sep=stomp?.13:(depth+.008)*.505;
      a.x-=nx*sep;a.z-=nz*sep;b.x+=nx*sep;b.z+=nz*sep;
      if(stomp){
        top.vy=Math.max(3.9,Math.min(6.6,-top.vy*.5));
        top.y=Math.max(top.y,lower.y+1.08);lower.vRoll+=.75*(nx>0?1:-1);
      }
      if(fresh){
        const force=clamp((Math.max(0,vrel)+(stomp?7:0))*.07,.12,1);
        for(const c of [a,b]){c.yawV+=clamp((c===a?-1:1)*(nx*Math.cos(c.yaw)-nz*Math.sin(c.yaw))*force*1.25,-1.4,1.4);c.grip=.68;}
        if(vrel>1.7||stomp)event('hit',stomp?top.id:a.id,stomp?lower.id:b.id,force);
      }
      if((fresh||stomp) && sim.protection<=0 && (sim.owner===a.id||sim.owner===b.id)){
        changeOwner(sim.owner===a.id?b.id:a.id);
      }
    }
    function tick(actions){
      if(sim.winner!==-1)return;
      sim.time+=H; const prior=sim.owner;
      sim.protection=Math.max(0,sim.protection-H);
      if(sim.protection<1e-8)sim.protection=0;
      for(const c of sim.cars) {
        let action;
        if(humanMask&(1<<c.id)){
          const bits=queued[c.id];queued[c.id]=0;
          action=Object.assign({},actions[c.id],{jump:!!(bits&1),mine:!!(bits&2),oil:!!(bits&4)});
        }else action=bot(c,H);
        drive(c,action,H);
      }
      hazards(H);
      for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)collide(sim.cars[i],sim.cars[j]);
      if(sim.owner===-1){
        let near=1.66, pick=-1;
        for(const c of sim.cars){
          const d=distance(c,sim.flag);
          if(c.repick<=0&&d<near&&c.y<floor(sim.flag.x,sim.flag.z)+1.55){near=d;pick=c.id;}
        }
        if(pick!==-1)changeOwner(pick);
      }
      if(sim.owner>=0){
        const id=sim.owner;sim.flag.x=sim.cars[id].x;sim.flag.z=sim.cars[id].z;
        if(id===prior)sim.scores[id]=Math.min(GOAL,sim.scores[id]+H);
        if(sim.scores[id]>GOAL-1e-8){sim.scores[id]=GOAL;sim.winner=id;event('win',id);}
        sim.hold=sim.scores[id];
      }
    }
    function step(dt,input,remoteInputs=EMPTY){
      if(sim.winner!==-1 || !Number.isFinite(dt) || dt<=0)return;
      const actions=[input||EMPTY,null,null,null];humanMask=1;
      for(let id=0;id<4;id++){
        if(remoteInputs&&Object.prototype.hasOwnProperty.call(remoteInputs,id)){
          humanMask|=1<<id;actions[id]=remoteInputs[id]||EMPTY;
        }
        if(humanMask&(1<<id)){
          const b=edgeBits(actions[id]);queued[id]|=b&~held[id];held[id]=b;
        }else held[id]=queued[id]=0;
      }
      debt+=Math.min(.2,dt);
      while(debt+1e-10>=H&&sim.winner===-1){tick(actions);debt-=H;}
    }
    return reset();
  }
  root.GarageSim={create,rules:RULES};
})(typeof globalThis!=="undefined"?globalThis:window);
