/* A miniature offroad course on the concrete floor of a full-size workshop.
 * Wheel contact and rendered ramps use the same local coordinates and profile. */
(function (world) {
  'use strict';
  const bounds = { x: 85.5, z: 69 }, spawn = { x: 0, z: 0 };
  // Each crossing has a longitudinal deck and a transverse route underneath.
  const approach=.34, deckTolerance=.8;
  const crossings=[
    {x:30,z:-10.5,a:0,w:7,l:51,h:6.4,type:'viaduct',approach},
    {x:-43.5,z:18,a:0,w:14,l:40,h:4.9,type:'tunnel',approach,halfBore:5.75}
  ];
  const jumps = [
    { x: -8.7, z: -6.2, a: .66, w: 4.65, l: 7.3, h: 2.0, type:'kick' },
    { x: 8.5, z: 22.5, a: -2.37, w: 5.4, l: 8.6, h: 2.7, type:'kick' },
    { x: -54, z: -34.5, a: .54, w: 5.5, l: 17.4, h: 2.55, type:'bridge' },
    { x: -15, z: 48, a: 1.18, w: 5, l: 9.1, h: 2.65, type:'kick' },
    { x: 58.5, z: 33, a: -2.56, w: 6.7, l: 10.3, h: 3.65, type:'kick' },
    { x: 22.2, z: 54.5, a: 1.55, w: 5.8, l: 20.5, h: 2.8, type:'bridge' },
    { x: -11.2, z: -48.4, a: -.82, w: 5.9, l: 9.2, h: 2.75, type:'kick' },
    { x: 60, z: -47, a: -1.03, w: 5.65, l: 8.7, h: 2.45, type:'kick' },
    { x: -72, z: -34, a: -.68, w: 6.8, l: 12.4, h: 2.7, type:'kick' },
    { x: 42, z: 22, a: .98, w: 6.5, l: 19, h: 2.55, type:'bridge' },
    { x: -27, z: 52, a: -1.36, w: 6.1, l: 10.6, h: 2.4, type:'kick' },
    ...crossings
  ];
  const banks = [
    { x: -24, z: 3, rx: 7.7, rz: 9.1, h:1.55 },
    { x: 2.5, z:-27.8, rx: 10.1, rz: 7.35, h:1.6 },
    { x: -6.8, z:34.7, rx: 9.75, rz: 5.85, h:1.2 },
    { x: -70, z: -1.4, rx: 10.2, rz: 13.4, h:3.85 },
    { x: 59.1, z: 54, rx: 12.4, rz: 8, h:2.86 },
    { x: 4.2, z: -57.3, rx: 10.4, rz: 6.5, h:2.05 },
    { x: 64.7, z: -11.3, rx: 10.9, rz: 15.75, h:4.2 },
    { x: -35.6, z: -48.2, rx: 10.25, rz: 8.4, h:2.9 },
    { x: -64.8, z: 46.4, rx: 11.6, rz: 11.75, h:3.25 }
  ];
  const matZone = { x: -15.5, z: -31.2, w:10.4, l:6.4 };
  const obstacles = [
    {x:-26.7,z:-18.8,r:1.04},{x:17.3,z:31.4,r:1.06},{x:53.1,z:-23.4,r:1.04},
    {x:-58.8,z:28.2,r:1.0},{x:-27.9,z:57.3,r:.89},{x:11.6,z:-14.9,r:.85},
    {x:-78,z:-36,r:1.02},{x:46.4,z:11.1,r:.94},{x:-22.2,z:-55.4,r:.89},{x:73.7,z:-49.7,r:1.02}
  ];
  for (const o of obstacles) o.h=o.r>.9 ? 1.02 : .68;
  for (const j of jumps) { j.s=Math.sin(j.a);j.c=Math.cos(j.a); }
  const walls=[];
  const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
  function rampT(j,x,z) { const dx=x-j.x,dz=z-j.z; return Math.abs(dx*j.c-dz*j.s)<=j.w*.5 ? (dx*j.s+dz*j.c)/j.l+.5 : -1; }
  function rise(j,t) {
    if(j.approach || j.type==='bridge'){
      const ramp=j.approach||.31;
      return j.h*clamp(Math.min(t,1-t)/ramp,0,1);
    }
    return j.h*(.50*t+.50*t*t);
  }
  function at(j,u,t){const v=(t-.5)*j.l;return [j.x+j.c*u+j.s*v,j.z-j.s*u+j.c*v];}
  for(const j of crossings){
    const tunnel=j.type==='tunnel';
    const stations=tunnel?[.16,.84]:[.16,approach,1-approach,.84];
    for(const t of stations)for(const side of [-1,1]){
      const [x,z]=at(j,side*(j.w/2-.4),t);
      obstacles.push({x,z,r:tunnel?.32:.38,h:rise(j,t)-.53,kind:'pier'});
    }
    if(tunnel){
      const halfPlateau=(.5-approach)*j.l,thick=halfPlateau-j.halfBore;
      for(const side of [-1,1]){
        walls.push({x:j.x,z:j.z+side*(j.halfBore+thick/2),w:j.w,l:thick,h:j.h-.32});
      }
    }
  }
  function bankRadius(b,x,z){return ((x-b.x)/b.rx)**2+((z-b.z)/b.rz)**2;}
  function bankHeight(b,x,z) {
    const d=bankRadius(b,x,z); if(d>=1)return 0;
    const k=1-d;
    return k*k*(b.h + .15*Math.sin(x*2.7+z*.91)*Math.sin(z*1.52-x*.72)+.05*Math.cos(4.29*x+3*z));
  }
  function onMat(x,z){return Math.abs(x-matZone.x)<matZone.w/2 && Math.abs(z-matZone.z)<matZone.l/2;}
  function height(x,z,referenceY=Infinity) {
    for(const j of jumps){
      const t=rampT(j,x,z);
      if(t<0||t>1)continue;
      const h=rise(j,t);
      if(!j.approach || h<=referenceY+deckTolerance)return h;
    }
    for(const b of banks){const h=bankHeight(b,x,z);if(h>0)return h;}
    return onMat(x,z)? .036+.014*Math.cos((z-matZone.z)*32):0;
  }
  function surface(x,z,referenceY=Infinity) {
    for(const j of jumps){
      const t=rampT(j,x,z);
      if(t>=0&&t<=1&&(!j.approach||rise(j,t)<=referenceY+deckTolerance))return 'wood';
    }
    for(const b of banks){if(bankRadius(b,x,z)<1)return 'gravel';}
    return onMat(x,z)?'rubber':'concrete';
  }
  // Flattened steel vault: straight lower walls leave room for trucks abreast.
  function vault(j,v){
    const u=Math.min(1,Math.abs(v)/j.halfBore);
    return 1.85+2.5*Math.sqrt(1-u*u);
  }
  function ceiling(x,z,referenceY){
    for(const j of crossings){
      const t=rampT(j,x,z);
      if(t<0 || t>1)continue;
      const top=rise(j,t);
      if(top<=referenceY+deckTolerance)continue;
      if(t>=approach && t<=1-approach){
        if(j.type==='tunnel')return vault(j,(t-.5)*j.l);
        const u=(x-j.x)*j.c-(z-j.z)*j.s;
        // The underside of the steel lattice is lower at the two fascias.
        if(Math.abs(u)>j.w/2-.28)return top-1.61;
      }
      return Math.max(0,top-.38);
    }
    return Infinity;
  }
  // The two bridge pickups use separate surfaces at nearly the same map position.
  const viaduct=crossings[0];
  const pickups=[
    ['boost',10,-8],['cannon',-13,5],
    ['boost',33,-56],['cannon',67,-38],
    ['boost',74,14],['cannon',64,48],
    ['boost',5,57],['cannon',-24,47],
    ['boost',-67,43],['cannon',-73,-13],
    ['boost',-43,-43],['cannon',-8,-55],
    ['boost',viaduct.x-1.6,viaduct.z,viaduct.h],
    ['cannon',viaduct.x+1.6,viaduct.z,0]
  ].map(([type,x,z,referenceY],id)=>({id,type,x,y:height(x,z,referenceY),z}));
  function build(T,scene) {
    let seed=6069;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const randRange=(a,b)=>a+(b-a)*rand(), one=a=>a[Math.floor(rand()*a.length)];
    const root=new T.Group();root.name='RC workshop • arena';scene.add(root);
    scene.background=new T.Color(0xafb9bd);scene.fog=new T.FogExp2(0xafb9bd,.0063);
    // Warm window light and cool skylight leave concrete neutral in the shade.
    root.add(new T.HemisphereLight(0xdbeaff,0x82796e,.94));
    const key=new T.DirectionalLight(0xffebce,2.48);
    key.position.set(-135,106.5,-58.5);key.castShadow=true;
    key.shadow.mapSize.set(2048,2048);
    Object.assign(key.shadow.camera,{left:-108,right:108,top:90,bottom:-90,near:1,far:312});
    key.shadow.bias=-.0003;key.shadow.normalBias=.023;key.shadow.radius=2;
    root.add(key);root.add(key.target);
    const fill=new T.DirectionalLight(0xccdef2,.39);fill.position.set(17,11,-22);root.add(fill);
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
    });concrete.repeat.set(19,16);
    const wood=makeTex(768,192,(c,w,h)=>{
      noise(c,w,h,[189,161,123],15);
      for(let i=0;i<300;i++){
        const y=rand()*h,phase=rand()*6.28,amp=randRange(.2,3.8);c.beginPath();
        c.strokeStyle=rand()<.65?'rgba(92,45,17,'+randRange(.06,.18)+')':'rgba(255,230,174,.22)';
        c.lineWidth=randRange(.45,1.65);
        for(let x=0;x<=w;x+=9){const yy=y+Math.sin(x/w*Math.PI*4+phase)*amp+Math.sin(x/w*Math.PI*8+phase)*amp*.3;x===0?c.moveTo(x,yy):c.lineTo(x,yy);}c.stroke();
      }
      // Sweeping veneer grain is large enough to survive mipmapping in the chase view.
      for(let i=0;i<4;i++){
        const x=rand()*w,y=rand()*h;
        for(let band=1;band<=5;band++){
          c.beginPath();
          for(let k=0;k<=48;k++){
            const a=k*Math.PI/24,curve=Math.cos(a);
            const px=x+(11+band*14)*curve;
            const py=y+(1.4+band*1.65)*Math.sin(a)*(1+.40*curve)+.035*(px-x);
            if(k)c.lineTo(px,py);else c.moveTo(px,py);
          }
          c.strokeStyle='rgba(96,65,41,.19)';c.lineWidth=1.25;c.stroke();
        }
      }
    });
    const gravel=makeTex(256,256,(c,w,h)=>{noise(c,w,h,[114,111,105],38);for(let i=0;i<6300;i++){
      const x=rand()*w,y=rand()*h,r=randRange(.35,2.6);c.fillStyle=one(['#878680','#5f6161','#a19b90','#77766f','#96938a']);c.beginPath();c.moveTo(x-r,y);c.lineTo(x+r*.36,y-r*.9);c.lineTo(x+r,y+r*.49);c.lineTo(x-.3*r,y+.78*r);c.fill();
    }});
    const pegTex=makeTex(160,160,(c,w,h)=>{noise(c,w,h,[142,112,81],9);for(let z=0;z<4;z++)for(let x=0;x<4;x++){let a=20+x*40,b=20+z*40;c.fillStyle='#b19068';c.beginPath();c.arc(a,b+1.6,4.2,0,7);c.fill();c.fillStyle='#554638';c.beginPath();c.arc(a,b,3.75,0,7);c.fill();}});pegTex.repeat.set(10,4);
    const basic=(color,props={})=>new T.MeshStandardMaterial({color,roughness:.83,metalness:0,...props});
    const matte=basic(0xffffff), metal=basic(0xffffff,{roughness:.48,metalness:.48}), rubber=basic(0xffffff,{roughness:.98});
    const plywood=basic(0xffffff,{map:wood}), steel=basic(0xffffff,{roughness:.33,metalness:.71});
    const floorMat=basic(0xc7d1d6,{map:concrete,roughness:.91,envMapIntensity:.39}), pebbleMat=basic(0xffffff,{roughness:1});
    const pegMat=basic(0xffffff,{map:pegTex});
    // The local fallback remains fully textured on file: URLs, where WebGL may not
    // upload image elements. On HTTP blend the photograph into our clean tile.
    function blendPhotograph(tex,path,strength){
      const embedded=world.GARAGE_EMBEDDED_TEXTURES?.[path.split('/').pop()];
      if(typeof Image==='undefined'||(!embedded&&(typeof location==='undefined'||!/^https?:$/.test(location.protocol))))return;
      const image=new Image();image.onload=()=>{
        const c=tex.image.getContext('2d'),w=tex.image.width,h=tex.image.height;
        c.save();c.globalAlpha=strength;c.globalCompositeOperation='luminosity';c.drawImage(image,0,0,w,h);
        c.globalAlpha=strength*.38;c.globalCompositeOperation='soft-light';c.drawImage(image,0,0,w,h);c.restore();tex.needsUpdate=true;
      };image.src=embedded||new URL(path,document.baseURI).href;
    }
    const plaster=makeTex(768,512,(c,w,h)=>{
      noise(c,w,h,[168,169,160],32);
      for(let i=0;i<2300;i++){const x=rand()*w,y=rand()*h;
        c.fillStyle=i%3?'rgba(75,73,65,.14)':'rgba(238,233,208,.42)';c.fillRect(x,y,randRange(.5,3.8),randRange(.4,2.7));}
      for(let i=0;i<9;i++){let x=rand()*w,y=rand()*h;c.strokeStyle='rgba(68,67,61,.19)';c.lineWidth=.85;c.beginPath();c.moveTo(x,y);
        for(let l=0;l<8;l++){x+=randRange(-8,8);y+=randRange(-1,15);c.lineTo(x,y);}c.stroke();}
    });plaster.repeat.set(7.5,2.15);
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
        c.fillStyle=colors[1];c.textAlign='center';c.textBaseline='middle';c.font='900 107px Arial,sans-serif';
        const logo=document.querySelector('img.brand');
        if(str==='FLAGHAUL RC'&&logo?.naturalWidth)c.drawImage(logo,52,45,664,103);
        else c.fillText(str,384,100,693);
        c.font='bold 32px monospace';c.fillText(small,384,190,688);
        for(let i=0;i<1700;i++){c.fillStyle='rgba(70,62,54,.24)';c.fillRect(rand()*768,rand()*256,rand()*5+.5,1);}
      },false);
      return plane(w,h,basic(0xffffff,{map:tex}),x,y,z,0,ry);
    }
    plane(2*bounds.x+36,2*bounds.z+36,floorMat,0,-.015,0,-Math.PI/2);
    // Hairline expansion joints and faint twin tire scuffs belong to the floor, not the HUD.
    for(let x=-76;x<bounds.x;x+=17.3)box(x,-.002,0,.024,.006,2*bounds.z+14,0x656a6b);
    for(let z=-62;z<bounds.z;z+=15.4)box(0,-.002,z,2*bounds.x+13,.006,.024,0x656a6b);
    const scuffWidth=2*bounds.x-5,scuffDepth=2*bounds.z-4;
    flatTexture(768,scuffWidth,scuffDepth,(c,w,h)=>{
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
      // On clear concrete, old touchdown scuffs echo the direction of each kicker.
      for(const j of jumps.filter(j=>j.type==='kick')){
        for(const lane of [-.76,.76]){
          const entry=at(j,lane,1+3.8/j.l),exit=at(j,lane+.18,1+7.8/j.l);
          if(![entry,exit].every(([x,z])=>surface(x,z)==='concrete'))continue;
          const ax=(entry[0]/scuffWidth+.5)*w,ay=(entry[1]/scuffDepth+.5)*h;
          const bx=(exit[0]/scuffWidth+.5)*w,by=(exit[1]/scuffDepth+.5)*h;
          const fade=c.createLinearGradient(ax,ay,bx,by);
          fade.addColorStop(0,'rgba(40,42,42,0)');fade.addColorStop(.15,'rgba(40,42,42,.25)');fade.addColorStop(1,'rgba(40,42,42,0)');
          c.strokeStyle=fade;c.lineWidth=2.1;c.lineCap='round';
          c.beginPath();c.moveTo(ax,ay);c.lineTo(bx,by);c.stroke();
        }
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
      for(let i=-bounds.z+3;i<bounds.z;i+=6)box(s*(bounds.x+.24),.37,i,.12,.43,.19,0x787874,metal);
      for(let i=-bounds.x+3;i<bounds.x;i+=6)box(i,.37,s*(bounds.z+.24),.18,.43,.12,0x737973,metal);
    }
    // A real carpenter's ruler is used along the front track edge.
    const rule=makeTex(2048,128,c=>{
      c.fillStyle='#d3b27a';c.fillRect(0,0,2048,128);c.fillStyle='#423b30';c.font='bold 45px monospace';c.textAlign='left';
      for(let i=0;i<=200;i++){const x=i*10.24,h=i%10===0?52:i%5===0?35:20;c.fillRect(x,0,i%5?2:3,h);if(i%10===0)c.fillText(String(i),x+4,101);}
    },false);
    plane(23.4,.74,basic(0xffffff,{map:rule}),-4,.019,1.3-bounds.z,-Math.PI/2);
    // Contact shadows under props, pooled rather than one draw call per shadow.
    const aoTex=makeTex(96,96,(c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,3,w/2,h/2,w/2);g.addColorStop(0,'rgba(20,21,20,.78)');g.addColorStop(.52,'rgba(32,32,28,.43)');g.addColorStop(1,'rgba(45,40,30,0)');c.fillStyle=g;c.fillRect(0,0,w,h);},false);
    const aoMat=new T.MeshBasicMaterial({map:aoTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),quad=new T.PlaneGeometry(1,1);
    function ao(x,z,rx,rz,a=0){add(quad,aoMat,0xffffff,x,.023,z,rx,rz,1,-Math.PI/2,a);}
    // Uneven islands use a polar mesh: no rectangular transition and a zero-height rim.
    for(const b of banks){
      const vs=[],uv=[],ix=[],N=56,R=9;
      for(let r=0;r<=R;r++)for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,q=r/R,f=q*(1+q*q*q*(.049*Math.sin(7*a+.5)+.028*Math.cos(11*a-1.6)+.016*Math.sin(19*a+.4))),x=b.x+Math.cos(a)*b.rx*f,z=b.z+Math.sin(a)*b.rz*f;
        vs.push(x,bankHeight(b,x,z)+.01,z);uv.push(x*.56,z*.56);}
      for(let r=0;r<R;r++)for(let i=0;i<N;i++){const a=r*(N+1)+i,k=a+N+1;ix.push(a,k+1,k,a,a+1,k+1);}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
      const mesh=new T.Mesh(g,basic(0xffffff,{map:gravel}));mesh.receiveShadow=true;root.add(mesh);
      for(let i=0;i<155;i++){const a=rand()*6.283,f=Math.sqrt(rand())*1.07,x=b.x+Math.cos(a)*b.rx*f,z=b.z+Math.sin(a)*b.rz*f,r=randRange(.045,.23)*(1.23-.63*f);
        add(rockG,pebbleMat,one([0x646363,0x8c8981,0xaea697,0x7f817d,0x6f7473]),x,bankHeight(b,x,z)+.018,z,r*randRange(1,1.5),r*.64,r,rand(),rand()*4,rand());}
    }
    // Each small physical plywood kicker has a deck, exposed laminated edges, joists,
    // support braces and a few flush metal fasteners. Deck vertices share the physics curve.
    function buildCrossing(j){
      const half=j.w/2,tunnel=j.type==='tunnel';
      const frame=tunnel?0xa35e40:0x427a76, dark=tunnel?0x70483b:0x355451;
      const paint=tunnel?0xe5a05c:0x65afa3;
      function beam(u1,t1,y1,u2,t2,y2,r,color,material=metal){
        const p=at(j,u1,t1),q=at(j,u2,t2);
        stick(p[0],y1,p[1],q[0],y2,q[1],r,color,material,false);
      }
      // A load-bearing slab visible from below, with coloured edge beams and
      // deck markings. The slender marks sit flush with each incline.
      const breaks=[0,approach,1-approach,1];
      for(let i=1;i<breaks.length;i++){
        const a=breaks[i-1],b=breaks[i],ha=rise(j,a),hb=rise(j,b);
        const mid=at(j,0,(a+b)/2),run=(b-a)*j.l,slope=-Math.atan2(hb-ha,run);
        const length=Math.hypot(run,hb-ha);
        box(mid[0],(ha+hb)/2-.18,mid[1],j.w,.32,length,dark,metal,slope,j.a);
        for(const side of [-1,1]){
          const u=side*(half-.13),edge=at(j,u,(a+b)/2);
          box(edge[0],(ha+hb)/2-.095,edge[1],.26,.24,length,frame,metal,slope,j.a);
          const line=at(j,side*(half-.40),(a+b)/2);
          box(line[0],(ha+hb)/2+.044,line[1],.13,.018,length,paint,matte,slope,j.a);
        }
        const bays=Math.round(run/2.1);
        for(let k=0;k<bays;k++){
          const t=a+(b-a)*(k+.5)/bays,p=at(j,0,t);
          box(p[0],rise(j,t)+.041,p[1],j.w-.9,.015,.029,0x927c61,matte,slope,j.a);
          box(p[0],rise(j,t)+.054,p[1],.102,.017,.83,0xeee2ba,matte,slope,j.a);
          for(const side of [-1,1]){
            const [x,z]=at(j,side*(half-.34),t);
            add(screwG,metal,0x687571,x,rise(j,t)+.058,z,.09,.028,.09,slope,j.a);
          }
        }
      }
      if(tunnel)buildVault(j);
      else{
        // Warren girders hang below the roadway, leaving both its edges
        // driveable and the middle of the underpass free of supports.
        const span=1-2*approach,top=j.h-.21,bottom=j.h-1.49;
        for(const side of [-1,1]){
          const u=side*(half-.13);
          beam(u,approach,bottom,u,1-approach,bottom,.12,dark);
          for(let k=0;k<8;k++){
            const t=approach+span*k/8,tt=approach+span*(k+1)/8;
            beam(u,t,k%2?top:bottom,u,tt,k%2?bottom:top,.102,frame);
            const [x,z]=at(j,u,t);
            box(x,top-.10,z,.32,.50,.31,paint,metal,0,j.a);
          }
        }
        for(const t of [approach,1-approach]){
          beam(-half,t,j.h-.42,half,t,j.h-.42,.15,dark);
        }
      }
      // Both lower routes continue past the portals. Short paired marks
      // frame the driving line without covering the workshop's concrete.
      const reach=tunnel?half+5:half+3;
      for(let u=-reach;u<=reach;u+=2.4){
        for(const side of [-1,1]){
          const p=at(j,u,.5+side*(tunnel?4.8:4.2)/j.l);
          box(p[0],.025,p[1],1.22,.012,.12,paint,matte,0,j.a);
        }
      }
    }
    function buildVault(j){
      const half=j.w/2,bore=j.halfBore,segments=24;
      const inside=basic(0xa4b2b1,{roughness:.76,metalness:.17,side:T.DoubleSide,vertexColors:true});
      const enamel=basic(0xb46748,{roughness:.74,metalness:.14,side:T.DoubleSide});
      const arc=[];
      for(let k=0;k<=segments;k++){
        const angle=Math.PI*(k/segments-.5),v=bore*Math.sin(angle);
        arc.push({v,y:vault(j,v)});
      }
      function strip(material,rows){
        const data=[],colors=[],idx=[],columns=rows[0].length;
        for(let i=0;i<rows.length;i++){
          for(let k=0;k<columns;k++){
            const xyz=rows[i][k],n=i*columns+k;
            data.push(...xyz);
            if(material.vertexColors){
              const daylight=Math.abs((xyz[0]-j.x)/half);
              colors.push(.48+.52*daylight,.57+.43*daylight,.64+.36*daylight);
            }
            if(i&&k)idx.push(n-columns-1,n-columns,n-1,n-1,n-columns,n);
          }
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(data,3));
        if(colors.length)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        g.setIndex(idx);g.computeVertexNormals();
        const m=new T.Mesh(g,material);m.castShadow=m.receiveShadow=true;root.add(m);
      }
      // Barrel-vault liner, end fascias and masonry jambs enclose the lower
      // shortcut. Its arch is sampled from the same function as the headroom.
      // Daylight enters through both ends of the barrel. Bake the falloff into
      // the liner so the mouths remain readable without another shadowed light.
      strip(inside,arc.map(({v,y})=>[-1,-.55,0,.55,1].map(u=>[j.x+half*u,y,j.z+v])));
      for(const wall of walls){
        box(wall.x,wall.h/2,wall.z,wall.w,wall.h,wall.l,0xe0d5c8,plasterMat);
        for(let k=0;k<8;k++){
          const x=j.x-half+(k+.5)*j.w/8;
          const inner=wall.z-Math.sign(wall.z-j.z)*wall.l/2;
          box(x,.62,inner,1.67,.17,.08,k%2?0x5c6e69:0xe6be72,metal);
          if(k%2===1){
            box(x,1.48,inner,.83,.20,.13,0x4d635c,metal);
            box(x,1.48,inner,.66,.095,.15,0xffdb9c,glow);
          }
        }
      }
      for(const side of [-1,1]){
        const faceX=j.x+side*(half+.016);
        strip(enamel,arc.map(({v,y})=>[[faceX,y,j.z+v],[faceX,j.h-.016,j.z+v]]));
        const lintel=at(j,side*(half+.05),.5);
        box(lintel[0],j.h-.115,lintel[1],.13,.145,j.l*(1-2*approach),0xecc183,metal);
        for(const dir of [-1,1]){
          const z=j.z+dir*(bore+.27);
          box(faceX,1.37,z,.14,2.7,.50,0x564f42,metal);
          for(let k=0;k<4;k++)box(faceX+side*.082,.40+k*.64,z,.06,.22,.46,0xf2bd57,matte,.36);
          const x=j.x+side*(half+2.1);
          // Paired approach arrows point in the direction of their lane.
          const aim=dir;
          const az=j.z+dir*2.35;
          stick(x-aim*.56,.038,az-.4,x+aim*.08,.038,az,.08,0xf2cf89,matte,false);
          stick(x+aim*.08,.038,az,x-aim*.56,.038,az+.4,.08,0xf2cf89,matte,false);
        }
      }
      for(let i=0;i<=6;i++){
        const x=j.x-half+j.w*i/6,r=i%6===0?.12:.061;
        const col=i%6===0?0xe5b465:0x657977;
        for(let k=1;k<arc.length;k++){
          const a=arc[k-1],b=arc[k];
          stick(x,a.y,j.z+a.v,x,b.y,j.z+b.v,r,col,metal,false);
        }
        for(const end of [-1,1])box(x,.92,j.z+end*bore,.16,1.84,.12,col,metal);
      }
    }
    const jumpSiding=basic(0xbda280,{map:wood,side:T.DoubleSide});
    for(let n=0;n<jumps.length;n++){
      const j=jumps[n],steps=j.approach?[0,approach,1-approach,1]
        :j.type==='bridge'?[0,.31,.69,1]:[0,.12,.25,.38,.51,.64,.77,.89,1],w=j.w/2;
      ao(j.x,j.z,j.w+1.2,j.l+1.8,j.a);
      const vs=[],uv=[],ind=[];
      for(let i=0;i<steps.length;i++){const t=steps[i];for(let side=0;side<2;side++){const [x,z]=at(j,side?w:-w,t);vs.push(x,rise(j,t)+.024,z);uv.push(side*(j.w*.33),t*j.l*.18);}}
      for(let i=0;i<steps.length-1;i++){let k=i*2;ind.push(k,k+2,k+1,k+2,k+3,k+1);}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ind);g.computeVertexNormals();
      const deck=new T.Mesh(g,plywood);deck.castShadow=deck.receiveShadow=true;root.add(deck);
      for(let k=0;k<steps.length-1;k++){const a=steps[k],b=steps[k+1],ha=rise(j,a),hb=rise(j,b);
        for(const s of [-1,1]){const p=at(j,s*w,a),q=at(j,s*w,b);stick(p[0],Math.max(.035,ha-.045),p[1],q[0],Math.max(.035,hb-.045),q[1],.053,0xd3ab72,plywood,false);}}
      if(j.approach){
        buildCrossing(j);
        continue;
      }
      // Box in the single-level jumps so a tall launch lip cannot be
      // mistaken for a second, driveable opening under the plywood.
      const skirt=[],skirtUV=[],skirtIdx=[];
      for(const side of [-1,1]){
        const row=skirt.length/3;
        for(let i=0;i<steps.length;i++){
          const t=steps[i],[x,z]=at(j,side*(w-.12),t),h=rise(j,t);
          skirt.push(x,.006,z,x,h,z);skirtUV.push(t*j.l*.18,0,t*j.l*.18,h*.26);
          if(i){const k=row+i*2;skirtIdx.push(k-2,k-1,k,k,k-1,k+1);}
        }
      }
      const skirtG=new T.BufferGeometry();
      skirtG.setAttribute('position',new T.Float32BufferAttribute(skirt,3));
      skirtG.setAttribute('uv',new T.Float32BufferAttribute(skirtUV,2));
      skirtG.setIndex(skirtIdx);skirtG.computeVertexNormals();
      const siding=new T.Mesh(skirtG,jumpSiding);
      siding.castShadow=siding.receiveShadow=true;root.add(siding);
      if(j.type==='kick'){
        const [x,z]=at(j,0,.992);
        box(x,j.h*.495,z,j.w-.22,j.h*.986,.09,0xb78d60,plywood,0,j.a);
        const lip=at(j,0,1);
        box(lip[0],j.h-.075,lip[1],j.w,.14,.08,0x535956,metal,0,j.a);
      }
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
      if(j.type==='kick'){
        const t=1-.2/j.l,angle=-Math.atan(j.h*(.5+t)/j.l);
        for(let k=0;k<12;k++){
          const p=at(j,(k+.5)*j.w/12-w,t);
          box(p[0],rise(j,t)+.044,p[1],j.w/12*.994,.014,.36,k%2?0x353837:0xf0cd75,matte,angle,j.a);
        }
      }
      for(const k of [.24,.49,.73]){const p=at(j,0,k);box(p[0],rise(j,k)+.03,p[1],j.w*.97,.013,.012,0x9d7a52,matte,0,j.a);}
    }
    box(matZone.x,.022,matZone.z,matZone.w,.044,matZone.l,0x474a44,rubber);
    for(let n=-16;n<=16;n++)box(matZone.x,.047,matZone.z+n*.131,matZone.w-.09,.02,.062,0x52534c,rubber);
    for(const o of obstacles){
      ao(o.x,o.z,o.r*3,o.r*3);
      if(o.kind==='pier'){
        cyl(o.x,o.h/2,o.z,o.r,o.h,0x65746c,metal);
        cyl(o.x,.1,o.z,o.r+.12,.20,0xaaa79a);
        for(const y of [.48,.87])if(y<o.h)cyl(o.x,y,o.z,o.r+.008,.16,0xe1b35a);
        cyl(o.x,o.h+.10,o.z,o.r+.11,.20,0x414f4b,metal);
        continue;
      }
      let num=o.r>.9?3:2;
      for(let i=0;i<num;i++){const y=.19+i*.34;add(tyreG,rubber,i%2?0x474742:0x363936,o.x,y,o.z,o.r/1.26,o.r/1.26,.66,-Math.PI/2);
        add(thinRing,rubber,0x585852,o.x,y+.133,o.z,o.r*.87,o.r*.87,.53,-Math.PI/2);}
      cyl(o.x,.019,o.z,o.r*.72,.024,0x494941,rubber);
    }
    // Full-sized room: these props remain outside the perimeter. Their scale is the joke.
    placeModule(0,0,(bounds.x+9)/33,(bounds.z+9)/31);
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
    placeModule(0,bounds.z-22);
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
    label('FLAGHAUL RC','МАСТЕРСКАЯ',9.9,3.3,-21.0,15.9,30.57,Math.PI);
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
    const tags=[paper('КРЕПЁЖ','М3 / М4 / М5'),paper('ДЕТАЛИ','FLAGHAUL RC','#776442'),paper('ПРОВОД','12 V  /  МЕДЬ','#555f65')];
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
      const r=3.98,sep=11.2,front=cx+sep;
      for(const xx of [cx,front]){
        add(bikeTyre,rubber,0x303530,xx,cy,z,r,r,3.28);
        add(thinRing,metal,0xb3b4a4,xx,cy,z,r*.944,r*.944,.9);
        cyl(xx,cy,z,.27,.54,0x73796f,steel,Math.PI/2);
        for(let i=0;i<36;i++){const a=i/36*2*Math.PI,b=a+.16;
          stick(xx+Math.cos(b)*.23,cy+Math.sin(b)*.23,z+(i%2?.13:-.13),xx+Math.cos(a)*r*.943,cy+Math.sin(a)*r*.943,z,.027,0x9ca298);}
      }
      const mid=cx+4.65,low=cy-.55,top=cy+4.35,hx=front-1.95,hy=cy+4.15,sx=mid-1.35;
      for(const e of [[cx,cy,mid,low],[cx,cy,sx,top],[mid,low,sx,top],[sx,top,hx,hy],[mid,low,hx,hy-.46],[hx,hy,front,cy]]){
        stick(e[0],e[1],z+.06,e[2],e[3],z+.06,.18,0x235f68);}
      stick(sx,top,z,sx-.33,top+1.23,z,.123,0xa4a798,steel);box(sx-.38,top+1.24,z,1.53,.32,.75,0x453e36,rubber,0,0,.08);
      stick(hx,hy,z,hx-.2,hy+1.11,z,.13,0xc4c5b7,steel);stick(hx-.2,hy+1.11,z,hx+1.05,hy+1.38,z,.111,0xa8aba0,steel);
      stick(hx+1.06,hy+1.38,z-.75,hx+1.06,hy+1.38,z+.75,.115,0x4f524b,rubber);
      add(thinRing,metal,0x7c8377,mid,low,z+.28,.62,.62,.8);
      stick(mid,low,z+.38,mid+.53,low-.59,z+.38,.079,0x8e9287);box(mid+.53,low-.59,z+.6,.53,.15,.64,0x3f4540,rubber);
    }
    placeModule(-9.5,bounds.z-22);bicycle(-25.1,4.31,26.45);
    // Rolling tool chest at the right wall with drawer pulls, casters and tan shop rags.
    placeModule(bounds.x-23.8,0);
    const bx=27.95,bz=13.8;
    box(bx,4.34,bz,5.65,6.82,6.04,0x89553f,metal);
    box(bx,7.89,bz,5.92,.34,6.35,0x5d5a50,rubber);
    for(let i=0;i<6;i++){box(bx-2.852,1.79+i*.96,bz,.14,.8,5.6,0x9a624a,metal);
      box(bx-2.959,2.03+i*.96,bz,.16,.13,4.51,0xa2a397,steel);}
    for(const xx of [bx-1.87,bx+1.87])for(const zz of [bz-2.08,bz+2.08])cyl(xx,.56,zz,.52,.45,0x3a3b36,rubber,0,0,Math.PI/2);
    tin(bx+.5,8.1,bz+.8,.71,1.62,0x9b8e63);
    // Storage shelves with dark blue parts bins at left, folded cardboard/pallets at right.
    placeModule(24-bounds.x,0);
    for(const x of [-30.9,-27.5])for(const z of [-17.2,-4.5])box(x,5.23,z,.26,10.4,.23,0x6d8078,metal);
    for(const y of [1.01,4.32,7.61,10.23])box(-29.2,y,-10.85,3.83,.24,13.22,0xbb9b71,plywood);
    for(let row=0;row<3;row++)for(let j=0;j<4;j++){
      const z=-15.75+j*3.1,y=1.92+row*3.26;
      box(-29.45,y,z,2.83,1.51,2.63,one([0x526962,0x4d6370,0x7a7970,0x979079]));
      box(-27.97,y+.17,z,.023,.47,.86,0xc4bea4);box(-27.96,y+.65,z,.06,.1,2.7,0x53675f);
    }
    // Broad roll-up door behind the player's start; a full match has no empty direction.
    placeModule(0,22-bounds.z);
    box(0,6.45,-30.35,29.3,12.9,.43,0x858c80,metal);
    for(let i=0;i<16;i++){const y=.52+i*.78;box(0,y,-30.075,28.74,.65,.18,i%2?0x91998a:0x969c8f,metal);box(0,y-.31,-29.97,28.8,.067,.095,0x727c72,metal);}
    for(const xx of [-14.6,14.6])box(xx,6.54,-30.03,.57,13.1,.78,0x667367,metal);
    for(const xx of [-8.4,-2.8,2.8,8.4]){box(xx,9.96,-29.91,3.77,.91,.16,0x525e58);box(xx,9.96,-29.80,3.46,.63,.1,0xb8c9c1);}
    label('ПОЛИГОН','ЗОНА МОДЕЛЕЙ',7.0,2.34,-21,8.7,-30.59,0,['#d0c29c','#51584d']);
    placeModule(bounds.x-24,0);
    for(let i=0;i<6;i++){const z=-13-i*.53;box(29.35,3.52,z,3.5,7.2,.36,i%2?0xc2a177:0xb69b77,plywood,.12,0,.07);}
    placeModule();
    const roofY=24.2;
    plane(2*bounds.x+18,2*bounds.z+18,basic(0xb9b5a7),0,roofY,0,Math.PI/2);
    for(const z of [-49,0,49]){
      stick(-89,21.8,z,89,21.8,z,1.05,0x858f8e,steel);
      for(let x=-80;x<86;x+=12)cyl(x,21.8,z,1.12,.14,0x495854,metal,0,0,Math.PI/2);
    }
    const fans=[];
    for(const x of [-47,46])for(const z of [-24,30]){
      stick(x,roofY,z,x,20.2,z,.17,0x485453);
      cyl(x,20,z,.74,.7,0x465854,steel);cyl(x,19.5,z,.55,.18,0xffe6a3,glow);
      const rotor=new T.Group();rotor.position.set(x,19.85,z);root.add(rotor);fans.push(rotor);
      const bladeMat=basic(0x515e58);
      for(let i=0;i<4;i++){const blade=new T.Mesh(boxG,bladeMat),a=i*Math.PI/2;
        blade.position.set(1.7*Math.sin(a),0,1.7*Math.cos(a));blade.rotation.set(.08,a,.1,'YXZ');blade.scale.set(.73,.09,3.35);rotor.add(blade);}
    }
    root.userData.animate=t=>fans.forEach((f,i)=>{f.rotation.y=t*(1.15+.09*i);});
    for(const x of [-68,-58,45,55]){
      const z=bounds.z+4;
      box(x,5.6,z,9.2,11.2,4.2,0x485f61,metal);
      for(const side of [-1,1]){
        const xx=x+side*2.2;
        box(xx,5.6,z-2.18,4.25,10.8,.22,0x647c79,metal);
        box(x+side*.49,5.55,z-2.39,.14,1.1,.18,0xd1cbbb,steel);
        for(let k=0;k<4;k++)box(xx,8.6+k*.32,z-2.31,2.7,.12,.08,0x354a48);
      }
    }
    for(const x of [-52,38]){
      const z=-bounds.z-4;
      box(x,5.15,z,16,.72,4.8,0xb99768,plywood);
      for(const side of [-1,1])for(const edge of [-1,1])box(x+side*7.2,2.5,z+edge*1.9,.45,5,.45,0x49595a,metal);
      toolbox(x-3,5.52,z,3.7,1.55,2.1,0x9b5140);
      tin(x+3.1,5.52,z,.58,1.4,0x698184);
    }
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
  world.GarageArena={build,height,surface,ceiling,obstacles,walls,crossings,jumps,bounds,spawn,pickups};
})(typeof window!=='undefined'?window:globalThis);
