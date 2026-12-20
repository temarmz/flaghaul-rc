/* Attic Run. The same deck outlines drive wheel contacts, visuals and radar.
   One run owns the movable surfaces. No opponents or network clock here. */
(function(root){
  'use strict';
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b)),angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const stepTime=1/90,voidY=-26,pi=Math.PI;
  const checkpoints=[
    [-72,52,pi,'Первые повороты','Доезжай до зелёных огней'],
    [-59,4,pi,'Развилка','Слева объезд, прямо узкая балка'],
    [-59,-40,pi/2,'Прыжок','Прыгай у белой полосы'],
    [-13,-40,0,'Змейка','Выбери путь вокруг ящиков'],
    [-22,39,pi/2,'Через люк','Включи турбо на бирюзовых стрелках'],
    [49,39,pi,'Один выстрел','Выбери рулём щит или замок моста'],
    [52,-7,pi,'На высоте','Налево, затем прыжок у полосы'],
    [13,-48,pi/2,'Равновесие','Сбавь скорость в центре качелей'],
    [63,-48,pi/2,'Финиш','Остановись у флага']
  ].map(([x,z,yaw,title,hint],id)=>({id,x,z,yaw,title,hint}));
  const targets=[{x:39,z:28.5,y:2.2,kind:'wall'},{x:62.6,z:28,y:2.2,kind:'bridge'}];
  const tilt={x:36,z:-48,half:15,width:4.6,pivot:1.15,zone:3,gate:48};
  const roads=[],pads=[],cells=[];
  // Approximate rounded bends by short cross-sections. Pair each visible
  // quad with oriented half planes so tyre contact ends exactly on the lip.
  function cell(points,type){
    const edges=points.map(([x,z],i)=>{
      const [a,b]=points[(i+1)%points.length];
      return [z-b,a-x,x*b-a*z];
    });
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    cells.push({edges,type,minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)});
  }
  function road(width,path,type='wood'){
    const points=[path[0]];
    for(let i=1;i<path.length-1;i++){
      const b=path[i];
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
    const sections=points.map(([x,z],i)=>{
      const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],s=width/2/Math.hypot(dx,dz);
      return [[x-dz*s,z+dx*s],[x+dz*s,z-dx*s]];
    });
    for(let i=1;i<sections.length;i++){
      const [a,b]=sections[i-1],[c,d]=sections[i];cell([a,b,d,c],type);
    }
    roads.push({width,points,sections,type});
  }
  function pad(id,w,d){
    const {x,z}=checkpoints[id],a=w/2,b=d/2;
    pads.push({x,z,w,d,id});
    cell([[x-a,z-b],[x+a,z-b],[x+a,z+b],[x-a,z+b]],'pad');
  }
  pad(0,16,13); pad(1,16,14); pad(2,17,16); pad(3,19,17);
  pad(4,17,16); pad(5,32,20); pad(6,23,16); pad(7,16,16); pad(8,24,17);
  road(12,[[-72,46],[-72,31],[-59,19],[-59,10]]);
  road(8.8,[[-66,4],[-82,4],[-82,-40],[-67,-40]]);
  road(4.5,[[-59,-2],[-59,-33]],'beam');
  road(9,[[-51,-40],[-38,-40]]);
  road(11,[[-31.5,-40],[-22,-40]]);
  road(8,[[-13,-32],[-13,-16],[-35,-16],[-35,11],[-22,11],[-22,32]]);
  road(4.1,[[-13,-16],[-13,11],[-22,11]],'beam');
  road(9,[[-14,39],[3,39]]);
  road(9,Array.from({length:13},(_,i)=>[3+8*i/12,39]),'ramp');
  road(13,[[29,39],[34,39]]);
  road(7.5,[[39,30],[39,16],[19,16],[19,-7],[41,-7]]);
  road(3.9,[[59,29],[59,9]],'bridge');
  road(5,[[59,9],[59,0]]);
  road(6,[[52,-14],[52,-26],[35,-26]]);
  road(6.6,[[28,-26],[13,-26],[13,-41]]);
  road(tilt.width,[[21,-48],[51,-48]],'balance');
  const rampY=x=>1.35*clamp((x-3)/8,0,1)**2;
  const jumps=[{x:-38,z:-40,dir:1},{x:35,z:-26,dir:-1}];
  function createCourse(){
    let run;
    function height(x,z){
      for(const q of cells){
        if(x<q.minX||x>q.maxX||z<q.minZ||z>q.maxZ)continue;
        if(!q.edges.every(([a,b,c])=>a*x+b*z+c>=-.00001))continue;
        if(q.type==='bridge'&&!(run?.opened.bridge&&run.bridge===1))continue;
        if(q.type==='balance')return tilt.pivot+(x-tilt.x)*(run?.tilt??1)*tilt.pivot/tilt.half;
        return q.type==='ramp'?rampY(x):0;
      }
      return voidY;
    }
    const course={solo:true,bounds:{x:94,z:65},height,roads,pads,checkpoints,jumps,targets,tilt,rampY,voidY,
      pickups:[{id:0,x:-22,z:39,y:0,type:'boost'},{id:1,x:49,z:39,y:0,type:'cannon'}],obstacles:[],walls:[],crossings:[],build:(T,scene)=>root.buildAttic(T,scene,course),
      createRun(){return run=simulation(course);},createCourse};
    return course;
  }
  function simulation(course){
    const s={cars:[],models:[],flag:{...checkpoints.at(-1),y:0},owner:-1,
      pickups:course.pickups.map(p=>({...p})),hazards:[],shots:[],events:[],step,reset,recover,protection:0};
    let debt,held,pending;
    const event=(type,extra={})=>s.events.push({car:0,from:-1,type,...extra});
    function respawn(){
      const p=checkpoints[s.checkpoint];
      const armed=p.id===5&&(!s.opened.wall||!s.opened.bridge);
      s.cars[0]={id:0,x:p.x,z:p.z,y:0,yaw:p.yaw,vx:0,vy:0,vz:0,speed:0,steer:0,roll:0,pitch:0,
        wheelY:[.43,.43,.43,.43],wheelSpin:0,grounded:true,surface:'wood',boostTime:0,boosting:false,boost:0,
        boostCharges:p.id===4?1:0,cannonReady:armed,turretYaw:p.yaw,aimTarget:-1,skid:0,mineCd:0,oilCd:0};
      s.tilt=1;s.tiltSpeed=0;s.fall=0;s.shots.length=0;
      for(const item of s.pickups)item.cooldown=Number(s.checkpoint>=item.id+4);
      s.balance=0;s.gateLift=0;s.miss=false;
      held=0;pending=0;
    }
    function reset(models=[0]){
      Object.assign(s,{models,checkpoint:0,time:0,falls:0,winner:-1,owner:-1,opened:{wall:false,bridge:false},
        bridge:0,brokenAt:-10,clearTime:0});
      debt=0;s.events.length=0;respawn();return s;
    }
    function recover(){
      if(s.winner!==-1||s.fall)return false;
      respawn();event('retry');return true;
    }
    function aim(c,fire){
      if(!c.cannonReady)return;
      let best=Infinity,index=-1;
      for(let i=0;i<targets.length;i++){
        const target=targets[i];
        if(s.opened[target.kind])continue;
        const yaw=Math.atan2(target.x-c.x,target.z-c.z),diff=Math.abs(angle(yaw-c.yaw));
        if(diff<best&&diff<1.38){best=diff;index=i;c.turretYaw=yaw;}
      }
      c.aimTarget=index;
      if(index<0){if(fire)event('aim');return;}
      if(!fire)return;
      const t=targets[index],d=Math.hypot(t.x-c.x,t.z-c.z);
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
      if(s.opened.bridge)s.bridge=Math.min(1,s.bridge+dt/.82);
      const load=c.grounded&&Math.abs(c.z-tilt.z)<tilt.width/2&&Math.abs(c.x-tilt.x)<=tilt.half;
      // Drive slowly through the centre to release the exit arm. Going too
      // fast leaves room to back up and try again without losing a life.
      if(s.checkpoint===7&&s.balance<1){
        const steady=load&&Math.abs(c.x-tilt.x)<=tilt.zone&&Math.abs(c.speed)<6;
        s.balance=steady?Math.min(1,s.balance+dt/.32):0;
        if(s.balance===1)event('balanced');
      }
      if(s.balance===1)s.gateLift=Math.min(1,s.gateLift+dt/.42);
      const target=load?clamp((tilt.x-c.x)/tilt.zone,-1,1):c.x>tilt.x&&s.checkpoint===7?-1:1;
      s.tiltSpeed+=((target-s.tilt)*19-s.tiltSpeed*6.4)*dt;
      s.tilt=clamp(s.tilt+s.tiltSpeed*dt,-1,1);
    }
    function progress(c){
      if(!c.grounded)return;
      const next=pads[s.checkpoint+1];
      if(Math.abs(c.x-next.x)>next.w/2-.65||Math.abs(c.z-next.z)>next.d/2-.65)return;
      if(next.id===8){
        if(s.balance<1||Math.hypot(c.x-next.x,c.z-next.z)>4.4||Math.abs(c.speed)>2)return;
        s.winner=0;s.owner=0;s.clearTime=s.time;event('win');return;
      }
      s.checkpoint=next.id;
      if(next.id===4||next.id===5)s.pickups[next.id-4].cooldown=1;
      c.boostCharges=next.id===4?1:0;c.cannonReady=next.id===5;
      c.boostTime=0;c.aimTarget=-1;s.miss=false;
      event('checkpoint',{number:next.id});
    }
    function tick(input,keys){
      const dt=stepTime,c=s.cars[0],h=course.height;
      s.time+=dt;
      mechanisms(dt,c);
      if(s.fall){
        s.fall=Math.max(0,s.fall-dt);c.vy-=34*dt;c.y+=c.vy*dt;c.pitch-=1.75*dt;c.roll+=1.2*dt;
        if(!s.fall){respawn();event('retry');}
        return;
      }
      const model=root.GarageSim.models[s.models[0]],gas=clamp(input.throttle||0,-1,1);
      const steer=clamp(input.steer||0,-1,1),prev=c.speed;
      c.steer+=(steer-c.steer)*.22;
      const onRamp=s.checkpoint===4&&Math.abs(c.z-39)<5&&c.x>=-26&&Math.sin(c.yaw)>.86;
      if(keys&2&&c.boostCharges&&c.grounded){
        if(onRamp){
          c.boostCharges=0;c.boostTime=1.65;event('boost');
        }else event('lineup');
      }
      c.boostTime=Math.max(0,c.boostTime-dt);c.boosting=c.boostTime>0;c.boost=c.boostTime/1.65;
      if(c.grounded){
        const pace=c.boosting?30:16+(model.speed-24)*.7;
        const goal=input.brake?0:c.boosting?pace:gas<0?gas*6:gas*pace;
        const accel=input.brake?50:c.boosting?52:!gas?23:goal*prev<0?37:model.drive*.66;
        c.speed+=clamp(goal-c.speed,-dt*accel,dt*accel);
        const turn=c.steer*(c.speed<-.5?-1:1)*model.turn*(c.boosting?.76:2.32-.043*Math.abs(c.speed));
        c.yaw=angle(c.yaw+turn*dt);
        // A little forgiveness when straightening a keyboard-controlled truck.
        const axis=Math.round(c.yaw/(pi/2))*(pi/2);
        if(!steer&&Math.abs(c.steer)<.12&&Math.abs(axis-c.yaw)<.07)c.yaw+=(axis-c.yaw)*.24;
        c.vx=c.speed*Math.sin(c.yaw);c.vz=c.speed*Math.cos(c.yaw);
        c.roll+=(clamp(turn*c.speed*.006,-.12,.12)-c.roll)*.13;
        if(keys&1&&!c.boosting){
          c.vy=9.7;c.grounded=false;event('jump',{strength:.72});
        }
      }else{
        c.yaw=angle(c.yaw+c.steer*.88*dt);
        c.vx+=(Math.sin(c.yaw)*c.speed-c.vx)*.023;
        c.vz+=(Math.cos(c.yaw)*c.speed-c.vz)*.023;
      }
      aim(c,keys&4);
      const ox=c.x,oz=c.z;
      c.x+=c.vx*dt;c.z+=c.vz*dt;
      // The closed latch and wall are solid even after a manual jump.
      if(s.checkpoint===5&&oz>=30&&c.z<30){
        if((Math.abs(c.x-39)<5&&!s.opened.wall)||(Math.abs(c.x-59)<3&&s.bridge<1)){
          c.z=30;c.vz=0;c.speed=0;
          if(!s.miss){event('blocked');s.miss=true;}
        }
      }
      if(s.checkpoint===7&&s.gateLift<.8&&ox<=tilt.gate-1.6&&c.x>tilt.gate-1.6&&Math.abs(c.z-tilt.z)<3){
        c.x=tilt.gate-1.6;c.vx=0;c.speed=0;
      }
      if(ox<11&&c.x>=11&&Math.abs(c.z-39)<4.5&&c.grounded&&c.vx>0){
        c.grounded=false;c.vy=c.boosting?9.8:5;event('jump',{strength:.9});
      }
      const ground=h(c.x,c.z);
      if(c.grounded&&ground===voidY){c.grounded=false;c.vy=0;}
      if(!c.grounded){
        c.vy-=28*dt;c.y+=c.vy*dt;
        if(ground!==voidY&&c.vy<=0&&c.y>=ground-.32&&c.y<=ground){
          c.grounded=true;c.vy=0;event('land',{strength:.62});
        }
      }
      if(c.grounded)c.y=ground;
      const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw);
      for(let i=0;i<4;i++){
        const u=(i%2?-.82:.82),v=i<2?.8:-.82;
        const contact=h(c.x+u*cs+v*sn,c.z-u*sn+v*cs);
        c.wheelY[i]=.43+clamp(contact-c.y,-.18,.22);
      }
      const pitch=c.grounded?clamp(((c.wheelY[0]+c.wheelY[1])-(c.wheelY[2]+c.wheelY[3]))/3.24-(c.speed-prev)*.08,-.32,.32):clamp(c.vy*.022,-.3,.28);
      c.pitch+=(pitch-c.pitch)*.18;c.wheelSpin+=c.speed*dt/.43;
      if(c.y<-.65){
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
