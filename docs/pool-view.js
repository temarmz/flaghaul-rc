/* Pool Party — procedural resort. No network textures or per-frame geometry. */
globalThis.buildPool=function(T,scene,pool){
  'use strict';
  const world=new T.Group();scene.add(world);
  const TAU=Math.PI*2,{sin,cos,PI}=Math;
  let seed=2593;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const deck=pool.deck,cream=0xffedd1,orange=0xff5322,white=0xfff9eb;
  scene.background=new T.Color(0x84d8ff);scene.fog=new T.FogExp2(0xc0e7fd,.0033);
  world.add(new T.HemisphereLight(0xfffafa,0x71bacc,1.43));
  const sun=new T.DirectionalLight(0xffe6be,2.38);
  sun.position.set(-54,102,64);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-88,right:88,top:76,bottom:-76,near:1,far:245});
  sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00016;sun.shadow.normalBias=.052;
  world.add(sun);
  function paint(w,h,draw){
    const c=document.createElement('canvas');c.width=w;c.height=h;
    draw(c.getContext('2d'),w,h);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;return tex;
  }
  function mesh(geo,material,parent=world,cast=true){
    const m=new T.Mesh(geo,material);parent.add(m);m.castShadow=cast;m.receiveShadow=true;return m;
  }
  function material(map,roughness=.7){
    return new T.MeshStandardMaterial({map,roughness,side:T.DoubleSide});
  }
  // Parametric patches. Adjacent edges share coordinates, UVs and heights.
  function patch(n,m,point){
    const v=[],uv=[],faces=[];
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const [x,y,z,u,w]=point(i/n,j/m);
      v.push(x,y,z);uv.push(u,w);
      if(i&&j){const k=v.length/3-1;faces.push(k-n-2,k-1,k,k-n-2,k,k-n-1);}
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(faces);g.computeVertexNormals();return g;
  }
  // Batch repeated deck furniture and foliage by silhouette.
  const box=new T.BoxGeometry(),pole=new T.CylinderGeometry(.5,.5,1,12),orb=new T.SphereGeometry(.5,10,7);
  const batches=new Map(),tmp=new T.Object3D(),railParts=[];
  let buildingRail=false;
  function part(geo,color,x,y,z,w,h,d,yaw=0,pitch=0,roll=0){
    if(!batches.has(geo))batches.set(geo,[]);
    tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(pitch,yaw,roll,'YXZ');
    tmp.updateMatrix();
    const items=batches.get(geo);
    if(buildingRail)railParts.push({geo,index:items.length,x,y,z});
    items.push([tmp.matrix.clone(),color]);
  }
  const block=(...args)=>part(box,...args);
  function post(color,x,z,base,h,w){part(pole,color,x,base+h/2,z,w,h,w);}
  const skyMap=paint(64,512,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    for(const [t,col] of [[0,'#136cda'],[.38,'#329efa'],[.49,'#bdeaff'],[.54,'#fff2d6'],[1,'#faf1bc']])g.addColorStop(t,col);
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
  const sky=mesh(new T.SphereGeometry(224,48,36),new T.MeshBasicMaterial({map:skyMap,side:T.BackSide,fog:false,toneMapped:false}),world,false);
  sky.renderOrder=-2;sky.material.depthWrite=false;
  // Distant ridges, sunlit villas and cotton clouds.
  for(let k=0;k<2;k++){
    const heights=Array.from({length:128},(_,i)=>16+9*k+rand()*7+7*sin(i*.29+k)+3*sin(i*.72));
    const ridge=patch(128,2,(u,v)=>{
      const a=u*TAU,r=119+28*k+v*15;
      return [cos(a)*r,-6+v*(heights[Math.round(u*128)%128]+6),sin(a)*r,u,v];
    });
    mesh(ridge,new T.MeshLambertMaterial({color:k?0x7297be:0x608887,side:T.DoubleSide,flatShading:true}),world,false);
  }
  for(let i=0;i<15;i++){
    const a=TAU*i/15,y=35+rand()*31;
    for(let j=-3;j<=3;j++)part(orb,white,cos(a)*147-j*6*sin(a),y+rand()*3,sin(a)*147+j*6*cos(a),16,5+(3-Math.abs(j))*rand()*5,10,-a);
  }
  // Tile joints, subtle glaze variation, lane ends and the capture circle are
  // baked together to avoid decals fighting the depth buffer in the flyover.
  function tiles(c,w,h){
    const size=12;
    c.fillStyle='#a5e5e6';c.fillRect(0,0,w,h);
    for(let x=0;x<w;x+=size)for(let y=0;y<h;y+=size){
      const lane=Math.abs((y+6-h/2)/24)<=20.5&&
        ((Math.abs(y+6-h/2)%192>=84&&Math.abs(y+6-h/2)%192<=108&&Math.abs(x+6-w/2)<61*24)||
        (Math.abs(Math.abs(x+6-w/2)-61*24)<12&&Math.abs(Math.abs(y+6-h/2)%192-96)<48));
      c.fillStyle=lane?'#145185':'#22c0cd';
      c.fillRect(x+.55,y+.55,size-.85,size-.85);
      c.fillStyle=rand()<.52?'rgba(255,255,255,'+rand()*.1+')':'rgba(0,68,99,'+rand()*.12+')';
      c.fillRect(x+.55,y+.55,size-.85,size-.85);
    }

    c.translate(w/2,h/2);c.scale(24,24);
    c.strokeStyle='#fffcdf';c.lineWidth=.21;c.beginPath();c.arc(0,0,5.6,0,TAU);c.stroke();
    for(let j=0;j<4;j++){
      c.rotate(PI/2);c.fillStyle='#fff9dc';c.fillRect(5.42,-.45,.42,.9);
    }
    c.strokeStyle='#e2ffff';c.lineWidth=.21;c.setLineDash([2.5,2]);c.beginPath();
    for(const p of outline(-8))c.lineTo(p.x,-p.y);
    c.closePath();c.stroke();c.setLineDash([]);
    // The paint follows the warped tiles even on the steepest part of a bank.
    for(const [x,side] of pool.exits){
      c.save();c.translate(x,0);c.scale(1,-pool.contour(x,34*side)[1]/34);
      for(const z of [21,25,29]){
        for(const [color,width] of [['#007286',1.48],[z===29?'#ffe445':'#fffadf',.85]]){
          c.beginPath();c.moveTo(-3,z);c.lineTo(0,z+1.6);c.lineTo(3,z);
          c.strokeStyle=color;c.lineWidth=width;c.stroke();
        }
      }
      c.restore();
    }
    for(const o of pool.obstacles){
      const size=o.r+1;
      const shade=c.createRadialGradient(o.x,-o.z,0,o.x,-o.z,size);
      shade.addColorStop(0,'#00354a33');shade.addColorStop(.71,'#00354a99');shade.addColorStop(1,'#00354a00');
      c.fillStyle=shade;c.fillRect(o.x-size,-o.z-size,size*2,size*2);
    }
  }
  // Each cross section uses the same transverse scaling as the tyre samples.
  const {ix,iz,corner,innerX,innerZ,lip}=pool;
  const bend=(x,z)=>new T.Vector2(...pool.contour(x,z));
  const tile=material(paint(3648,2112,tiles),.46);
  const paving=material(paint(512,512,(c,w,h)=>{
    c.fillStyle='#be9777';c.fillRect(0,0,w,h);
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      c.fillStyle=['#e7c7a2','#f1d7b6','#dfbe99'][Math.floor(rand()*3)];c.fillRect(i*128,j*128,126,126);
    }
  }));
  function bottom(x,z){return [x,pool.basin(x,z),z,.5+x/152,.5+z/88];}
  mesh(patch(180,88,(u,v)=>bottom(...pool.contour(innerX*(u*2-1),34*(v*2-1)))),tile,world,false);
  for(const a of [-1,1]){
    mesh(patch(34,40,(u,v)=>bottom(...pool.contour(a*(innerX+lip*u),innerZ*(2*v-1)))),tile,world,false);
    for(const b of [-1,1])mesh(patch(40,34,(u,v)=>{
      const t=u*PI/2,r=v*lip;
      return bottom(...pool.contour(a*(innerX+r*cos(t)),b*(innerZ+r*sin(t))));
    }),tile,world,false);
  }
  // Rounded closed paths keep the trim, deck cut-out and safety barrier aligned.
  function outline(inset=0,outer=false){
    const points=[],x=outer?ix:innerX,z=outer?iz:innerZ,r=(outer?corner:lip)+inset;
    const add=(a,b)=>points.push(outer?new T.Vector2(a,b):bend(a,b));
    for(let k=0;k<4;k++){
      const sx=k===1||k===2?-1:1,sz=k>=2?-1:1;
      for(let j=0;j<40;j++){
        const a=(k+j/40)*PI/2;
        add(sx*x+r*cos(a),sz*z+r*sin(a));
      }
      const n=k%2?40:180;
      for(let j=0;j<n;j++){
        if(k%2)add(sx*(x+r),sz*z*(1-2*j/n));
        else add(sx*x*(1-2*j/n),sz*(z+r));
      }
    }
    return points;
  }
  const outside=outline(0,true);
  const surround=new T.Shape(outline(24,true));surround.holes.push(new T.Path(outside));
  const pad=mesh(new T.ShapeGeometry(surround),new T.MeshStandardMaterial({color:cream,side:T.DoubleSide}),world,false);
  pad.rotation.x=PI/2;pad.position.y=deck;
  const ground=new T.Shape(outside);
  ground.holes.push(new T.Path(outline()));
  const surface=new T.ShapeGeometry(ground),uv=surface.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/11,uv.getY(i)/11);
  const terrace=mesh(surface,paving,world,false);
  terrace.rotation.x=PI/2;terrace.position.y=deck;
  function trim(start,end,color,y,outer=false){
    const a=outline(start,outer),b=outline(end,outer);
    const geo=patch(a.length,1,(u,v)=>{
      const p=(v?b:a)[Math.round(u*a.length)%a.length];
      return [p.x,y,p.y,u,v];
    });
    mesh(geo,new T.MeshStandardMaterial({color,side:T.DoubleSide}),world,false);
  }
  trim(0,1.3,white,deck+.022);trim(1.3,1.66,0x087586,deck+.022);
  trim(-1.6,0,0x264f62,deck+.025,true);
  buildingRail=true;
  for(let j=0;j<outside.length;j++){
    const a=outside[j],b=outside[(j+1)%outside.length],angle=-Math.atan2(b.y-a.y,b.x-a.x);
    const x=(a.x+b.x)/2,z=(a.y+b.y)/2,len=a.distanceTo(b)+.055;
    block(Math.floor(j/6)%2?white:orange,x,deck+.64,z,len,1.28,.6,angle);
    if(j%6===0)post(0x285069,a.x,a.y,deck,2.1,.19);
    block(0x346378,x,deck+2,z,len,.14,.15,angle);
  }
  buildingRail=false;
  // Follow either terrace lane to the board. Turn the chevrons around its foot.
  function arrow(x,z,yaw,scale,color){
    for(const a of [-1,1]){
      const dx=a*.65*scale;
      block(color,x+dx*sin(yaw),deck+.052,z+dx*cos(yaw),scale*1.78,.045,.36*scale,yaw+a*.64);
    }
  }
  for(const side of [-1,1]){
    for(const x of [-62,-32,0,32,62])for(const offset of [-1.4,1.4])
      arrow(x+offset,side*48,0,1.4,0x187687);
    for(const [x,z,a] of [[81,44,.53],[89,34,1.28],[93,21,1.57],[93,11,2.1]]){
      for(const d of [-1.4,1.4])arrow(x+d*cos(a),side*(z-d*sin(a)),side*a,1.45,0x187687);
    }
  }
  const wood=material(paint(1024,768,(c,w,h)=>{
    c.fillStyle='#e49e51';c.fillRect(0,0,w,h);
    for(let i=0;i<1100;i++){
      const y=rand()*h;
      c.strokeStyle=i%2?'#fff09553':'#91522045';c.lineWidth=rand()*2.2;
      c.beginPath();c.moveTo(0,y);c.bezierCurveTo(340,y-25*rand(),540,y+30*rand(),w,y);c.stroke();
    }
    c.fillStyle='#724221';for(let i=0;i<=h;i+=h/6)c.fillRect(0,i,1024,3);
    // Darker timber on the bevels, with twin pale edge strips.
    for(const y of [0,h-158]){
      c.fillStyle='#65351566';c.fillRect(0,y,w,158);
    }
    c.fillStyle='#ffefb9';c.fillRect(0,158,w,7);c.fillRect(0,h-165,w,7);
    for(const y of [236,532]){
      c.strokeStyle='#fff6d2';c.lineWidth=18;
      for(const x of [386,486,586]){
        c.beginPath();c.moveTo(x,y-78);c.lineTo(x+55,y);c.lineTo(x,y+78);c.stroke();
      }
    }
    for(const x of [120,735])for(let y=64;y<h;y+=128){
      c.fillStyle='#443d32';c.beginPath();c.arc(x,y,7,0,TAU);c.fill();
      c.fillStyle='#dad7c1';c.beginPath();c.arc(x-1,y-1,4,0,TAU);c.fill();
    }
  }));
  for(const r of pool.ramps){
    mesh(patch(64,48,(u,v)=>{
      const x=r.x+r.dir*(u*16-10),z=r.z+(v-.5)*12;
      return [x,pool.height(x,z,0)+.025,z,u,v];
    }),wood);
  }
  // Vinyl segments on the toruses and panels of the rolling beach ball.
  function vinyl(colors,n){
    const map=paint(768,128,(c,w,h)=>{
      for(let j=0;j<n;j++){
        c.fillStyle=colors[j%colors.length];c.fillRect(j*w/n,0,w/n,h);
        c.fillStyle='#53291538';c.fillRect(j*w/n,0,1.8,h);
      }
      c.fillStyle='#3c2a222e';c.fillRect(0,62,w,2);
    });
    return new T.MeshStandardMaterial({map,roughness:.27,metalness:.04});
  }
  const rubber=vinyl(['#ff5517','#fffbea'],12);
  for(const o of pool.obstacles)if(o.kind==='float'){
    const tube=o.h/2,t=mesh(new T.TorusGeometry(o.r-tube,tube,20,84),rubber);
    t.rotation.x=-PI/2;t.position.set(o.x,o.base+tube-.08,o.z);
    const valve=mesh(new T.CylinderGeometry(.15,.16,.12,12),new T.MeshStandardMaterial({color:cream}));
    valve.position.set(o.x+o.r-tube,o.base+o.h-.06,o.z);
  }
  const ball=mesh(new T.SphereGeometry(pool.ballRadius,40,28),vinyl(['#ff393b','#fff7db','#ffbc0a','#008cfe','#fff7db','#ffbc0a'],6));
  const cap=mesh(new T.CylinderGeometry(.49,.49,.06,24),new T.MeshStandardMaterial({color:white}),ball);
  cap.position.y=pool.ballRadius-.03;
  // Fade a rolling ball across the chase boom without jerking the camera.
  const sight=new T.Line3(),nearest=new T.Vector3();
  ball.material.transparent=true;
  // Only lower the foreground railing, leaving all distant turns intact.
  let lowered=false;
  world.userData.clearView=(pivot,eye)=>{
    const behind=eye&&pool.railContact(eye.x,eye.z,eye.y,.42);
    if(behind||lowered){
      for(const p of railParts){
        const d2=behind?(p.x-pivot.x)**2+(p.z-pivot.z)**2:Infinity;
        const drop=behind?2.45*(1-T.MathUtils.smoothstep(d2,22,52)):0;
        const buffer=p.batch.instanceMatrix,k=p.index*16+13;
        if(Math.abs(buffer.array[k]-p.y+drop)<.001)continue;
        buffer.array[k]=p.y-drop;buffer.needsUpdate=true;
      }
      lowered=!!behind;
    }
    let opacity=1;
    if(pivot){
      sight.set(pivot,eye).closestPointToPoint(ball.position,true,nearest);
      opacity=T.MathUtils.smoothstep(nearest.distanceTo(ball.position),1.9,3.8)*.83+.17;
    }
    ball.material.opacity=opacity;
    ball.material.depthWrite=opacity===1;cap.visible=opacity>.9;
    // At ground level the lower arc can pass between the camera and the cab.
    let rim=1;
    if(eye&&Math.abs(eye.x-hoop.x)<11){
      const t=T.MathUtils.clamp((hoop.x-eye.x)/(pivot.x-eye.x||.001),0,1);
      nearest.lerpVectors(eye,pivot,t);
      const gap=Math.hypot(nearest.x-hoop.x,Math.hypot(nearest.y-hoop.y,nearest.z)-hoop.r);
      rim=.15+.85*T.MathUtils.smoothstep(gap,.98,2.4);
    }
    for(const m of [target.material,halo.material]){
      m.opacity=rim;m.depthWrite=rim===1;
    }
  };
  world.userData.animate=(time,b)=>{
    ball.position.set(b.x,b.y,b.z);ball.rotation.set(b.spinX+.4,.3,b.spinZ+.58);
  };
  // Racing springboard. The whole ramp and the cantilever use the two
  // heights from pool.js, including the depth of the underside.
  const {board,hoop}=pool;
  const boardSkin=material(paint(1024,320,(c,w,h)=>{
    c.fillStyle='#007586';c.fillRect(0,0,w,h);
    c.fillStyle='#1bb9c0';c.fillRect(0,19,w,h-38);
    for(let x=0;x<w;x+=8){c.fillStyle='#10667344';c.fillRect(x,19,2,h-38);}
    c.fillStyle='#f8efd4';for(const y of [12,303])c.fillRect(0,y,w,5);
    c.lineWidth=15;
    for(let i=0;i<7;i++){
      const x=75+i*134;
      c.strokeStyle=i>4?'#ffe239':'#fff9e3';c.beginPath();
      c.moveTo(x,70);c.lineTo(x+55,160);c.lineTo(x,250);c.stroke();
    }
    c.fillStyle='#ff5520';c.fillRect(w-27,0,27,h);
  }),.48);
  const boardPoint=(u,v)=>{
    const x=board.start+(board.tip-board.start)*u;
    return [x,pool.boardY(x),(v*2-1)*board.half,u,v];
  };
  mesh(patch(36,1,boardPoint),boardSkin);
  const fascia=new T.MeshStandardMaterial({side:T.DoubleSide,color:0x075462});
  mesh(patch(36,1,(u,v)=>{const p=boardPoint(u,v);p[1]-=.54;return p;}),fascia);
  for(const side of [0,1]){
    mesh(patch(36,1,(u,v)=>{const p=boardPoint(u,side);p[1]-=v*.54;return p;}),fascia);
    const z=board.half*(side*2-1);
    // Supports only in the portion with less than one truck of clearance.
    for(const x of [84.5,87.5])post(0x224d59,x,z*.86,deck,pool.boardY(x)-deck-.38,.45);
    for(let i=0;i<8;i++)block(i%2?white:orange,board.start+.5+i,deck+.045,z,1,.055,.62);
  }
  block(orange,board.tip,board.top-.27,0,.12,.54,board.half*2);
  // The headroom ends here. Direct traffic to both open sides of the tunnel.
  const panel=material(paint(512,96,(c,w,h)=>{
    c.fillStyle='#ff5a22';c.fillRect(0,0,w,h);
    c.fillStyle='#163e4d';c.fillRect(0,9,w,h-18);
    c.strokeStyle='#fff5ca';c.lineWidth=14;
    for(const side of [-1,1])for(let i=0;i<4;i++){
      const x=w/2+side*(42+51*i);
      c.beginPath();c.moveTo(x,24);c.lineTo(x+side*22,48);c.lineTo(x,72);c.stroke();
    }
  }));
  const bumper=mesh(new T.PlaneGeometry(board.half*2,1.76),panel);
  bumper.rotation.y=-PI/2;bumper.position.set(83.8,deck+.88,0);
  // Sun ring and two buoy feet. Keep the centre line clear for passes below.
  const target=mesh(new T.TorusGeometry(hoop.r,.72,16,96),vinyl(['#ff9614','#fff4c6'],16));
  target.rotation.y=PI/2;target.position.set(hoop.x,hoop.y,0);
  const amber=new T.MeshStandardMaterial({color:0xffb400,emissive:0xff7800,emissiveIntensity:.42});
  const halo=mesh(new T.TorusGeometry(hoop.r-.79,.13,8,90),amber);
  halo.position.copy(target.position);halo.rotation.y=PI/2;
  target.material.transparent=halo.material.transparent=true;
  for(const o of pool.obstacles)if(o.kind==='buoy'){
    post(orange,o.x,o.z,o.base,2.5,2*o.r);post(white,o.x,o.z,o.base+1.6,.48,2*o.r+.06);
    post(0x1f5865,o.x,o.z,o.base+2.5,hoop.y-o.base-2.5,.55);
    for(let j=0;j<3;j++)post(white,o.x,o.z,o.base+2.6+j*.94,.47,.59);
  }
  // Oversized rubber duck guards the short lane between the launchers.
  const duck=pool.obstacles.find(o=>o.kind==='duck');
  const yellow=0xffbd04;
  const duckPart=(color,x,y,z,w,h,d,pitch=0)=>part(orb,color,duck.x+x,duck.base+y,duck.z+z,w,h,d,0,pitch);
  duckPart(yellow,0,2,0,7.5,4.6,7.4);
  duckPart(yellow,1.35,5,0,4.5,4.5,4.5);
  duckPart(orange,3.54,4.56,0,2.9,1,3.1);
  duckPart(0xfaa306,-2.62,3.55,0,2.4,2.7,2.2);
  for(const sign of [-1,1]){
    duckPart(0x1d3035,2.54,5.55,sign*1.79,.62,.75,.51);
    duckPart(white,2.7,5.72,sign*1.95,.18,.18,.18);
    duckPart(0xff9f07,-.44,2.35,sign*3.13,4.28,1.9,1.42);
  }
  // Scalloped alternating canvas gores and matching striped sun beds.
  const gore=patch(5,5,(u,v)=>{
    const a=TAU*u/12,r=5*Math.min(1,v/.8);
    return [r*cos(a),v===1?-2.25-.36*sin(u*PI):-2*v*v,r*sin(a),u,v];
  });
  function parasol(x,z){
    post(cream,x,z,deck,10,.23);post(white,x,z,deck,.4,2.5);
    for(let i=0;i<12;i++)part(gore,i%2?white:orange,x,deck+10,z,1,1,1,TAU*i/12);
    part(orb,white,x,deck+10,z,.65,.46,.65);
  }
  function lounger(x,z,sign){
    for(const a of [-1,1]){
      block(white,x+a*1.38,deck+1,z,.16,.28,7);
      for(const b of [-1,1])block(white,x+a*1.38,deck+.55,z+b*2.7,.18,1.3,.24,0,b*.37);
    }
    for(let i=-2;i<=2;i++){
      const color=Math.abs(i)===1?white:0xffae0d;
      block(color,x+i*.53,deck+1.23,z,.53,.26,6.9);
      block(color,x+i*.53,deck+2.42,z+sign*4.44,.53,.28,3.2,0,-sign*.88);
    }
  }
  for(const side of [-1,1]){
    for(const x of [-47,0,47]){
      parasol(x,side*65);
      for(const a of [-1,1])lounger(x+5*a,side*63,side);
    }
    for(let x=-80;x<=80;x+=8)post(0x345665,x,side*73,deck,5,.18);
    for(let i=0;i<4;i++)block(0x60808c,0,deck+1.25+i*1.25,side*73,160,.12,.12);
    for(const x of [-25,25]){
      block(cream,x,deck+.87,side*60,11,1.75,3.2);
      for(let i=0;i<44;i++)part(orb,i%3?0x43812e:0xf92469,x+rand()*10-5,deck+2+rand(),side*60+rand()*2-1,1.5,1.3,1.6);
    }
  }
  // Folded, split leaflets give each palm an irregular silhouette and shadow.
  const frond=patch(28,2,(u,v)=>{
    const width=Math.pow(sin(PI*u),.6)*(.62+.7*(Math.round(u*28)%2));
    return [u,1.6*u-2.1*u*u-.22*width*Math.abs(v*2-1),width*(v*2-1),u,v];
  });
  const trunk=new T.CylinderGeometry(.37,.54,1,9);
  function palm(x,z,H,base=deck){
    const lean=rand()*4-2;
    for(let i=0;i<13;i++)part(trunk,i%2?0x987049:0x815b37,x+lean*(i+.5)/13,base+H*(i+.5)/13,z,1.6,H/13+.1,1.6,0,0,-Math.atan(lean/H));
    for(let j=0;j<16;j++)part(frond,[0x326624,0x6ba72b,0x94bb28,0x347832][j%4],x+lean,base+H,z,
      7+rand()*5,5+rand()*4,1.2+rand()*.45,j*2.4,rand()*.6-.3,.95*j/16-.4);
    for(let j=0;j<4;j++)part(orb,0x7d6027,x+lean+sin(j*2)*.73,base+H-1,z+cos(j*2)*.73,1,1.4,1);
  }
  for(const o of pool.obstacles)if(o.kind==='island'){
    const y=o.base+o.h;
    post(0x174d60,o.x,o.z,o.base-1.6,o.h+1,o.r*2);
    post(white,o.x,o.z,y-.7,.7,o.r*2+.08);
    post(orange,o.x,o.z,y-1.17,.35,o.r*2+.06);
    post(0x559d28,o.x,o.z,y,.15,o.r*1.8);
    palm(o.x,o.z,12,y);
    for(let j=0;j<27;j++){
      const a=j*2.4,r=1.5+rand()*2.2;
      part(orb,j%3?0x55952e:0xf43667,o.x+cos(a)*r,y+.36+rand()*.45,o.z+sin(a)*r,1.9,1.2,1.8);
    }
  }
  for(const a of [-1,1]){
    for(const x of [-73,-35,-17,16,34,72])palm(x,a*(60+rand()*8),15+rand()*15);
    for(const z of [-29,-12,16,34])palm(a*(104+rand()*5),z,17+rand()*12);
    for(let i=0;i<60;i++)part(orb,i%2?0x58922f:0x437d39,rand()*178-89,deck+1,a*(73+rand()*4),10,5+rand()*5,10);
    for(let i=0;i<24;i++)part(orb,0x538535,a*111,deck+1,rand()*112-56,12,8+rand()*6,10);
  }
  const roof=new T.ConeGeometry(.71,1,4);
  for(let i=0;i<16;i++){
    const x=(i%8-3.5)*26,z=(i<8?-1:1)*(89+rand()*10),h=10+rand()*13;
    block(cream,x,deck+h/2,z,22,h,16);
    part(roof,0xd86033,x,deck+h+3,z,24,6,24,PI/4);
    for(const w of [-7,0,7])for(let f=0;f<2;f++)block(0x326079,x+w,deck+h-3.7-f*6,z-Math.sign(z)*8,3,4,.15);
  }
  const flat=new T.MeshLambertMaterial({side:T.DoubleSide});
  for(const [geo,items] of batches){
    const batch=new T.InstancedMesh(geo,flat,items.length);
    for(const p of railParts)if(p.geo===geo)p.batch=batch;
    items.forEach(([matrix,color],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,new T.Color(color));});
    batch.castShadow=batch.receiveShadow=true;world.add(batch);
  }
  return world;
};
