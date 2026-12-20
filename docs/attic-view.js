/* A miniature stunt course built from workshop offcuts. All lengths are in
   game metres. Meshes and collisions share the sampled road cross-sections. */
globalThis.buildAttic=function(T,scene,course){
  'use strict';
  const world=new T.Group();scene.add(world);
  const {sin,cos,PI}=Math,tau=2*PI;
  let seed=812;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const teal=0x186462,brass=0xc19552,steel=0xa9aea8,dark=0x293135,cream=0xfff0ce,
    gold=0xffbc22,red=0xc5381e,mint=0x5bffd7;
  scene.background=new T.Color(0x706357);scene.fog=new T.FogExp2(0x787581,.0062);
  world.add(new T.HemisphereLight(0xfff1de,0x9398b6,1.52));
  const sun=new T.DirectionalLight(0xffdea6,2.2);
  sun.position.set(58,103,-63);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-105,right:105,top:98,bottom:-98,near:1,far:250});
  sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0002;sun.shadow.normalBias=.036;
  world.add(sun);
  function paint(w,h,draw){
    const c=document.createElement('canvas');c.width=w;c.height=h;
    draw(c.getContext('2d'),w,h);
    const m=new T.CanvasTexture(c);m.colorSpace=T.SRGBColorSpace;
    m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=4;return m;
  }
  const planks=paint(1024,512,(c,w,h)=>{
    c.fillStyle='#edbd84';c.fillRect(0,0,w,h);
    for(let i=0;i<1900;i++){
      const y=rand()*h;
      c.strokeStyle=i%3?'#7b411417':'#fff7dd3c';c.lineWidth=.25+rand()*2.2;
      c.beginPath();c.moveTo(0,y);c.bezierCurveTo(277,y+rand()*45,671,y-47*rand(),w,y);c.stroke();
    }
    for(let i=0;i<8;i++){
      c.save();c.translate(100+rand()*820,55+rand()*400);c.scale(3.9,.76);
      c.strokeStyle='#99512532';c.lineWidth=1;
      for(let j=1;j<12;j++){c.beginPath();c.arc(0,0,j*(1.9+rand()*.45),0,tau);c.stroke();}
      c.restore();
    }
  });
  const ply=new T.MeshStandardMaterial({map:planks,roughness:.72,side:T.DoubleSide});
  const edge=new T.MeshStandardMaterial({map:paint(128,128,(c,w)=>{
    for(let i=0;i<16;i++){c.fillStyle=i%2?'#9b592d':'#ebbc7f';c.fillRect(0,i*8,w,8);}
  }),side:T.DoubleSide});
  const timber=new T.MeshLambertMaterial({map:planks,color:0x9a704e});
  const lumber=new T.MeshLambertMaterial({map:planks});
  const flat=new T.MeshStandardMaterial({roughness:.64,metalness:.1});
  const glow=new T.MeshBasicMaterial({toneMapped:false});
  const cube=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(.5,.5,1,16),sphere=new T.SphereGeometry(.5,20,12);
  const batches=new Map(),tmp=new T.Object3D();
  function mesh(g,m,parent=world,cast=true){
    const obj=new T.Mesh(g,m);parent.add(obj);obj.castShadow=cast;obj.receiveShadow=true;return obj;
  }
  function part(geo,m,color,x,y,z,w,h,d,yaw=0,pitch=0,roll=0){
    if(!batches.has(m))batches.set(m,new Map());
    const batch=batches.get(m);if(!batch.has(geo))batch.set(geo,[]);
    tmp.position.set(x,y,z);tmp.rotation.set(pitch,yaw,roll,'YXZ');tmp.scale.set(w,h,d);tmp.updateMatrix();
    batch.get(geo).push([tmp.matrix.clone(),new T.Color(color)]);
  }
  const box=(...a)=>part(cube,flat,...a),beam=(...a)=>part(cube,timber,0xffffff,...a);
  const bolt=(x,y,z,r=.32)=>part(cylinder,flat,steel,x,y+.04,z,r,.09,r);
  const led=(...a)=>part(cube,glow,...a);
  function solid(parent,g,color,x,y,z,w,h,d,unlit=false){
    const mat=(unlit?glow:flat).clone();mat.color.setHex(color);
    const o=mesh(g,mat,parent,!unlit);o.position.set(x,y,z);o.scale.set(w,h,d);return o;
  }
  function group(parent,x,y,z){
    const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
  }
  const attic=group(world,0,0,0);
  // Upper roof is removed only for the aerial camera.
  for(const side of [-1,1]){
    const roof=mesh(cube,timber,attic,false);
    roof.position.set(side*52,39,0);roof.scale.set(116,.9,157);roof.rotation.z=-side*.386;
    for(let z=-72;z<=75;z+=21){
      const r=mesh(cube,timber,attic,false);
      r.position.set(side*52,37,z);r.scale.set(115,3.7,2);r.rotation.z=-side*.386;
    }
  }
  box(0x41444b,0,-26.6,0,214,1,156);
  box(0x352921,0,-27.3,0,580,1,580);
  for(const side of [-1,1]){
    for(let i=0;i<40;i++){
      part(cube,lumber,i%3?0x805038:0x724b38,-101+5.18*i,15,side*76,5.15,85,1);
      part(cube,lumber,i%3?0x634839:0x6f4a36,side*103,-1,-74+3.8*i,1,46,3.77);
    }
    for(let z=-73;z<=74;z+=21)beam(side*101,-2,z,3.4,48,3.4);
    for(let x=-97;x<101;x+=22)beam(x,9,side*73,3.4,70,3.4);
    for(const y of [-12,3,23])beam(0,y,side*74,205,2.1,2.1);
    // Warm shafts of daylight through side skylights.
    for(const z of [-49,-12,28,58]){
      led(0xffedc9,side*102,10,z,.4,10,14);
      beam(side*101.5,10,z,.8,11,.58);beam(side*101.5,10,z,.8,.54,15);
    }
    for(let k=0;k<8;k++){
      const x=-88+25*k,z=side*66;
      for(const a of [-1,1])for(const b of [-1,1])box(teal,x+a*9.5,-17,z+b*3.1,.35,18,.35);
      for(let i=0;i<4;i++){
        box(0x465b59,x,-25+i*4.4,z,20,.43,7.5);
        for(let j=0;j<3;j++){
          const px=x-6+j*6,py=-23.1+i*4.4;
          box(rand()<.4?0x856041:0xad8258,px,py,z,5.5,3.45,5.8);
          box(0xc9a57a,px,py,z,.75,3.5,5.87);
          box(cream,px+1.24,py+.1,z-side*2.94,1.4,.84,.05);
        }
      }
    }
  }
  // Old moving boxes, tool cases and a stepladder on the garage floor.
  for(let i=0;i<56;i++){
    const x=184*rand()-92,z=114*rand()-57,w=4+rand()*6;
    if(Math.abs(x-20)<14&&Math.abs(z-39)<15)continue;
    box(i%3?0x946846:0x5c4535,x,-23,z,w,6,w*.83);
    for(const sign of [-1,1])box(i%3?0xc99c67:brass,x+sign*w*.31,-23,z,.5,6.12,w*.84);
  }
  for(const x of [-91,84]){
    for(const sign of [-1,1])box(steel,x+sign*2.25,-14,8,.52,25,.66,0,.24);
    for(let j=0;j<10;j++)box(steel,x,-24+2.3*j,8+(-10+j*2.3)*.245,4.4,.33,.52);
  }
  // Round window with a divided sash and out-of-focus late summer trees.
  const glass=paint(768,768,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#83cfff');g.addColorStop(.64,'#fff4cd');g.addColorStop(1,'#ffd57d');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let i=0;i<850;i++){
      const x=rand()*w,y=h*(.55+rand()*.56+.1*sin(x*.02));
      c.fillStyle=['#7b933d91','#f7bd4d9b','#ffc937a0','#fff18fa8'][i%4];
      c.beginPath();c.arc(x,y,6+rand()*33,0,tau);c.fill();
    }
  });
  const pane=new T.MeshBasicMaterial({map:glass,side:T.DoubleSide,toneMapped:false,fog:false});
  for(const [x,y,z] of [[55,12,-70],[-35,14,-70],[0,13,70]]){
    const win=mesh(new T.CircleGeometry(11,64),pane,world,false);win.position.set(x,y,z);
    for(const r of [10.8,11.7]){
      const rim=mesh(new T.TorusGeometry(r,.53,10,64),timber,world,false);rim.position.set(x,y,z);
    }
    beam(x,y,z,.72,22,1.2);beam(x,y,z,22,.72,1.2);
  }
  // Suspended balsa monoplane with cream racing bands, spats and wire rigging.
  const plane=group(world,34,15,-52);plane.rotation.set(.04,-.65,-.11);
  solid(plane,sphere,red,0,0,0,3.5,3.9,17);
  for(const side of [-1,1]){
    solid(plane,cube,red,side*6.4,.86,1.6,12.9,.52,4.1);
    solid(plane,sphere,red,side*12.7,.86,1.6,3,.54,4.1);
    for(const d of [8.6,10.3])solid(plane,cube,cream,side*d,.87,1.6,1,.56,4.13);
    solid(plane,sphere,red,side*2.7,.24,-6.8,5,.36,2.65);
    solid(plane,cylinder,dark,side*1.6,-2.36,2.6,.18,4,.18).rotation.z=side*.45;
    solid(plane,cylinder,dark,side*2.42,-4,2.6,2.18,.74,2.18).rotation.z=PI/2;
    solid(plane,cylinder,steel,side*2.42,-4,2.6,1,.84,1).rotation.z=PI/2;
    solid(plane,cylinder,dark,side*7,16,1.6,.045,30,.045);
  }
  solid(plane,sphere,red,0,1.2,-6.6,.45,4.5,3.5);
  solid(plane,sphere,0x243945,0,1.69,-1,2.6,2.1,4.5);
  solid(plane,cylinder,cream,0,0,6.4,2.7,1.5,2.7).rotation.x=PI/2;
  const propeller=solid(plane,sphere,dark,0,0,7.6,1.05,9,.36);
  solid(plane,sphere,red,0,0,7.8,1.5,1.5,1.5);
  // Two tall cabinets provide scale without crossing a driving line.
  for(const [x,z] of [[-94,-13],[-24,-2]]){
    box(0x174d4c,x,-11.5,z,8,29,12);
    for(let j=0;j<6;j++){
      box(0x326462,x,-12+j*2.43,z+6,7.5,2.1,.3);
      box(steel,x,-11.7+j*2.43,z+6.25,4,.32,.5);
    }
    box(brass,x,3.2,z,8.3,.46,12.4);
    box(0xb56319,x,4.7,z,6,2.7,4);
    box(dark,x,6.25,z,2,.56,.52);
  }
  // Two continuous ribbons form the veneered top and the layered edges.
  function ribbon(sections,mat,scale){
    const points=[],uv=[],faces=[];
    let dist=0;
    for(let i=0;i<sections.length;i++){
      const [a,b]=sections[i],prev=sections[i-1]?.[0];
      if(i)dist+=Math.hypot(a[0]-prev[0],a[1]-prev[1],a[2]-prev[2]);
      points.push(...a,...b);
      uv.push(dist/scale,0,dist/scale,1);
      const n=2*i;
      if(i)faces.push(n-2,n-1,n,n-1,n+1,n);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(faces);g.computeVertexNormals();
    return mesh(g,mat);
  }
  function support(x,z){
    beam(x,-13.1,z,1.88,25.8,1.88);
    box(teal,x,-.92,z,3.8,.66,3.8);
    for(const side of [-1,1]){
      box(teal,x+side*1.54,-2.35,z,.51,4.3,.33,0,0,-side*.54);
      for(const v of [-1,1])part(cylinder,flat,steel,x+side*1.01,-3.3,z+v*.45,.35,.19,.35,0,0,PI/2);
    }
  }
  for(const [i,r] of course.roads.entries()){
    if(r.type==='balance'||r.type==='bridge')continue;
    const sections=r.sections.map(pair=>pair.map(([x,z])=>[x,r.type==='ramp'?course.rampY(x):-.004*i,z]));
    ribbon(sections,ply,14);
    const outline=sections.map(p=>p[0]).concat(sections.map(p=>p[1]).reverse(),[sections[0][0]]);
    ribbon(outline.map(([x,y,z])=>[[x,y,z],[x,y-.62,z]]),edge,5);
    for(const [x,z] of r.points.filter((_,k)=>k%13===7))support(x,z);
    for(let j=1;j<sections.length;j++){
      const [a,b]=sections[j],p=sections[j-1][0],count=Math.floor(Math.hypot(a[0]-p[0],a[2]-p[2])/7);
      if(j%6===0||count)for(const t of [.09,.91])bolt(a[0]+(b[0]-a[0])*t,a[1],a[2]+(b[2]-a[2])*t);
    }
    if(r.type==='beam'){
      const [x,z]=r.points[0],[u,v]=r.points[1];
      support((x+u)/2,(z+v)/2);
      for(const sign of [-1,1])box(teal,x+sign*(r.width/2-.16),.01,(z+v)/2,.18,.04,Math.abs(v-z));
    }
  }
  const stations=[];
  for(const p of course.pads){
    const {x,z,w,d,id}=p;
    const wood=mesh(cube,ply);wood.position.set(x,-.34,z);wood.scale.set(w,.7,d);
    for(const a of [-1,1]){
      box(0xb27645,x+a*w/2,-.33,z,.03,.64,d);
      box(0xb27645,x,-.33,z+a*d/2,w,.64,.03);
      for(const b of [-1,1]){
        bolt(x+a*(w/2-.65),.025,z+b*(d/2-.65),.51);
        support(x+a*(w/2-2.2),z+b*(d/2-2.2));
      }
    }
    if(id===8||!id)continue;
    const station=group(world,x,.035,z),cp=course.checkpoints[id];
    station.rotation.y=cp.yaw;
    const lamps=[];
    for(const sign of [-1,1]){
      // Mount beacons at corners, clear of the incoming road.
      const offset=sign*((cp.yaw===PI/2?d:w)/2-1.18);
      const back=id===5?-8:-(cp.yaw===PI/2?w:d)/2+1.18;
      solid(station,cylinder,dark,offset,.21,back,1.13,.42,1.13);
      lamps.push(solid(station,cylinder,mint,offset,.79,back,.78,.85,.78,true));
      lamps.push(solid(station,sphere,mint,offset,1.19,back,.78,.68,.78,true));
      solid(station,cylinder,dark,offset,.61,back,.87,.13,.87);
    }
    box(0x22544c,x,.04,z,9.6,.056,1.28,cp.yaw);
    lamps.push(solid(station,cube,mint,0,.042,0,9,.05,.79,true));
    stations.push({id,lamps});
  }
  function stripe(x,y,z,length,yaw,warning=true){
    const n=Math.ceil(length/.64);
    for(let i=0;i<n;i++){
      const u=(i+.5-n/2)*length/n;
      if(warning||i%2)box(warning?(i%2?gold:dark):cream,x+u*cos(yaw),y,z-u*sin(yaw),length/n+.015,.048,.58,yaw);
    }
  }
  function arrow(x,y,z,yaw,color,size=1,pitch=0){
    for(const s of [-1,1]){
      const u=s*.71*size;
      box(color,x+u*cos(yaw),y,z-u*sin(yaw),1.85*size,.055,.4*size,yaw+s*.62,0,-s*pitch);
    }
  }
  for(const p of course.checkpoints.slice(0,-1)){
    if(p.id===5)continue;
    const dx=sin(p.yaw),dz=cos(p.yaw);
    arrow(p.x+dx*3.4,.085,p.z+dz*3.4,p.yaw,teal,1.3);
    if(p.id===1)arrow(p.x-4,.085,p.z-1.6,-PI/2,teal,1);
  }
  for(const [x,z,yaw] of [[-72,35,PI],[-64,24,2.4],[-82,-25,PI],[-72,-40,PI/2],
    [-26,-16,-PI/2],[-35,3,0],[-13,-7,0],[-22,23,0],[39,19,PI],[20,5,PI],[31,-7,PI/2],
    [52,-18,PI],[44,-26,-PI/2],[13,-34,PI]])arrow(x,.06,z,yaw,cream);
  for(const j of course.jumps){
    stripe(j.x-j.dir*.34,.03,j.z,6,PI/2);
    stripe(j.x-j.dir*2.7,.04,j.z,6,PI/2,false);
    arrow(j.x-j.dir*5,.07,j.z,j.dir*PI/2,cream,1.23);
    for(const s of [-1,1])led(0xffcd39,j.x+j.dir*7.55,.1,j.z+2.86*s,.48,.25,.48);
  }
  for(let i=0;i<4;i++)arrow(-8+3*i,.075,39,PI/2,0x04bba5,1.65);
  for(let i=0;i<3;i++){
    const x=4.2+i*2.32;
    arrow(x,course.rampY(x)+.15,39,PI/2,0x00ac9a,1.53,(x-3)*.035);
  }
  stripe(10.73,1.34,39,9,PI/2);
  stripe(29.35,.04,39,12.6,PI/2);
  for(const sign of [-1,1])led(mint,29.3,.52,39+sign*5,.47,1.35,.47);
  // A destructible target, hinged shortcut and linked latch.
  const gate=group(world,course.targets[0].x,0,course.targets[0].z);
  const wall=mesh(cube,ply,gate);wall.position.y=2.24;wall.scale.set(7.7,4.52,.46);
  const latch=group(world,62.6,0,28);
  beam(62.6,-10,27.26,1.38,34,1.38);
  solid(latch,cube,0x6a367e,0,2.2,0,3.8,3.8,.47);
  const targets=[];
  for(const [i,g] of [gate,latch].entries()){
    const color=i?cream:0x81328e;
    if(!i){
      for(const r of [1.46,.86,.27])solid(g,new T.TorusGeometry(r,.158,10,40),color,0,2.2,.27,1,1,1);
    }else{
      for(const sign of [-1,1]){
        const link=solid(g,new T.TorusGeometry(.45,.12,8,24),color,sign*.39,2.2+sign*.39,.27,.87,1.45,1);
        link.rotation.z=-PI/4;
      }
    }
    const ring=solid(g,new T.TorusGeometry(1.94,.115,8,48),mint,0,2.2,.34,1,1,1,true);
    targets.push(ring);
  }
  const bridge=group(world,59,0,29);
  const leaf=mesh(cube,ply,bridge);leaf.position.set(0,-.32,-10);leaf.scale.set(3.9,.64,20);
  for(const side of [-1,1])solid(bridge,cube,teal,side*1.93,-.33,-10,.16,.72,20);
  solid(bridge,cylinder,steel,0,0,0,.4,4.7,.4).rotation.z=PI/2;
  const chips=Array.from({length:20},(_,i)=>solid(world,cube,i%4?0xd4a15f:0x8c43ae,0,0,0,rand()+.28,.19,.3+rand()*.65));
  // The actual rolling surface and the bubble move with the pivot.
  const t=course.tilt,level=group(world,t.x,t.pivot,t.z);
  solid(level,cube,0xffab0a,0,-.93,0,30,1.85,t.width);
  solid(level,cube,0xdeb977,0,-.026,0,29.9,.05,t.width-.48);
  const bubbles=[];
  for(const sign of [-1,1]){
    solid(level,cube,dark,sign*14.77,-.94,0,.49,1.89,t.width+.08);
    solid(level,cube,dark,0,-.9,sign*2.32,6.6,1.45,.12);
    solid(level,cube,0xb7e624,0,-.89,sign*2.41,6,.86,.12,true);
    for(const mark of [-.68,.68])solid(level,cube,dark,mark,-.89,sign*2.49,.085,.88,.05);
    bubbles.push(solid(level,sphere,cream,0,-.91,sign*2.52,1.04,.59,.22,true));
    for(const k of [-1,1])solid(level,cube,dark,9*k,-.9,sign*2.32,3.9,.92,.11);
    box(teal,t.x,-3,t.z+sign*2.68,6,1.12,.54);
    for(const k of [-1,1])box(teal,t.x+k*1.46,-1.85,t.z+sign*2.68,.73,3.7,.58,0,0,-k*.96);
  }
  support(t.x,t.z);
  part(cylinder,flat,steel,t.x,-.52,t.z,1.14,6.12,1.14,0,PI/2);
  for(const x of [25,31,41,47]){
    solid(level,cube,0x493720,x-t.x,.025,0,.18,.04,1.1);
  }
  // Rubber pressure plate and a striped arm on the high end of the level.
  solid(level,cube,0x243633,0,.025,0,2*t.zone,.055,4.14);
  const plate=[];
  for(const sign of [-1,1]){
    plate.push(solid(level,cube,gold,sign*(t.zone-.13),.07,0,.24,.055,4,true));
    plate.push(solid(level,cube,gold,0,.07,sign*1.93,2*t.zone,.055,.15,true));
    solid(level,cube,dark,t.gate-t.x,.57,sign*2.35,.61,1.28,.6);
  }
  const arm=group(level,t.gate-t.x,1.1,-2.36);
  for(let i=0;i<8;i++)solid(arm,cube,i%2?cream:red,0,0,(i+.5)*.59,.31,.52,.59);
  for(let i=0;i<10;i++)for(let j=0;j<2;j++)box((i+j)%2?dark:cream,55+j,.046,t.z+i-4.5,1,.04,1);
  for(const sign of [-1,1]){
    box(teal,69,2.1,t.z+sign*5,.62,4.2,.62);
    led(gold,69,4.36,t.z+sign*5,.7,.4,.7);
  }
  const finish=mesh(new T.TorusGeometry(4.4,.16,8,64),new T.MeshBasicMaterial({color:gold}));
  finish.rotation.x=PI/2;finish.position.set(63,.08,-48);
  for(const [mat,geometries] of batches)for(const [g,items] of geometries){
    const batch=new T.InstancedMesh(g,mat,items.length);
    items.forEach(([matrix,col],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,col);});
    batch.castShadow=batch.receiveShadow=mat!==glow;world.add(batch);
  }
  world.userData.animate=(time,run,aerial)=>{
    attic.visible=!aerial;propeller.rotation.z=time*1.2;
    level.rotation.z=Math.atan(run.tilt*t.pivot/t.half);
    arm.rotation.x=-run.gateLift*PI/2;
    for(const lamp of plate)lamp.material.color.setHex(run.balance===1?mint:run.balance>0?cream:gold);
    for(const bubble of bubbles)bubble.position.x=run.tilt*2.14;
    bridge.rotation.x=(1-run.bridge**2*(3-2*run.bridge))*1.13;
    gate.visible=!run.opened.wall;latch.visible=!run.opened.bridge;
    targets.forEach((g,i)=>{g.visible=run.cars[0].aimTarget===i;g.scale.setScalar(1+.045*sin(time*7));});
    for(const {id,lamps} of stations){
      const active=id===run.checkpoint+1;
      for(const lamp of lamps)lamp.material.color.setHex(active?mint:id<=run.checkpoint?gold:0x425453);
    }
    const dt=run.time-run.brokenAt;
    chips.forEach((chip,i)=>{
      chip.visible=dt<1.22;
      if(chip.visible){
        chip.position.set(39+sin(11*i)*(1+dt*6),1.8+i%4*.52+dt*(4+i%6)-14*dt*dt,28.5-dt*(2+i%8));
        chip.rotation.set(i+dt*5,dt*7,i);
      }
    });
  };
  return world;
};
