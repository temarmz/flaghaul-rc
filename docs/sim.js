/* Garage CTF — fixed-step local simulation; metres, seconds, radians. */
(function (root) {
  "use strict";
  const H = 1 / 90, G = 27.5, GOAL = 60, GUARD = 2, TAU = Math.PI * 2;
  const RULES = Object.freeze({goal:GOAL, protection:GUARD, mineCd:8, oilCd:11, mineLife:19, oilLife:13, boostDuration:1.15, maxBoost:3, boostRespawn:8, cannonRespawn:12, repick:1.15});
  const RACE = {catchUpDistance:12, maxExtraBoost:1.8};
  // Level road without boost: governor (m/s), motor force per unit mass, steering/grip ratio.
  const models = [
    {name:'Корсар',role:'Универсал',speed:24.5,drive:33.5,turn:1},
    {name:'Прибой',role:'Слалом',speed:24.3,drive:32,turn:1.15},
    {name:'Бархан',role:'Скорость',speed:25.2,drive:30,turn:.92},
    {name:'Егерь',role:'Разгон',speed:24,drive:39,turn:.95}
  ].map(Object.freeze);
  function lineup(first,guests={}){
    const ids=[first,guests[1],guests[2],guests[3]];
    const free=models.map((_,i)=>i).filter(i=>!ids.includes(i));
    return ids.map(i=>i??free.shift());
  }
  const LX = [.82, -.82, .82, -.82], LZ = [.80, .80, -.82, -.82], R = .43, CAB_HEIGHT = 1.65;
  const HOME = [[0,-11],[-11,-3],[11,4],[-6,13]];
  const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
  const decay = (v,target,rate,dt) => target + (v-target)*Math.exp(-rate*dt);
  const ang = a => Math.atan2(Math.sin(a),Math.cos(a));
  const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
  const EMPTY = Object.freeze({});
  function create(arena, opts) {
    opts = opts || {};
    const floor = (x,z,y) => arena.height(x,z,y);
    const surf = (x,z,y) => arena.surface ? arena.surface(x,z,y) : "concrete";
    const bx=arena.bounds.x, bz=arena.bounds.z, obstacles=arena.obstacles||[];
    const walls=arena.walls||[], crossings=arena.crossings||[];
    const sim = {cars:[], scores:[0,0,0,0], hazards:[], pickups:[], shots:[], flag:{x:0,y:0,z:0}, owner:-1, hold:0, protection:0, winner:-1, time:0, events:[], step, reset, recover, previewDrive};
    let debt=0, contacts=new Float64Array(16), nextHazard=1, nextShot=1, humanMask=1;
    // Pace attacks per target so an actual hit leaves time to regain steering.
    const nextAttack=new Float64Array(4);
    const held=new Uint8Array(4), queued=new Uint8Array(4);
    const edgeBits=i=>(i.jump?1:0)|(i.mine?2:0)|(i.oil?4:0);
    let previewing=false,round=0;
    function event(type, car, from, strength) {
      if(previewing)return;
      if(sim.events.length > 200) sim.events.splice(0,100);
      const e={type,car,from:from===undefined?-1:from,strength:strength||0};
      sim.events.push(e);return e;
    }
    function makeCar(id) {
      const grid=arena.grid?.[id], [x,z]=grid?[grid.x,grid.z]:HOME[id], yaw=grid?grid.yaw:Math.atan2(-x,-z), y=floor(x,z);
      return {id,x,z,y,yaw,gatesPassed:0,pitch:0,roll:0,steer:0,speed:0,wheelSpin:0,
        wheelY:[R,R,R,R],vx:0,vz:0,vy:0,grounded:true,boost:0,boosting:false,boostTime:0,boostCharges:arena.gates?1:0,cannonReady:false,aimTarget:-1,turretYaw:yaw,jumpLift:0,
        vPitch:0,vRoll:0,yawV:0,air:0,jumpDelay:0,impactDelay:0,mineCd:0,oilCd:0,skid:0,skidDir:1,repick:0,weaponGap:0,
        evadeDir:1,evadePhase:id*1.72,aiJump:0,aiDelay:arena.gates ? .025+(3-id)*.02 : .32+id*.20,reverseFor:0,
        stuckTime:0,grip:1,recoveryDelay:0,airImpact:0,surface:"concrete",route:null,escapeAfter:0};
    }
    function reset(ids=sim.models||lineup(0)){
      sim.models=ids.slice();
      sim.owner=-1; sim.hold=sim.protection=sim.time=0; sim.winner=-1;
      sim.cars.splice(0,sim.cars.length,...HOME.map((_,i)=>makeCar(i)));
      sim.events.length=0; sim.hazards.length=0;sim.shots.length=0;sim.scores.fill(0);
      sim.pickups.splice(0,sim.pickups.length,...(arena.pickups||[]).map(p=>{
        if(!p.spots)return {...p,cooldown:0};
        const slot=round%p.spots.length;
        return {...p,...p.spots[slot],slot,cooldown:1.5+p.id*.8};
      }));
      round++;
      if(arena.createBall)sim.ball=arena.createBall();
      sim.flag.x=arena.spawn?arena.spawn.x:0;sim.flag.z=arena.spawn?arena.spawn.z:0;
      sim.flag.y=floor(sim.flag.x,sim.flag.z,0);
      nextAttack.fill(0);contacts.fill(-10); debt=0;nextHazard=nextShot=1;humanMask=1;held.fill(0);queued.fill(0);
      return sim;
    }
    function changeOwner(id) {
      const previous=sim.owner, c=sim.cars[id];
      sim.owner=id; sim.hold=sim.scores[id]; sim.protection=GUARD;
      const rx=bx*.73,rz=bz*.72;
      const theta=Math.hypot(c.x,c.z)>2 ? Math.atan2(c.z/rz,c.x/rx) : c.evadePhase;
      const tx=-rx*Math.sin(theta), tz=rz*Math.cos(theta);
      c.evadeDir=(tx*Math.sin(c.yaw)+tz*Math.cos(c.yaw)>=0)?1:-1;
      c.evadePhase=theta;
      event(previous===-1?'capture':'steal',id,previous);
    }
    function drop(c,from) {
      if(sim.owner!==c.id||sim.protection>0)return;
      sim.owner=-1;sim.hold=0;sim.protection=0;
      sim.flag.x=c.x;sim.flag.z=c.z;
      // A dropped flag must stay reachable even if a jump ends over an inflatable.
      for(const o of obstacles)if(arena.bank){
        const dx=c.x-o.x,dz=c.z-o.z,d=Math.hypot(dx,dz);
        if(d<o.r+1.5){
          sim.flag.x=o.x+(d?dx/d:1)*(o.r+1.5);sim.flag.z=o.z+(d?dz/d:0)*(o.r+1.5);
        }
      }
      sim.flag.y=floor(sim.flag.x,sim.flag.z,c.y);c.repick=RULES.repick;event('drop',c.id,from);
    }
    function deploy(c,type) {
      const cd=type==='mine'?'mineCd':'oilCd';
      if(c[cd]>0)return;
      const back=1.77, x=clamp(c.x-Math.sin(c.yaw)*back,-bx+1,bx-1),
        z=clamp(c.z-Math.cos(c.yaw)*back,-bz+1,bz-1);
      const h={id:nextHazard++,type,x,z,y:floor(x,z,c.y),owner:c.id,armed:false,life:type==='mine'?RULES.mineLife:RULES.oilLife,
        arm:type==='mine'?.42:.27, hits:0};
      sim.hazards.push(h);c[cd]=RULES[cd];c.weaponGap=arena.gates?9:1.25;event(type,c.id);
    }
    function skid(c,sign){
      c.skid=1.55;c.skidDir=sign;c.grip=.19;c.yawV=sign*2.7;
      const lateral=clamp(Math.abs(c.speed)*.27,1.75,4.2);
      c.vx+=Math.cos(c.yaw)*lateral*sign;c.vz-=Math.sin(c.yaw)*lateral*sign;
    }
    function hazards(dt) {
      for(let i=sim.hazards.length-1;i>=0;i--){
        const h=sim.hazards[i];h.life-=dt;h.arm-=dt;h.armed=h.arm<=0;
        if(h.armed&&h.life>0){
          const mine=h.type==='mine',r=mine?1.26:1.58,ground=h.y;
          for(const c of sim.cars){
            if(c.id===h.owner||h.hits&(1<<c.id)||Math.abs(c.y-ground)>.55||distance(c,h)>r)continue;
            h.hits|=1<<c.id;const sign=((c.id+h.id)%2)?1:-1;
            if(mine){
              c.vy=Math.max(c.vy,9.75);c.vPitch+=.65;c.vRoll+=sign*.88;c.grounded=false;c.air=.02;
              c.grip=.58;h.life=0;
            }else{
              skid(c,sign);
            }
            nextAttack[c.id]=Math.max(nextAttack[c.id],sim.time+4);
            const hit=event(mine?'trapmine':'trapoil',c.id,h.owner,mine?.95:.65);
            if(sim.owner===c.id)hit.flagResult=sim.protection>0?'guarded':'dropped';
            drop(c,h.owner);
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
      if(arena.gates){
        // A passing car needs to arrive after the trap arms, not while still alongside.
        for(const e of sim.cars)if(e!==c&&sim.time>=nextAttack[e.id]){
          const dx=px-e.x,dz=pz-e.z,speed2=e.vx*e.vx+e.vz*e.vz;
          if(speed2<16||dx*dx+dz*dz>400||Math.abs(c.y-e.y)>4)continue;
          const eta=(dx*e.vx+dz*e.vz)/speed2;
          if(eta<.27||eta>.86||distance(predict(e,eta,true),{x:px,z:pz})>1.65)continue;
          if(c.oilCd<=0&&(eta<.43||c.id===2||c.mineCd>0))return 2;
          if(c.mineCd<=0&&eta>.42)return 1;
        }
        return 0;
      }
      let danger=Infinity,tail=false;
      for(const e of sim.cars)if(e!==c){
        const dx=e.x-c.x,dz=e.z-c.z,dd=Math.hypot(dx,dz);
        if(dd>17||Math.abs(c.y-e.y)>2)continue;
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
    function canCollect(c,p) {
      return p.type==='boost'?c.boostCharges<RULES.maxBoost:!c.cannonReady;
    }
    function collect(dt) {
      for(const p of sim.pickups){
        if(p.cooldown>0){
          p.cooldown=Math.max(0,p.cooldown-dt);
          if(p.cooldown>1e-8)continue;
          // Never materialise an item under a truck or just ahead of it.
          if(p.spots&&sim.cars.some(c=>distance(c,p)<32)){p.cooldown=.5;continue;}
          p.cooldown=0;
        }
        let collector=null,near=1.76;
        for(const c of sim.cars){
          if(!canCollect(c,p)||Math.abs(c.y-p.y)>1.16)continue;
          const d=distance(c,p);
          if(d<near){collector=c;near=d;}
        }
        if(!collector)continue;
        if(p.type==='boost')collector.boostCharges++;
        else {collector.cannonReady=true;collector.turretYaw=collector.yaw;}
        p.cooldown=p.type==='boost'?RULES.boostRespawn:RULES.cannonRespawn;
        if(p.spots){
          p.slot=(p.slot+1)%p.spots.length;
          Object.assign(p,p.spots[p.slot]);
          p.cooldown+=3+(p.id+p.slot)%3;
        }
        Object.assign(event('pickup',collector.id),{item:p.type,pickup:p.id});
      }
    }
    function boost(c) {
      if(c.boostCharges<=0||c.boostTime>0)return;
      c.boostCharges--;
      const speed=Math.hypot(c.vx,c.vz),tx=speed>1?c.vx/speed:Math.sin(c.yaw),
        tz=speed>1?c.vz/speed:Math.cos(c.yaw),speed2=Math.min(31,Math.max(12,speed+9.4));
      c.vx=tx*speed2;c.vz=tz*speed2;c.boostTime=RULES.boostDuration;
      if(arena.gates){
        // A collected boost lasts longer in pursuit, with the same cap for every driver.
        const deficit=(Math.max(...sim.scores)-sim.scores[c.id])*arena.length;
        c.boostTime+=clamp((deficit-RACE.catchUpDistance)/18,0,RACE.maxExtraBoost);
      }
      event('boost',c.id);
    }
    function targetFor(c) {
      if(sim.owner>=0&&sim.owner!==c.id)return sim.cars[sim.owner];
      const raceBot=arena.gates&&!(humanMask&(1<<c.id));
      let target=null,nearest=Infinity;
      for(const other of sim.cars){
        if(c===other)continue;
        const d=Math.hypot(other.x-c.x,other.y-c.y,other.z-c.z);
        if(raceBot){
          // Choose by distance, excluding a rival already covered by another bot.
          if(d>30||sim.time<nextAttack[other.id]||sim.shots.some(s=>s.target===other.id))continue;
          if(sim.cars.some(b=>b!==c&&!(humanMask&(1<<b.id))&&b.cannonReady&&b.aimTarget===other.id))continue;
        }
        if(d<nearest){nearest=d;target=other;}
      }
      return target;
    }
    function aim(c,dt) {
      if(!c.cannonReady){c.aimTarget=-1;c.turretYaw=c.yaw;return;}
      const target=targetFor(c);
      if(!target){c.aimTarget=-1;return;}
      c.aimTarget=target.id;
      const desired=Math.atan2(target.x-c.x,target.z-c.z);
      c.turretYaw=ang(c.turretYaw+clamp(ang(desired-c.turretYaw),-7*dt,7*dt));
    }
    const SHOT_SPEED=42, SHOT_LIFE=1.25, SHOT_RADIUS=.17;
    function fire(c) {
      if(!c.cannonReady||c.aimTarget<0)return;
      const t=sim.cars[c.aimTarget],yaw=c.turretYaw;
      const x=c.x+.98*Math.sin(yaw),z=c.z+.98*Math.cos(yaw),y=c.y+1.79;
      const pitch=Math.atan2(t.y+.86-y,Math.max(.5,Math.hypot(t.x-x,t.z-z)));
      const shot={id:nextShot++,owner:c.id,target:t.id,x,y,z,yaw,pitch,life:SHOT_LIFE};
      sim.shots.push(shot);c.cannonReady=false;c.aimTarget=-1;
      event('fire',c.id,t.id).shot=shot.id;
    }
    function hitsScenery(x,y,z) {
      if(Math.abs(x)>bx||Math.abs(z)>bz||y-SHOT_RADIUS<=floor(x,z,-Infinity))return true;
      if(arena.ceiling){
        const underside=arena.ceiling(x,z,-Infinity);
        if(y+SHOT_RADIUS>=underside&&y-SHOT_RADIUS<=floor(x,z))return true;
      }
      if(arena.railContact?.(x,z,y-SHOT_RADIUS,SHOT_RADIUS))return true;
      for(const w of walls)if(y-SHOT_RADIUS<w.h&&Math.abs(x-w.x)<w.w/2+SHOT_RADIUS&&Math.abs(z-w.z)<w.l/2+SHOT_RADIUS)return true;
      for(const o of obstacles){
        if(Math.hypot(x-o.x,z-o.z)>o.r+SHOT_RADIUS)continue;
        if(!Number.isFinite(o.h)||y-SHOT_RADIUS<=floor(o.x,o.z,-Infinity)+o.h)return true;
      }
      return false;
    }
    function advanceShots(dt) {
      for(let i=sim.shots.length-1;i>=0;i--){
        const s=sim.shots[i],t=sim.cars[s.target],dx=t.x-s.x,dz=t.z-s.z;
        // A brief opening curve assists close shots. After that, dodging across
        // the firing line works and a stationary truck is still reachable.
        const turn=2.8*dt*clamp((s.life-.96)/.34,0,1);
        s.yaw=ang(s.yaw+clamp(ang(Math.atan2(dx,dz)-s.yaw),-turn,turn));
        const elevation=Math.atan2(t.y+.86-s.y,Math.hypot(dx,dz));
        // Keep the pulse on its course when a driver jumps to evade it.
        if(!arena.gates||t.grounded)s.pitch+=clamp(elevation-s.pitch,-turn,turn);
        const vx=Math.sin(s.yaw)*Math.cos(s.pitch),vz=Math.cos(s.yaw)*Math.cos(s.pitch);
        s.x+=vx*SHOT_SPEED*dt;s.y+=Math.sin(s.pitch)*SHOT_SPEED*dt;s.z+=vz*SHOT_SPEED*dt;
        s.life-=dt;
        let spent=s.life<=0||hitsScenery(s.x,s.y,s.z);
        if(!spent)for(const car of sim.cars){
          if(car.id===s.owner||s.y<car.y-.04||s.y>car.y+CAB_HEIGHT+.18)continue;
          const x=s.x-car.x,z=s.z-car.z,cs=Math.cos(car.yaw),sn=Math.sin(car.yaw);
          if(Math.abs(x*cs-z*sn)>1.05||Math.abs(x*sn+z*cs)>1.42)continue;
          skid(car,(car.id+s.id)%2?-1:1);
          nextAttack[car.id]=sim.time+8;
          const hit=event('shotHit',car.id,s.owner,.74);
          hit.shot=s.id;if(sim.owner===car.id)hit.flagResult=sim.protection>0?'guarded':'dropped';
          drop(car,s.owner);spent=true;break;
        }
        if(spent)sim.shots.splice(i,1);
      }
    }
    // Recovery puts a truck back on its wheels within the same local patch.
    // The carrier cannot use it to teleport with the flag or cancel a chase.
    function recover(id=0) {
      const c=sim.cars[id];
      if(!c || sim.winner!==-1 || c.recoveryDelay>0 || sim.owner===id) return false;
      const gate=arena.gates?.[c.gatesPassed%arena.gates.length];
      const lane=(id-1.5)*1.6;
      const sx=gate?gate.x+gate.dz*lane:clamp(c.x,-bx+2,bx-2),sz=gate?gate.z-gate.dx*lane:clamp(c.z,-bz+2,bz-2);
      let best=null, bestCost=Infinity;
      for(let ring=0;ring<=4;ring++) for(let k=0;k<(ring?12:1);k++){
        const a=TAU*k/12, x=clamp(sx+ring*Math.sin(a),-bx+2,bx-2),
          z=clamp(sz+ring*Math.cos(a),-bz+2,bz-2);
        const h=floor(x,z,c.y);
        if(arena.ceiling&&arena.ceiling(x,z,c.y)<h+CAB_HEIGHT+.18)continue;
        if(obstacles.some(o=>Math.hypot(o.x-x,o.z-z)<o.r+1.6 && (!Number.isFinite(o.h)||h<=floor(o.x,o.z,-Infinity)+o.h)))continue;
        if(gate&&(arena.railContact(x,z,h,1.4)||sim.cars.some(other=>other!==c&&Math.hypot(x-other.x,z-other.z)<2.7)))continue;
        if(walls.some(w=>h<w.h&&Math.abs(w.x-x)<w.w/2+1.45&&Math.abs(w.z-z)<w.l/2+1.45))continue;
        const slope=Math.max(Math.abs(floor(x+1,z,h)-h),Math.abs(floor(x,z+1,h)-h));
        const cost=ring*.22+slope*3;if(cost<bestCost){best={x,z,h};bestCost=cost;}
      }
      if(!best) return false;
      c.x=best.x;c.z=best.z;c.y=best.h+.16;
      c.vx=c.vz=c.vy=c.vPitch=c.vRoll=c.pitch=c.roll=c.yawV=c.speed=0;
      const next=arena.gates?.[(c.gatesPassed+1)%arena.gates.length]||arena.spawn||{x:0,z:0};
      c.yaw=Math.atan2(next.x-c.x,next.z-c.z); c.grounded=false;c.air=0;c.stuckTime=0;
      c.recoveryDelay=2;return true;
    }
    // Visit the ramp toe or the tunnel mouth when a straight chase would put
    // the truck underneath its target or against a tunnel wall.
    function crossingWaypoint(c,target){
      for(const j of crossings){
        const halfW=j.w/2,halfL=j.l/2;
        const local=(p)=>[(p.x-j.x)*j.c-(p.z-j.z)*j.s,(p.x-j.x)*j.s+(p.z-j.z)*j.c];
        const point=(u,v)=>({x:j.x+j.c*u+j.s*v,z:j.z-j.s*u+j.c*v});
        const [u,v]=local(c),side=u<0?-1:1,end=v<0?-1:1;
        let kind='';
        if(target){
          const [tu,tv]=local(target);
          if(Math.abs(tu)<=halfW && Math.abs(tv)<halfL-2){
            const deck=floor(target.x,target.z);
            if(deck>1.3 && target.y>=deck-.8){
              const ownDeck=floor(c.x,c.z);
              if(!(Math.abs(u)<halfW&&Math.abs(v)<halfL&&ownDeck>1&&c.y>=ownDeck-.8))kind='deck';
            }else if(j.type==='tunnel' && Math.abs(tv)<halfL*(1-2*j.approach) &&
                     (Math.abs(v)>halfL*(1-2*j.approach)-1.4||c.y>2))kind='tunnel';
          }
        }else if(c.route?.bridge===j&&c.route.kind==='escape'&&c.route.owner===sim.owner){
          kind='escape';
        }else if(sim.time>=c.escapeAfter&&Math.abs(u)<halfW+3 && Math.abs(Math.abs(v)-halfL)<4 &&
                 (Math.sin(c.yaw)*j.s+Math.cos(c.yaw)*j.c)*end<.25){
          kind='escape';
        }
        if(!kind)continue;
        if(c.route?.bridge!==j||c.route.kind!==kind||c.route.owner!==sim.owner||sim.time>c.route.until){
          const via=[];
          if(kind==='deck'){
            if(Math.abs(v)<halfL+1){
              if(Math.abs(u)<halfW+1)via.push(point(side*(halfW+4.5),v));
              via.push(point(side*(halfW+4.5),end*(halfL+4.5)));
            }
            via.push(point(0,end*(halfL+4.5)),point(0,end*(halfL*.63)));
          }else if(kind==='tunnel'){
            if(Math.abs(u)<halfW+2)via.push(point(side*(halfW+4.5),v));
            via.push(point(side*(halfW+4.5),0),point(0,0));
          }else{
            via.push(point(0,end*(halfL-4)),point(0,-end*(halfL+4)));
          }
          c.route={bridge:j,kind,owner:sim.owner,via,until:sim.time+20};
        }
        const via=c.route.via;
        while(via.length&&distance(c,via[0])<2.8)via.shift();
        if(via.length)return via[0];
        if(kind==='escape')c.escapeAfter=sim.time+12;
        break;
      }
      c.route=null;return null;
    }
    function pursuitPower(c){
      if(!arena.gates||previewing||humanMask&(1<<c.id))return 0;
      if(c.gatesPassed>=arena.gates.length*2.5)return 0;
      const gap=(Math.max(...sim.scores)-sim.scores[c.id])*arena.length;
      return clamp((gap-12)/42,0,1)*(c.id===3?2.4:1.6);
    }
    function circuitShot(c,target){
      if(sim.time<nextAttack[target.id]||sim.shots.some(s=>s.target===target.id))return false;
      const ace=c.id===3;
      // A retreating target has much more time to dodge than an approaching one.
      const closing=(target.x-c.x)*target.vx+(target.z-c.z)*target.vz<0;
      const range=closing?(ace?29:22):(ace?15:11);
      return distance(c,target)<range;
    }
    function circuitPlan(c) {
      const id=c.id;
      let tx,tz,targetSpeed,attackBoost,hop=false;
      const gate=arena.gates[(c.gatesPassed+1)%arena.gates.length];
      const along=(c.x-gate.x)*gate.dx+(c.z-gate.z)*gate.dz;
      const path=arena.line,local=arena.nearest(c.x,c.z);
      const ahead=path[(local.i+3)%path.length],exit=path[(local.i+6)%path.length];
      const bend=Math.abs(ang(Math.atan2(exit.dx,exit.dz)-Math.atan2(local.dx,local.dz)));
      const missed=along>0&&(local.i-gate.i+path.length)%path.length<7;
      const aim=missed?gate:ahead;
      const behind=missed?-5:0;
      // A tight inside line wins time on bends. Close the door on a pursuer,
      // or move across a rival's flank while drawing level.
      const turn=local.dz*ahead.dx-local.dx*ahead.dz;
      let lane=clamp(turn*3,-1.7,1.7)+(id-2)*.55;
      let rival=null,priority=Infinity;
      for(const e of sim.cars)if(e!==c){
        const x=e.x-c.x,z=e.z-c.z,lead=x*local.dx+z*local.dz;
        const side=(e.x-local.x)*local.dz-(e.z-local.z)*local.dx;
        if(lead< -12||lead>14||Math.abs(side)>5.5||Math.abs(e.y-c.y)>3||e.skid>.6)continue;
        const cost=Math.hypot(x,z);
        if(cost<priority){priority=cost;rival={lead,side};}
      }
      if(rival&&!missed){
        const {lead,side}=rival;
        const inside=side>0?-1:1;
        if(lead<2.8)lane=side+inside*.35;
        else if(lead>0)lane=side+inside*(id===3?1.65:2.35);
        lane=clamp(lane,-3.6,3.6);
      }
      if(c.grounded&&c.speed>9&&c.jumpDelay<=0&&bend<.95&&c.skid<=0){
        for(const h of sim.hazards){
          if(h.owner===id||h.hits&(1<<id))continue;
          const x=h.x-c.x,z=h.z-c.z,eta=(x*c.vx+z*c.vz)/(c.vx*c.vx+c.vz*c.vz);
          if(eta>.26&&eta<.39&&h.arm<eta&&distance(predict(c,eta,true),h)<1.9){hop=true;break;}
        }
      }
      attackBoost=!missed&&c.grounded&&c.skid<=0&&bend<(id===3?1.12:.98)&&
        (c.speed>7||rival?.lead>0&&c.speed>4);
      for(const j of arena.jumps){
        const x=j.x-c.x,z=j.z-c.z,d=x*local.dx+z*local.dz;
        if(d< -7||d>19||Math.abs(x*local.dz-z*local.dx)>10)continue;
        const side=(j.x-local.x)*local.dz-(j.z-local.z)*local.dx;
        lane=id===3&&c.speed>12?side:-Math.sign(side)*2.8;
      }
      // Line up with the pickup early instead of snapping the steering at the last metre.
      if(!missed)for(const p of sim.pickups){
        const x=p.x-c.x,z=p.z-c.z,lead=x*local.dx+z*local.dz;
        if(!canCollect(c,p)||lead<2||lead>18||p.cooldown>0)continue;
        if(Math.abs(x*local.dz-z*local.dx)>9||Math.abs(c.y-p.y)>7)continue;
        const axis=arena.nearest(p.x,p.z);
        const pickupLane=(p.x-axis.x)*axis.dz-(p.z-axis.z)*axis.dx;
        // Hold the racing line if the detour would leave the inside open.
        if(Math.abs(pickupLane-lane)>1.4+id*.8)continue;
        lane=pickupLane;
        break;
      }
      tx=aim.x+aim.dx*behind+aim.dz*lane;tz=aim.z+aim.dz*behind-aim.dx*lane;
      // Do not brake against the boost. Lift only for the tightest corners.
      targetSpeed=(c.boostTime>0||attackBoost&&c.boostCharges?37:30)-5*local.grade
        -11*clamp(bend-.72,0,1);
      return {tx,tz,targetSpeed,attackBoost,hop};
    }
    function bot(c,dt) {
      const id=c.id, t=sim.time, owner=sim.owner;
      if(t<c.aiDelay) return EMPTY;
      let tx=sim.flag.x,tz=sim.flag.z,targetSpeed=16+id*.4, dist,attackBoost=false,hop=false,avoid=.96;
      if(arena.gates){
        ({tx,tz,targetSpeed,attackBoost,hop}=circuitPlan(c));
      }else if(owner===id) {
        // Switch between a short line inside the coves and a wider escape
        // over the lip so chasers can intercept the next crossing.
        const arc=arena.bank?Math.sin(t*.47+id*2):0;
        const rx=arena.bank?62+14*arc:bx*.73, rz=arena.bank?34+11*arc:bz*.72;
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
        targetSpeed=17;avoid=1.15;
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
        targetSpeed=15+id*.5-rank*.27;avoid=.73;
        // The long sides of the pool let the carrier chain boosts. On a
        // clear straight, use more throttle until the pursuer is in range.
        if(arena.bank)targetSpeed+=clamp((dist-6)*.36,0,6.5);
      }
      // Pick up useful equipment along the route without abandoning a close tackle.
      let detour=null;
      if(!arena.gates&&(owner===id||distance(c,sim.flag)>12)){
        let allowance=4.2;
        const routeLength=Math.hypot(tx-c.x,tz-c.z);
        for(const p of sim.pickups){
          if(p.cooldown>0||!canCollect(c,p)||Math.abs(c.y-p.y)>1.2)continue;
          const d=distance(c,p);
          if(d>13)continue;
          const extra=d+Math.hypot(tx-p.x,tz-p.z)-routeLength+.14*d;
          if(extra<allowance){detour=p;allowance=extra;}
        }
        if(detour){tx=detour.x;tz=detour.z;}
      }
      if(crossings.length){
        const waypoint=crossingWaypoint(c,detour||(owner===id?null:(owner<0?sim.flag:sim.cars[owner])));
        if(waypoint){tx=waypoint.x;tz=waypoint.z;targetSpeed=7.2;hop=false;}
      }
      const upper=arena.route?.(c,owner<0?sim.flag:owner===id?null:sim.cars[owner]);
      if(upper){tx=upper.x;tz=upper.z;targetSpeed=10;hop=false;}
      const bypass=arena.detour?.(c,tx,tz);
      if(bypass){tx=bypass.x;tz=bypass.z;hop=false;}
      let dx=tx-c.x,dz=tz-c.z; dist=Math.hypot(dx,dz)||.001;dx/=dist;dz/=dist;
      // Local steering around solid props; ramps remain intentional driveable routes.
      for(const o of obstacles){
        const ox=o.x-c.x,oz=o.z-c.z,ahead=ox*dx+oz*dz,side=ox*dz-oz*dx;
        if(ahead<-.15||ahead>o.r+3.7||Math.abs(side)>o.r+1.65)continue;
        if(Number.isFinite(o.h)&&c.y>floor(o.x,o.z,-Infinity)+o.h+.03)continue;
        const sign=side===0?(id%2?1:-1):Math.sign(side);
        const w=avoid*(1-Math.max(0,ahead)/(o.r+3.7))*(1-Math.abs(side)/(o.r+1.65))*2.7;
        const oxDir=dx;dx-=dz*w*sign;dz+=oxDir*w*sign;
      }
      let error=ang(Math.atan2(dx,dz)-c.yaw);
      // A three-point turn prevents spinning the wheels forever against a barrier.
      c.stuckTime=(Math.abs(c.speed)<1.6 && t>2)?c.stuckTime+dt:Math.max(0,c.stuckTime-3*dt);
      if(c.stuckTime>1.0&&c.reverseFor<=0){c.reverseFor=.66;c.stuckTime=0;}
      if(c.reverseFor>0){c.reverseFor-=dt;return {steer:-clamp(error*1.8,-1,1),throttle:-.88};}
      targetSpeed*=1-.42*clamp((Math.abs(error)-(arena.gates ? .65 : .28))/1.35,0,1);
      if(!arena.gates&&owner<0&&!detour&&!c.route)targetSpeed=Math.min(targetSpeed,4+dist*1.1);
      const throttle=clamp(.19+(targetSpeed-c.speed)*.43,-.35,1);
      const weapon=botWeapon(c),aimed=sim.cars[c.aimTarget];
      const fireAt=aimed&&Math.abs(ang(Math.atan2(aimed.x-c.x,aimed.z-c.z)-c.turretYaw))<.15&&
        (arena.gates?circuitShot(c,aimed):
          distance(c,aimed)<(Math.abs(aimed.speed)<2?27:13)&&(sim.owner!==aimed.id||sim.protection<.1));
      return {throttle,steer:clamp(error*(arena.gates?2.45:1.7),-1,1),mine:weapon===1,oil:weapon===2,
        jumpPress:hop,jump:hop,fire:!!fireAt,boostUse:c.boostCharges>0&&c.boostTime<=0&&(arena.gates?attackBoost:!c.route&&dist>10)&&Math.abs(error)<(arena.gates ? .42 : .26),brake:Math.abs(error)>1.3&&c.speed>8};
    }
    // Advance a detached guest truck against the same terrain and chassis physics.
    // Contacts with other trucks, jumps, traps and pickups wait for the host.
    function previewDrive(car,input,seconds) {
      const motion={throttle:input.throttle,steer:input.steer,brake:input.brake,jump:input.jump};
      previewing=true;
      try {
        for(let left=Math.min(.28,seconds); left>1e-6; left-=H) drive(car,motion,Math.min(H,left));
      } finally {previewing=false;}
    }
    function drive(c,input,dt){
      const model=models[sim.models[c.id]];
      const ps=c.pitch,rs=c.roll,theta=c.yaw,cs=Math.cos(theta),sn=Math.sin(theta);
      const fx=sn,fz=cs,lx=cs,lz=-sn;
      const steer=clamp(Number(input.steer)||0,-1,1), throttle=clamp(Number(input.throttle)||0,-1,1);
      const brake=!!input.brake;
      c.steer=decay(c.steer,steer,10.5*model.turn,dt);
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
      // Damp suspension travel relative to the moving contact patch. A truck
      // following a descent has negative world vy even at constant compression.
      const roadVy=arena.slope?.(c.x,c.z,c.vx,c.vz,c.y)||0;
      for(let i=0;i<4;i++){
        const wx=c.x+LX[i]*lx+LZ[i]*fx,wz=c.z+LX[i]*lz+LZ[i]*fz;
        const base=c.y+LX[i]*bodyR+LZ[i]*bodyP,h=floor(wx,wz,base),d=h-base;
        const normalV=c.vy-roadVy+LX[i]*c.vRoll+LZ[i]*c.vPitch;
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
      if(input.boostUse)boost(c);
      c.boosting=c.boostTime>0;c.boost=Math.min(1,c.boostTime/RULES.boostDuration);
      const groundBlend=c.grounded?clamp(supports/2,0,1):0;
      let fwd=c.vx*fx+c.vz*fz, side=c.vx*lx+c.vz*lz;
      c.grip=c.skid>0?.19:decay(c.grip,1,2.1,dt);
      c.surface=surf(c.x,c.z,c.y);
      const grip=(c.surface==='gravel'? .74:c.surface==='wood'?.91:c.surface==='rubber'?1.09:1);
      const forwardBefore=fwd;
      const grade=arena.slope?.(c.x,c.z,fx,fz,c.y)||0;
      const pursuit=pursuitPower(c);
      const cap=(c.boosting?31:model.speed+pursuit)-grade*5;
      let driveForce=throttle>=0?throttle*(c.boosting?54:model.drive+pursuit*1.6):throttle*(fwd>1?42:12);
      if(fwd<-.6 && throttle>.1)driveForce*=1.33;
      if((fwd>cap&&driveForce>0)||(fwd< -6.5&&driveForce<0))driveForce=0;
      if(fwd>cap-.2 && driveForce>0)driveForce*=clamp((cap-fwd)*3,0,1);
      const drag=(c.grounded?.37:.065)*fwd+.019*fwd*Math.abs(fwd);
      fwd+=((driveForce-G*grade)*groundBlend-drag)*dt;
      if(brake&&c.grounded)fwd=decay(fwd,0,1.36,dt);
      if(Math.abs(throttle)<.03&&c.grounded)fwd=decay(fwd,0,.37,dt);
      const pace=clamp((Math.abs(fwd)-10)/14,0,1);
      const lateral=(brake?2.45:(9.1+4*pace)*model.turn)*grip*c.grip*groundBlend + .045;
      if(arena.bank&&groundBlend){
        // Gravity pulls slow trucks off the banking, fast ones can carve across it.
        side-=G*arena.slope(c.x,c.z,lx,lz,c.y)*groundBlend*dt;
      }
      side=decay(side,0,lateral,dt);
      c.vx=fx*fwd+lx*side;c.vz=fz*fwd+lz*side;
      const steerResponse=model.turn*(1+.36*pace)*(1.03+1.43/(1+Math.abs(fwd)*.085)) * (brake?1.38:1);
      const desiredYaw=c.steer*steerResponse*clamp(fwd/3.5,-1,1)*grip*(c.skid>0?.3:1)+(c.skid>0?c.skidDir*1.9*clamp(c.skid/.55,0,1):0);
      c.yawV=decay(c.yawV,desiredYaw,dt>0?(c.grounded?6+2*pace:1.55):0,dt);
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
      if(input.jumpPress&&c.grounded&&c.jumpDelay<=0){
        c.vy=Math.max(0,c.vy)+8.15+Math.min(1.0,Math.abs(fwd)*.048);
        c.vPitch+=.34; c.jumpDelay=1.30;c.grounded=false;c.air=.02;fy=-G;
        c.jumpLift=.16;event('jump',c.id,-1,.72);
      }else if(c.jumpLift>0){
        if(input.jump&&c.vy>0){fy+=7.8;c.jumpLift=Math.max(0,c.jumpLift-dt);}
        else c.jumpLift=0;
      }
      const oldX=c.x,oldZ=c.z,oldY=c.y;
      c.vy+=fy*dt;c.y+=c.vy*dt;c.x+=c.vx*dt;c.z+=c.vz*dt;
      if(arena.ceiling){
        let roof=arena.ceiling(c.x,c.z,oldY);
        if(roof<Infinity&&roof<floor(c.x,c.z,oldY)+CAB_HEIGHT){
          // A low beam can be approached sideways but the cab cannot drive through it.
          const dx=c.x-oldX,dz=c.z-oldZ,length=Math.hypot(dx,dz);
          if(length){c.x=oldX;c.z=oldZ;sceneryImpact(c,-dx/length,-dz/length,0);}
          roof=arena.ceiling(c.x,c.z,oldY);
        }
        if(c.y+CAB_HEIGHT>roof){
          c.y=roof-CAB_HEIGHT;
          if(c.vy>3&&c.impactDelay<=0){event('hit',c.id,-1,Math.min(1,c.vy/12));c.impactDelay=.37;}
          c.vy=Math.min(0,c.vy);
        }
      }
      if(arena.launch?.(c,oldX,oldZ))event('jump',c.id,-1,.86);
      const hh=floor(c.x,c.z,oldY);
      // Chassis skid plate is the last line of support at hard crests.
      if(c.y<hh-.42){c.y=hh-.42;c.vy=Math.max(0,c.vy);}
      c.speed=c.vx*Math.sin(c.yaw)+c.vz*Math.cos(c.yaw);
      c.wheelSpin=(c.wheelSpin+(c.grounded?fwd:decay(fwd,throttle*8,1,dt))*dt/R)%TAU;
      collideScenery(c);
    }
    // Contact corrections come after driving and must respect the same roof clearance.
    function trySeparate(c,dx,dz,fromRail=false){
      const x=c.x+dx,z=c.z+dz;
      if(arena.ceiling){
        const roof=arena.ceiling(x,z,c.y);
        if(roof<Infinity&&roof<floor(x,z,c.y)+CAB_HEIGHT)return false;
      }
      if(!fromRail&&arena.railContact?.(x,z,c.y-.03,.95))return false;
      c.x=x;c.z=z;return true;
    }
    function sceneryImpact(c,nx,nz,penetration,fromRail=false,restitution=.31){
      if(penetration>0)trySeparate(c,nx*penetration,nz*penetration,fromRail);
      const vn=c.vx*nx+c.vz*nz;
      if(vn>=0)return;
      c.vx-=(1+restitution)*vn*nx;c.vz-=(1+restitution)*vn*nz;
      if(vn< -3&&c.impactDelay<=0){event(restitution>.5?'bounce':'hit',c.id,-1,Math.min(1,-vn/14));c.impactDelay=.37;}
      c.yawV+=clamp((nx*Math.cos(c.yaw)-nz*Math.sin(c.yaw))*(-vn)*.11,-1.2,1.2);
      c.grip=.73;
    }
    function collideScenery(c) {
      const ex=bx-1.12,ez=bz-1.12;
      if(c.x>ex)sceneryImpact(c,-1,0,c.x-ex);else if(c.x< -ex)sceneryImpact(c,1,0,-ex-c.x);
      if(c.z>ez)sceneryImpact(c,0,-1,c.z-ez);else if(c.z< -ez)sceneryImpact(c,0,1,-ez-c.z);
      for(const o of obstacles){
        const dx=c.x-o.x,dz=c.z-o.z,min=o.r+.92,d2=dx*dx+dz*dz;
        if(d2>=min*min || (Number.isFinite(o.h)&&c.y>floor(o.x,o.z,-Infinity)+o.h+.03))continue;
        if(o.kind==='float'&&c.y>=o.base+o.h-.32&&c.vy<0){
          // A glancing bounce carries on. A vertical landing rolls off the rim.
          if(Math.hypot(c.vx,c.vz)<4){
            const d=Math.sqrt(d2);
            c.vx=d?dx*6/d:6;c.vz=d?dz*6/d:0;
          }
          c.y=o.base+o.h+.05;c.vy=Math.max(6,-c.vy*.78);c.grounded=false;
          if(!c.impactDelay){event('bounce',c.id,-1,.85);c.impactDelay=.37;}
          continue;
        }
        const d=Math.sqrt(d2);sceneryImpact(c,d?dx/d:1,d?dz/d:0,min-d,false,o.restitution);
      }
      if(arena.railContact){
        const contact=arena.railContact(c.x,c.z,c.y-.03,.96);
        if(contact)sceneryImpact(c,contact.nx,contact.nz,contact.depth,true);
      }
      for(const w of walls){
        if(c.y>w.h+.03)continue;
        const wx=c.x-w.x,wz=c.z-w.z,hx=w.w/2,hz=w.l/2;
        const dx=wx-clamp(wx,-hx,hx),dz=wz-clamp(wz,-hz,hz),d=Math.hypot(dx,dz);
        if(d>=.92||floor(c.x-dx,c.z-dz,c.y)>w.h)continue;
        if(d>0)sceneryImpact(c,dx/d,dz/d,.92-d);
        else if(hx-Math.abs(wx)<hz-Math.abs(wz))sceneryImpact(c,wx>=0?1:-1,0,hx-Math.abs(wx)+.92);
        else sceneryImpact(c,0,wz>=0?1:-1,hz-Math.abs(wz)+.92);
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
      const shiftX=nx*sep,shiftZ=nz*sep;
      const movedA=trySeparate(a,-shiftX,-shiftZ),movedB=trySeparate(b,shiftX,shiftZ);
      // When one cab is against a beam, resolve the overlap on the free side.
      if(!movedA&&movedB)trySeparate(b,shiftX,shiftZ);
      if(!movedB&&movedA)trySeparate(a,-shiftX,-shiftZ);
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
    const previousPosition=new Float64Array(8);
    function circuitProgress(c,oldX,oldZ){
      const gates=arena.gates,count=gates.length,gate=gates[(c.gatesPassed+1)%count];
      const prev=gates[c.gatesPassed%count];
      const before=(oldX-gate.x)*gate.dx+(oldZ-gate.z)*gate.dz;
      const after=(c.x-gate.x)*gate.dx+(c.z-gate.z)*gate.dz;
      if(before<=0&&after>0&&Math.abs((c.x-gate.x)*gate.dz-(c.z-gate.z)*gate.dx)<=gate.width+.5){
        c.gatesPassed++;sim.scores[c.id]=c.gatesPassed/count;
        if(c.gatesPassed===3*count&&sim.winner<0){sim.winner=c.id;event('win',c.id);}
      }else{
        const dx=gate.x-prev.x,dz=gate.z-prev.z;
        const fraction=clamp(((c.x-prev.x)*dx+(c.z-prev.z)*dz)/(dx*dx+dz*dz),0,.995);
        sim.scores[c.id]=(c.gatesPassed+fraction)/count;
      }
    }
    function tick(actions){
      if(sim.winner!==-1)return;
      sim.time+=H; const prior=sim.owner;
      sim.protection=Math.max(0,sim.protection-H);
      if(sim.protection<1e-8)sim.protection=0;
      let firing=0;
      for(const c of sim.cars) {
        let action;
        if(humanMask&(1<<c.id)){
          const bits=queued[c.id];queued[c.id]=0;
          action=Object.assign({},actions[c.id],{jumpPress:!!(bits&1),mine:!!(bits&2),oil:!!(bits&4),boostUse:!!(bits&8),fire:!!(bits&16)});
        }else action=bot(c,H);
        if(arena.gates){previousPosition[c.id*2]=c.x;previousPosition[c.id*2+1]=c.z;}
        drive(c,action,H);
        arena.trick?.(c,H,event,RULES.maxBoost);
        if(action.fire)firing|=1<<c.id;
      }
      if(sim.ball)arena.moveBall(sim.ball,sim.cars,H,event);
      hazards(H);
      advanceShots(H);
      for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)collide(sim.cars[i],sim.cars[j]);
      if(arena.gates)for(const c of sim.cars){
        const point=arena.nearest(c.x,c.z);
        const offRoad=Math.hypot(c.x-point.x,c.z-point.z)>point.width+1.6;
        c.offRoadTime=offRoad?(c.offRoadTime||0)+H:0;
        if(c.offRoadTime>1.3&&recover(c.id)){c.offRoadTime=0;continue;}
        circuitProgress(c,previousPosition[c.id*2],previousPosition[c.id*2+1]);
      }
      if(!arena.gates&&sim.owner===-1){
        let near=1.66, pick=-1;
        for(const c of sim.cars){
          const d=distance(c,sim.flag);
          if(c.repick<=0&&d<near&&Math.abs(c.y-sim.flag.y)<1.55){near=d;pick=c.id;}
        }
        if(pick!==-1)changeOwner(pick);
      }
      if(sim.owner>=0){
        const id=sim.owner;sim.flag.x=sim.cars[id].x;sim.flag.z=sim.cars[id].z;sim.flag.y=sim.cars[id].y;
        if(id===prior)sim.scores[id]=Math.min(GOAL,sim.scores[id]+H);
        if(sim.scores[id]>GOAL-1e-8){sim.scores[id]=GOAL;sim.winner=id;event('win',id);}
        sim.hold=sim.scores[id];
      }
      collect(H);
      for(const c of sim.cars){
        const previous=c.aimTarget;
        aim(c,H);
        if(!(firing&(1<<c.id)))continue;
        if(arena.gates&&!(humanMask&(1<<c.id))&&c.aimTarget!==previous)continue;
        fire(c);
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
          const command=actions[id],buttons=edgeBits(command);
          // Both local and remote controls already emit one boost/fire pulse per
          // press. Two adjacent render frames can each contain a genuine press.
          queued[id]|=(buttons&~held[id])|(command.jumpPress?1:0)|(command.boostUse?8:0)|(command.fire?16:0);
          held[id]=buttons;
        }else held[id]=queued[id]=0;
      }
      debt+=Math.min(.2,dt);
      while(debt+1e-10>=H&&sim.winner===-1){tick(actions);debt-=H;}
    }
    return reset();
  }
  root.GarageSim={create,rules:RULES,models:Object.freeze(models),lineup};
})(typeof globalThis!=="undefined"?globalThis:window);
