/* Garage-built 1:10 trucks. All geometry and patterns are built locally. */
(function () {
  'use strict';
  const cache = new WeakMap(), PI = Math.PI, TAU = 2*PI;
  const offX = [.82,-.82,.82,-.82], offZ = [.80,.80,-.82,-.82];
  function rng(seed) {return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);}
  function grain(T,rubber) {
    // Mipmapped, deterministic finish: fine grit and broad, waxy handling marks, no remote textures.
    const n=128,bytes=new Uint8Array(n*n*4),rand=rng(rubber?1977:4151);
    const cells=Array.from({length:16*16},()=>rand()),sample=(x,y)=>cells[((y+16)%16)*16+((x+16)%16)];
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const ax=x/8,ay=y/8,ix=ax|0,iy=ay|0,fx=ax-ix,fy=ay-iy;
      const haze=(sample(ix,iy)*(1-fx)+sample(ix+1,iy)*fx)*(1-fy)+(sample(ix,iy+1)*(1-fx)+sample(ix+1,iy+1)*fx)*fy;
      const dust=rand(), v=rubber?163+haze*58+dust*28:214+haze*21+dust*16;
      const k=(y*n+x)*4;bytes[k]=v;bytes[k+1]=v-(rubber?3:1);bytes[k+2]=v-(rubber?11:3);bytes[k+3]=255;
    }
    const tx=new T.DataTexture(bytes,n,n,T.RGBAFormat);tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.generateMipmaps=true;tx.minFilter=T.LinearMipmapLinearFilter;tx.magFilter=T.LinearFilter;tx.needsUpdate=true;
    if(T.SRGBColorSpace)tx.colorSpace=T.SRGBColorSpace;return tx;
  }
  function library(T) {
    if (cache.has(T)) return cache.get(T);
    const M = (roughness,metalness,extra) => new T.MeshStandardMaterial(Object.assign({roughness,metalness,vertexColors:true}, extra));
    const a = { cube:new T.BoxGeometry(1,1,1), cyl:{}, ball:new T.SphereGeometry(1,12,8), paint:M(.34,.12,{map:grain(T,false)}), hardware:M(.36,.53), rubber:M(.85,.01,{map:grain(T,true)}), glass:M(.17,.17,{side:T.DoubleSide,transparent:true,opacity:.37,depthWrite:false,envMapIntensity:1.55}), lamps:M(.24,.08), wheels:[], white:new T.Color(0xffffff) };
    a.glass.forceSinglePass=true; cache.set(T,a); return a;
  }
  function B(T) { this.T=T; this.p=[];this.n=[];this.c=[]; }
  B.prototype.geo=function(g,m,color) {
    const T=this.T, col=color.isColor?color:new T.Color(color);
    const p=g.attributes.position,n=g.attributes.normal,ix=g.index, nm=new T.Matrix3().getNormalMatrix(m),a=new T.Vector3(),v=new T.Vector3();
    for(let i=0, len=ix?ix.count:p.count;i<len;i++){
      const j=ix?ix.getX(i):i;
      a.fromBufferAttribute(p,j).applyMatrix4(m); v.fromBufferAttribute(n,j).applyMatrix3(nm).normalize();
      this.p.push(a.x,a.y,a.z);this.n.push(v.x,v.y,v.z);this.c.push(col.r,col.g,col.b);
    }
  };
  B.prototype.place=function(g,x,y,z,w,h,d,c,rx,ry,rz) {
    const T=this.T,q=new T.Quaternion(),m=new T.Matrix4();
    q.setFromEuler(new T.Euler(rx||0,ry||0,rz||0)); m.compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d));this.geo(g,m,c);
  };
  B.prototype.box=function(x,y,z,w,h,d,c,rx,ry,rz){this.place(library(this.T).cube,x,y,z,w,h,d,c,rx,ry,rz);};
  B.prototype.rod=function(a,b,r,c,segments,r2) {
    const T=this.T, l=library(T), vb=new T.Vector3(...b),va=new T.Vector3(...a),d=vb.clone().sub(va),len=d.length(); if(!len)return;
    const ratio=r2===undefined?1:r2/r, key=(segments||8)+'_'+ratio;
    const g=l.cyl[key]||(l.cyl[key]=new T.CylinderGeometry(ratio,1,1,segments||8));
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.multiplyScalar(1/len));
    const m=new T.Matrix4().compose(vb.add(va).multiplyScalar(.5),q,new T.Vector3(r,len,r));this.geo(g,m,c);
  };
  B.prototype.face=function(a,b,c,dir,color,clrs) {
    const T=this.T,va=new T.Vector3(...a),n=new T.Vector3(...b).sub(va).cross(new T.Vector3(...c).sub(va));
    if(n.lengthSq()<1e-14)return; n.normalize();const flip=dir&&n.dot(new T.Vector3(...dir))<0;if(flip)n.negate();
    const pts=[a,b,c],ix=flip?[0,2,1]:[0,1,2],v=new T.Color();
    for(const i of ix){const k=pts[i];this.p.push(...k); this.n.push(n.x,n.y,n.z);const src=clrs?clrs[i]:color;v.set(src);this.c.push(v.r,v.g,v.b);}
  };
  B.prototype.quad=function(a,b,c,d,dir,col,cols) {
    this.face(a,b,c,dir,col,cols&&[cols[0],cols[1],cols[2]]);this.face(a,c,d,dir,col,cols&&[cols[0],cols[2],cols[3]]);
  };
  B.prototype.geometry=function() {
    const T=this.T,g=new T.BufferGeometry(),uv=new Float32Array(this.p.length/3*2);
    for(let i=0,k=0;i<this.p.length;i+=3,k+=2){const ax=Math.abs(this.n[i]),ay=Math.abs(this.n[i+1]),az=Math.abs(this.n[i+2]),side=ax>az&&ax>ay,top=ay>=ax&&ay>=az;
      uv[k]=(side?this.p[i+2]:this.p[i])*2.4;uv[k+1]=(top?this.p[i+2]:this.p[i+1])*2.4;
    }g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));g.computeBoundingSphere();return g;
  };
  function addBatch(parent,b,mat,shadow=true) {
    if(!b.p.length)return;const mesh=new b.T.Mesh(b.geometry(),mat);mesh.castShadow=shadow;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  function tireGeo(T,sgn) {
    const l=library(T);if(l.wheels[sgn+1])return l.wheels[sgn+1];
    const rubber=new B(T),metal=new B(T);
    // Radius/width profile of a rounded tyre, with a recessed centre for its hub.
    const profile=[[-.215,.185],[-.224,.248],[-.211,.334],[-.177,.38],[-.127,.405],[.127,.405],[.177,.38],[.211,.334],[.224,.248],[.215,.185]];
    const rings=28, treadColor=[0x302e28,0x35312a,0x34322d,0x302e29];
    for(let i=0;i<rings;i++){let a=TAU*i/rings,b=TAU*(i+1)/rings;
      for(let j=0;j<profile.length-1;j++){
        const [x0,r0]=profile[j],[x1,r1]=profile[j+1],dir=[r0-r1,Math.cos((a+b)/2)*(x1-x0),Math.sin((a+b)/2)*(x1-x0)];
        rubber.quad([x0,r0*Math.cos(a),r0*Math.sin(a)],[x1,r1*Math.cos(a),r1*Math.sin(a)],[x1,r1*Math.cos(b),r1*Math.sin(b)],[x0,r0*Math.cos(b),r0*Math.sin(b)],dir,j===4?0x242522:0x252624);
      }
    }
    // Independent beveled trail blocks have open voids between them; the broken pattern reads at chase distance.
    function lug(cx,ang,w,len,skew,baseR,topR,col){
      const shape=[[-.5,-.27],[-.29,-.5],[.29,-.5],[.5,-.27],[.5,.29],[.29,.5],[-.31,.5],[-.5,.26]];
      const ring=(r,k)=>shape.map(([xx,zz])=>{const x=cx+xx*w*k,t=ang+(zz*len*k+xx*w*skew)/r;return [x,Math.cos(t)*r,Math.sin(t)*r];});
      const foot=ring(baseR,1),crown=ring(topR,.80),rad=[0,Math.cos(ang),Math.sin(ang)];
      for(let j=0;j<8;j++){const h=(j+1)%8;
        rubber.quad(foot[j],foot[h],crown[h],crown[j],[(shape[h][1]-shape[j][1]),rad[1]*.25-(shape[h][0]-shape[j][0])*Math.sin(ang),rad[2]*.25+(shape[h][0]-shape[j][0])*Math.cos(ang)],0x3e3a32);
        if(j>0&&j<7)rubber.face(crown[0],crown[j],crown[h],rad,col);
      }
    }
    const rand=rng(102);
    for(let i=0;i<16;i++){for(const s of [-1,1]){
      const ang=TAU*(i+(s===1?.44:0))/16, y=Math.cos(ang),z=Math.sin(ang);
      const shade=[0x454239,0x414038,0x49453c,0x45413a][Math.floor(rand()*4)];
      lug(s*.137,ang,.118,.098,s*.23,.382,.422,shade);
      lug(s*.043,ang+.118,.078,.10,s*-.17,.396,.430,shade);
      lug(s*.196,ang-.027,.047,.085,s*.06,.326,.365,0x47443c);
      rubber.rod([s*.212,.282*y,.282*z],[s*.213,.320*y,.320*z],.005,0x464339,4);
    }}
    const out=sgn,ax=(x)=>[x*out,0,0];
    metal.rod(ax(-.17),ax(.179),.202,0x171b1b,24);
    metal.rod(ax(.177),ax(.202),.185,0x4c504d,24);
    metal.rod(ax(.202),ax(.213),.152,0x1e2221,24);
    const lip=new T.TorusGeometry(.181,.008,6,36);metal.place(lip,.211*out,0,0,1,1,1,0x9d9c8b,0,PI/2);lip.dispose();
    for(let i=0;i<8;i++){const a=TAU*i/8,y=Math.cos(a),z=Math.sin(a);
      metal.rod([.214*out,.052*y,.052*z],[.212*out,.145*y,.145*z],.023,0x777a72,5);
      metal.rod([.201*out,.166*y,.166*z],[.218*out,.166*y,.166*z],.011,0xb7b5a7,6);
    }
    metal.rod(ax(.21),ax(.232),.071,0x434847,8);
    metal.rod(ax(.232),ax(.25),.044,0xb2afa0,6);
    return l.wheels[sgn+1]=[rubber.geometry(),metal.geometry()];
  }
  function parts(T) {
    const lib=library(T);if(lib.parts)return lib.parts;
    const coil=new B(T),link=new B(T),axle=new B(T);
    // All telescopic pieces have endpoints y=0 and y=1; each instance is solved to its mounts every frame.
    coil.rod([0,.01,0],[0,.99,0],.024,0xc0beb2,8);
    coil.rod([0,.41,0],[0,.95,0],.041,0x3c4141,8);
    for(let i=0;i<5;i++){const y=[.065,.16,.78,.85,.94][i];coil.rod([0,y,0],[0,y+.04,0],.062,i===0||i===4?0x686b66:0x252b2a,10);}
    // One continuous wire keeps the specular highlight unbroken around each turn.
    const turns=Array.from({length:41},(_,i)=>{
      const t=i/40,angle=TAU*5*t;
      return new T.Vector3(.05*Math.cos(angle),.17+.63*t,.05*Math.sin(angle));
    });
    const wire=new T.TubeGeometry(new T.CatmullRomCurve3(turns),40,.016,6,false);
    coil.geo(wire,new T.Matrix4(),0xdde1dc);
    wire.dispose();
    link.rod([0,0,0],[0,1,0],.023,0x545851,6);
    link.rod([0,.05,0],[0,.16,0],.032,0x898c7e,6);
    link.rod([0,.85,0],[0,.95,0],.032,0x898c7e,6);
    axle.rod([0,0,0],[0,1,0],.062,0x414541,9);
    axle.place(lib.ball,0,.5,0,.13,.105,.15,0x353934);
    for(const y of [.08,.17,.81,.87])axle.rod([0,y,0],[0,y+.031,0],.079,0x858477,10);
    axle.rod([0,.5,-.132],[0,.5,-.147],.088,0x67695f,10);
    for(let i=0;i<8;i++){const a=i*TAU/8,dx=.074*Math.cos(a),dy=.05*Math.sin(a);axle.rod([dx,.5+dy,-.146],[dx,.5+dy,-.156],.013,0xb0ae9e,6);}
    return lib.parts={spring:coil.geometry(),link:link.geometry(),axle:axle.geometry()};
  }
  function makeFlagTexture(T) {
    const l=library(T);if(l.flagMap)return l.flagMap;
    const w=256,h=128,pixels=new Uint8Array(w*h*4);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=x/(w-1),v=y/(h-1),stripe=Math.abs(u-(.26+.54*v))<.125;
      const seam=(x<5||x>w-5||y<3||y>h-4)?-25:0;
      const stitch=((x===7||x===w-8)&&((y>>2)%2)|| (y===5||y===h-6)&&((x>>2)%2))?15:0;
      const weave=(x%2===0?2:-2)+(y%3===0?2:-1)+seam+stitch;
      const c=(stripe||x<10||x>w-11||y<7||y>h-8)?[22,23,21]:[255,195,23],k=4*(y*w+x);for(let n=0;n<3;n++)pixels[k+n]=Math.max(0,Math.min(255,c[n]+weave));pixels[k+3]=255;
    }
    const tx=new T.DataTexture(pixels,w,h,T.RGBAFormat);tx.generateMipmaps=true;tx.minFilter=T.LinearMipmapLinearFilter;tx.magFilter=T.LinearFilter;tx.needsUpdate=true;
    if('colorSpace' in tx&&T.SRGBColorSpace)tx.colorSpace=T.SRGBColorSpace;else if(T.sRGBEncoding)tx.encoding=T.sRGBEncoding;
    return l.flagMap=tx;
  }
  function createTurret(T) {
    const lib=library(T);
    if(!lib.turret){
      const mount=new B(T);
      mount.place(lib.ball,0,.025,0,.255,.105,.24,0x354752);
      mount.box(0,.15,-.025,.43,.22,.46,0x4e4774);
      mount.rod([0,.16,.08],[0,.16,.81],.143,0x585479,8,.106);
      for(const z of [.35,.58,.77])
        mount.rod([0,.16,z],[0,.16,z+.035],.132,0xbc8df4,8);
      mount.rod([0,.16,.809],[0,.16,.823],.077,0xf5cfff,8);
      lib.turret=mount.geometry();
    }
    const turret=new T.Mesh(lib.turret,lib.hardware);
    turret.name='Pulse turret';turret.castShadow=true;turret.receiveShadow=true;turret.visible=false;
    return turret;
  }
  function createFlag(T) {
    const lib=library(T),group=new T.Group(),s=new B(T),h=1.82,clothHeight=.83;
    s.box(0,.026,0,.22,.05,.22,0x545651);
    for(const x of [-.077,.077])for(const z of [-.077,.077])s.rod([x,.05,z],[x,.064,z],.017,0xabaea1,6);
    s.rod([0,.038,0],[0,.16,0],.047,0x333735,10);s.rod([0,.13,0],[0,h,0],.016,0x5c5b50,10,.011);
    s.place(lib.ball,0,h+.016,0,.027,.027,.027,0x272a26);
    for(const y of [h-.046,h-clothHeight-.026])s.rod([0,y,0],[0,y+.022,0],.021,0xbbb399,8);
    addBatch(group,s,lib.hardware);
    const nx=16,ny=7,g=new T.PlaneGeometry(1,1,nx,ny),pos=g.attributes.position;
    if(T.DynamicDrawUsage)pos.setUsage(T.DynamicDrawUsage);
    const flagMap=makeFlagTexture(T);
    const mat=lib.flagMat||(lib.flagMat=new T.MeshStandardMaterial({map:flagMap,roughness:.89,metalness:0,side:T.DoubleSide,emissiveMap:flagMap,emissive:0xffe6a3,emissiveIntensity:.075}));
    const cloth=new T.Mesh(g,mat);cloth.frustumCulled=false;cloth.castShadow=true;group.add(cloth);
    group.userData.cloth=cloth;
    group.userData.animate=function(time,spd=0) {
      const phase=time*(3.6+Math.min(1,Math.abs(spd)*.06)*2.1);
      const wind=Math.min(.30,Math.abs(spd)*.016);
      for(let j=0;j<=ny;j++){const v=j/ny;for(let i=0;i<=nx;i++){
        const u=i/nx,amp=u*(.046+.036*u),q=u*6.6-phase,wr=amp*(Math.sin(q+.65*v)+.38*Math.sin(q*2.15+.9*v));
        pos.setXYZ(j*(nx+1)+i,.012+1.53*u-wind*u*.32+.021*u*Math.sin(q*1.6),h-.042-clothHeight*v-.058*u*u+u*.026*Math.sin(q*1.44+v),-(.21+wind)*u+wr+.044*u*Math.sin(v*PI));
      }}
      pos.needsUpdate=true;g.computeVertexNormals();
    };
    group.userData.animate(0);return group;
  }
  function plate(T,id) {
    if(typeof document==='undefined')return null;const lib=library(T),key='plate'+id;if(lib[key])return lib[key];
    const canvas=document.createElement('canvas');canvas.width=192;canvas.height=56;const g=canvas.getContext('2d');if(!g)return null;
    g.fillStyle='#252b29';g.fillRect(0,0,192,56);g.strokeStyle='#8c8f7e';g.lineWidth=3;g.strokeRect(3,3,186,50);g.fillStyle='#f6d582';g.fillRect(8,10,5,36);g.fillRect(179,10,5,36);g.textAlign='center';g.textBaseline='middle';g.fillStyle='#e7e5cd';g.font='bold 34px monospace';g.fillText('RC·'+String((Number(id)||0)+1).padStart(2,'0'),96,30);
    const tx=new T.CanvasTexture(canvas);if('colorSpace' in tx&&T.SRGBColorSpace)tx.colorSpace=T.SRGBColorSpace;else if(T.sRGBEncoding)tx.encoding=T.sRGBEncoding;
    return lib[key]=new T.MeshStandardMaterial({map:tx,roughness:.52});
  }
  function gateSkin(T,base,id) {
    // Handled lower corners, dusty seams and tiny scrapes are baked once at model creation, not scattered every frame.
    const lib=library(T),key='gate'+base.getHexString()+'_'+id;
    if(lib[key])return lib[key];
    const W=512,H=128,bytes=new Uint8Array(W*H*4),col=base.getHex(),rgb=[col>>16,(col>>8)&255,col&255],rand=rng(731+(Number(id)||0));
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=4*(y*W+x),t=y/H,u=x/W,grit=rand(),bat=Math.sin(x*.036+y*.073)*Math.cos(.04*y-.011*x),dust=(.085+.15*t*t+.052*bat)*(.7+.5*grit),f=.95+.043*bat+.055*grit+.035*(1-t);
      for(let j=0;j<3;j++)bytes[i+j]=Math.min(255,rgb[j]*f*(1-dust)+[158,139,112][j]*dust);bytes[i+3]=255;
    }
    const blend=(x,y,c,a)=>{if(x<0||x>=W||y<0||y>=H)return;const i=(Math.floor(x)+W*Math.floor(y))*4;for(let j=0;j<3;j++)bytes[i+j]=bytes[i+j]*(1-a)+c[j]*a;};
    const chip=(x,y,w,h,tint)=>{const jag=rand()*.65;for(let j=-Math.ceil(h);j<=h;j++)for(let k=-Math.ceil(w);k<=w;k++){const d=(k/w)**2+((j+jag*k*h/w)/h)**2;
      if(d<1&&rand()>.09){blend(x+k+1,y+j+1,[63,57,45],.55);blend(x+k,y+j,tint,.64+rand()*.24);}}};
    for(let i=0;i<292;i++){let x=rand()*W,y=rand()*H;
      if(i<155)y=H-1-Math.pow(rand(),2.3)*20;
      if(i>155&&i<235)x=rand()<.5?Math.pow(rand(),1.7)*65:W-Math.pow(rand(),1.7)*65;
      const dim=rand();chip(x,y,.9+dim*4.3,.55+rand()*1.7,rand()<.72?[169,151,121]:[94,85,70]);}
    for(let i=0;i<17;i++){const x=rand()*W,y=H*(.4+rand()*.59),len=6+rand()*28,dy=(rand()-.5)*.24;for(let k=0;k<len;k++)if(rand()>.15)blend(x+k,y+k*dy,[196,178,142],.28+rand()*.40);}
    let tx;
    if(typeof document!=='undefined'){
      const cv=document.createElement('canvas');cv.width=W;cv.height=H;const ctx=cv.getContext('2d');
      if(ctx){
        const pixels=ctx.createImageData(W,H);pixels.data.set(bytes);ctx.putImageData(pixels,0,0);
        ctx.strokeStyle='rgba(53,47,38,.50)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(16,87);ctx.lineTo(22,99);ctx.lineTo(W-23,99);ctx.lineTo(W-15,87);ctx.stroke();
        ctx.strokeStyle='rgba(242,218,180,.28)';ctx.beginPath();ctx.moveTo(22,101);ctx.lineTo(W-23,101);ctx.stroke();
        ctx.fillStyle='rgba(47,45,38,.89)';ctx.fillRect(397,16,92,25);ctx.fillStyle='#cec4a5';ctx.fillRect(398,17,5,23);ctx.font='italic bold 16px sans-serif';ctx.fillText('4 × 4',415,35);ctx.fillStyle='rgba(74,61,44,.8)';ctx.fillRect(24,22,32,8);ctx.fillStyle='#a89b7b';ctx.fillRect(25,23,10,5);tx=new T.CanvasTexture(cv);
      }
    }
    if(!tx){tx=new T.DataTexture(bytes,W,H,T.RGBAFormat);tx.flipY=true;tx.needsUpdate=true;}
    if(T.SRGBColorSpace)tx.colorSpace=T.SRGBColorSpace;tx.generateMipmaps=true;tx.minFilter=T.LinearMipmapLinearFilter;tx.magFilter=T.LinearFilter;
    return lib[key]=new T.MeshStandardMaterial({map:tx,roughness:.48,metalness:.27});
  }
  function stampedTail(T,body,base,id) {
    const b=new B(T),levels=[[.86,-1.249,.493],[.872,-1.260,.51],[.9,-1.267,.514],[.934,-1.263,.514],[1.007,-1.264,.514],[1.027,-1.258,.51],[1.043,-1.254,.488]];
    for(let i=0;i<levels.length-1;i++){const [y,z,x]=levels[i],[yv,zv,xv]=levels[i+1];b.quad([-x,y,z],[x,y,z],[xv,yv,zv],[-xv,yv,zv],[0,0,-1],0xffffff);}
    const geo=b.geometry(),pts=geo.attributes.position,uv=geo.attributes.uv;
    for(let i=0;i<pts.count;i++)uv.setXY(i,.5-pts.getX(i)/1.028,(pts.getY(i)-.86)/.183);
    const mesh=new T.Mesh(geo,gateSkin(T,base,id));mesh.castShadow=false;mesh.receiveShadow=true;body.add(mesh);
  }
  function createShield(T) {
    const lib=library(T);
    if(!lib.shieldGeometry)lib.shieldGeometry=new T.SphereGeometry(1,40,24);
    const material=new T.ShaderMaterial({
      transparent:true, depthWrite:false, toneMapped:false,
      uniforms:{charge:{value:1}},
      vertexShader:`
        varying vec3 eyeNormal, eyeDir;
        varying float shellHeight;
        void main() {
          vec4 eye=modelViewMatrix*vec4(position,1.0);
          eyeNormal=normalMatrix*normal;
          eyeDir=-eye.xyz;
          shellHeight=position.y;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        uniform float charge;
        varying vec3 eyeNormal, eyeDir;
        varying float shellHeight;
        void main() {
          float facing=clamp(dot(normalize(eyeNormal),normalize(eyeDir)),0.0,1.0);
          float edge=1.0-facing;
          float rim=smoothstep(0.42,0.94,edge);
          float level=mix(-0.25,0.94,charge);
          float band=(1.0-smoothstep(0.014,0.050,abs(shellHeight-level)))*smoothstep(0.26,0.70,edge);
          float strength=mix(0.40,1.0,smoothstep(0.0,0.20,charge));
          vec3 color=mix(vec3(0.015,0.52,0.48),vec3(0.36,0.96,0.83),max(rim,band));
          gl_FragColor=vec4(color,strength*clamp(0.012+0.82*rim+0.45*band,0.0,1.0));
          #include <colorspace_fragment>
        }`
    });
    const shell=new T.Mesh(lib.shieldGeometry,material);
    shell.position.y=.79;
    shell.scale.set(1.90,1.80,2.07);
    shell.renderOrder=3;
    shell.visible=false;
    return shell;
  }
  function create(T,color,id) {
    const l=library(T),group=new T.Group(),body=new T.Group();group.add(body);
    const p=new B(T),m=new B(T),w=new B(T),glass=new B(T),lamps=new B(T);
    const base=new T.Color(color===undefined?0xb94828:color),shade=base.clone().multiplyScalar(.69),edge=base.clone().lerp(new T.Color(0xdac6a4),.09),inner=base.clone().multiplyScalar(.43);
    const black=0x252928,metal=0xa7a699,charcoal=0x313431,steel=0x656963,cream=0xe6d4a3;
    // Chassis ladder, brackets, skids and engine remain visible through the suspension.
    for(const s of [-1,1]){
      m.box(s*.35,.56,.035,.075,.105,2.38,0x353934);
      for(const z of [-.79,.79]){
        m.box(s*.46,.75,z,.105,.27,.11,0x454942,0,0,s*.14);
        m.rod([s*.31,.59,z],[s*.55,.85,z+.06],.043,0x64685c,7);
      }
    }
    for(const z of [-1.03,-.57,.12,.87])m.box(0,.565,z,.77,.063,.071,steel);
    m.box(0,.62,.27,.38,.16,.51,charcoal);m.box(0,.54,.27,.43,.045,.58,metal);
    for(let i=0;i<5;i++)m.box(0,.518,.07+i*.088,.32,.013,.024,0x4e524d);
    m.rod([-.22,.61,-.3],[-.44,.60,-1.23],.043,0x7d7e70,9);
    // Tail tub: stamped bed sheet, wheel housings and bed-caps are visible from the chase camera.
    p.box(0,.827,-.726,1.31,.078,.998,inner);
    // Closed bulkhead at the front of the cargo bed. It hides the cabin underside when the nose lifts.
    p.box(0,.998,-.266,1.259,.301,.056,shade);
    for(let i=-5;i<=5;i++)p.box(i*.106,.995,-.303,.035,.231,.019,inner);
    p.rod([-.626,1.141,-.295],[.626,1.141,-.295],.018,edge,9);

    for(let i=-5;i<=5;i++)p.box(i*.106,.875,-.744,.044,.020,.86,shade);
    for(const s of [-1,1]){
      p.box(s*.525,.908,-.80,.19,.115,.48,shade);
      p.box(s*.525,.974,-.80,.17,.028,.38,inner);
      for(const z of [-1.03,-.49]){
        m.rod([s*.599,.957,z],[s*.599,1.002,z],.013,metal,6);
      }
    }
    const ends=[-1.23,-1.1,-.99,-.92,-.82,-.70,-.60,-.50,-.44,-.25,.04,.32,.47,.56,.68,.8,.93,1.04,1.15,1.24];
    const rocker=z=>.795+.162*Math.max(0,1-Math.pow((Math.abs(z)-.81)/.345,2));
    const top=z=>z<-.29?1.13:z<.58?1.165:1.16-.103*(z-.58)/.66;
    for(const s of [-1,1]){
      for(let i=0;i<ends.length-1;i++){
        const a=ends[i],b=ends[i+1],dir=[s,0,0],v=(x,y,z)=>[x*s,y,z];
        p.quad(v(.667,rocker(a),a),v(.667,rocker(b),b),v(.691,top(b)-.065,b),v(.691,top(a)-.065,a),dir,base,[shade,shade,base,base]);
        p.quad(v(.691,top(a)-.065,a),v(.691,top(b)-.065,b),v(.657,top(b),b),v(.657,top(a),a),[s,.5,0],edge);
        p.quad(v(.667,rocker(a),a),v(.667,rocker(b),b),v(.61,rocker(b)-.012,b),v(.61,rocker(a)-.012,a),[s,-1,0],shade);
        if(b<-.24){
          p.quad(v(.607,.862,a),v(.607,.862,b),v(.613,top(b)-.007,b),v(.613,top(a)-.007,a),[-s,0,0],inner);
          p.quad(v(.613,top(a)-.007,a),v(.613,top(b)-.007,b),v(.657,top(b),b),v(.657,top(a),a),[0,1,0],edge);
        }
      }
      // Black rolled lips track the tire cutouts, each with a tiny visible metallic rivet.
      for(const az of [-.81,.81]) {
        for(let i=0;i<9;i++){
          const a=az-.345+.69*i/9,b=az-.345+.69*(i+1)/9,ya=rocker(a),yb=rocker(b);
          w.quad([s*.675,ya+.012,a],[s*.675,yb+.012,b],[s*.685,yb+.040,b],[s*.685,ya+.040,a],[s,0,0],0x29302e);
          if(i%3===1)m.box(s*.687,ya+.031,a,.009,.012,.013,0x9a9d8d);
        }
      }
      m.box(s*.636,1.135,-.762,.051,.016,.915,0x535650);
      // The short slanted stripe and narrow trim follow the body crease; no stickers on the windows.
      p.quad([s*.693,1.038,-1.14],[s*.693,1.038,-.85],[s*.693,1.093,-.78],[s*.693,1.093,-1.14],[s,0,0],cream);
      p.quad([s*.693,1.038,-.811],[s*.693,1.038,-.773],[s*.693,1.093,-.704],[s*.693,1.093,-.743],[s,0,0],cream);
      // Door shut lines, handle and side steps.
      for(const z of [-.275,.61])w.rod([s*.682,rocker(z)+.048,z],[s*.693,1.108,z],.007,0x493c34,4);
      w.box(s*.697,1.086,-.14,.026,.031,.13,black);
      m.box(s*.713,1.090,-.14,.012,.011,.087,steel);
      m.box(s*.71,.76,.045,.115,.043,.65,0x5c6058);
      for(let k=0;k<4;k++)w.box(s*.71,.787,-.19+.13*k,.095,.013,.043,black);
    }
    // Pickup tailgate (rear is -Z), recessed centre panel, pressed lower lip and separate lamp clusters.
    p.box(0,.985,-1.212,1.315,.286,.063,base);
    stampedTail(T,body,base,id);
    // Folded top rim, small gate hinges and worn, polished upper corners.
    m.rod([-.63,1.124,-1.250],[.63,1.124,-1.250],.009,0x928775,8);
    for(const s of [-1,1]){m.box(s*.37,.861,-1.258,.135,.020,.023,0x716757);m.rod([s*.421,.862,-1.273],[s*.318,.862,-1.273],.011,0x838071,8);m.box(s*.607,.776,-1.303,.032,.024,.016,0xb0a991);}
    for(let k=0;k<23;k++){const t=k/22,x=-.62+t*1.24,cy=1.128+(k%4)*.001;m.box(x,cy,-1.251,.01+(k%6)*.008,.005,.006,k%4===0?0xb5aa94:0x928573);}
    p.box(0,1.118,-1.21,1.30,.025,.073,edge);w.box(0,1.058,-1.257,.18,.043,.024,black);
    m.box(0,.778,-1.242,1.36,.091,.11,steel);w.box(0,.835,-1.253,1.351,.036,.128,charcoal);
    m.box(0,.668,-1.255,.115,.08,.096,0x4f524d);
    for(const s of [-1,1]){
      w.box(s*.580,.994,-1.254,.127,.212,.04,0x252a29);
      lamps.box(s*.58,1.025,-1.278,.095,.115,.015,0xeb372c);
      lamps.box(s*.58,.947,-1.278,.095,.032,.015,0xe9a64a);
      lamps.box(s*.58,.919,-1.278,.095,.012,.015,0xe7dcb7);
      m.box(s*.647,.779,-1.275,.082,.064,.06,0x4f524a);
      for(let k=0;k<4;k++)lamps.box(s*.58,.982+k*.022,-1.289,.091,.005,.004,0xff8673);
    }
    // Closed cabin with trapezoidal windshield rake; smooth panel shapes, thick rubber glass seals.
    const corners=(x1,y1,z1,x2,y2,z2)=>[[-x1,y1,z1],[x1,y1,z1],[x2,y2,z2],[-x2,y2,z2]];
    const panel=(batch,pts,dir,c,cols)=>batch.quad(...pts,dir,c,cols);
    const rear=corners(.638,1.147,-.296,.522,1.611,-.207),front=corners(.638,1.153,.726,.519,1.611,.408);
    const interp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
    function rim(points,t){const arr=[];for(let i=0;i<4;i++){arr.push(interp(points[i],points[(i+3)%4],t),interp(points[i],points[(i+1)%4],t));}return arr;}
    function frame(batch,outer,inner,dir,col,roundOuter=.018,roundInside=.066){
      const o=rim(outer,roundOuter),j=rim(inner,roundInside);
      for(let i=0;i<8;i++){const k=(i+1)%8;batch.quad(o[i],o[k],j[k],j[i],dir,col);}
    }
    function pane(points,dir){const j=rim(points,.066),lo=new T.Color(0x68776e),hi=new T.Color(0xa6b6b3),v=(a)=>lo.clone().lerp(hi,Math.min(1,Math.max(0,(a[1]-1.2)/.36)));
      for(let i=1;i<7;i++)glass.face(j[0],j[i],j[i+1],dir,0,[v(j[0]),v(j[i]),v(j[i+1])]);}
    const rearSeal=corners(.566,1.220,-.288,.482,1.565,-.223),rearGlass=corners(.541,1.242,-.287,.463,1.542,-.230);
    const frontSeal=corners(.601,1.187,.707,.492,1.565,.445),frontGlass=corners(.579,1.206,.699,.469,1.546,.463);
    frame(p,rear,rearSeal,[0,0,-1],base);frame(w,rearSeal,rearGlass,[0,0,-1],black,.066);pane(rearGlass,[0,0,-1]);
    frame(p,front,frontSeal,[0,0,1],base);frame(w,frontSeal,frontGlass,[0,0,1],black,.066);pane(frontGlass,[0,0,1]);
    // Cab details remain visible as soft silhouettes behind the tinted panes.
    w.box(0,1.045,.16,1.17,.085,.67,0x292d2a);
    w.box(0,1.19,.51,1.1,.10,.12,0x30322d);
    for(const s of [-1,1]){
      w.box(s*.29,1.17,.018,.34,.18,.21,0x43453e,.10);
      w.place(l.ball,s*.29,1.31,-.047,.18,.17,.084,0x42413a);
      m.rod([s*.29,1.397,-.060],[s*.29,1.462,-.064],.015,0x77796a,7);
      w.place(l.ball,s*.29,1.475,-.067,.111,.066,.059,0x4c4940);
    }
    const steering=new T.TorusGeometry(.103,.015,6,16);w.place(steering,.29,1.28,.374,1,1,1,0x242824,-.36,0,0);steering.dispose();
    p.box(0,1.612,.102,1.056,.032,.619,edge);
    // Delicate rain gutters and roof crease give the upper silhouette a rolled sheet-metal edge.
    for(const s of [-1,1]){p.rod([s*.523,1.611,-.208],[s*.523,1.611,.417],.020,edge,8);
      p.rod([s*.33,1.631,-.147],[s*.33,1.631,.343],.008,shade,7);}
    panel(p,corners(.49,1.637,-.166,.49,1.637,.376),[0,1,0],base);
    for(const s of [-1,1]){
      m.rod([s*.196,1.241,-.291],[s*.196,1.546,-.236],.010,0x222b29,5);
      const side=(y,z,delta)=>[s*(.638-(y-1.147)*.249+(delta||0)),y,z];
      const outer=[side(1.147,-.295),side(1.147,.727),side(1.612,.414),side(1.612,-.211)];
      const seal=[side(1.208,-.259,.005),side(1.208,.643,.005),side(1.573,.392,.005),side(1.573,-.170,.005)];
      const glassline=[side(1.232,-.237,.009),side(1.232,.603,.009),side(1.549,.376,.009),side(1.549,-.151,.009)];
      frame(p,outer,seal,[s,0,0],base);frame(w,seal,glassline,[s,0,0],black,.066);pane(glassline,[s,0,0]);
      m.rod(side(1.232,.397,.012),side(1.547,.252,.012),.009,black,4);
      m.rod([s*.606,1.199,.569],[s*.742,1.226,.55],.018,0x303331,7);
      w.box(s*.744,1.243,.536,.083,.086,.129,black);glass.box(s*.746,1.245,.469,.056,.055,.008,0x899894);
      w.rod([s*.06,1.209,.700],[s*.46,1.238,.670],.008,black,5);
    }
    w.box(0,1.574,-.219,.248,.037,.026,black);lamps.box(0,1.573,-.237,.177,.015,.008,0xce332b);
    // Hood with raised centre stamping, grille and front lights.
    panel(p,corners(.647,1.158,.652,.647,1.055,1.235),[0,1,0],base);
    panel(p,corners(.388,1.167,.676,.354,1.070,1.207),[0,1,0],edge);
    p.box(0,.936,1.222,1.32,.236,.065,base);w.box(0,.954,1.259,1.17,.145,.030,black);
    for(let i=0;i<4;i++)m.box(0,.901+i*.032,1.279,.644,.010,.025,steel);
    m.box(0,.971,1.301,.111,.039,.017,0xaaa18a);
    for(const s of [-1,1]){
      lamps.box(s*.488,.983,1.278,.222,.070,.019,0xf5ebca);
      lamps.box(s*.526,.924,1.278,.145,.034,.019,0xeeae53);
    }
    m.box(0,.791,1.246,1.33,.092,.093,steel);w.box(0,.845,1.250,1.34,.031,.103,charcoal);
    // Body kits are batched into the shell, so the showroom and the track
    // use exactly the same geometry. Leave the cab centre clear for equipment.
    const ivory=0xffefca, ink=0x202727, amber=0xe46c24;
    function stripe(x,width,col){
      p.box(x,1.64,.1,width,.008,.61,col);
      p.box(x,1.122,.946,width,.009,.54,col,.18);
    }
    function spot(x,y,z,r){
      w.rod([x,y,z-.076],[x,y,z],r,ink,16);
      m.rod([x,y,z],[x,y,z+.016],r*.93,metal,16);
      lamps.rod([x,y,z+.016],[x,y,z+.021],r*.79,0xffdb82,16);
    }
    if(id===0){
      // Classic rally pickup, twin cream stripes, polished roll hoop.
      for(const s of [-1,1]){
        stripe(s*.139,.164,ivory);
        m.rod([s*.555,1.12,-.36],[s*.49,1.56,-.36],.038,metal,10);
        m.rod([s*.49,1.54,-.36],[s*.58,1.13,-1.03],.031,metal,10);
        m.rod([s*.49,1.56,-.36],[s*.41,1.61,-.36],.038,metal,10);
        spot(s*.168,.95,1.364,.114);
        p.box(s*.145,1.094,-1.248,.166,.052,.015,ivory);
      }
      m.rod([-.414,1.61,-.36],[.414,1.61,-.36],.038,metal,10);
    }else if(id===1){
      // Two-tone fastback with a louvred hatch and a ducktail.
      p.box(0,1.636,.1,1.09,.035,.67,ivory);
      p.box(0,1.37,-.7,1.08,.044,1.06,ink,-.486);
      for(let j=0;j<6;j++)w.box(0,1.566-j*.067,-.4-j*.13,1.015,.035,.106,0x41494b,-.23);
      for(const s of [-1,1]){
        const a=[s*.54,1.644,-.22],b=[s*.55,1.143,-1.19],c=[s*.63,1.143,-.29];
        p.face(a,b,c,[s,0,0],base);
        p.face(a,[s*.52,1.61,-.207],c,[s,0,0],edge);
        p.rod(a,b,.032,ivory,8);
        p.rod(c,b,.025,base,8);
        p.box(s*.695,1.01,.197,.012,.097,.76,ivory);
        p.box(s*.683,.805,.045,.052,.06,.75,base);
      }
      p.box(0,1.172,-1.185,1.32,.052,.124,ivory,.23);
      w.box(0,.723,1.27,1.45,.052,.22,ink);
    }else if(id===2){
      // Desert sprint truck, vented bonnet, tonneau and high rear wing.
      stripe(0,.39,ink);
      w.box(0,1.158,.897,.409,.081,.303,ink,.18);
      for(let i=0;i<4;i++)m.box(0,1.219-.012*i,.794+i*.066,.326,.012,.026,steel,.17);
      w.box(0,1.134,-.758,1.224,.035,.891,ink);
      for(const s of [-1,1]){
        stripe(s*.251,.036,ink);
        m.rod([s*.422,1.127,-.86],[s*.422,1.466,-1.147],.027,steel);
        m.rod([s*.422,1.127,-1.146],[s*.422,1.466,-1.147],.027,steel);
        p.box(s*.765,1.47,-1.135,.038,.181,.35,base,.12);
        for(let i=0;i<3;i++)p.box(s*.696,1.002,.01+i*.16,.01,.198,.083,ink,.39);
      }
      w.box(0,1.466,-1.134,1.53,.057,.301,ink,.14);
      p.box(0,1.50,-1.26,1.54,.031,.047,edge,.14);
      w.box(0,.729,1.265,1.55,.059,.207,ink);
      p.box(0,.702,1.316,1.55,.024,.115,base);
    }else if(id===3){
      // Expedition hardtop, roof basket, cargo and tubular front guard.
      p.box(0,1.35,-.73,1.154,.438,.928,shade);
      p.box(0,1.56,-.733,1.19,.069,.962,base);
      w.box(0,1.365,-1.2,1.01,.254,.023,ink);
      for(const s of [-1,1]){
        w.box(s*.58,1.365,-.725,.026,.255,.722,ink);
        p.box(s*.597,1.365,-.73,.024,.278,.047,base);
        m.rod([s*.515,1.6,-1.17],[s*.515,1.6,-.324],.03,steel);
        m.rod([s*.51,1.72,-1.17],[s*.51,1.72,-.324],.025,ink);
        for(const z of [-1.17,-.324])m.rod([s*.51,1.59,z],[s*.51,1.72,z],.024,ink);
        m.rod([s*.35,.781,1.314],[s*.35,1.157,1.39],.035,ink);
        spot(s*.18,1.021,1.39,.102);
        w.box(s*.674,.842,.07,.07,.11,.744,ink);
      }
      for(const z of [-1.17,-.324])m.rod([-.51,1.72,z],[.51,1.72,z],.025,ink);
      m.rod([-.37,1.157,1.39],[.37,1.157,1.39],.035,ink);
      for(let i=0;i<6;i++)m.box(0,1.625,-1.11+.145*i,1.02,.024,.045,ink);
      p.box(.214,1.711,-.765,.395,.15,.608,amber);
      for(const z of [-.95,-.58])w.box(.214,1.716,z,.407,.162,.042,ink);
      for(const x of [-.415,-.239])w.rod([x,1.703,-1.04],[x,1.703,-.49],.093,0x81795a,10);
    }
    // A restrained pattern of scratches on the two bed rails; deterministic across a whole match.
    for(let i=0;i<13;i++) {const s=i%2?1:-1,z=-1.145+.83*((i*37%47)/47),x=s*(.619+.024*(i%3));m.box(x,1.148,z,.005,.004,.014+.02*(i%3),i%3?0x918b73:0x747567);}
    const wear=rng(197+(Number(id)||0));
    for(let i=0;i<155;i++){const side=i%2?1:-1,z=-1.17+2.35*wear(),f=Math.pow(wear(),1.9),y=rocker(z)+.048+f*(top(z)-.072-rocker(z)-.048);
      const x=side*(.667+.024*((y-rocker(z))/(top(z)-.065-rocker(z)))+.0015);
      const len=.004+.040*Math.pow(wear(),2.2),thick=.002+.006*wear(),tilt=(wear()-.5)*.012;
      const vv=(h,d)=>[x,y+h,z+d];m.quad(vv(0,-len),vv(thick,.1*len),vv(tilt,len),vv(-thick,0),[side,0,0],wear()<.65?0xa29378:0x817766);
    }
    const paint=l.paint.clone();
    paint.emissiveIntensity=0;
    const shell=addBatch(body,p,paint);
    addBatch(body,m,l.hardware);addBatch(body,w,l.rubber);addBatch(body,glass,l.glass,false);addBatch(body,lamps,l.lamps,false);
    const pm=plate(T,id);if(pm){const plateMesh=new T.Mesh(new T.PlaneGeometry(.293,.085),pm);plateMesh.position.set(0,.778,-1.303);plateMesh.rotation.y=PI;body.add(plateMesh);}
    const flag=createFlag(T);flag.position.set(-.098,.878,-.844);body.add(flag);flag.visible=false;
    const turret=createTurret(T);group.add(turret);
    const shield=createShield(T);group.add(shield);
    const wd=[],springs=[],links=[],axles=[],libpart=parts(T);
    const movingMesh=g=>{const mesh=new T.Mesh(g,l.hardware);group.add(mesh);mesh.castShadow=false;mesh.receiveShadow=true;return mesh;};
    for(let i=0;i<4;i++){
      const side=Math.sign(offX[i]),carrier=new T.Group(),spinner=new T.Group();carrier.add(spinner);group.add(carrier);carrier.position.set(offX[i],.43,offZ[i]);
      const gs=tireGeo(T,side);for(let n=0;n<2;n++){const wheelMesh=new T.Mesh(gs[n],n?l.hardware:l.rubber);wheelMesh.castShadow=!n;wheelMesh.receiveShadow=true;spinner.add(wheelMesh);}
      wd.push({carrier,spinner});springs.push(movingMesh(libpart.spring));links.push(movingMesh(libpart.link));
    }
    axles.push(movingMesh(libpart.axle),movingMesh(libpart.axle));
    const roofCorners=[rear[2],rear[3],front[2],front[3]];
    const vis={T,group,body,shell,roofCorners,flag,shield,turret,paint,hitRemaining:0,wheels:wd,springs,links,axles,spin:0,tmpA:new T.Vector3(),tmpB:new T.Vector3(),dir:new T.Vector3(),up:new T.Vector3(0,1,0)};
    update(vis,{x:0,y:0,z:0,yaw:0,pitch:0,roll:0,steer:0,speed:0,wheelY:[.43,.43,.43,.43]},0,0,false,0);
    return vis;
  }
  function fit(v,mesh,a,b) {
    const d=v.dir.subVectors(b,a);const len=d.length();mesh.position.copy(a);mesh.scale.set(1,Math.max(.0001,len),1);if(len>1e-5)mesh.quaternion.setFromUnitVectors(v.up,d.multiplyScalar(1/len));
  }
  function impact(v,type) {
    v.paint.emissive.setHex(type==='trapmine'?0xff4419:0xff792e);
    v.hitRemaining=.68;
  }
  function update(v,s,dt,time,hasFlag,shieldCharge) {
    const body=v.body,a=v.tmpA,b=v.tmpB,wh=s.wheelY,speed=s.speed||0;
    v.group.position.set(s.x||0,s.y||0,s.z||0);v.group.rotation.y=s.yaw||0;
    body.rotation.set(-(s.pitch||0),0,s.roll||0,'ZXY');
    v.turret.visible=!!s.cannonReady;
    if(v.turret.visible){
      // The swivel follows the cabin, while its emitter uses the world-space bearing.
      v.turret.position.set(0,1.638,.105).applyQuaternion(body.quaternion);
      v.turret.rotation.y=Number.isFinite(s.turretYaw)?s.turretYaw-v.group.rotation.y:0;
    }
    v.spin=Number.isFinite(s.wheelSpin)?s.wheelSpin:(v.spin+speed*(dt||0)/.43)%TAU;
    for(let i=0;i<4;i++){
      const side=Math.sign(offX[i]),z=offZ[i],ys=wh&&Number.isFinite(wh[i])?wh[i]:.43;
      const w=v.wheels[i];w.carrier.position.set(offX[i],ys,z);w.carrier.rotation.y=i<2?(s.steer||0)*.46:0;
      const ix=i&~1,grade=wh?(wh[ix]-wh[ix+1])/1.64:0;
      w.carrier.rotation.z=Math.atan(grade);
      w.spinner.rotation.x=v.spin;
      // Lower joints sit inboard of the wheels: interpolate their height along the actual tilted axle.
      a.set(side*.703,ys+(side*.703-offX[i])*grade-.036,z);b.set(side*.477,.884,z+(i<2?-.138:.138)).applyQuaternion(body.quaternion);fit(v,v.springs[i],a,b);
      a.set(side*.67,ys+(side*.67-offX[i])*grade-.051,z);b.set(side*.346,.604,i<2?.13:-.13).applyQuaternion(body.quaternion);fit(v,v.links[i],a,b);
    }
    for(let i=0;i<2;i++){const ix=i*2,pa=v.wheels[ix].carrier.position,pb=v.wheels[ix+1].carrier.position,grade=(pa.y-pb.y)/1.64;
      a.set(.76,pa.y-.06*grade,pa.z);b.set(-.76,pb.y+.06*grade,pb.z);fit(v,v.axles[i],a,b);
    }
    v.flag.visible=!!hasFlag;if(hasFlag)v.flag.userData.animate(time||0,speed);
    v.shield.visible=!!hasFlag&&shieldCharge>0;
    if(v.shield.visible)v.shield.material.uniforms.charge.value=shieldCharge;
    v.hitRemaining=Math.max(0,v.hitRemaining-dt);
    v.paint.emissiveIntensity=1.7*(v.hitRemaining/.68)**2;
  }
  window.GarageTrucks={create,update,createFlag,impact};
})();
