/* A miniature offroad course on the concrete floor of a full-size workshop.
 * Wheel contact and rendered ramps use the same local coordinates and profile. */
(function (world) {
  'use strict';
  const bounds = { x: 38, z: 32 }, spawn = { x: 0, z: 0 };
  const jumps = [
    { x: -8.7, z: -6.2, a: .66, w: 4.65, l: 7.3, h: 2.0, type:'kick' },
    { x: 8.0, z: 7.6, a: -2.37, w: 4.85, l: 7.6, h: 2.3, type:'kick' },
    { x: 16.3, z: -1.35, a: -.15, w: 4.7, l: 12.7, h: 1.65, type:'bridge' },
    { x: -16.8, z: 13.6, a: 1.86, w: 4.3, l: 6.4, h: 1.5, type:'kick' },
    { x: -27.8, z: -11.2, a: .12, w: 5.3, l: 14.6, h: 2.55, type:'bridge' },
    { x: 28.1, z: 13.95, a: -2.56, w: 5.85, l: 8.7, h: 3.08, type:'kick' },
    { x: 1.1, z: 25.9, a: 1.55, w: 5.0, l: 17.3, h: 2.08, type:'bridge' },
    { x: -3.45, z: -24.35, a: -.82, w: 5.4, l: 8.2, h: 2.35, type:'kick' },
    { x: 23.5, z: -20.6, a: -1.03, w: 4.9, l: 7.3, h: 1.8, type:'kick' }
  ];
  const banks = [
    { x: -16.4, z: 2.4, rx: 5.3, rz: 5.8, h:.8 },
    { x: 7.2, z:-13.9, rx: 6.6, rz: 2.9, h:.64 },
    { x: .6, z:16.5, rx: 6.8, rz: 3.3, h:.43 },
    { x: -27.6, z: 10.1, rx: 5.9, rz: 7, h:1.55 },
    { x: 19.0, z: 25.55, rx: 6.4, rz: 3.5, h:1.29 },
    { x: 14.3, z: -26.6, rx: 5.4, rz: 3.6, h:1.35 },
    { x: 30.8, z: -6.1, rx: 4.45, rz: 7.3, h:1.76 },
    { x: -17.9, z: -23.8, rx: 5.7, rz: 4.4, h:1.15 }
  ];
  const matZone = { x: -4.7, z: -14.75, w:6.7, l:2.9 };
  // Direction points along positive local Z. Pads are flush, so their small
  // visual metal tread never kicks up a wheel unexpectedly.
  const pads=[
    {x:0,z:-6.85,yaw:0,w:3.65,l:4.15},
    {x:-29.4,z:-23.0,yaw:.12,w:4.1,l:4.6},
    {x:33.15,z:21.75,yaw:-2.56,w:4.25,l:4.65},
    {x:-12.25,z:25.58,yaw:1.55,w:4.0,l:4.7},
    {x:16.05,z:-12.0,yaw:0,w:3.8,l:4.35},
    {x:7.45,z:-20.75,yaw:1.7,w:3.8,l:4.3}
  ];
  let padArrows=null;
  function animate(seconds){if(padArrows)padArrows.offset.y=(seconds*.82)%1;}
  const obstacles = [
    {x:-14.2,z:-10.3,r:1.04},{x:12.9,z:12.8,r:1.06},{x:21.1,z:-11.8,r:1.04},
    {x:-20.6,z:8.7,r:1.0},{x:-12.3,z:17.4,r:.89},{x:5.7,z:-7.9,r:.85},{x:-32.1,z:21.1,r:1.02},{x:21.2,z:5.0,r:.94},{x:-10,z:-19.1,r:.89},{x:31.1,z:-23.9,r:1.02}
  ];
  for (const o of obstacles) o.h=o.r>.9 ? 1.02 : .68;
  for (const j of jumps) { j.s=Math.sin(j.a);j.c=Math.cos(j.a); }
  const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
  function rampT(j,x,z) { const dx=x-j.x,dz=z-j.z; return Math.abs(dx*j.c-dz*j.s)<=j.w*.5 ? (dx*j.s+dz*j.c)/j.l+.5 : -1; }
  function rise(j,t) { if (j.type==='bridge') return j.h*Math.max(0,Math.min(1,t/.31,(1-t)/.31)); return j.h*(.50*t+.50*t*t); }
  function bankRadius(b,x,z){return ((x-b.x)/b.rx)**2+((z-b.z)/b.rz)**2;}
  function bankHeight(b,x,z) {
    const d=bankRadius(b,x,z); if(d>=1)return 0;
    const k=1-d;
    return k*k*(b.h + .15*Math.sin(x*2.7+z*.91)*Math.sin(z*1.52-x*.72)+.05*Math.cos(4.29*x+3*z));
  }
  function onMat(x,z){return Math.abs(x-matZone.x)<matZone.w/2 && Math.abs(z-matZone.z)<matZone.l/2;}
  function height(x,z) {
    for(const j of jumps){ const t=rampT(j,x,z); if(t>=0&&t<=1)return rise(j,t); }
    for(const b of banks){const h=bankHeight(b,x,z);if(h>0)return h;}
    return onMat(x,z)? .036+.014*Math.cos((z-matZone.z)*32):0;
  }
  function surface(x,z) {
    for(const j of jumps){const t=rampT(j,x,z);if(t>=0&&t<=1)return 'wood';}
    for(const b of banks){if(bankRadius(b,x,z)<1)return 'gravel';}
    return onMat(x,z)?'rubber':'concrete';
  }
  function build(T,scene) {
    let seed=6069;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const randRange=(a,b)=>a+(b-a)*rand(), one=a=>a[Math.floor(rand()*a.length)];
    const root=new T.Group();root.name='RC workshop • arena';scene.add(root);
    scene.background=new T.Color(0xa8aaa3);scene.fog=new T.FogExp2(0xb9b8a8,.005);
    // Air and sun stay soft enough for the truck's undercarriage to be legible.
    root.add(new T.HemisphereLight(0xe0eafa,0x696962,.83));
    const key=new T.DirectionalLight(0xffdeac,2.65);
    key.position.set(-60.8,44.8,-24);key.castShadow=true;
    key.shadow.mapSize.set(2048,2048);
    Object.assign(key.shadow.camera,{left:-52,right:52,top:47,bottom:-47,near:1,far:151});
    key.shadow.bias=-.0003;key.shadow.normalBias=.023;key.shadow.radius=2;
    root.add(key);root.add(key.target);
    const fill=new T.DirectionalLight(0xc6dbef,.38);fill.position.set(17,11,-22);root.add(fill);
    function makeTex(w,h,paint,repeat=true){
      const c=document.createElement('canvas');c.width=w;c.height=h;const cx=c.getContext('2d');paint(cx,w,h);
      const tex=new T.CanvasTexture(c);if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping;
      if(T.SRGBColorSpace)tex.colorSpace=T.SRGBColorSpace;else if(T.sRGBEncoding)tex.encoding=T.sRGBEncoding;
      tex.anisotropy=4;return tex;
    }
    function noise(cx,w,h,base,amount){
      const img=cx.createImageData(w,h),p=img.data;
      // Coarse clouds plus fine aggregate rather than television-static speckle.
      const grid=Array.from({length:34*34},()=>randRange(-1,1));
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const sx=x/w*32,sy=y/h*32,ix=sx|0,iy=sy|0;
        const fx=sx-ix,fy=sy-iy;
        const a=grid[iy*34+ix]*(1-fx)+grid[iy*34+ix+1]*fx;
        const b=grid[(iy+1)*34+ix]*(1-fx)+grid[(iy+1)*34+ix+1]*fx;
        const v=amount*(.54*randRange(-1,1)+.46*(a*(1-fy)+b*fy));const i=(y*w+x)*4;
        p[i]=base[0]+v;p[i+1]=base[1]+v;p[i+2]=base[2]+v;p[i+3]=255;
      }cx.putImageData(img,0,0);
    }
    const concrete=makeTex(768,768,(c,w,h)=>{
      noise(c,w,h,[132,133,130],21);
      for(let i=0;i<3200;i++){const x=rand()*w,y=rand()*h;
        c.fillStyle=rand()<.61?'rgba(75,67,60,.13)':'rgba(238,232,218,.31)';
        c.fillRect(x,y,randRange(.5,2.8),randRange(.45,1.6));}
      for(let i=0;i<10;i++){let x=rand()*w,y=rand()*h;c.strokeStyle='rgba(62,60,55,.21)';c.lineWidth=.85;c.beginPath();c.moveTo(x,y);
        for(let l=0;l<8;l++){x+=randRange(-10,22);y+=randRange(-4,16);c.lineTo(x,y);}c.stroke();}
      for(let i=0;i<20;i++){const x=rand()*w,y=rand()*h,r=randRange(8,50),g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,'rgba(82,76,63,.12)');g.addColorStop(1,'rgba(90,80,70,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
    });concrete.repeat.set(10,9);
    const wood=makeTex(768,192,(c,w,h)=>{
      noise(c,w,h,[189,161,123],15);
      for(let i=0;i<300;i++){
        const y=rand()*h,phase=rand()*6.28,amp=randRange(.2,3.8);c.beginPath();
        c.strokeStyle=rand()<.65?'rgba(92,45,17,'+randRange(.06,.18)+')':'rgba(255,230,174,.22)';
        c.lineWidth=randRange(.45,1.65);
        for(let x=0;x<=w;x+=9){const yy=y+Math.sin(x/w*Math.PI*4+phase)*amp+Math.sin(x/w*Math.PI*8+phase)*amp*.3;x===0?c.moveTo(x,yy):c.lineTo(x,yy);}c.stroke();
      }
      for(let i=0;i<4;i++){let x=rand()*w,y=rand()*h;for(let j=1;j<5;j++){c.beginPath();c.ellipse(x,y,5+j*5.2,1+j*.68,0,0,2*Math.PI);c.strokeStyle='rgba(94,59,32,.21)';c.stroke();}}
    });
    const gravel=makeTex(256,256,(c,w,h)=>{noise(c,w,h,[134,123,105],38);for(let i=0;i<6300;i++){
      const x=rand()*w,y=rand()*h,r=randRange(.35,2.6);c.fillStyle=one(['#958d7d','#706b62','#aba18d','#847c6f','#a49881']);c.beginPath();c.moveTo(x-r,y);c.lineTo(x+r*.36,y-r*.9);c.lineTo(x+r,y+r*.49);c.lineTo(x-.3*r,y+.78*r);c.fill();
    }});
    const pegTex=makeTex(160,160,(c,w,h)=>{noise(c,w,h,[142,112,81],9);for(let z=0;z<4;z++)for(let x=0;x<4;x++){let a=20+x*40,b=20+z*40;c.fillStyle='#b19068';c.beginPath();c.arc(a,b+1.6,4.2,0,7);c.fill();c.fillStyle='#554638';c.beginPath();c.arc(a,b,3.75,0,7);c.fill();}});pegTex.repeat.set(10,4);
    const basic=(color,props={})=>new T.MeshStandardMaterial({color,roughness:.83,metalness:0,...props});
    const matte=basic(0xffffff), metal=basic(0xffffff,{roughness:.48,metalness:.48}), rubber=basic(0xffffff,{roughness:.98});
    const plywood=basic(0xffffff,{map:wood}), steel=basic(0xffffff,{roughness:.33,metalness:.71});
    const floorMat=basic(0xd4d8d6,{map:concrete,roughness:.88,envMapIntensity:.46}), pebbleMat=basic(0xffffff,{roughness:1});
    const pegMat=basic(0xffffff,{map:pegTex});
    // The local fallback remains fully textured on file: URLs, where WebGL may not
    // upload image elements. On HTTP blend the photograph into our clean tile.
    function blendPhotograph(tex,path,strength){
      const embedded=world.GARAGE_EMBEDDED_TEXTURES?.[path.split('/').pop()];
      if(typeof Image==='undefined'||(!embedded&&(typeof location==='undefined'||!/^https?:$/.test(location.protocol))))return;
      const image=new Image();image.onload=()=>{
        const c=tex.image.getContext('2d'),w=tex.image.width,h=tex.image.height;
        c.save();c.globalAlpha=strength;c.globalCompositeOperation='luminosity';c.drawImage(image,0,0,w,h);
        c.globalAlpha=.46;c.globalCompositeOperation='soft-light';c.drawImage(image,0,0,w,h);c.restore();tex.needsUpdate=true;
      };image.src=embedded||new URL(path,document.baseURI).href;
    }
    const plaster=makeTex(768,512,(c,w,h)=>{
      noise(c,w,h,[168,169,160],32);
      for(let i=0;i<2300;i++){const x=rand()*w,y=rand()*h;
        c.fillStyle=i%3?'rgba(75,73,65,.14)':'rgba(238,233,208,.42)';c.fillRect(x,y,randRange(.5,3.8),randRange(.4,2.7));}
      for(let i=0;i<9;i++){let x=rand()*w,y=rand()*h;c.strokeStyle='rgba(68,67,61,.19)';c.lineWidth=.85;c.beginPath();c.moveTo(x,y);
        for(let l=0;l<8;l++){x+=randRange(-8,8);y+=randRange(-1,15);c.lineTo(x,y);}c.stroke();}
    });plaster.repeat.set(5.5,2.15);
    const plasterMat=basic(0xffffff,{map:plaster,envMapIntensity:.32,roughness:.96});
    blendPhotograph(concrete,'assets/floor.jpg',.48);
    blendPhotograph(plaster,'assets/wall.jpg',.55);
    const glow=new T.MeshBasicMaterial({color:0xffffff});
    const boxG=new T.BoxGeometry(1,1,1),cylG=new T.CylinderGeometry(.5,.5,1,28),tubeG=new T.CylinderGeometry(.5,.5,1,8);
    const bikeTyre=new T.TorusGeometry(1,.081,8,56);
    const tyreG=new T.TorusGeometry(1,.27,9,38),thinRing=new T.TorusGeometry(1,.035,6,64);
    const rockG=new T.DodecahedronGeometry(1,0),screwG=new T.CylinderGeometry(.5,.5,1,6);
    const matrix=new T.Matrix4(),vPos=new T.Vector3(),vSize=new T.Vector3(),q=new T.Quaternion(),eu=new T.Euler(),tint=new T.Color();
    const batches=new Map();
    // Background modules can slide as units while the real RC-sized vehicles,
    // ramps and furniture keep their own scale. Long architectural spans stretch.
    const moduleXform=new T.Matrix4(),piece=new T.Matrix4();
    function placeModule(dx=0,dz=0,sx=1,sz=1){moduleXform.makeScale(sx,1,sz);moduleXform.setPosition(dx,0,dz);}

    function add(geo,mat,col,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){
      const id=geo.uuid+mat.uuid;let arr=batches.get(id);
      if(!arr){arr={geo,mat,items:[]};batches.set(id,arr);}
      q.setFromEuler(eu.set(rx,ry,rz,'YXZ'));matrix.compose(vPos.set(x,y,z),q,vSize.set(sx,sy,sz));
      arr.items.push([piece.multiplyMatrices(moduleXform,matrix).clone(),col]);}
    const box=(x,y,z,sx,sy,sz,col,mat=matte,rx=0,ry=0,rz=0)=>add(boxG,mat,col,x,y,z,sx,sy,sz,rx,ry,rz);
    const cyl=(x,y,z,r,h,col,mat=matte,rx=0,ry=0,rz=0)=>add(cylG,mat,col,x,y,z,r*2,h,r*2,rx,ry,rz);
    function stick(x,y,z,xx,yy,zz,r,col,mat=metal,round=true){
      const dx=xx-x,dy=yy-y,dz=zz-z,len=Math.hypot(dx,dy,dz);if(len<.0001)return;
      const rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx,dy,dz).normalize());
      const a=new T.Euler().setFromQuaternion(rot,'YXZ');
      add(round?tubeG:boxG,mat,col,(x+xx)/2,(y+yy)/2,(z+zz)/2,r*2,len,r*2,a.x,a.y,a.z);
    }
    const plane=(w,h,mat,x,y,z,rx=0,ry=0)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),mat);m.position.set(x,y,z);m.rotation.set(rx,ry,0,'YXZ');m.updateMatrix();m.applyMatrix4(moduleXform);m.receiveShadow=true;root.add(m);return m;};
    function flatTexture(c,w,h,draw,x,y,z,rot=0,opacity=1){
      const t=makeTex(c,c,(ctx,a,b)=>draw(ctx,a,b),false),m=new T.MeshBasicMaterial({map:t,color:0xffffff,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
      const p=plane(w,h,m,x,y,z,-Math.PI/2,rot);p.renderOrder=2;return p;}
    function label(str,small,w,h,x,y,z,ry=0,colors=['#2d3636','#ebdfb9']){
      const tex=makeTex(768,256,(c)=>{c.fillStyle=colors[0];c.fillRect(0,0,768,256);
        c.strokeStyle=colors[1];c.lineWidth=4;c.strokeRect(12,12,744,232);
        c.fillStyle=colors[1];c.textAlign='center';c.textBaseline='middle';c.font='900 107px Arial,sans-serif';c.fillText(str,384,100,693);
        c.font='bold 32px monospace';c.fillText(small,384,190,688);
        for(let i=0;i<1700;i++){c.fillStyle='rgba(70,62,54,.24)';c.fillRect(rand()*768,rand()*256,rand()*5+.5,1);}
      },false);
      return plane(w,h,basic(0xffffff,{map:tex}),x,y,z,0,ry);
    }
    plane(108,96,floorMat,0,-.015,0,-Math.PI/2);
    // Hairline expansion joints and faint twin tire scuffs belong to the floor, not the HUD.
    for(const x of [-36.3,-21.2,-4.1,13.3,30.8])box(x,-.002,0,.024,.006,74,0x958f83);
    for(const z of [-29.8,-18.3,-1.7,15.2,29.3])box(0,-.002,z,86,.006,.024,0x918c81);
    flatTexture(768,72,60,(c,w,h)=>{
      for(let i=0;i<34;i++){
        const x=randRange(-90,w+90),z=randRange(-80,h+80),r=randRange(55,330),start=rand()*Math.PI*2,len=randRange(.3,1.5);
        for(let s=0;s<2;s++) {c.strokeStyle='rgba(45,46,44,'+randRange(.08,.18)+')';c.lineWidth=randRange(1.7,3.7);c.beginPath();c.arc(x,z,r+s*18,start,start+len);c.stroke();}
      }
      // A small number of old amber oil seeps, plus scrapes around the main line.
      for(let i=0;i<12;i++){
        const x=randRange(30,w-30),y=randRange(30,h-30),sz=randRange(3,14);
        const g=c.createRadialGradient(x,y,1,x,y,sz);g.addColorStop(0,'rgba(49,43,32,.25)');g.addColorStop(.6,'rgba(79,66,45,.13)');g.addColorStop(1,'rgba(84,75,60,0)');
        c.fillStyle=g;c.fillRect(x-sz,y-sz,sz*2,sz*2);
        for(let n=0;n<6;n++){c.fillStyle='rgba(77,68,55,.14)';c.beginPath();c.arc(x+randRange(-sz,sz),y+randRange(-sz,sz),randRange(.5,2.5),0,7);c.fill();}
      }
    },0,.009,0);
    flatTexture(512,7.1,7.1,(c,w,h)=>{
      const r=w*.442;c.translate(w/2,h/2);c.strokeStyle='rgba(53,59,55,.65)';c.lineWidth=20;c.beginPath();c.arc(0,0,r,0,7);c.stroke();
      for(let i=0;i<16;i++){c.beginPath();c.arc(0,0,r,i*Math.PI/8+.018,i*Math.PI/8+.225);c.strokeStyle=i%2?'#e1ba54':'#f3cf66';c.lineWidth=17;c.stroke();}
      c.strokeStyle='rgba(245,231,184,.68)';c.lineWidth=3;c.beginPath();c.arc(0,0,r-17,0,7);c.stroke();
      for(let i=0;i<4;i++){c.rotate(Math.PI/2);c.fillStyle='rgba(250,237,196,.75)';c.beginPath();c.moveTo(-10,-r+29);c.lineTo(0,-r+39);c.lineTo(10,-r+29);c.closePath();c.fill();}
      c.globalCompositeOperation='destination-out';for(let i=0;i<5000;i++)c.fillRect(rand()*w-w/2,rand()*h-h/2,rand()*4+1,rand()*1.5+1);
    },0,.014,0);
    // Low perimeter is a narrow hardware-store plank, leaving the full-size garage visible.
    for(const s of [-1,1]){
      box(s*(bounds.x+.46),.29,0,.38,.59,(bounds.z*2+.92),0xc0a780,plywood);box(s*(bounds.x+.45),.61,0,.41,.075,(bounds.z*2+.92),0x6a716c);
      box(0,.29,s*(bounds.z+.46),(bounds.x*2+1.23),.59,.38,0xc0a780,plywood);box(0,.61,s*(bounds.z+.45),(bounds.x*2+1.23),.075,.4,0x6e756e);
      for(let i=-30;i<=30;i+=6)box(s*(bounds.x+.24),.37,i,.12,.43,.19,0x787874,metal);
      for(let i=-36;i<=36;i+=6)box(i,.37,s*(bounds.z+.24),.18,.43,.12,0x737973,metal);
    }
    // A real carpenter's ruler is used along the front track edge.
    const rule=makeTex(2048,128,c=>{
      c.fillStyle='#d3b27a';c.fillRect(0,0,2048,128);c.fillStyle='#423b30';c.font='bold 45px monospace';c.textAlign='left';
      for(let i=0;i<=200;i++){const x=i*10.24,h=i%10===0?52:i%5===0?35:20;c.fillRect(x,0,i%5?2:3,h);if(i%10===0)c.fillText(String(i),x+4,101);}
    },false);
    plane(23.4,.74,basic(0xffffff,{map:rule}),-4,.019,-30.7,-Math.PI/2);
    // Contact shadows under props, pooled rather than one draw call per shadow.
    const aoTex=makeTex(96,96,(c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,3,w/2,h/2,w/2);g.addColorStop(0,'rgba(20,21,20,.78)');g.addColorStop(.52,'rgba(32,32,28,.43)');g.addColorStop(1,'rgba(45,40,30,0)');c.fillStyle=g;c.fillRect(0,0,w,h);},false);
    const aoMat=new T.MeshBasicMaterial({map:aoTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),quad=new T.PlaneGeometry(1,1);
    function ao(x,z,rx,rz,a=0){add(quad,aoMat,0xffffff,x,.023,z,rx,rz,1,-Math.PI/2,a);}
    // Illuminated workshop test strips. The metal frame and corner fasteners are
    // real geometry; all six running-chevron panels share one texture transform.
    padArrows=makeTex(256,256,(c,w,h)=>{
      c.fillStyle='#153433';c.fillRect(0,0,w,h);
      for(let y=0;y<h;y+=8){c.fillStyle=y%16?'#1f3938':'#284440';c.fillRect(0,y,w,1);}
      for(const y of [-128,0,128,256]){
        c.shadowBlur=10;c.shadowColor='#12d9b3';c.beginPath();c.moveTo(20,y+18);c.lineTo(w/2,y+65);c.lineTo(w-20,y+18);
        c.strokeStyle='#15bfa6';c.lineWidth=17;c.lineJoin='round';c.stroke();c.shadowBlur=0;
        c.strokeStyle='#b9ffcf';c.lineWidth=7;c.stroke();
      }
    });
    padArrows.repeat.set(1,1.45);
    const boostLight=new T.MeshBasicMaterial({map:padArrows,color:0xffffff,toneMapped:false});
    for(const p of pads){
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
      box(p.x,.032,p.z,p.w,.064,p.l,0x353d3c,metal,0,p.yaw);
      for(const sig of [-1,1]){
        const u=(p.w*.5-.105)*sig;
        box(p.x+u*c,.076,p.z-u*s,.13,.073,p.l-.17,0x96a49b,metal,0,p.yaw);
        for(const t of [-1,1]){
          const v=t*(p.l*.5-.19),x=p.x+c*u+s*v,z=p.z-s*u+c*v;
          add(screwG,metal,0x485450,x,.123,z,.13,.025,.13);
        }
      }
      plane(p.w-.5,p.l-.25,boostLight,p.x,.075,p.z,-Math.PI/2,p.yaw);
    }
    // Uneven islands use a polar mesh: no rectangular transition and a zero-height rim.
    for(const b of banks){
      const vs=[],uv=[],ix=[],N=56,R=9;
      for(let r=0;r<=R;r++)for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,q=r/R,f=q*(1+q*q*q*(.049*Math.sin(7*a+.5)+.028*Math.cos(11*a-1.6)+.016*Math.sin(19*a+.4))),x=b.x+Math.cos(a)*b.rx*f,z=b.z+Math.sin(a)*b.rz*f;
        vs.push(x,bankHeight(b,x,z)+.01,z);uv.push(x*.56,z*.56);}
      for(let r=0;r<R;r++)for(let i=0;i<N;i++){const a=r*(N+1)+i,k=a+N+1;ix.push(a,k+1,k,a,a+1,k+1);}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
      const mesh=new T.Mesh(g,basic(0xffffff,{map:gravel}));mesh.receiveShadow=true;root.add(mesh);
      for(let i=0;i<155;i++){const a=rand()*6.283,f=Math.sqrt(rand())*1.07,x=b.x+Math.cos(a)*b.rx*f,z=b.z+Math.sin(a)*b.rz*f,r=randRange(.028,.115)*(1.12-.45*f);
        add(rockG,pebbleMat,one([0x71685b,0x928977,0xa69b8a,0x89857a,0x7d7b71]),x,bankHeight(b,x,z)+.009,z,r*randRange(1,1.5),r*.59,r,rand(),rand()*4,rand());}
    }
    // Each small physical plywood kicker has a deck, exposed laminated edges, joists,
    // support braces and a few flush metal fasteners. Deck vertices share the physics curve.
    function at(j,u,t){let v=(t-.5)*j.l;return [j.x+j.c*u+j.s*v,j.z-j.s*u+j.c*v];}
    for(let n=0;n<jumps.length;n++){
      const j=jumps[n],steps=j.type==='bridge'?[0,.31,.69,1]:[0,.12,.25,.38,.51,.64,.77,.89,1],w=j.w/2;
      ao(j.x,j.z,j.w+1.2,j.l+1.8,j.a);
      const vs=[],uv=[],ind=[];
      for(let i=0;i<steps.length;i++){const t=steps[i];for(let side=0;side<2;side++){const [x,z]=at(j,side?w:-w,t);vs.push(x,rise(j,t)+.024,z);uv.push(side*1.75,t*1.65);}}
      for(let i=0;i<steps.length-1;i++){let k=i*2;ind.push(k,k+2,k+1,k+2,k+3,k+1);}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ind);g.computeVertexNormals();
      const deck=new T.Mesh(g,plywood);deck.castShadow=deck.receiveShadow=true;root.add(deck);
      for(let k=0;k<steps.length-1;k++){const a=steps[k],b=steps[k+1],ha=rise(j,a),hb=rise(j,b);
        for(const s of [-1,1]){const p=at(j,s*w,a),q=at(j,s*w,b);stick(p[0],Math.max(.035,ha-.045),p[1],q[0],Math.max(.035,hb-.045),q[1],.053,0xd3ab72,plywood,false);}}
      for(const s of [-1,1]){
        const ds=[.11,.36,.63,.89,.985];
        for(let i=0;i<ds.length;i++){const t=ds[i],h=rise(j,t),[x,z]=at(j,s*(w-.2),t);
          if(h>.2){box(x,h*.48,z,.16,h*.96,.17,0xc29d69,plywood,0,j.a);
            if(i+1<ds.length){let [xx,zz]=at(j,s*(w-.2),ds[i+1]);stick(x,.045,z,xx,Math.max(.065,rise(j,ds[i+1])-.12),zz,.06,0xa47c51,plywood,false);}}
          add(screwG,metal,0x77756b,x,h+.035,z,.063,.015,.063);}
      }
      for(const t of j.type==='bridge'?[.31,.69]:[.5,.992]){
        const p=at(j,0,t),h=rise(j,t);box(p[0],Math.max(.085,h-.125),p[1],j.w-.13,.18,.14,0xbf9662,plywood,0,j.a);
      }
      // Alternating hazard tape along the lip is visible from both chase directions.
      if(j.type!=='bridge')for(let k=0;k<12;k++){const p=at(j,(k+.5)*j.w/12-w,.986);
        box(p[0],rise(j,.986)+.039,p[1],j.w/12*.994,.014,.16,k%2?0x473f32:0xe9b247,matte,-Math.atan(j.h*1.5/j.l),j.a);}
      for(const k of [.24,.49,.73]){const p=at(j,0,k);box(p[0],rise(j,k)+.03,p[1],j.w*.97,.013,.012,0x9d7a52,matte,0,j.a);}
    }
    box(matZone.x,.022,matZone.z,matZone.w,.044,matZone.l,0x474a44,rubber);
    for(let n=-10;n<=10;n++)box(matZone.x,.047,matZone.z+n*.131,matZone.w-.09,.02,.062,0x52534c,rubber);
    for(const o of obstacles){
      ao(o.x,o.z,o.r*3,o.r*3);let num=o.r>.9?3:2;
      for(let i=0;i<num;i++){const y=.19+i*.34;add(tyreG,rubber,i%2?0x474742:0x363936,o.x,y,o.z,o.r/1.26,o.r/1.26,.66,-Math.PI/2);
        add(thinRing,rubber,0x585852,o.x,y+.133,o.z,o.r*.87,o.r*.87,.53,-Math.PI/2);}
      cyl(o.x,.019,o.z,o.r*.72,.024,0x494941,rubber);
    }
    // Full-sized room: these props remain outside the perimeter. Their scale is the joke.
    placeModule(0,0,47/33,41/31);
    const wall=0xd4d2c8,trim=0x59645f,frame=0x6a796f;
    box(0,11.8,31,67,23.7,.6,wall,plasterMat);box(0,11.8,-31,67,23.7,.6,0xd3cfc6,plasterMat);
    box(33,11.8,0,.7,23.7,62,0xcbd1c7,plasterMat);box(-33,4.2,0,.65,8.4,62,0xd1d2c9,plasterMat);
    box(-33,21.6,0,.65,4.3,62,wall,plasterMat);
    for(const s of [-1,1]){
      box(0,2.68,s*30.645,66.1,5.35,.17,0x788780,plasterMat);
      box(0,5.38,s*30.62,66.1,.12,.19,0x8e825e);
      box(s*32.62,2.68,0,.16,5.35,61,0x788780,plasterMat);
      box(s*32.6,5.38,0,.19,.12,61,0x8e825e);
    }
    for(const z of [-29.1,-13.8,1.5,16.8,29.3])box(-33,13.8,z,.8,11.7,1.1,0x939b8c);
    for(const s of [-1,1]){box(0,.68,s*30.6,66,1.36,.28,trim);box(s*32.55,.65,0,.26,1.3,60,trim);}
    // Architectural lines, pipes, clips, and weathered wall seams establish distance.
    for(let i=-25;i<=26;i+=8.7){box(i,12.4,30.655,.061,21,.037,0xaaa794);box(i,12.4,-30.657,.055,21,.031,0x9d9f92);}
    for(const z of [-30.40,30.40]){stick(-31,18,z,31,18,z,.12,0x737b70);stick(-30,18.43,z,30,18.43,z,.065,0x9ba193);
      for(let x=-28;x<30;x+=8)box(x,18.18,z,.24,.8,.32,0x7c8377,metal);}
    // A view through real divided industrial windows on the sun side.
    const sky=makeTex(768,256,(c,w,h)=>{
      let g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#a6c4cf');g.addColorStop(.63,'#e1e2c6');g.addColorStop(1,'#889775');c.fillStyle=g;c.fillRect(0,0,w,h);
      for(let n=0;n<170;n++){let x=rand()*w,y=randRange(170,300),r=randRange(15,86);
        let gr=c.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,one(['rgba(120,139,92,.68)','rgba(80,113,88,.43)','rgba(186,180,118,.72)']));gr.addColorStop(1,'rgba(120,140,105,0)');
        c.fillStyle=gr;c.fillRect(x-r,y-r,2*r,2*r);}
      // Softly defocused trees, branches and a distant fence behind dusty glazing.
      c.save();c.filter='blur(3px)';
      for(let i=0;i<26;i++){let x=randRange(-15,w+15);let y=randRange(40,190);
        c.strokeStyle='rgba(74,83,60,.62)';c.lineWidth=randRange(3,9);c.beginPath();c.moveTo(x,h+12);c.lineTo(x+6,y);c.stroke();
        c.lineWidth=2;c.beginPath();c.moveTo(x+4,y+22);c.lineTo(x-25,y-6);c.stroke();
        for(let j=0;j<20;j++){c.fillStyle=one(['rgba(128,142,88,.42)','rgba(102,124,80,.51)','rgba(172,170,104,.54)']);c.beginPath();c.arc(x+randRange(-55,55),y+randRange(-35,25),randRange(8,29),0,7);c.fill();}
      }
      c.fillStyle='rgba(141,127,99,.48)';for(let i=0;i<23;i++)c.fillRect(i*36,220+rand()*8,32,48);c.restore();
    },false);
    const skyMat=new T.MeshBasicMaterial({map:sky,color:0xfff6d8});
    for(const zmid of [-21.5,-6.2,9.1,23]){
      const ww=zmid===23?11.2:14.5;
      plane(ww,10.5,skyMat,-33.5,13.9,zmid,0,Math.PI/2);
      for(const y of [8.6,13.7,19.1])box(-32.8,y,zmid,.35,.22,ww,frame,metal);
      for(const u of [-.5,-.25,0,.25,.5])box(-32.76,13.85,zmid+u*ww,.35,10.72,u===0?.28:.15,frame,metal);
      box(-32.36,8.48,zmid,1.22,.19,ww+.05,0xb1b1a0);
    }
    // A lower rear window is visible behind the bicycle from the starting lane.
    for(const [xmid,len] of [[-21.2,13.4],[25.3,9.3]]){
      const zz=30.15,y0=7.75,rh=6.9;
      box(xmid,y0+.38,zz+.04,len+.54,rh+.66,.28,0x59665e);
      plane(len,rh,skyMat,xmid,y0+.38,zz-.14,0,Math.PI);
      for(const s of [-.5,0,.5])box(xmid,y0+.38+rh*s,zz-.23,len+.07,s===0?.14:.24,.23,0x747c6d,metal);
      for(const s of [-.5,-.25,0,.25,.5])box(xmid+len*s,y0+.38,zz-.24,.16,rh,.25,0x777e70,metal);
      box(xmid,y0-rh/2+.24,zz-.33,len+.7,.24,.79,0x9c9b8d,plasterMat);
    }
    for(const x of [-25,-9,7,23]){box(x,23.35,0,.65,.95,62,0x68766d,metal);
      for(const z of [-12,13]){stick(x-.2,23,z,x-.2,21.7,z,.033,0x504f49);stick(x+.2,23,z,x+.2,21.7,z,.033,0x504f49);
        box(x,21.6,z,.82,.22,4.2,0x878d82,metal);box(x,21.45,z,.56,.05,3.8,0xffedc7,glow);}}
    // Subtle warm window rectangles across the track connect the room and tiny vehicles.
    const lightPattern=makeTex(384,384,(c,w,h)=>{
      for(let r=0;r<3;r++)for(let k=0;k<4;k++){
        c.fillStyle='rgba(255,231,173,.34)';c.shadowColor='rgba(255,230,174,.22)';c.shadowBlur=9;
        c.fillRect(k*97+4,r*120+5,84,101);}
    },false);
    const lightMat=new T.MeshBasicMaterial({map:lightPattern,transparent:true,opacity:.73,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    for(const z of [-14.3,4.5,19]){let m=plane(25,12.6,lightMat,-12.1,.018,z,-Math.PI/2,-.43);m.renderOrder=1;}
    // Workbench: honey-coloured butcher block, stout legs, aprons, tools and tiny hardware.
    placeModule(0,10);
    const benchX=5.2,benchZ=27.55;
    ao(benchX,27.7,35,10);ao(-21,26.95,15,5.2);ao(27.4,13.8,9,10);
    for(const xx of [-8.7,4.8,18.9])ao(xx,25.9,4.1,4.6);
    // Occluded light behind a deep bench: its underside actually reads as a cavity.
    const caveTex=makeTex(512,256,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(20,26,22,.80)');g.addColorStop(.30,'rgba(26,31,27,.57)');g.addColorStop(.83,'rgba(27,30,27,.40)');g.addColorStop(1,'rgba(25,29,25,.59)');
      c.fillStyle=g;c.fillRect(0,0,w,h);
      c.globalCompositeOperation='destination-in';const b=c.createLinearGradient(0,0,w,0);b.addColorStop(0,'transparent');b.addColorStop(.07,'#fff');b.addColorStop(.93,'#fff');b.addColorStop(1,'transparent');c.fillStyle=b;c.fillRect(0,0,w,h);
    },false);
    plane(32.4,9.85,new T.MeshBasicMaterial({map:caveTex,transparent:true,depthWrite:false}),benchX,4.94,30.42,0,Math.PI);
    for(const px of [-8.7,4.8,18.9])for(const pz of [25.45,29.45]){
      box(px,4.93,pz,.9,9.86,.94,0xcca778,plywood);box(px,.29,pz,1.0,.57,1.03,0x575955,rubber);
    }
    box(benchX,10.37,benchZ,30.2,.89,5.25,0xe2be89,plywood);
    box(benchX,9.56,25.39,29.6,1.0,.36,0xbb9667,plywood);
    box(benchX,2.4,benchZ,28.5,.4,4.05,0xc7a071,plywood);
    box(benchX,2.08,25.65,28.55,.46,.24,0xb68b5b,plywood);
    for(const x of [-8.7,4.8,18.9])for(const dx of [-.21,.21])add(screwG,metal,0x5f615a,x+dx,9.6,25.18,.115,.06,.115,Math.PI/2);
    // Faded pegboard and tools have clear silhouettes from the track without cluttering it.
    box(benchX,14.61,30.26,27,.24,9.0,0x785f43,plywood,Math.PI/2);
    plane(26.6,8.55,pegMat,benchX,14.61,30.09,0,Math.PI);
    for(let i=0;i<8;i++){
      const x=-5.4+i*.99,y=16.09-Math.abs(i-4)*.11,l=1.5+i*.105;
      stick(x,y,29.89,x-.12,y-l,29.89,.1,0x969b91,steel);
      add(thinRing,steel,0xb8bdaf,x,y,29.86,.28,.28,.9);
      box(x-.12,y-l,29.89,.46,.32,.16,0xa0a699,metal);
      box(x,y+.39,29.98,.09,.16,.29,0x41483f,metal);
    }
    for(let i=0;i<6;i++){
      const x=3.1+i*.7,yt=16.8-(i%2)*.3;
      stick(x,yt,29.91,x,yt-1.42,29.91,.068,0xb5b7aa,steel);
      cyl(x,yt-1.8,29.86,.171,.78,i%2?0x9d5436:0x566d65,rubber);
    }
    for(const x of [9.4,11.4,13.6]){
      stick(x,15.4,29.78,x+.08,13.1,29.78,.145,0xd4a26c,plywood);
      box(x,15.68,29.78,1.36,.49,.48,0x69716a,metal,0,-.08);
    }
    // A cut-steel square and an old saw, not a featureless wall.
    box(15.6,14.7,29.79,.23,3.8,.13,0xa2a595,metal);box(16.6,12.89,29.79,2.23,.23,.13,0xa2a595,metal);
    label('ГАРАЖ','МАСТЕРСКАЯ  /  1 : 10',9.9,3.3,-21.0,15.9,30.57,Math.PI);
    label('RC  •  010','СЕКТОР ИСПЫТАНИЙ',6.9,2.3,24.5,13.1,30.56,Math.PI,['#c0a35f','#333e3a']);
    // Paint tins and a workbench vise reinforce model scale.
    const paperCache=new Map();
    function paper(name,sub,ink='#495b55',wrap=false){
      const id=name+ink+wrap;if(paperCache.has(id))return paperCache.get(id);
      const tex=makeTex(512,192,(c,w,h)=>{
        noise(c,w,h,[215,209,181],10);
        const reps=wrap?2:1,sw=w/reps;
        for(let i=0;i<reps;i++){let x=i*sw;c.fillStyle=ink;c.fillRect(x,0,sw,30);c.fillRect(x,h-12,sw,12);
          c.textAlign='left';c.fillStyle='#efe4be';c.font='bold 16px monospace';c.fillText('RC  /  WORKSHOP',x+13,21,sw-25);
          c.fillStyle=ink;c.font='bold 47px sans-serif';c.fillText(name,x+13,88,sw-25);c.font='bold 18px monospace';c.fillText(sub,x+14,119,sw-25);
          c.fillStyle='#58584b';for(let j=0;j<37;j++)c.fillRect(x+14+j*(sw-35)/38,139,(j%4===0?2.3:1.2),22);
        }
        for(let i=0;i<900;i++){c.fillStyle='rgba(113,100,77,.18)';c.fillRect(rand()*w,rand()*h,rand()*3,rand()*1.8);}
      },false);
      const m=basic(0xffffff,{map:tex,roughness:.96,envMapIntensity:.35});paperCache.set(id,m);return m;
    }
    const canGreen=paper('ЭМАЛЬ','ПФ  /  115','#446660',true),canRed=paper('ГРУНТ','ГФ  /  021','#8c503b',true),canYell=paper('ЛАК','ПАРКЕТНЫЙ','#8e6e3a',true);
    const tags=[paper('КРЕПЁЖ','М3 / М4 / М5'),paper('ДЕТАЛИ','RC   1 : 10','#776442'),paper('ПРОВОД','12 V  /  МЕДЬ','#555f65')];
    function sticker(x,y,z,w,h,tag){add(quad,tag,0xffffff,x,y,z,w,h,1,0,Math.PI);}
    function tin(x,y,z,r,h,color,tag=canGreen){
      cyl(x,y+h/2,z,r,h,color,metal);cyl(x,y+h*.51,z,r*1.012,h*.66,0xffffff,tag);
      cyl(x,y+.055,z,r*1.04,.11,0x858d83,metal);cyl(x,y+h-.035,z,r*1.055,.095,0xa4a99b,steel);
      cyl(x,y+h+.025,z,r*.85,.055,0x898c7c,metal);
    }
    tin(13.6,10.82,27.1,.78,1.98,0x788577);tin(15.1,10.82,27.9,.61,1.65,0x9e5849,canRed);tin(17.2,10.82,26.8,.84,2.16,0xa98746,canYell);
    tin(-5.4,2.62,27.4,1.0,2.5,0x6e827b);tin(-2.95,2.62,27.5,.75,2.07,0xa76449,canRed);
    for(let i=0;i<3;i++){box(8.7+i*.06,3.06+i*.9,27.45,4.6-.23*i,.87,2.42,one([0xc3a582,0xbba085]));
      box(8.7+i*.06,3.06+i*.9,26.22,.49,.82,.027,0xc6b88f);sticker(7.7,3.05+i*.9,26.21,1.39,.53,tags[i]);}
    // A metal service case, a canvas roll and open organizers fill the deep shelf.
    function toolbox(x,y,z,w,h,d,col){
      box(x,y+h*.45,z,w,h*.87,d,col,metal);box(x,y+h*.94,z,w+.10,h*.23,d+.11,col,metal);
      box(x,y+h*.81,z-d*.51,w*.99,.078,.073,0x363e3b,rubber);
      for(const f of [-.47,.47]){box(x+w*f,y+h*.45,z-d*.505,.11,h*.82,.067,0x6d7770,metal);
        box(x+w*f,y+.09,z,w*.052,.16,d+.05,0x53605a,metal);}
      for(const f of [-.28,.28]){box(x+w*f,y+h*.77,z-d*.524,.24,.46,.12,0xc3b797,steel);box(x+w*f,y+h*.73,z-d*.541,.12,.25,.06,0x575e55,metal);}
      box(x,y+h*1.10,z,.98,.15,.25,0x3c4741,rubber);for(const dx of [-.42,.42])box(x+dx,y+h*1.055,z,.11,.21,.23,0x525b52,metal);
    }
    toolbox(.94,2.61,27.28,4.33,2.37,2.65,0x566a62);sticker(.95,3.5,25.9,1.18,.5,tags[1]);
    toolbox(.62,5.17,27.5,3.50,1.08,1.95,0xa5764b);
    // Riveted small-parts chest: drawers with distinct wear, pulls and inventory slips.
    box(15.1,4.86,27.37,5.35,4.48,2.94,0x526663,metal);
    for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      const x=13.85+j*2.50,y=3.19+i*1.01;
      box(x,y,25.82,2.36,.91,.16,i===1?0x71817a:0x758680,metal);
      box(x+.49,y+.04,25.70,.52,.11,.22,0x434d47,metal);sticker(x-.47,y+.025,25.715,.87,.42,tags[(i+j)%3]);}
    box(14.98,7.23,27.18,4.7,.28,2.72,0x9e8059,plywood);
    for(let i=0;i<2;i++){cyl(-6.43-i*.61,6.20,27.77,.27,2.64,0x788783,metal,0,0,-.17-i*.16);}
    // Mobile air compressor: worn steel tank, two cast wheels, motor with cooling fins.
    const ax=-11.45,az=24.38;
    ao(ax,az,5.45,3.24);cyl(ax,1.12,az,.78,3.18,0xa57441,metal,0,0,Math.PI/2);
    const capG=new T.SphereGeometry(1,16,10);
    for(const s of [-1,1]){add(capG,metal,0xb17e48,ax+s*1.58,1.12,az,.38,.77,.77);
      cyl(ax+.99,.48,az+s*.72,.45,.22,0x343b37,rubber,Math.PI/2);cyl(ax+.99,.48,az+s*.85,.18,.045,0x99978a,steel,Math.PI/2);}
    box(ax-1.14,.36,az,.37,.38,1.0,0x5b6258,rubber);
    box(ax+.03,2.12,az,.89,.65,.76,0x414f4b,metal);
    for(let i=0;i<5;i++)box(ax-.35+i*.15,2.55,az,.072,.44,.77,0x7d8378,metal);
    stick(ax-1.58,1.53,az+.39,ax-2.1,2.45,az+.39,.085,0x606d62);
    stick(ax-1.58,1.53,az-.39,ax-2.1,2.45,az-.39,.085,0x606d62);
    stick(ax-2.1,2.45,az-.43,ax-2.1,2.45,az+.43,.095,0x35413d,rubber);
    sticker(ax-.15,1.15,az-.785,1.23,.47,tags[2]);
    // Coiled extension lead with an orange winder on the floor, plugs and chunky frame.
    const ex=10.4,ez=24.43;
    for(const s of [-1,1]){
      stick(ex-.79,.08,ez+s*.48,ex,1.35,ez+s*.48,.065,0x525d57);
      stick(ex+.79,.08,ez+s*.48,ex,1.35,ez+s*.48,.065,0x525d57);
      cyl(ex,1.13,ez+s*.37,.9,.09,0xb16e42,metal,Math.PI/2);
    }
    for(let i=0;i<8;i++)add(thinRing,rubber,0x3c4743,ex,1.12,ez-.32+i*.086,.78,.78,1.9);
    cyl(ex,1.13,ez-.45,.47,.12,0x6c7369,metal,Math.PI/2);
    for(const dx of [-.18,.18])cyl(ex+dx,1.14,ez-.525,.11,.06,0x36413d,rubber,Math.PI/2);
    // A labelled box stacked across from the compressor and taped up with brown kraft.
    for(let i=0;i<2;i++){const x=20.62+i*.21,h=2.1-i*.17,w=3.78-i*.54,y=i?2.11:0;
      box(x,y+h/2,27.36,w,h,3.36,0xae997a);
      box(x+.22,y+h/2,25.66,.47,h,.04,0xc4ad85);box(x+.22,y+h+.018,27.36,.47,.035,3.38,0xc4ad85);
      sticker(x-.69,y+h*.5,25.656,1.13,.53,tags[1]);}
    // The outlet, conduit and hanging cable trace a life-size human workspace.
    stick(3.2,1.34,30.23,3.2,7.15,30.23,.075,0x70796e);box(3.2,7.13,30.18,.88,.71,.24,0xbeb9a3);
    for(let i=0;i<24;i++){let t=i/24,u=(i+1)/24;const cord=q=>[3.2-7.5*q,6.93-2.55*Math.sin(Math.PI*q)+.55*q,29.93-.16*Math.sin(Math.PI*q)];
      const a=cord(t),b=cord(u);stick(...a,...b,.044,0x4c554d,rubber);}
    
    cyl(-5.9,11.0,26.18,1.03,.39,0x50696a,metal);
    box(-5.9,11.77,26.22,1.54,1.35,1.6,0x597574,metal);
    for(const x of [-6.65,-5.25]){box(x,12.57,26.21,.42,.71,2.04,0x596f6b,metal);box(x,12.98,26.21,.49,.16,2.0,0xa3a59b,steel);}
    stick(-7.74,11.61,26.1,-5.85,11.61,26.1,.145,0xb0b1a5,steel);stick(-7.61,10.99,26.1,-7.61,12.19,26.1,.08,0xa7a699,steel);
    // Luminous work light, metal shade, clamp, and cable crossing the bench.
    stick(6.7,10.84,28.7,6.5,13.3,28.7,.11,0x58655f);stick(6.5,13.3,28.7,4.5,14.2,27.4,.09,0x58655f);
    cyl(4.5,14.0,27.4,.67,.42,0x69756b,metal);cyl(4.5,13.77,27.4,.58,.055,0xffe6a3,glow);
    // An enormous real bicycle, leaning against the back wall.
    function bicycle(cx,cy,z) {
      const r=3.98,sep=8.75,front=cx+sep;
      for(const xx of [cx,front]){
        add(bikeTyre,rubber,0x303530,xx,cy,z,r,r,3.28);
        add(thinRing,metal,0xb3b4a4,xx,cy,z,r*.944,r*.944,.9);
        cyl(xx,cy,z,.27,.54,0x73796f,steel,Math.PI/2);
        for(let i=0;i<36;i++){const a=i/36*2*Math.PI,b=a+.16;
          stick(xx+Math.cos(b)*.23,cy+Math.sin(b)*.23,z+(i%2?.13:-.13),xx+Math.cos(a)*r*.943,cy+Math.sin(a)*r*.943,z,.027,0x9ca298);}
      }
      const mid=cx+3.75,low=cy-.65,top=cy+3.78,hx=front-1.01,hy=cy+3.77,sx=mid-.86;
      for(const e of [[cx,cy,mid,low],[cx,cy,sx,top],[mid,low,sx,top],[sx,top,hx,hy],[mid,low,hx,hy-.46],[hx,hy,front,cy]]){
        stick(e[0],e[1],z+.06,e[2],e[3],z+.06,.13,0x657d71);}
      stick(sx,top,z,sx-.33,top+1.23,z,.123,0xa4a798,steel);box(sx-.38,top+1.24,z,1.53,.32,.75,0x453e36,rubber,0,0,.08);
      stick(hx,hy,z,hx-.2,hy+1.11,z,.13,0xc4c5b7,steel);stick(hx-.2,hy+1.11,z,hx+1.05,hy+1.38,z,.111,0xa8aba0,steel);
      stick(hx+1.06,hy+1.38,z-.75,hx+1.06,hy+1.38,z+.75,.115,0x4f524b,rubber);
      add(thinRing,metal,0x7c8377,mid,low,z+.28,.62,.62,.8);
      stick(mid,low,z+.38,mid+.53,low-.59,z+.38,.079,0x8e9287);box(mid+.53,low-.59,z+.6,.53,.15,.64,0x3f4540,rubber);
    }
    placeModule(-5.3,10);bicycle(-25.1,4.31,26.45);
    // Rolling tool chest at the right wall with drawer pulls, casters and tan shop rags.
    placeModule(14.2,0);
    const bx=27.95,bz=13.8;
    box(bx,4.34,bz,5.65,6.82,6.04,0x89553f,metal);
    box(bx,7.89,bz,5.92,.34,6.35,0x5d5a50,rubber);
    for(let i=0;i<6;i++){box(bx-2.852,1.79+i*.96,bz,.14,.8,5.6,0x9a624a,metal);
      box(bx-2.959,2.03+i*.96,bz,.16,.13,4.51,0xa2a397,steel);}
    for(const xx of [bx-1.87,bx+1.87])for(const zz of [bz-2.08,bz+2.08])cyl(xx,.56,zz,.52,.45,0x3a3b36,rubber,0,0,Math.PI/2);
    tin(bx+.5,8.1,bz+.8,.71,1.62,0x9b8e63);
    // Storage shelves with dark blue parts bins at left, folded cardboard/pallets at right.
    placeModule(-14,0);
    for(const x of [-30.9,-27.5])for(const z of [-17.2,-4.5])box(x,5.23,z,.26,10.4,.23,0x6d8078,metal);
    for(const y of [1.01,4.32,7.61,10.23])box(-29.2,y,-10.85,3.83,.24,13.22,0xbb9b71,plywood);
    for(let row=0;row<3;row++)for(let j=0;j<4;j++){
      const z=-15.75+j*3.1,y=1.92+row*3.26;
      box(-29.45,y,z,2.83,1.51,2.63,one([0x526962,0x4d6370,0x7a7970,0x979079]));
      box(-27.97,y+.17,z,.023,.47,.86,0xc4bea4);box(-27.96,y+.65,z,.06,.1,2.7,0x53675f);
    }
    // Broad roll-up door behind the player's start; a full match has no empty direction.
    placeModule(0,-10);
    box(0,6.45,-30.35,29.3,12.9,.43,0x858c80,metal);
    for(let i=0;i<16;i++){const y=.52+i*.78;box(0,y,-30.075,28.74,.65,.18,i%2?0x91998a:0x969c8f,metal);box(0,y-.31,-29.97,28.8,.067,.095,0x727c72,metal);}
    for(const xx of [-14.6,14.6])box(xx,6.54,-30.03,.57,13.1,.78,0x667367,metal);
    for(const xx of [-8.4,-2.8,2.8,8.4]){box(xx,9.96,-29.91,3.77,.91,.16,0x525e58);box(xx,9.96,-29.80,3.46,.63,.1,0xb8c9c1);}
    label('ПОЛИГОН','ЗОНА МОДЕЛЕЙ',7.0,2.34,-21,8.7,-30.59,0,['#d0c29c','#51584d']);
    placeModule(14,0);
    for(let i=0;i<6;i++){const z=-13-i*.53;box(29.35,3.52,z,3.5,7.2,.36,i%2?0xc2a177:0xb69b77,plywood,.12,0,.07);}
    // Batch repeated fasteners, planks, rocks, pipes and wheels by shared geometry+material.
    let drawCalls=0,instances=0;
    for(const {geo,mat,items} of batches.values()){
      const mesh=new T.InstancedMesh(geo,mat,items.length);
      for(let i=0;i<items.length;i++){
        mesh.setMatrixAt(i,items[i][0]);mesh.setColorAt(i,tint.set(items[i][1]));}
      mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      mesh.castShadow=mat!==aoMat&&mat!==glow&&mat!==pebbleMat;mesh.receiveShadow=mat!==aoMat&&mat!==glow;
      if(mat===aoMat)mesh.renderOrder=1;
      if(mesh.computeBoundingSphere)mesh.computeBoundingSphere();mesh.name='workshop instanced props';
      root.add(mesh);drawCalls++;instances+=items.length;
    }
    root.userData.instances=instances;root.userData.batches=drawCalls;
    return root;
  }
  world.GarageArena={build,height,surface,obstacles,bounds,spawn,pads,animate};
})(typeof window!=='undefined'?window:globalThis);
