/* Attic Run. The same deck outlines drive wheel contacts, visuals and radar.
   One run owns the movable surfaces. No opponents or network clock here. */
(function(root){
  'use strict';
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const stepTime=1/90,voidY=-26,pi=Math.PI;
  const checkpoints=[
    [-72,52,pi,'Разминка','Держись середины настила'],
    [-59,4,pi,'Узкая балка','Поверни налево и выровняйся перед балкой'],
    [-59,-40,pi/2,'Прыжок','Прыгай у белой полосы'],
    [-13,-40,0,'Маятники','Остановись у полосы и выбери момент'],
    [-22,39,pi/2,'Через люк','Включи турбо на бирюзовой полосе'],
    [49,39,pi,'На время','Поверни к мишени. Выстрел опустит мост'],
    [52,-20,-pi/2,'Платформа','Прыгай у белой полосы, затем жди платформу'],
    [25,-48,pi/2,'Равновесие','Сбавь скорость в центре качелей'],
    [48,-33,-pi/2,'Финиш','Остановись у флага']
  ].map(([x,z,yaw,title,hint],id)=>({id,x,z,yaw,title,hint}));
  const targets=[{x:49,z:28.5,y:2.2,kind:'wall'}];
  const sprint={limit:11,x:49,lip:29,end:12,width:4.7,exit:62.85};
  // The three middle bobs crest in sequence at the pace of a truck
  // accelerating from the line. A single signal covers the whole group.
  function weight(x,z,period,delay=0,line=true){
    return {x,z,period,delay,line,axle:13,length:11.2,amplitude:7.4};
  }
  const weights=[weight(-13,-24,3.54),weight(-35,-5.5,3.24),
    weight(-35,.5,3.24,.37,false),weight(-35,6.5,3.24,.74,false),weight(-22,25.5,3.08)];
  const spiral={x:70,z:-43,r:10,rise:16.5,arc:3*pi,width:4.4};
  const launch={start:-15,lip:3,rise:5.5,landing:33,z:39};
  const slider={x:13,near:-28,far:-40,width:5,travel:12,duration:2.8,hold:.65,zone:2};
  const tilt={x:45,z:-48,half:12,width:3.6,pivot:1.15,zone:1.85,gate:54,hold:1.25};
  const smooth=u=>u*u*(3-2*u);
  const roads=[],pads=[],cells=[];
  // Approximate rounded bends by short cross-sections. Pair each visible
  // triangle with oriented half planes so tyre contact ends exactly on the lip.
  function cell(points,type,y=0,slope=null){
    // On tight inner bends the offset edge can reverse. Accept either winding.
    const [u,v,w]=points;
    if((v[0]-u[0])*(w[1]-u[1])<(w[0]-u[0])*(v[1]-u[1]))points.reverse();
    const edges=points.map(([x,z],i)=>{
      const [a,b]=points[(i+1)%points.length];
      return [z-b,a-x,x*b-a*z];
    });
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    cells.push({edges,type,y,slope,minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)});
  }
  function road(stage,width,path,type='wood'){
    const points=[path[0]];
    for(let i=1;i<path.length-1;i++){
      const b=path[i],prev=path[i-1],next=path[i+1];
      const incoming=Math.hypot(prev[0]-b[0],prev[1]-b[1]);
      const outgoing=Math.hypot(next[0]-b[0],next[1]-b[1]);
      const v=prev.map((n,k)=>(n-b[k])/incoming),u=next.map((n,k)=>(n-b[k])/outgoing);
      if(Math.abs(v[0]*u[0]+v[1]*u[1])<1e-6){
        // A circular elbow keeps its inside edge from folding back on itself,
        // even at a junction with a short, straight bridge.
        const radius=Math.min(stage===3?5.25:7.6,incoming*(i===1?.93:.48),outgoing*(i===path.length-2?.93:.48));
        for(let j=0;j<=12;j++){
          const a=j*pi/24;
          points.push(b.map((n,k)=>n+radius*(v[k]*(1-Math.sin(a))+u[k]*(1-Math.cos(a)))));
        }
        continue;
      }
      function toward(a){
        const t=Math.min(.48,8/Math.hypot(a[0]-b[0],a[1]-b[1]));
        return b.map((v,k)=>v+(a[k]-v)*t);
      }
      const a=toward(path[i-1]),c=toward(path[i+1]);
      for(let j=0;j<=12;j++){
        const t=j/12;
        points.push(b.map((v,k)=>a[k]*(1-t)**2+v*2*t*(1-t)+c[k]*t*t));
      }
    }
    points.push(path.at(-1));
    strip(stage,width,points,type);
  }
  function strip(stage,width,points,type){
    const levels=points.map(([x,z],i)=>{
      if(type==='spiral')return spiralY(spiral.arc*i/(points.length-1));
      if(type==='summit')return spiral.rise;
      if(type==='ramp')return rampY(x);
      if(type==='rise')return 2.6*clamp((-x-66.6)/5.96,0,1);
      if(type==='beam')return 2.6*(z+32)/12;
      return 0;
    });
    const sections=points.map(([x,z],i)=>{
      if(type==='spiral'&&(i===0||i===points.length-1)){
        const d=(i===0?1:-1)*width/2;
        return [[x,z+d],[x,z-d]];
      }
      const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],s=width/2/Math.hypot(dx,dz);
      return [[x-dz*s,z+dx*s],[x+dz*s,z-dx*s]];
    });
    for(let i=1;i<sections.length;i++){
      const [a,b]=sections[i-1],[c,d]=sections[i];
      // A deck triangle has two vertices at one elevation and a third
      // at the next. Store its plane for contact queries on overlapping laps.
      function face(p,q,t,y,end){
        const dx=q[1]-p[1],dz=p[0]-q[0];
        const diff=dx*(t[0]-p[0])+dz*(t[1]-p[1]);
        const k=diff?(end-y)/diff:0;
        cell([p,q,t],type,y,k?[dx*k,dz*k,-(dx*p[0]+dz*p[1])*k]:null);
      }
      face(a,b,c,levels[i-1],levels[i]);face(d,c,b,levels[i],levels[i-1]);
    }
    roads.push({stage,width,points,sections,levels,type});
  }
  function pad(id,w,d){
    const {x,z}=checkpoints[id],a=w/2,b=d/2;
    const y=id===8?spiral.rise:0;
    pads.push({x,z,w,d,id,y});
    cell([[x-a,z-b],[x+a,z-b],[x+a,z+b],[x-a,z+b]],'pad',y);
  }
  const rampY=x=>launch.rise*clamp((x-launch.start)/(launch.lip-launch.start),0,1)**2;
  const spiralY=a=>spiral.rise*a/spiral.arc;
  pad(0,16,13); pad(1,16,14); pad(2,17,16); pad(3,19,17);
  pad(4,17,16); pad(5,32,20); pad(6,23,16); pad(7,16,16); pad(8,14,11);
  road(0,12,[[-72,46],[-72,31],[-59,19],[-59,10]]);
  road(1,8,[[-59,-2],[-59,-12],[-80,-12],[-80,-20]],'rise');
  road(1,4.5,[[-80,-20],[-80,-32]],'beam');
  road(1,8,[[-80,-32],[-80,-40],[-67,-40]]);
  road(2,9,[[-51,-40],[-38,-40]]);
  road(2,11,[[-31.5,-40],[-22,-40]]);
  road(3,7.6,[[-13,-32],[-13,-18],[-35,-18],[-35,14],[-22,14],[-22,32]]);
  strip(4,8.4,Array.from({length:37},(_,i)=>[launch.start+(launch.lip-launch.start)*i/36,39]),'ramp');
  road(5,sprint.width,[[sprint.x,sprint.lip],[sprint.x,sprint.end]],'bridge');
  road(5,6.2,[[49,12],[49,4],[80,4],[80,-20],[62,-20]],'sprint');
  road(6,5,[[41,-20],[35,-20]]);
  road(6,5.3,[[28,-20],[13,-20],[13,-28]]);
  road(6,slider.width,[[slider.x,slider.near],[slider.x,slider.far]],'slider');
  road(7,tilt.width,[[tilt.x-tilt.half,tilt.z],[tilt.x+tilt.half,tilt.z]],'balance');
  road(7,3.55,[[57,-48],[60,-48],[67,-53],[70,-53]],'snake');
  // One and a half turns. Sample explicitly so the contact mesh and the
  // rendered deck have the same edges, including at the vertical overlap.
  const turns=Array.from({length:145},(_,i)=>{
    const a=spiral.arc*i/144;
    return [spiral.x+spiral.r*Math.sin(a),spiral.z-spiral.r*Math.cos(a)];
  });
  strip(7,spiral.width,turns,'spiral');
  road(7,3.65,[[70,-33],[54,-33]],'summit');
  const jumps=[{x:-38,z:-40,dir:1},{x:35,z:-20,dir:-1}];
  function createCourse(){
    let run;
    function height(x,z,reference=run?.cars[0]?.y??0){
      if(z<=slider.near&&z>=slider.far&&Math.abs(x-slider.x-(run?.slide||0))<=slider.width/2)return 0;
      let best=voidY;
      for(const q of cells){
        if(q.type==='slider')continue;
        if(x<q.minX||x>q.maxX||z<q.minZ||z>q.maxZ)continue;
        if(!q.edges.every(([a,b,c])=>a*x+b*z+c>=-.00001))continue;
        if(q.type==='bridge'&&run?.bridge!==1)continue;
        if(q.type==='balance')return tilt.pivot+(x-tilt.x)*(run?.tilt??1)*tilt.pivot/tilt.half;
        // Use the surface nearest the truck, not the top lap of the spiral.
        const y=q.slope?q.y+q.slope[0]*x+q.slope[1]*z+q.slope[2]:q.y;
        if(best===voidY||Math.abs(y-reference)<Math.abs(best-reference))best=y;
      }
      return best;
    }
    const course={solo:true,bounds:{x:94,z:65},height,roads,pads,checkpoints,jumps,targets,tilt,slider,sprint,weights,rampY,spiralY,spiral,launch,voidY,
      pickups:[{id:0,x:-22,z:39,y:0,type:'boost'},{id:1,x:49,z:39,y:0,type:'cannon'}],obstacles:[],walls:[],crossings:[],build:(T,scene)=>root.buildAttic(T,scene,course),
      createRun(){return run=simulation(course);},createCourse};
    return course;
  }
  function simulation(course){
    const s={cars:[],models:[],flag:{...checkpoints.at(-1),y:spiral.rise},owner:-1,
      pickups:course.pickups.map(p=>({...p})),hazards:[],shots:[],events:[],step,reset,recover,protection:0};
    let debt,held,pending;
    const event=(type,extra={})=>s.events.push({car:0,from:-1,type,...extra});
    function respawn(){
      // Section indices only select mechanisms. Every attempt starts here.
      const p=checkpoints[0];
      s.checkpoint=0;s.time=0;s.sprintTime=0;s.climb=0;s.deckY=0;s.passed=0;s.signals=0;
      s.bridge=0;s.opened.wall=false;s.brokenAt=-10;
      s.remaining=0;s.struck=false;
      weights.forEach((w,i)=>{s.swings[i]=w.amplitude*Math.sin(-w.delay*2*pi/w.period);});
      s.cars[0]={id:0,x:p.x,z:p.z,y:0,yaw:p.yaw,vx:0,vy:0,vz:0,speed:0,steer:0,roll:0,pitch:0,
        wheelY:[.43,.43,.43,.43],wheelSpin:0,grounded:true,surface:'wood',boostTime:0,boosting:false,boost:0,
        boostCharges:0,cannonReady:false,turretYaw:p.yaw,aimTarget:-1,skid:0,mineCd:0,oilCd:0};
      s.edgeTime=0;s.tilt=1;s.tiltSpeed=0;s.fall=0;s.shots.length=0;
      for(const item of s.pickups)item.cooldown=0;
      s.ferry='waiting';
      s.slide=slider.travel;s.ferryTime=0;s.park=0;
      s.balance=0;s.gateLift=0;s.miss=false;
      held=0;pending=0;
    }
    function reset(models=[0]){
      Object.assign(s,{models,checkpoint:0,time:0,falls:0,winner:-1,owner:-1,opened:{wall:false},timeouts:0,sprintTime:0,swings:weights.map(()=>0),signals:0,
        bridge:0,brokenAt:-10,clearTime:0});
      debt=0;s.events.length=0;respawn();return s;
    }
    function recover(){
      if(s.winner!==-1||s.fall)return false;
      respawn();event('retry');return true;
    }
    function aim(c,fire){
      if(!c.cannonReady)return;
      const t=targets[0],dir=Math.atan2(t.x-c.x,t.z-c.z);
      c.aimTarget=Math.abs(angle(dir-c.yaw))<.55?0:-1;
      c.turretYaw=c.aimTarget===0?dir:c.yaw;
      if(c.aimTarget<0){if(fire)event('aim');return;}
      if(!fire)return;
      const d=Math.hypot(t.x-c.x,t.z-c.z);
      s.shots.push({x:c.x,y:1.8,z:c.z,yaw:c.turretYaw,pitch:Math.atan2(t.y-1.8,d),target:t});
      c.cannonReady=false;c.aimTarget=-1;event('fire');
    }
    function mechanisms(dt,c){
      const shot=s.shots[0];
      if(shot){
        const t=shot.target,d=Math.hypot(t.x-shot.x,t.z-shot.z),k=Math.min(1,dt*44/(d||.001));
        for(const axis of ['x','y','z'])shot[axis]+=(t[axis]-shot[axis])*k;
        if(k===1){
          s.opened[t.kind]=true;s.shots.pop();
          if(t.kind==='wall')s.brokenAt=s.time;
          event(t.kind);
        }
      }
      s.signals=0;
      weights.forEach((w,i)=>{
        s.swings[i]=w.amplitude*Math.sin((s.time-w.delay)*2*pi/w.period);
        // Leave time for reaction and acceleration from the stop line.
        const sweep=s.time%(w.period/2);
        if(sweep>=w.period/2-.45&&sweep<w.period/2-.055&&!(s.passed&(1<<i)))s.signals|=1<<i;
      });
      // Call the empty ferry on landing. A centred, stationary car engages it.
      if(s.checkpoint===6&&!s.fall){
        const aboard=c.grounded&&c.z<slider.near&&c.z>slider.far&&Math.abs(c.x-slider.x-s.slide)<=slider.width/2;
        if(s.ferry==='waiting'&&c.grounded&&c.x<28&&c.z< -16)s.ferry='returning';
        if(s.ferry==='boarding'){
          const parked=aboard&&Math.abs(c.z-(slider.near+slider.far)/2)<=slider.zone&&Math.abs(c.speed)<.65;
          s.park=parked?Math.min(1,s.park+dt/slider.hold):0;
          if(s.park===1){s.ferry='moving';event('depart');}
        }
        if(s.ferry==='returning'||s.ferry==='moving'){
          const outbound=s.ferry==='moving',old=s.slide;
          s.ferryTime=Math.min(1,s.ferryTime+dt/slider.duration);
          s.slide=slider.travel*smooth(outbound?s.ferryTime:1-s.ferryTime);
          if(aboard)c.x+=s.slide-old;
          if(s.ferryTime===1){
            s.ferry=outbound?'docked':'boarding';s.ferryTime=0;event('dock');
          }
        }
      }
      if(s.opened.wall&&s.bridge<1){
        s.bridge=Math.min(1,s.bridge+dt/.82);
        if(s.bridge===1){s.remaining=sprint.limit;event('sprint');}
      }else if(s.remaining>0&&!s.fall){
        const prev=Math.ceil(s.remaining);
        s.remaining=Math.max(0,s.remaining-dt);
        if(s.remaining<=1e-8){
          s.timeouts++;respawn();event('retry',{reason:'timeout'});return false;
        }
        if(prev>Math.ceil(s.remaining)&&s.remaining<=3)event('warning');
      }
      const load=c.grounded&&Math.abs(c.z-tilt.z)<tilt.width/2&&Math.abs(c.x-tilt.x)<=tilt.half;
      // Come to rest in the centre to release the exit arm. Going too
      // fast leaves room to back up and try again without losing a life.
      if(s.checkpoint===7&&s.balance<1){
        const steady=load&&Math.abs(c.x-tilt.x)<=tilt.zone&&Math.abs(c.speed)<.65;
        s.balance=steady?Math.min(1,s.balance+dt/tilt.hold):0;
        if(s.balance===1)event('balanced');
      }
      if(s.balance===1)s.gateLift=Math.min(1,s.gateLift+dt/.42);
      const target=load?clamp((tilt.x-c.x)/tilt.zone,-1,1):c.x>tilt.x&&s.checkpoint===7?-1:1;
      s.tiltSpeed+=((target-s.tilt)*19-s.tiltSpeed*6.4)*dt;
      s.tilt=clamp(s.tilt+s.tiltSpeed*dt,-1,1);
      return true;
    }
    function progress(c){
      if(!c.grounded)return;
      const next=pads[s.checkpoint+1];
      if(Math.abs(c.x-next.x)>next.w/2-.65||Math.abs(c.z-next.z)>next.d/2-.65)return;
      if(next.id===7&&s.ferry!=='docked'){
        // A diagonal leap onto the wrong landing misses the ferry's switch.
        respawn();event('retry',{reason:'ferry'});return;
      }
      if(next.id===8){
        if(s.balance<1||s.climb<.99||Math.abs(c.y-spiral.rise)>.1||Math.hypot(c.x-next.x,c.z-next.z)>4.4||Math.abs(c.speed)>2)return;
        s.winner=0;s.owner=0;s.clearTime=s.time;event('win');return;
      }
      if(next.id===6){
        if(!s.remaining||s.bridge!==1)return;
        s.sprintTime=sprint.limit-s.remaining;s.remaining=0;
      }
      if(next.id===4&&s.passed!==((1<<weights.length)-1))return;
      s.checkpoint=next.id;
      if(next.id===4||next.id===5)s.pickups[next.id-4].cooldown=1;
      c.boostCharges=next.id===4?1:0;c.cannonReady=next.id===5;
      c.boostTime=0;c.aimTarget=-1;s.miss=false;
      event('checkpoint',{number:next.id});
    }
    function tick(input,keys){
      const dt=stepTime,c=s.cars[0],h=course.height;
      s.time+=dt;
      if(!mechanisms(dt,c))return;
      if(s.fall){
        s.fall=Math.max(0,s.fall-dt);c.vy-=34*dt;c.y+=c.vy*dt;c.pitch-=1.75*dt;c.roll+=1.2*dt;
        if(s.struck){c.x+=c.vx*dt;c.z+=c.vz*dt;}
        if(!s.fall){const reason=s.struck?'swing':'fall';respawn();event('retry',{reason});}
        return;
      }
      const model=root.GarageSim.models[s.models[0]],gas=clamp(input.throttle||0,-1,1);
      const steer=clamp(input.steer||0,-1,1),prev=c.speed;
      c.steer+=(steer-c.steer)*.22;
      const onRamp=s.checkpoint===4&&Math.abs(c.z-39)<5&&c.x>=-26&&c.x<launch.lip&&Math.sin(c.yaw)>.86;
      if(keys&2&&c.boostCharges&&c.grounded){
        if(onRamp){
          if(Math.abs(c.yaw-pi/2)<.115)c.yaw=pi/2;
          c.boostCharges=0;c.boostTime=1.65;event('boost');
        }else event('lineup');
      }
      c.boostTime=Math.max(0,c.boostTime-dt);c.boosting=c.boostTime>0;c.boost=c.boostTime/1.65;
      if(c.grounded){
        const pace=c.boosting?30:16+(model.speed-24)*.7;
        const goal=input.brake?0:c.boosting?pace:gas<0?gas*6:gas*pace;
        const accel=input.brake?50:c.boosting?26:!gas?23:goal*prev<0?37:model.drive*.66;
        c.speed+=clamp(goal-c.speed,-dt*accel,dt*accel);
        const turn=c.steer*(c.speed<-.5?-1:1)*model.turn*(c.boosting?.76:2.32-.043*Math.abs(c.speed));
        c.yaw=angle(c.yaw+turn*dt);
        // A little forgiveness when straightening a keyboard-controlled truck.
        const axis=Math.round(c.yaw/(pi/2))*(pi/2);
        if(!steer&&Math.abs(c.steer)<.12&&Math.abs(axis-c.yaw)<.07)c.yaw+=(axis-c.yaw)*.24;
        c.vx=c.speed*Math.sin(c.yaw);c.vz=c.speed*Math.cos(c.yaw);
        c.roll+=(clamp(turn*c.speed*.006,-.12,.12)-c.roll)*.13;
        if(keys&1&&!c.boosting&&!onRamp){
          c.vy=9.7;c.grounded=false;event('jump',{strength:.72});
        }
      }else{
        // A brief late-input allowance only at the two manual jump lips.
        const lip=s.checkpoint===2?jumps[0]:s.checkpoint===6?jumps[1]:null;
        if(lip&&(keys&1)&&c.vy<=0&&c.vy>-2.25&&c.y<=0&&c.y>-.11&&
          Math.abs(c.z-lip.z)<3&&Math.abs(c.x-lip.x)<1.36&&c.vx*lip.dir>0){
          c.vy=9.7;event('jump',{strength:.72});
        }
        c.yaw=angle(c.yaw+c.steer*.88*dt);
        c.vx+=(Math.sin(c.yaw)*c.speed-c.vx)*.023;
        c.vz+=(Math.cos(c.yaw)*c.speed-c.vz)*.023;
      }
      aim(c,keys&4);
      const ox=c.x,oz=c.z;
      c.x+=c.vx*dt;c.z+=c.vz*dt;
      // A stationary axle, fixed-length chain and the same bob centre as the mesh.
      if(s.checkpoint===3)for(const [i,w] of weights.entries()){
        if(s.passed&(1<<i))continue;
        if(Math.abs(c.x-w.x)<4.2&&oz<w.z+2.8&&c.z>=w.z+2.8){
          s.passed|=1<<i;continue;
        }
        if(Math.abs(c.z-w.z)>=3)continue;
        const h=w.axle-Math.sqrt(w.length**2-s.swings[i]**2);
        if(Math.hypot(c.x-w.x-s.swings[i],c.z-w.z,c.y+.97-h)<2.78){
          const side=Math.sign(Math.cos((s.time-w.delay)*2*pi/w.period))||1;
          c.vx=side*15;c.vy=4;c.vz*=.3;c.grounded=false;
          s.struck=true;s.fall=.72;s.falls++;event('swing');return;
        }
      }
      // A jump cannot squeeze past a closed gate or an upright bridge.
      if(s.checkpoint===5&&oz>=30&&c.z<30){
        if(Math.abs(c.x-sprint.x)<4.8&&s.bridge<1){
          c.z=30;c.vz=0;c.speed=0;
          if(!s.miss){event('blocked');s.miss=true;}
        }
      }
      if(s.checkpoint===7&&s.gateLift<.8&&ox<=tilt.gate-1.6&&c.x>tilt.gate-1.6&&Math.abs(c.z-tilt.z)<3){
        c.x=tilt.gate-1.6;c.vx=0;c.speed=0;
      }
      // Convert actual approach speed into a ballistic launch. A late boost
      // does not add thrust in mid-air or rescue a short jump.
      if(ox<launch.lip&&c.x>=launch.lip&&Math.abs(c.z-39)<4.2&&c.grounded&&c.vx>0){
        c.y=launch.rise;c.grounded=false;c.vy=c.vx*.43;
        c.boostTime=0;c.boosting=false;c.boost=0;event('jump',{strength:.9});
      }
      const ground=h(c.x,c.z,c.y);
      if(c.grounded&&(ground===voidY||Math.abs(ground-c.y)>.48)){c.grounded=false;c.vy=0;}
      if(!c.grounded){
        const before=c.y;
        c.vy-=28*dt;c.y+=c.vy*dt;
        if(ground!==voidY&&c.vy<=0&&before>=ground-.035&&c.y<=ground){
          c.grounded=true;c.vy=0;event('land',{strength:.62});
        }
      }
      if(c.grounded)c.y=ground;
      const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw);
      let unsupported=0;
      for(let i=0;i<4;i++){
        const u=(i%2?-.82:.82),v=i<2?.8:-.82;
        const contact=h(c.x+u*cs+v*sn,c.z-u*sn+v*cs,c.y);
        if(contact===voidY||Math.abs(contact-c.y)>.8)unsupported++;
        c.wheelY[i]=.43+clamp(contact-c.y,-.18,.22);
      }
      // Brief overhang is recoverable. Two unsupported wheels on the final
      // rail eventually tip the pickup, even if its centre is still on wood.
      if(s.checkpoint===7&&s.balance===1&&c.grounded&&c.x>55){
        const progress=clamp(c.y/spiral.rise,0,1);
        s.climb=Math.max(s.climb,progress);
        s.deckY=c.y;
      }
      s.edgeTime=s.checkpoint===7&&c.x>=33&&c.grounded&&unsupported>=2?s.edgeTime+dt:0;
      if(s.edgeTime>.18){
        s.fall=.68;s.falls++;c.grounded=false;event('fall');return;
      }
      const pitch=c.grounded?clamp(((c.wheelY[0]+c.wheelY[1])-(c.wheelY[2]+c.wheelY[3]))/3.24-(c.speed-prev)*.08,-.32,.32):clamp(c.vy*.022,-.3,.28);
      c.pitch+=(pitch-c.pitch)*.18;c.wheelSpin+=c.speed*dt/.43;
      if(c.y<-.65||(s.climb>0&&c.y<s.deckY-1.5&&!c.grounded)){
        s.fall=.68;s.falls++;event('fall');
      }else progress(c);
    }
    function step(seconds,input={}){
      if(!Number.isFinite(seconds)||seconds<=0||s.winner!==-1)return;
      const bits=(input.jump?1:0)|(input.boostUse?2:0)|(input.fire?4:0);
      pending|=(bits&~held)|(input.jumpPress?1:0);held=bits;
      debt+=Math.min(.2,seconds);
      while(debt+1e-10>=stepTime&&s.winner===-1){
        tick(input,pending);pending=0;debt-=stepTime;
      }
    }
    return reset();
  }
  root.GarageAttic=createCourse();
})(globalThis);
