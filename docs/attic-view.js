/* A miniature stunt course built from workshop offcuts. All lengths are in
   game metres. Meshes and collisions share the sampled road cross-sections. */
globalThis.buildAttic=function(T,scene,course){
  'use strict';
  const world=new T.Group();scene.add(world);
  const {sin,cos,PI}=Math,tau=2*PI;
  let seed=812;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const teal=0x186462,brass=0xc19552,steel=0xa9aea8,dark=0x293135,cream=0xfff0ce,
    gold=0xffbc22,red=0xc5381e,stopRed=0xff4b30,mint=0x5bffd7;
  scene.background=new T.Color(0x37283a);scene.fog=new T.FogExp2(0x746d77,.0056);
  world.add(new T.HemisphereLight(0xfff1e4,0x899aba,1.25));
  const sun=new T.DirectionalLight(0xffdfae,2.42);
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
  // Fibres curl together around knots instead of running in parallel across
  // the bends. The two sides of the tile meet at the same grain height.
  const planks=paint(1024,512,(c,w,h)=>{
    const wash=c.createLinearGradient(0,0,0,h);
    for(const [t,col] of [[0,'#bc7f4e'],[.065,'#d29660'],[.38,'#e1aa74'],[.63,'#d9a06a'],[.94,'#e0ab78'],[1,'#bc7f4e']])wash.addColorStop(t,col);
    c.fillStyle=wash;c.fillRect(0,0,w,h);
    for(let i=0;i<1450;i++){
      const y=rand()*h,k=sin(y*.036),a=17*k+6*sin(y*.18),b=25*cos(y*.026);
      c.lineWidth=.35+rand()*(i%7?1.6:5);
      c.strokeStyle=i%4?'#7538121c':'#fff1c939';
      c.beginPath();c.moveTo(0,y);
      c.bezierCurveTo(131,y,206,y+a,348,y+a+rand()*3);
      c.bezierCurveTo(468,y+a,579,y+b,721,y+b+rand()*4);
      c.bezierCurveTo(855,y+b,945,y,w,y);c.stroke();
    }
    for(const [x,y,r] of [[190,135,1],[522,349,.74],[864,245,.47]]){
      c.save();c.translate(x,y);c.rotate(-.07);c.scale(r,r);
      for(let i=1;i<17;i++){
        const a=i*6,b=i*1.35;
        c.strokeStyle=i%3?'#783c1d47':'#ffdfae70';c.lineWidth=rand()+.7;
        c.beginPath();c.moveTo(-a,0);c.bezierCurveTo(-a*.28,-b*1.3,a*.25,-b*1.6,a,0);
        c.bezierCurveTo(a*.24,b*1.75,-a*.32,b*1.35,-a,0);c.stroke();
      }
      c.restore();
    }
    for(let i=0;i<2200;i++){
      c.fillStyle=i%2?'#592b1533':'#fff4d756';
      c.fillRect(rand()*w,rand()*h,.5+rand()*5,.5+rand());
    }
    // Narrow veneer seams and worn, pale outside edges.
    c.fillStyle='#7843237d';c.fillRect(0,0,2,h);c.fillRect(0,0,w,2);c.fillRect(0,h-2,w,2);
    c.fillStyle='#ffdea4bf';c.fillRect(2,0,1.4,h);c.fillRect(0,2,w,3);c.fillRect(0,h-5,w,3);
  });
  const ply=new T.MeshStandardMaterial({map:planks,roughness:.69,side:T.DoubleSide});
  const edge=new T.MeshStandardMaterial({map:paint(128,128,(c,w)=>{
    for(let i=0;i<10;i++){c.fillStyle=i%2?'#915025':'#edbd83';c.fillRect(0,i*13,w,13);}
    for(let i=0;i<110;i++){c.fillStyle='#57311132';c.fillRect(rand()*w,rand()*128,rand()*24,rand()*3);}
  }),side:T.DoubleSide});
  const timber=new T.MeshLambertMaterial({map:planks,color:0xc38d66});
  const lumber=new T.MeshLambertMaterial({map:planks});
  const flat=new T.MeshStandardMaterial({roughness:.64,metalness:.1});
  const glow=new T.MeshBasicMaterial({toneMapped:false});
  const cube=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(.5,.5,1,16),sphere=new T.SphereGeometry(.5,20,12);
  const batches=new Map(),tmp=new T.Object3D();
  function mesh(g,m,parent=world,cast=true){
    const obj=new T.Mesh(g,m);parent.add(obj);obj.castShadow=cast;obj.receiveShadow=true;return obj;
  }
  function part(geo,m,color,x,y,z,w,h,d,yaw=0,pitch=0,roll=0,basis){
    if(!batches.has(m))batches.set(m,new Map());
    const batch=batches.get(m);if(!batch.has(geo))batch.set(geo,[]);
    tmp.position.set(x,y,z);tmp.rotation.set(pitch,yaw,roll,'YXZ');tmp.scale.set(w,h,d);tmp.updateMatrix();
    if(basis)tmp.matrix.premultiply(basis);
    batch.get(geo).push([tmp.matrix.clone(),new T.Color(color)]);
  }
  // The cut of the timber follows the length of the post, including the
  // supports below the road. Only the UVs differ from the standard cube.
  const upright=cube.clone(),grainUV=upright.attributes.uv;
  for(let i=0;i<grainUV.count;i++)grainUV.setXY(i,grainUV.getY(i)*2,grainUV.getX(i));
  const box=(...a)=>part(cube,flat,...a);
  const beam=(x,y,z,w,h,d,...rot)=>part(h>w?upright:cube,timber,0xffffff,x,y,z,w,h,d,...rot);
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
  // Hide only the upper roof in the aerial shot. The open rafters cast
  // moving bands of sunlight across the timber as the driver passes.
  const roof=new T.InstancedMesh(cube,timber,2),rafters=new T.InstancedMesh(cube,timber,16);
  roof.receiveShadow=true;rafters.castShadow=rafters.receiveShadow=true;attic.add(roof,rafters);
  for(const side of [-1,1]){
    const k=side>0?1:0;
    tmp.position.set(side*52,39,0);tmp.rotation.set(0,0,-side*.386);
    tmp.scale.set(116,.9,157);tmp.updateMatrix();roof.setMatrixAt(k,tmp.matrix);
    tmp.scale.set(115,2.4,1.65);
    for(let i=0;i<8;i++){
      tmp.position.set(side*52,37,[-73.5,-52.5,-31.5,-10.5,10.5,26,52.5,73.5][i]);tmp.updateMatrix();
      rafters.setMatrixAt(k*8+i,tmp.matrix);
    }
  }
  // The concrete floor, faded rug and low window reflections are baked into
  // one surface instead of adding lights and more visible meshes per prop.
  const concrete=paint(1536,1024,(c,w,h)=>{
    const shade=c.createRadialGradient(w/2,h/2,50,w/2,h/2,w*.56);
    shade.addColorStop(0,'#61626a');shade.addColorStop(.7,'#403f49');shade.addColorStop(1,'#221d28');
    c.fillStyle=shade;c.fillRect(0,0,w,h);
    c.fillStyle='#16162166';
    for(let i=0;i<w;i+=192)c.fillRect(i,0,2,h);
    for(let i=0;i<h;i+=171)c.fillRect(0,i,w,2);
    for(let i=0;i<260;i++){
      c.fillStyle=i%2?'#0c18240e':'#dce2e909';
      c.beginPath();c.arc(rand()*w,rand()*h,8+rand()*74,0,tau);c.fill();
    }
    c.save();c.translate(w*.57,h*.53);c.rotate(-.08);
    for(const [d,color] of [[0,'#30242b'],[4,'#97664b'],[7,'#453038'],[19,'#9b6f4a'],[22,'#662f31']]){
      c.fillStyle=color;c.fillRect(d-91,d-144,182-2*d,288-2*d);
    }
    for(const y of [-75,0,75]){
      c.save();c.translate(0,y);c.rotate(PI/4);
      for(const [r,color] of [[26,'#c38d63'],[23,'#263847'],[15,'#875336'],[9,'#b5865c'],[5,'#5c3229']]){
        c.fillStyle=color;c.fillRect(-r,-r,r*2,r*2);
      }
      c.restore();
    }
    c.fillStyle='#b58550';
    for(const s of [-1,1])for(let i=-12;i<=12;i++)c.fillRect(s*78-2,10*i,5,4);
    c.restore();
    for(let i=0;i<12500;i++){
      c.fillStyle=i%2?'#dce2e927':'#0a111f35';c.fillRect(rand()*w,rand()*h,1+2*rand(),1+rand());
    }
    for(const [x,z] of [[222,172],[1260,228],[245,711],[1026,820],[866,328]]){
      c.save();c.translate(x,z);c.rotate(-.4);
      const soft=c.createRadialGradient(0,0,6,0,0,120);
      soft.addColorStop(0,'#f8cb9567');soft.addColorStop(1,'#f8cb9500');
      c.fillStyle=soft;c.fillRect(-120,-120,240,240);
      c.fillStyle='#ffe2ad74';
      for(const i of [-1,1])for(const j of [-1,1])c.fillRect(i*24-21,j*17-14,42,28);
      c.restore();
    }
  });
  const workshop=mesh(new T.PlaneGeometry(214,156),new T.MeshLambertMaterial({map:concrete}),world,false);
  workshop.position.y=-26.08;workshop.rotation.x=-PI/2;
  box(0x352921,0,-27.3,0,580,1,580);
  for(const side of [-1,1]){
    for(let i=0;i<40;i++){
      part(upright,lumber,i%3?0x915e43:0x885742,-101+5.18*i,15,side*76,5.15,85,1);
      part(upright,lumber,i%3?0x74543e:0x83533d,side*103,-1,-74+3.8*i,1,46,3.77);
    }
    for(let z=-73.5;z<=74;z+=21){
      beam(side*101,-2,z,3.4,48,3.4);
      beam(side*94,16,z,2.3,23,2.6,0,0,side*.73);
      box(0x283739,side*98.95,9,z,.54,5.2,3.52);
      for(const y of [7.6,10.4])part(cylinder,flat,steel,side*98.56,y,z,.73,.32,.73,0,0,PI/2);
    }
    for(let x=-97;x<101;x+=22){
      beam(x,9,side*73,3.4,70,3.4);
      for(const sign of [-1,1])beam(x+sign*5,18.3,side*73,1.8,13.4,1.92,0,0,-sign*.8);
      box(0x50342b,x,3,side*71.36,3.66,6,.45);
      for(const y of [1.35,4.65])part(cylinder,flat,steel,x,y,side*71,.63,.4,.63,0,PI/2);
    }
    for(const y of [-12,3,23])beam(0,y,side*74,205,2.1,2.1);
    // Glazed workshop doors below the decks. Keep the centre bays free.
    const dz=side*69;
    box(0x16232b,0,-15.8,dz,40,20.6,1);
    for(let j=0;j<5;j++)box(j%2?0x40505e:0x47586a,0,-23.9+j*3.92,dz-side*.6,38.2,3.69,.55);
    for(let i=-2;i<=2;i++)box(0x253642,i*9.6,-16,dz-side, .46,19.5,.4);
    for(let i=-1.5;i<2;i++){
      led(0xa6c8de,9.6*i,-8.2,dz-side*1.1,7.44,2.15,.22);
      box(dark,9.6*i,-8.2,dz-side*1.28,.2,2.2,.23);
      box(dark,9.6*i,-8.2,dz-side*1.28,7.5,.16,.23);
    }
    // Glazing fits between the trusses, not through the beams.
    for(const z of [-63,-21,21,63]){
      box(0x34282b,side*102,9,z,1.1,12.5,16.3);
      led(0xffedc9,side*101.3,9,z,.4,10.7,14.4);
      beam(side*100.8,9,z,.82,11,.58);beam(side*100.8,9,z,.82,.54,15);
      beam(side*100.4,3.3,z,3,.65,17);
      for(const end of [-1,1])beam(side*100.9,9,z+end*7.4,.85,11.8,.74);
    }
    for(let k=0;k<8;k++){
      if(k===3||k===4)continue;
      const x=-88+25*k,z=side*66;
      for(const a of [-1,1])for(const b of [-1,1])box(teal,x+a*9.5,-17,z+b*3.1,.35,18,.35);
      for(let i=0;i<4;i++){
        box(0x465b59,x,-25+i*4.4,z,20,.43,7.5);
        for(let j=0;j<3;j++){
          if(rand()<.13)continue;
          const ht=2.1+rand()*1.5,px=x-6+j*6,py=-24.78+i*4.4+ht/2;
          box(rand()<.4?0x856041:0xad8258,px,py,z,5.5,ht,5.8);
          box(0xc9a57a,px,py,z,.75,ht+.06,5.87);
          box(0xead8b4,px+1.24,py+.1,z-side*2.94,1.4,.84,.05);
        }
      }
    }
  }
  // Keep the drop legible: group stored objects near the walls rather than
  // scattering a uniform field of clutter directly below the jumps.
  const shadeGeo=new T.CylinderGeometry(.17,.5,1,16);
  for(const x of [-76,0,76])for(const z of [-62,62]){
    const height=57-Math.abs(x)*.405;
    part(cylinder,flat,dark,x,(height+14)/2,z,.135,height-14,.135);
    part(cylinder,flat,dark,x,14,z,1.3,1.93,1.3);
    part(shadeGeo,flat,0x293f47,x,12.4,z,5.25,2.1,5.25);
    part(cylinder,flat,brass,x,11.31,z,5.37,.19,5.37);
    part(cylinder,glow,0xffddb5,x,11.14,z,4.91,.24,4.91);
  }
  for(const [x,z,n] of [[-71,-56,2],[-43,-52,1],[-88,41,2],[80,25,2],[87,-52,1],[9,52,1],[31,55,2],[78,-26,2]]){
    for(let i=0;i<n;i++){
      const y=-23.75+i*4.68,front=z+(z<0?3.14:-3.14);
      box(i?0x743c26:0x50342b,x,y,z,10.6,4.52,6.2);
      box(0x261f20,x,y+1,z,10.76,.22,6.36);
      for(const sign of [-1,1]){
        box(0x322929,x+sign*3.4,y,z,.67,4.68,6.28);
        box(brass,x+sign*3.4,y+.98,front,.93,1.36,.33);
        box(0x342318,x+sign*3.4,y+.89,front,.44,.53,.42);
        for(const v of [-1,1])box(brass,x+sign*5,y+v*1.94,z,.75,.66,6.34);
      }
      box(brass,x,y+.31,front,1.97,.28,.59);
    }
  }
  for(const [x,z,n] of [[-86,-32,4],[-87,23,3],[84,44,4],[76,49,2],[75,-2,3],[-32,51,3]]){
    for(let i=0;i<n;i++){
      const y=-24.65+2.84*i;
      part(cylinder,flat,0x191f24,x,y,z,8.35,2.78,8.35);
      part(cylinder,flat,0x343b40,x,y,z,8.46,.45,8.46);
      if(i===n-1){
        part(cylinder,flat,steel,x,y+1.4,z,4.88,.17,4.88);
        part(cylinder,flat,dark,x,y+1.5,z,4.14,.11,4.14);
        part(cylinder,flat,steel,x,y+1.6,z,1.4,.18,1.4);
      }
    }
  }
  for(const x of [-91,91]){
    for(const sign of [-1,1])box(steel,x+sign*2.25,-14,8,.52,25,.66,0,.24);
    for(let j=0;j<10;j++)box(steel,x,-24+2.3*j,8+(-10+j*2.3)*.245,4.4,.33,.52);
  }
  // Round window with a divided sash and out-of-focus late summer trees.
  const glass=paint(768,768,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#9bdbff');g.addColorStop(.64,'#fff4cd');g.addColorStop(1,'#ffd57d');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let i=0;i<2450;i++){
      const x=rand()*w,y=h*(.48+rand()*.63+.13*sin(x*.02)+.08*cos(x*.046)+.065*sin(x*.083));
      c.fillStyle=['#77912f76','#f2a7339b','#ffd541a0','#fff4aca8','#5f7c485c'][i%5];
      c.beginPath();c.arc(x,y,3+rand()*15,0,tau);c.fill();
    }
    const sunspot=c.createRadialGradient(w*.69,h*.49,30,w*.69,h*.49,335);
    sunspot.addColorStop(0,'#fffae7fa');sunspot.addColorStop(1,'#fff1c900');
    c.fillStyle=sunspot;c.fillRect(0,0,w,h);
  });
  const pane=new T.MeshBasicMaterial({map:glass,side:T.DoubleSide,toneMapped:false,fog:false});
  const porthole=new T.CircleGeometry(11,64),windowTrim=new T.TorusGeometry(11,.47,8,56);
  for(const [x,y,z] of [[55,12,-70],[-35,14,-70],[0,13,70]]){
    part(porthole,pane,0xffffff,x,y,z,1,1,1);
    part(windowTrim,timber,0xffffff,x,y,z,1.067,1.067,1);
    part(windowTrim,flat,brass,x,y,z,1,1,1);
    for(let i=0;i<16;i++){
      const a=i*tau/16;
      part(cylinder,flat,0x654b3e,x+cos(a)*11.72,y+sin(a)*11.72,z-Math.sign(z)*.46,.38,.16,.38,0,PI/2);
    }
    beam(x,y,z,.72,22,1.2);beam(x,y,z,22,.72,1.2);
  }
  // Suspended balsa monoplane with cream racing bands, spats and wire rigging.
  const plane=group(world,34,15,-52);plane.rotation.set(.04,-.65,-.11);plane.updateMatrix();
  // Bake all fixed fittings into the same opaque batches as the workshop.
  const airframe=(geo,color,x,y,z,w,h,d,pitch=0,roll=0)=>
    part(geo,flat,color,x,y,z,w,h,d,0,pitch,roll,plane.matrix);
  airframe(sphere,red,0,0,0,3.5,3.9,17);
  for(const side of [-1,1]){
    airframe(cube,red,side*6.4,.86,1.6,12.9,.52,4.1);
    airframe(sphere,red,side*12.7,.86,1.6,3,.54,4.1);
    for(const d of [8.6,10.3])airframe(cube,cream,side*d,.87,1.6,1,.56,4.13);
    airframe(cube,0x732828,side*8,.86,-.47,8,.27,.12);
    airframe(cylinder,red,side*4.12,-.38,1.5,.16,6.32,.16,0,-side*1.25);
    airframe(sphere,red,side*2.7,.24,-6.8,5,.36,2.65);
    airframe(cylinder,red,side*1.6,-2.36,2.6,.18,4,.18,0,side*.45);
    airframe(cylinder,dark,side*2.42,-4,2.6,2.18,.74,2.18,0,PI/2);
    airframe(cylinder,steel,side*2.42,-4,2.6,1,.84,1,0,PI/2);
    airframe(cylinder,red,side*2.42,-4,2.6,.61,.89,.61,0,PI/2);
    airframe(cylinder,dark,side*7,22,1.6,.065,42,.065);
  }
  airframe(sphere,red,0,1.2,-6.6,.45,4.5,3.5);
  airframe(sphere,0x243945,0,1.69,-1,2.6,2.1,4.5);
  airframe(sphere,red,0,1.69,-1,2.66,2.15,.22);
  airframe(cylinder,cream,0,0,5.72,2.92,.58,2.92,PI/2);
  airframe(cylinder,red,0,0,6.49,2.88,1.07,2.88,PI/2);
  airframe(cylinder,dark,0,0,7.05,2.52,.23,2.52,PI/2);
  for(let i=0;i<12;i++){
    const a=tau*i/12;
    airframe(cube,steel,.92*sin(a),.92*cos(a),7.19,.12,.58,.13,0,-a);
  }
  const propeller=solid(plane,sphere,dark,0,0,7.6,1.05,9,.36);
  airframe(sphere,brass,0,0,7.8,1.5,1.5,1.5);
  // Keep the second tool chest outside the pendulum's entire sweep.
  for(const [x,z] of [[-94,-13],[-21,-2]]){
    box(0x153f40,x,-11.5,z,8,29,12);
    box(0x091e24,x,-5.1,z+6,7.77,15.2,.2);
    for(let j=0;j<6;j++){
      const y=-12+j*2.43;
      box(0x27615d,x,y,z+6.1,7.5,2.1,.34);
      box(0x15282b,x,y+.31,z+6.32,6.58,.51,.19);
      box(steel,x,y+.55,z+6.42,6.74,.23,.39);
      box(0xe4cba2,x-2.22,y-.52,z+6.29,1.83,.48,.05);
    }
    for(const side of [-1,1]){
      box(teal,x+side*4,-5.42,z,.22,16.3,12.16);
      box(0x132e33,x+side*4.21,.2,z,.24,1.1,5.6);
      box(brass,x+side*4.5,.5,z,.36,.33,5.2);
      for(const end of [-1,1]){
        box(0x8c6b47,x+side*3.94,-5,z+end*5.96,.28,16.2,.4);
        box(steel,x+side*4.34,.5,z+end*2.32,.76,.35,.42);
      }
    }
    box(brass,x,3.22,z,8.55,.44,12.56);
    box(teal,x,3.45,z,8.4,.14,12.42);
    box(0xb56319,x,4.82,z+.86,6,2.61,4.2);
    box(0x54352b,x,5.38,z+.86,6.12,.13,4.32);
    for(const s of [-1,1]){
      box(steel,x+s*1.83,5.2,z+3.03,.55,.92,.19);
      box(dark,x+s*1.83,5.1,z+3.15,.32,.42,.12);
      box(steel,x+s*1.07,6.52,z+.86,.25,.83,.26);
    }
    box(dark,x,6.88,z+.86,2.27,.3,.34);
    part(cylinder,flat,0x75624d,x-1.6,4.97,z-3.49,2.72,2.9,2.72);
    for(const y of [3.65,5.75,6.41])part(cylinder,flat,steel,x-1.6,y,z-3.49,2.85,.14,2.85);
  }
  // Two continuous ribbons form the veneered top and the layered edges.
  function ribbon(sections,mat,scale=10){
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
  // Narrow strips share each edge's turn radius with the plywood. Painted lips
  // are flush with the road, so a player can still drive off either side.
  const tape=new T.MeshStandardMaterial({roughness:.71,side:T.DoubleSide});
  const timedTape=tape.clone();tape.color.setHex(0x1f6c68);timedTape.color.setHex(0xf4a41b);
  for(const [i,r] of course.roads.entries()){
    if(['balance','slider','bridge'].includes(r.type))continue;
    const sections=r.sections.map(pair=>pair.map(([x,z])=>[x,r.type==='ramp'?course.rampY(x):-.001*i,z]));
    ribbon(sections,ply,14);
    const outline=sections.map(p=>p[0]).concat(sections.map(p=>p[1]).reverse(),[sections[0][0]]);
    ribbon(outline.map(([x,y,z])=>[[x,y,z],[x,y-.62,z]]),edge,5);
    for(const side of [0,1]){
      const inset=sections.map(pair=>{
        const a=pair[side],b=pair[1-side];
        return [.1,.28].map(d=>[a[0]+(b[0]-a[0])*d/r.width,a[1]+.018,a[2]+(b[2]-a[2])*d/r.width]);
      });
      ribbon(inset,r.type==='sprint'?timedTape:tape).castShadow=false;
    }
    // Space fasteners by distance, independent of how finely the curve is sampled.
    let length=0,nextBolt=1.6;
    for(let k=1;k<sections.length;k++){
      const a=sections[k-1],b=sections[k];
      const segment=Math.hypot(r.points[k][0]-r.points[k-1][0],r.points[k][1]-r.points[k-1][1]);
      for(;nextBolt<length+segment;nextBolt+=4.5){
        const t=(nextBolt-length)/segment;
        const across=a.map((p,j)=>p.map((v,l)=>v+(b[j][l]-v)*t));
        for(const u of [.52/r.width,1-.52/r.width]){
          const [x,y,z]=across[0].map((v,l)=>v+(across[1][l]-v)*u);
          bolt(x,y-.025,z,.21);
          box(dark,x,y+.064,z,.14,.012,.034,k*.7);
        }
      }
      length+=segment;
    }
    if(r.type==='beam')support(-80,-26);
    if(r.type!=='ramp')for(const [x,z] of r.points.filter((_,k)=>k%13===7))support(x,z);
  }
  // Painted corner numbers face the direction of approach. Keep their edges
  // inside the pad and leave an uninterrupted line for the wheels.
  const padNumbers=paint(1024,512,(c,w,h)=>{
    for(let i=0;i<8;i++){
      const x=i%4*256,y=Math.floor(i/4)*256;
      c.fillStyle='#153e3d';c.fillRect(x,y,256,256);
      c.fillStyle='#dfb673';c.fillRect(x+12,y+12,232,232);
      c.fillStyle='#153e3d';c.fillRect(x+18,y+18,220,220);
      c.fillStyle='#fff0c8';c.font='900 148px Arial, sans-serif';c.textAlign='center';
      c.fillText('0'+i,x+128,y+180);
      for(let j=0;j<3;j++)c.fillRect(x+71+41*j,y+199,30,7);
    }
  });
  const enamel=new T.MeshStandardMaterial({map:padNumbers,roughness:.62});
  const approach=[PI,PI,PI/2,PI/2,0,PI/2,-PI/2,PI];
  const stations=[];
  for(const p of course.pads){
    const {x,z,w,d,id}=p;
    const wood=mesh(cube,ply);wood.position.set(x,-.34,z);wood.scale.set(w,.7,d);
    for(const a of [-1,1]){
      box(0xb27645,x+a*w/2,-.33,z,.03,.64,d);
      box(0xb27645,x,-.33,z+a*d/2,w,.64,.03);
      for(const b of [-1,1]){
        const u=x+a*(w/2-.65),v=z+b*(d/2-.65);
        box(teal,u,.025,v,1.31,.04,1.31);
        box(dark,u,-.3,z+b*d/2,1.31,.69,.095);
        box(dark,x+a*w/2,-.3,v,.095,.69,1.31);
        bolt(u,.05,v,.45);
        support(x+a*(w/2-2.2),z+b*(d/2-2.2));
      }
    }
    if(!id||id===8)continue;
    const face=new T.PlaneGeometry(3.12,3.12),uv=face.attributes.uv;
    for(let k=0;k<4;k++){
      uv.setXY(k,(id%4+.01+.98*uv.getX(k))/4,(1-Math.floor(id/4)+.01+.98*uv.getY(k))/2);
    }
    const num=mesh(face,enamel,world,false);
    num.position.set(x-w/2+3.16,.045,z+d/2-3.1);
    num.rotation.set(-PI/2,approach[id]+PI,0,'YXZ');
    const station=group(world,x,.035,z),cp=course.checkpoints[id];
    station.rotation.y=cp.yaw;
    const lamps=[],across=Math.abs(sin(cp.yaw))>.5;
    for(const sign of [-1,1]){
      const offset=sign*((across?d:w)/2-.86);
      const back=-(across?w:d)/2+.86;
      solid(station,cylinder,dark,offset,.21,back,1.13,.42,1.13);
      lamps.push(solid(station,cylinder,mint,offset,.83,back,.78,.85,.78,true));
      lamps.push(solid(station,sphere,mint,offset,1.19,back,.78,.68,.78,true));
      solid(station,cylinder,dark,offset,.6,back,.87,.13,.87);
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
  // Single stencil with a mitred centre, shared by the road and ferry.
  const mark=new T.Shape();
  mark.moveTo(-1.5,.22);mark.lineTo(0,-.78);mark.lineTo(1.5,.22);
  mark.lineTo(1.5,.82);mark.lineTo(0,-.18);mark.lineTo(-1.5,.82);mark.closePath();
  const stencil=new T.ShapeGeometry(mark).rotateX(-PI/2);
  function arrow(x,y,z,yaw,color,size=1,pitch=0){
    part(stencil,flat,color,x,y,z,size,1,size,yaw,-pitch);
  }
  for(const p of course.checkpoints.slice(0,-1)){
    const dx=sin(p.yaw),dz=cos(p.yaw);
    arrow(p.x+dx*3.4,.085,p.z+dz*3.4,p.yaw,teal,1.25);
  }
  const routeMarks=[[-72,35,PI],[-64,24,2.4],[-59,-6,PI],[-69,-12,-PI/2],[-80,-25,PI],[-72,-40,PI/2],
    [-24,-16,-PI/2],[-35,4,0],[49,9,PI],[60,4,PI/2],[70,4,PI/2],
    [80,-7,PI],[71,-20,-PI/2],[44,-20,-PI/2],[21,-20,-PI/2],[63,-51.5,2.28],[73,-51.5,.86]];
  for(const [x,z,yaw] of routeMarks)arrow(x,.046,z,yaw,teal,z< -48?.72:.92);
  for(const j of course.jumps){
    const width=j.dir===1?6:5;
    stripe(j.x-j.dir*.34,.03,j.z,width,PI/2);
    box(dark,j.x-j.dir*2.7,.025,j.z,1.18,.042,width-.05,0);
    stripe(j.x-j.dir*2.7,.075,j.z,width,PI/2,false);
    arrow(j.x-j.dir*5,.07,j.z,j.dir*PI/2,teal,1.12);
    for(const s of [-1,1])led(0xffcd39,j.x+j.dir*7.55,.1,j.z+(j.dir===1?2.86:2.28)*s,.48,.25,.48);
  }
  for(let i=0;i<4;i++)arrow(-8+3*i,.075,39,PI/2,0x04bba5,1.65);
  for(let i=0;i<3;i++){
    const x=4.2+i*2.32;
    arrow(x,course.rampY(x)+.065,39,PI/2,0x00ac9a,1.53,Math.atan((x-3)*2.7/64));
  }
  stripe(10.73,1.34,39,9,PI/2);
  stripe(29.35,.04,39,12.6,PI/2);
  for(const sign of [-1,1]){
    led(mint,29.3,.52,39+sign*5,.47,1.35,.47);
    for(const x of [4,7,10])box(teal,x,-.54,39+sign*3.7,.6,1+2*course.rampY(x),.54);
  }
  // Mechanical direction signs at the outside of the sharper corners.
  function chevron(x,z,yaw,right){
    const sign=right?1:-1;
    const place=(u,v)=>[x+cos(yaw)*u+sin(yaw)*v,z-sin(yaw)*u+cos(yaw)*v];
    box(0x273432,x,1.14,z,5.1,1.52,.23,yaw);
    for(const s of [-1,1]){
      const [a,b]=place(1.93*s,0);
      box(teal,a,-.8,b,.32,3.44,.32,yaw);
      box(steel,a,-.03,b,.54,.24,.55,yaw);
      box(gold,x,1.14+s*.71,z,5.12,.11,.25,yaw);
    }
    for(const u of [-1.6,0,1.6])for(const s of [-1,1]){
      const [a,b]=place(u,.144);
      box(gold,a,1.14+.26*s,b,.91,.26,.055,yaw,0,-sign*s*.65);
    }
  }
  chevron(-59,-16.3,0,false);chevron(-84.3,-12,PI/2,true);chevron(-80,-44.3,0,true);
  chevron(-13,-11.6,PI,true);chevron(-39.25,-16,PI/2,false);chevron(-35,15.2,PI,false);
  chevron(-17.7,11,-PI/2,true);
  chevron(49,-.4,0,true);chevron(84.3,4,-PI/2,false);chevron(80,-24.3,0,false);
  chevron(9.25,-20,PI/2,true);
  // Suspended shop weight. The rigid rod, bob and collision centre all use
  // the same radius and angle. Signals flash on the safe side of the stop line.
  const weights=course.weights.map(pend=>{
    const weight=group(world,pend.x,pend.axle,pend.z);
    const pendulumSignals=[];
    for(const side of [-1,1]){
      box(teal,pend.x+side*9.7,-6,pend.z,.64,38,.68);
      box(gold,pend.x+side*9.7,12.9,pend.z,1.08,1.1,1.21);
      const x=pend.x+side*4.32,z=pend.z-6.5;
      box(dark,x,-.1,z,.7,2.4,.74);
      pendulumSignals.push(solid(world,sphere,red,x,1.18,z,.78,.78,.78,true));
    }
    box(teal,pend.x,pend.axle,pend.z,20.4,.75,1);
    part(cylinder,flat,brass,pend.x,pend.axle,pend.z,1.53,1.42,1.53,0,PI/2);
    stripe(pend.x,.06,pend.z-6.5,7.8,0);
    // Repeat the lamps in the road where a narrow chase camera cuts off the posts.
    pendulumSignals.push(solid(world,cube,red,pend.x,.074,pend.z-6.04,7.36,.06,.24,true));
    solid(weight,cylinder,dark,0,-pend.length/2,0,.24,pend.length,.24);
    solid(weight,cylinder,steel,0,-pend.length+1.52,0,.84,.83,.84);
    const bob=group(weight,0,-pend.length,0);
    solid(bob,sphere,0xb02f1d,0,0,0,3.54,3.54,3.54);
    solid(bob,cylinder,0x292d2d,0,0,0,3.64,.86,3.64);
    for(const side of [-1,1]){
      solid(bob,cylinder,gold,0,side*.46,0,3.64,.11,3.64);
      solid(bob,cylinder,steel,0,0,side*1.77,.57,.15,.57).rotation.x=PI/2;
    }
    return {weight,pendulumSignals,pend};
  });
  // One target releases the only drawbridge. A row of amber lamps on the
  // far gate counts down in sync with the HUD as the player makes the turn.
  const race=course.sprint,target=course.targets[0],gate=group(world,target.x,0,target.z);
  const wall=mesh(cube,ply,gate);wall.position.y=2.24;wall.scale.set(6.7,4.52,.46);
  for(const s of [-1,1]){
    solid(gate,cube,0x58356d,s*3,2.25,.25,.58,4.52,.18);
    solid(gate,cube,brass,s*3,2.24,.39,.61,.8,.2);
    box(teal,race.x+s*3.48,-9,race.lip-.3,.63,19,.83);
  }
  for(const r of [1.46,.86,.27])solid(gate,new T.TorusGeometry(r,.158,10,40),0x81328e,0,2.2,.27,1,1,1);
  const reticle=solid(gate,new T.TorusGeometry(1.94,.104,8,48),mint,0,2.2,.34,1,1,1,true);
  const bridge=group(world,race.x,0,race.lip),len=race.lip-race.end;
  const leaf=mesh(cube,ply,bridge);leaf.position.set(0,-.32,-len/2);leaf.scale.set(race.width,.64,len);
  for(const side of [-1,1]){
    solid(bridge,cube,teal,side*(race.width/2-.08),-.33,-len/2,.22,.77,len);
    solid(bridge,cube,gold,side*(race.width/2-.32),.025,-len/2,.18,.04,len);
    solid(bridge,cylinder,brass,side*(race.width/2+.24),0,0,.92,.62,.92).rotation.z=PI/2;
  }
  solid(bridge,cylinder,steel,0,-.16,0,.48,6.42,.48).rotation.z=PI/2;
  const chips=Array.from({length:18},(_,i)=>solid(world,cube,i%4?0xd4a15f:0x8c43ae,0,0,0,rand()+.28,.19,.3+rand()*.65));
  const exit=group(world,race.exit,0,course.checkpoints[6].z),bulbs=[];
  for(const sign of [-1,1]){
    solid(exit,cube,teal,0,2.8,sign*4.9,.94,6,.86);
    for(const y of [.5,1.2,4.6])solid(exit,cube,gold,0,y,sign*4.9,.98,.32,.9);
  }
  solid(exit,cube,dark,0,5.8,0,.89,1.31,10.8);
  for(let i=0;i<race.limit;i++)bulbs.push(solid(exit,cube,gold,.46,5.8,(i-(race.limit-1)/2)*.82,.12,.58,.59,true));
  stripe(race.exit,.04,-20,7.6,PI/2);
  // A sliding metal tool drawer spans the last gap. Twin rails extend out
  // beneath it, leaving the full distance visible from the waiting line.
  const slide=course.slider,drawer=group(world,slide.x,0,(slide.far+slide.near)/2),depth=slide.near-slide.far;
  const slideLamps=[];
  solid(drawer,cube,0x204c53,0,-.5,0,slide.width,1,depth);
  const slideLid=mesh(cube,ply,drawer);slideLid.scale.set(slide.width-.85,.19,depth-.08);slideLid.position.y=-.088;
  for(const sign of [-1,1]){
    solid(drawer,cube,brass,sign*(slide.width/2-.2),-.02,0,.34,.1,depth);
    solid(drawer,cube,steel,0,-.47,sign*(depth/2+.02),3.12,.24,.14);
    solid(drawer,cube,dark,0,-.45,sign*(depth/2+.01),3.85,.62,.06);
    const railZ=drawer.position.z+sign*3.87;
    box(dark,slide.x+slide.travel/2,-1.35,railZ,slide.travel+8,.55,.72);
    box(steel,slide.x+slide.travel/2,-1.04,railZ,slide.travel+8,.16,.51);
    box(teal,slide.x+slide.travel+3.45,-11,railZ,.76,20,.78);
    const signalX=slide.x+sign*(slide.width/2+.37);
    box(dark,signalX,-.11,slide.near,.67,2.18,.74);
    slideLamps.push(solid(world,cylinder,red,signalX,1.34,slide.near,.55,.72,.55,true));
  }
  stripe(slide.x,.05,slide.near+.42,slide.width,0);
  slideLamps.push(solid(world,cube,red,slide.x,.074,slide.near+.88,slide.width-.28,.06,.24,true));
  const parking=[],berth=[];
  solid(drawer,cube,dark,0,.03,0,slide.width-.72,.05,slide.zone*2);
  for(const side of [-1,1]){
    const x=slide.x+slide.travel+side*(slide.width/2+.32);
    box(dark,x,.35,slide.far,.53,1.56,.53);
    berth.push(solid(world,cylinder,red,x,1.4,slide.far,.5,.68,.5,true));
    for(let i=0;i<4;i++)parking.push(solid(drawer,cube,gold,side*1.94,.08,(i-1.5)*.98,.28,.05,.85,true));
    solid(drawer,cube,gold,0,.08,side*slide.zone,4.14,.05,.13);
  }
  berth.push(solid(drawer,cube,red,0,.08,-depth/2+.2,slide.width-.4,.06,.27,true));
  for(const z of [-3.7,3.7])solid(drawer,stencil,teal,0,.054,z,1,1,1).rotation.y=PI;
  for(const side of [-1,1])solid(drawer,cube,cream,side*.4,.074,0,.44,.03,1.64);
  // The actual rolling surface and the bubble move with the pivot.
  const t=course.tilt,level=group(world,t.x,t.pivot,t.z);
  solid(level,cube,0xffab0a,0,-.93,0,t.half*2,1.85,t.width);
  solid(level,cube,0xdeb977,0,-.026,0,t.half*2-.1,.05,t.width-.48);
  const bubbles=[];
  for(const sign of [-1,1]){
    solid(level,cube,dark,sign*(t.half-.23),-.94,0,.49,1.89,t.width+.08);
    solid(level,cube,dark,0,-.9,sign*1.82,6.6,1.45,.12);
    solid(level,cube,0xb7e624,0,-.89,sign*1.91,6,.86,.12,true);
    for(const mark of [-.68,.68])solid(level,cube,dark,mark,-.89,sign*1.99,.085,.88,.05);
    bubbles.push(solid(level,sphere,cream,0,-.91,sign*2.02,1.04,.59,.22,true));
    for(const k of [-1,1])solid(level,cube,dark,9*k,-.9,sign*1.82,3.9,.92,.11);
    box(teal,t.x,-3,t.z+sign*2.18,6,1.12,.54);
    for(const k of [-1,1])box(teal,t.x+k*1.46,-1.85,t.z+sign*2.18,.73,3.7,.58,0,0,-k*.96);
  }
  support(t.x,t.z);
  part(cylinder,flat,steel,t.x,-.52,t.z,1.14,6.12,1.14,0,PI/2);
  // Ruler ticks are printed on the moving level, clear of the pressure plate.
  const ticks=new T.InstancedMesh(cube,new T.MeshLambertMaterial({color:0x654222}),36);
  let tick=0;
  for(const side of [-1,1])for(let i=-11;i<=11;i++){
    if(Math.abs(i)<3)continue;
    const length=i%5===0?.81:.38;
    tmp.position.set(i,.015,side*(t.width/2-.28-length/2));
    tmp.rotation.set(0,0,0);tmp.scale.set(.085,.025,length);tmp.updateMatrix();
    ticks.setMatrixAt(tick++,tmp.matrix);
  }
  level.add(ticks);
  // Rubber pressure plate and a striped arm on the high end of the level.
  solid(level,cube,0x243633,0,.025,0,2*t.zone,.055,t.width-.25);
  const plate=[];
  for(const sign of [-1,1]){
    plate.push(solid(level,cube,gold,sign*(t.zone-.13),.07,0,.24,.055,t.width-.4,true));
    plate.push(solid(level,cube,gold,0,.07,sign*1.53,2*t.zone,.055,.15,true));
    solid(level,cube,dark,t.gate-t.x,.57,sign*1.85,.61,1.28,.6);
  }
  const balanceBars=[];
  for(let i=0;i<8;i++)balanceBars.push(solid(level,cube,gold,(i-3.5)*.37,.065,0,.26,.055,2.25,true));
  const arm=group(level,t.gate-t.x,1.1,-1.86);
  for(let i=0;i<8;i++)solid(arm,cube,i%2?cream:red,0,0,(i+.5)*.465,.31,.52,.465);
  for(let i=0;i<10;i++)for(let j=0;j<2;j++)box((i+j)%2?dark:cream,78+j,.046,t.z+i-4.5,1,.04,1);
  for(const sign of [-1,1]){
    box(teal,89,2.1,t.z+sign*5,.62,4.2,.62);
    led(gold,89,4.36,t.z+sign*5,.7,.4,.7);
  }
  const finish=mesh(new T.TorusGeometry(4.4,.16,8,64),new T.MeshBasicMaterial({color:gold}));
  finish.rotation.x=PI/2;finish.position.set(84,.08,-48);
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
    const driver=run.cars[0];
    gate.visible=!run.opened.wall;
    reticle.visible=driver.aimTarget===0;reticle.scale.setScalar(1+.045*sin(time*7));
    exit.visible=aerial||run.checkpoint<6||driver.x<race.exit-12;
    bulbs.forEach((lamp,i)=>{
      const color=run.checkpoint>=6?mint:run.remaining<=i?0x49392a:run.remaining<3?red:gold;
      lamp.material.color.setHex(color);
    });
    weights.forEach(({weight,pendulumSignals,pend},i)=>{
      weight.rotation.z=Math.asin(run.swings[i]/pend.length);
      weight.visible=aerial||run.checkpoint!==3||Math.abs(driver.x-pend.x)>8||driver.z<pend.z+1||driver.z>pend.z+14;
      for(const light of pendulumSignals)light.material.color.setHex((run.signals&(1<<i))?mint:stopRed);
    });
    drawer.position.x=slide.x+run.slide;
    for(const light of slideLamps)light.material.color.setHex(run.ferry==='boarding'?mint:stopRed);
    for(const lamp of berth)lamp.material.color.setHex(run.ferry==='docked'?mint:run.ferry==='moving'?gold:stopRed);
    for(const [i,lamp] of parking.entries())lamp.material.color.setHex(run.park*8>=i+1?mint:gold);
    for(const [i,lamp] of balanceBars.entries())lamp.material.color.setHex(run.balance*8>=i+1?mint:0x73684e);
    for(const {id,lamps} of stations){
      const active=id===run.checkpoint+1;
      for(const lamp of lamps)lamp.material.color.setHex(active?mint:id<=run.checkpoint?gold:0x425453);
    }
    const dt=run.time-run.brokenAt;
    chips.forEach((chip,i)=>{
      chip.visible=dt<1.22;
      if(chip.visible){
        chip.position.set(target.x+sin(11*i)*(1+dt*6),1.8+i%4*.52+dt*(4+i%6)-14*dt*dt,target.z-dt*(2+i%8));
        chip.rotation.set(i+dt*5,dt*7,i);
      }
    });
  };
  return world;
};
