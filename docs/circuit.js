/* Dockyard sprint. The asphalt, checkpoint normals and driving line share the same samples. */
(function(root){
  'use strict';
  const scale=1.65,n=260,bounds={x:92*scale,z:65*scale};
  const anchors=[
    [67,-12],[67,18],[61,34],[45,45],[28,42],[15,28],[1,27],[-14,44],
    [-34,52],[-57,46],[-74,33],[-76,17],[-63,6],[-46,12],[-25,7],
    [-24,-7],[-45,-16],[-65,-23],[-74,-38],[-64,-53],[-39,-57],
    [-18,-46],[0,-42],[20,-52],[41,-55],[59,-43],[67,-27]
  ];
  // Equal-distance samples keep the gates, kerbs and pickups evenly spaced on tight turns.
  const path=[];
  for(let i=0;i<anchors.length;i++){
    const at=k=>anchors[(i+k+anchors.length)%anchors.length];
    const [a,b,c,d]=[-1,0,1,2].map(at);
    for(let k=0;k<16;k++){
      const t=k/16,t2=t*t,t3=t2*t;
      const axis=j=>(2*t3-3*t2+1)*b[j]+(t3-2*t2+t)*(c[j]-a[j])*.5+
        (-2*t3+3*t2)*c[j]+(t3-t2)*(d[j]-b[j])*.5;
      path.push({x:axis(0)*scale,z:axis(1)*scale});
    }
  }
  path.push({...path[0]});
  let length=0,segment=1;
  path[0].s=0;
  for(let i=1;i<path.length;i++){
    length+=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z);
    path[i].s=length;
  }
  const line=Array.from({length:n},(_,i)=>{
    const s=i*length/n;
    while(path[segment].s<s)segment++;
    const a=path[segment-1],b=path[segment],t=(s-a.s)/(b.s-a.s);
    return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,i};
  });
  // Flat approaches leave room to land before each climb.
  const profile=[[0,0],[16,0],[36,10],[44,10],[63,0],[70,0],[84,6],[99,0],
    [111,0],[123,4],[136,0],[162,0],[187,14],[192,14],[214,0],[233,0],[244,4],[256,0],[n,0]];
  for(const p of line){
    const end=profile.findIndex(([i])=>i>p.i);
    const [start,y]=profile[end-1],[stop,top]=profile[end];
    p.y=y+(top-y)*(.5-.5*Math.cos(Math.PI*(p.i-start)/(stop-start)));
    const a=line[(p.i+n-1)%n],b=line[(p.i+1)%n],l=Math.hypot(b.x-a.x,b.z-a.z);
    p.dx=(b.x-a.x)/l;p.dz=(b.z-a.z)/l;
    p.width=6.9-.95*Math.exp(-((p.i-75)**2)/110)+.6*Math.cos(p.i*2*Math.PI/n);
  }
  for(const p of line)p.grade=(line[(p.i+1)%n].y-line[(p.i+n-1)%n].y)/(2*length/n);
  const gateStride=5,gates=line.filter(p=>p.i%gateStride===0);
  function offset(p,side,ahead=0){return {y:(p.y||0)+.02,x:p.x+p.dz*side+p.dx*ahead,z:p.z-p.dx*side+p.dz*ahead};}
  const grid=Array.from({length:4},(_,i)=>({...offset(line[0],i%2?2:-2,-2.5-Math.floor(i/2)*4),yaw:Math.atan2(line[0].dx,line[0].dz)}));
  const jumps=[[7,-2.1,1.8],[152,2.1,2.1],[224,-2.2,1.95]].map(([i,side,h])=>({
    ...offset(line[i],side),a:Math.atan2(line[i].dx,line[i].dz),w:5.4,l:9,h
  }));
  const obstacles=[[29,-4.7],[51,4.7],[91,4.8],[132,-4.6],[176,4.8],[207,-4.9],[240,4.7]]
    .map(([i,side])=>({...offset(line[i],side),r:.74,h:.72}));
  for(const j of jumps){
    const axis={...j,dx:Math.sin(j.a),dz:Math.cos(j.a)};
    for(const side of [-1.4,0,1.4])obstacles.push({...offset(axis,side,j.l/2+2.6),r:.69,h:.72,barrier:true});
  }
  // A capsule around each rail span closes the joints. The grid also serves shots and the camera.
  const rails=[],cells=new Map();
  const cellKey=(ix,iz)=>ix+iz*64;
  for(const side of [-1,1])for(const p of line){
    const q=line[(p.i+1)%n],a=offset(p,side*(p.width+.74)),b=offset(q,side*(q.width+.74));
    const dx=b.x-a.x,dz=b.z-a.z;
    const rail={x:a.x,z:a.z,dx,dz,squared:dx*dx+dz*dz,y:p.y,dy:q.y-p.y,h:1.04,r:.25,side,i:p.i};
    rails.push(rail);
    for(let ix=Math.floor((Math.min(a.x,b.x)-2)/10);ix<=Math.floor((Math.max(a.x,b.x)+2)/10);ix++)
      for(let iz=Math.floor((Math.min(a.z,b.z)-2)/10);iz<=Math.floor((Math.max(a.z,b.z)+2)/10);iz++){
        const key=cellKey(ix,iz);if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(rail);
      }
  }
  const empty=[];
  function nearRails(x,z){return cells.get(cellKey(Math.floor(x/10),Math.floor(z/10)))||empty;}
  function railContact(x,z,y,radius){
    let contact=null,depth=0;
    for(const rail of nearRails(x,z)){

      const t=Math.max(0,Math.min(1,((x-rail.x)*rail.dx+(z-rail.z)*rail.dz)/rail.squared));
      if(y>rail.y+t*rail.dy+rail.h)continue;
      const dx=x-rail.x-t*rail.dx,dz=z-rail.z-t*rail.dz,limit=radius+rail.r,d2=dx*dx+dz*dz;
      if(d2>=limit*limit)continue;
      const d=Math.sqrt(d2);
      if(limit-d>depth){
        depth=limit-d;
        const len=Math.sqrt(rail.squared);
        contact={depth,nx:d>1e-6?dx/d:-rail.side*rail.dz/len,nz:d>1e-6?dz/d:rail.side*rail.dx/len};
      }
    }
    return contact;
  }
  function nearest(x,z){
    let index=0,distance=Infinity;
    for(const p of line){
      const d=(p.x-x)**2+(p.z-z)**2;
      if(d<distance){index=p.i;distance=d;}
    }
    return line[index];
  }
  // Use the two cross sections of the road strip, including its outside shoulder.
  const strips=new Map();
  for(const p of line){
    for(let ix=Math.floor((p.x-15)/10);ix<=Math.floor((p.x+15)/10);ix++)
      for(let iz=Math.floor((p.z-15)/10);iz<=Math.floor((p.z+15)/10);iz++){
        const key=cellKey(ix,iz);
        if(!strips.has(key))strips.set(key,[]);
        strips.get(key).push(p);
      }
  }
  function roadAt(x,z,field,dx,dz){
    for(const p of strips.get(cellKey(Math.floor(x/10),Math.floor(z/10)))||empty){
      const a=(x-p.x)*p.dx+(z-p.z)*p.dz;
      if(a<0)continue;
      const q=line[(p.i+1)%n],b=(q.x-x)*q.dx+(q.z-z)*q.dz;
      if(b<=0)continue;
      const t=a/(a+b),w=p.width+(q.width-p.width)*t;
      const side=Math.abs((x-p.x)*p.dz-(z-p.z)*p.dx);
      if(side>w+1.55)continue;
      // Blend the road tangents across the strip so the camera never steps
      // between discrete grades, even when driving off the centre line.
      if(field==='grade')return (b*p.grade*(p.dx*dx+p.dz*dz)+a*q.grade*(q.dx*dx+q.dz*dz))/(a+b);
      return field==='surface'?(side<w?'rubber':'gravel'):p.y+(q.y-p.y)*t;
    }
    return field==='surface'?'gravel':0;
  }
  function slope(x,z,dx,dz){return roadAt(x,z,'grade',dx,dz);}
  function rampHeight(x,z){
    for(const j of jumps){
      const dx=x-j.x,dz=z-j.z;
      if(Math.abs(dx)>6||Math.abs(dz)>6)continue;
      const c=Math.cos(j.a),s=Math.sin(j.a),t=(dx*s+dz*c)/j.l+.5;
      if(t>=0&&t<=1&&Math.abs(dx*c-dz*s)<=j.w/2)return j.h*t*t;
    }
    return 0;
  }
  function height(x,z){return rampHeight(x,z)||roadAt(x,z,'height');}
  function surface(x,z){return rampHeight(x,z)>.003?'wood':roadAt(x,z,'surface');}
  // Each sector has three separated positions, clear of the ramps and tyre rows.
  const pickups=[18,49,81,114,141,174,205,240].map((i,id)=>{
    const spots=[0,5,-5].map((shift,k)=>{
      const p=offset(line[i+shift],((id+k)%3-1)*2.25);
      return {...p,y:height(p.x,p.z)};
    });
    return {...spots[0],spots,slot:0,id,type:id%2?'cannon':'boost'};
  });
  function build(T,scene){
    const group=new T.Group();scene.add(group);
    const sky=document.createElement('canvas');sky.width=2;sky.height=256;
    const brush=sky.getContext('2d'),gradient=brush.createLinearGradient(0,0,0,256);
    gradient.addColorStop(0,'#527c93');gradient.addColorStop(.63,'#c7c6b8');gradient.addColorStop(1,'#e3bd98');
    brush.fillStyle=gradient;brush.fillRect(0,0,2,256);
    scene.background=new T.CanvasTexture(sky);scene.background.colorSpace=T.SRGBColorSpace;scene.fog=new T.FogExp2(0xcabda9,.0038);
    group.add(new T.HemisphereLight(0xffe6c6,0x697880,1.5));
    const key=new T.DirectionalLight(0xffd69a,2.4);key.position.set(-160,175,-102);key.castShadow=true;
    Object.assign(key.shadow.camera,{left:-175,right:175,top:155,bottom:-155,near:.5,far:500});key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0003;group.add(key);
    const boxGeo=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(.5,.5,1,18),port=new T.Group(),obj=new T.Object3D();
    let items=new Map();
    function part(x,y,z,w,h,d,color,yaw=0,geo=boxGeo,pitch=0){
      if(!items.has(geo))items.set(geo,[]);
      obj.position.set(x,y,z);obj.rotation.set(pitch,yaw,0,'YXZ');obj.scale.set(w,h,d);obj.updateMatrix();
      items.get(geo).push([obj.matrix.clone(),color]);
    }
    const vertices=[],colors=[],uvs=[];
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d'),grain=ctx.createImageData(256,256);
    let seed=3415;
    for(let i=0;i<grain.data.length;i+=4){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const v=183+(seed>>>26);
      grain.data.set([v,v,v,255],i);
    }
    ctx.putImageData(grain,0,0);
    const texture=new T.CanvasTexture(canvas);texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
    function quad(a,b,c,d,color){
      const tint=new T.Color(color);
      for(const v of [a,b,c,a,c,d]){vertices.push(v.x,v.y||.02,v.z);uvs.push(v.x*.21,v.z*.21);colors.push(tint.r,tint.g,tint.b);}
    }

    for(let i=0;i<n;i++){
      const p=line[i],q=line[(i+1)%n];
      quad(offset(p,-p.width),offset(q,-q.width),offset(q,q.width),offset(p,p.width),0x414d55);
      for(const side of [-1,1])quad(offset(p,side*p.width),offset(q,side*q.width),offset(q,side*(q.width+.42)),offset(p,side*(p.width+.42)),i%2?0xe6ddc9:0xcf573c);
      for(const side of [-1,1]){
        const margin=(point,d)=>offset(point,side*(point.width+d));
        quad(margin(p,.42),margin(q,.42),margin(q,1.55),margin(p,1.55),0x777d78);
      }
      if(i%4===2){
        const dash=(v,d)=>({...offset(v,d),y:v.y+.04});
        const mid={x:(p.x+q.x)/2,z:(p.z+q.z)/2,y:(p.y+q.y)/2,dx:p.dx,dz:p.dz};
        quad(dash(p,-.07),dash(mid,-.07),dash(mid,.07),dash(p,.07),0xcac8b5);
      }
      if(p.y||q.y)for(const side of [-1,1]){
        const a=offset(p,side*(p.width+1.55)),b=offset(q,side*(q.width+1.55));
        quad(a,b,{...b,y:b.y-.68},{...a,y:a.y-.68},0x98513c);
        if(i%4===0&&p.y>.65){
          const pier=offset(p,side*(p.width-.25));
          part(pier.x,p.y/2-.2,pier.z,1.1,p.y-.4,1.5,0x737f80,Math.atan2(p.dx,p.dz));
          part(pier.x,p.y-.48,pier.z,3.8,.56,1.8,0x485a60,Math.atan2(p.dx,p.dz));
        }
      }
    }

    for(const j of jumps){
      const p={...j,dx:Math.sin(j.a),dz:Math.cos(j.a)};
      const corner=(s,t)=>({...offset(p,s,(t-.5)*j.l),y:.05+j.h*t*t});
      const foot=v=>({...v,y:.025});
      for(let k=0;k<12;k++){
        const a=k/12,b=(k+1)/12;
        quad(corner(-j.w/2,a),corner(-j.w/2,b),corner(j.w/2,b),corner(j.w/2,a),k%2?0xc3945e:0xbe8d56);
        for(const side of [-1,1]){
          const edge=side*j.w/2,va=corner(edge,a),vb=corner(edge,b);
          quad(foot(va),va,vb,foot(vb),0x6a573f);
          const lipA=corner(edge-side*.10,a),lipB=corner(edge-side*.10,b);
          for(const pt of [lipA,lipB,va,vb])pt.y+=.012;
          quad(lipA,lipB,vb,va,k%3===0?0x323d40:0xf7c569);
        }
      }
      // Paint follows the curved launch surface. Leave the landing side plain.
      const ink=(x,t)=>{const v=corner(x,t);v.y+=.028;return v;};
      for(const t of [.34,.59])for(const sign of [-1,1]){
        const edge=sign*j.w*.27;
        quad(ink(edge,t),ink(0,t+.105),ink(0,t+.183),ink(edge,t+.078),0xfff0cc);
      }
      const half=j.w*.46;
      quad(ink(-half,.936),ink(-half,.974),ink(half,.974),ink(half,.936),0xfff0cc);
      const left=corner(-j.w/2,1),right=corner(j.w/2,1);
      quad(foot(left),left,right,foot(right),0x74624b);
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
    const road=new T.Mesh(geo,new T.MeshStandardMaterial({map:texture,vertexColors:true,side:T.DoubleSide,roughness:.93}));road.receiveShadow=true;group.add(road);
    for(const o of obstacles)for(let k=0;k<2;k++)part(o.x,height(o.x,o.z)+.18+k*.35,o.z,o.r*2,.33,o.r*2,k?0x383c3e:0xc77a39,0,cyl);
    // Tapered rubber traces pick out the late apex on the harder bends.
    const marks=[];
    for(const start of [19,40,52,98,112,132,165,190,235]){
      for(const lane of [-.77,.77]){
        for(let i=0;i<6;i++){
          const a=line[start+i],b=line[start+i+1],drift=Math.sin(Math.PI*i/7)*1.5;
          const u=offset(a,lane+drift),v=offset(b,lane+Math.sin(Math.PI*(i+1)/7)*1.5);
          const m=offset(a,lane+drift+.19),k=offset(b,lane+Math.sin(Math.PI*(i+1)/7)*1.5+.19);
          for(const pt of [u,v,k,u,k,m])marks.push(pt.x,pt.y+.013,pt.z);
        }
      }
    }
    const marksGeo=new T.BufferGeometry();marksGeo.setAttribute('position',new T.Float32BufferAttribute(marks,3));
    group.add(new T.Mesh(marksGeo,new T.MeshBasicMaterial({color:0x273033,transparent:true,opacity:.32,depthWrite:false,side:T.DoubleSide})));
    const p=line[0],yaw=Math.atan2(p.dx,p.dz);
    for(let i=0;i<16;i++)for(let row=0;row<2;row++){
      const v=offset(p,(i-7.5)*.8,(row-.5)*.65);part(v.x,.052,v.z,.8,.03,.65,(i+row)%2?0xf9eed2:0x232b30,yaw);
    }
    for(const s of [-8.35,8.35]){const v=offset(p,s);part(v.x,3.3,v.z,.45,6.6,.65,0xaf583a,yaw);}
    part(p.x,6.5,p.z,17.1,1.38,.7,0x313d44,yaw);
    for(let i=-2;i<=2;i++){const v=offset(p,i*1.35);part(v.x,6.46,v.z-.4,.85,.3,.85,0xf6c776,yaw);}
    // Shared silhouettes are batched with the track furniture, including diagonal crane bracing.
    function beam(a,b,w,d,color){
      const start=new T.Vector3(...a),end=new T.Vector3(...b),dir=end.clone().sub(start);
      obj.position.copy(start).addScaledVector(dir,.5);
      obj.scale.set(w,dir.length(),d);
      obj.quaternion.setFromUnitVectors(up,dir.normalize());obj.updateMatrix();
      items.get(boxGeo).push([obj.matrix.clone(),color]);
    }
    const up=new T.Vector3(0,1,0);
    let scenery=group;
    const signs=new Map();
    function sign(message,x,y,z,w,h,yaw,face='#274449',ink='#fff2ca'){
      const key=message+face+ink;
      if(!signs.has(key)){
        const cv=document.createElement('canvas');cv.width=512;cv.height=112;
        const c=cv.getContext('2d');c.fillStyle=face;c.fillRect(0,0,512,112);
        c.strokeStyle=ink;c.lineWidth=3;c.strokeRect(5,5,502,102);c.fillStyle=ink;c.textBaseline='middle';
        c.textAlign='center';c.font='bold 69px Arial, sans-serif';
        const logo=document.querySelector('img.brand');
        if(message==='FLAGHAUL RC'&&logo?.naturalWidth)c.drawImage(logo,26,18,460,76);
        else c.fillText(message,256,59,480);
        const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
        signs.set(key,new T.MeshStandardMaterial({map,roughness:.7,side:T.DoubleSide}));
      }
      const m=new T.Mesh(new T.PlaneGeometry(w,h),signs.get(key));m.rotation.y=yaw;m.position.set(x,y,z);scenery.add(m);
    }
    const gantryFace=offset(p,0,-.4);
    sign('СТАРТ  /  ФИНИШ',gantryFace.x,6.52,gantryFace.z,12.4,1.28,yaw+Math.PI);
    const reverseFace=offset(p,0,.4);
    sign('FLAGHAUL RC',reverseFace.x,6.52,reverseFace.z,8.2,1.28,yaw,'#17201f','#ffda35');
    for(const rail of rails){
      const x=rail.x+rail.dx*.5,z=rail.z+rail.dz*.5,angle=Math.atan2(rail.dx,rail.dz),span=Math.sqrt(rail.squared);
      const entry=line[(rail.i+n-2)%n],exit=line[(rail.i+2)%n];
      const corner=Math.abs(entry.dx*exit.dz-entry.dz*exit.dx)>.43;
      const strip=(y,w,h,color)=>part(x,rail.y+rail.dy/2+y,z,w,h,Math.hypot(span,rail.dy)+.12,color,angle,boxGeo,-Math.atan2(rail.dy,span));
      if(corner){
        const paint=rail.i%4<2?0xc46540:0xe8e3cc;
        strip(.27,.5,.54,paint);
        strip(.72,.34,.48,paint);
        strip(.99,.38,.09,0xdfd7bd);
      }else{
        part(rail.x,rail.y+.5,rail.z,.26,.99,.25,0x596669,angle);
        strip(.51,.37,.22,0x909fa3);
        strip(.89,.41,.25,0xb7c4c6);
        if(rail.i%3===0)part(rail.x,rail.y+.94,rail.z,.47,.12,.19,0xe7b45b,angle);
      }
    }
    for(const i of [18,38,51,98,111,132,142,164,188,209,234,248]){
      const here=line[i],next=line[(i+5)%n],turn=here.dz*next.dx-here.dx*next.dz;
      const side=turn>0?-1:1,angle=Math.atan2(here.dx,here.dz);
      const v=offset(here,side*(here.width+1.6));
      for(const gap of [-1.4,1.4]){
        const post=offset(here,side*(here.width+1.6)+gap);part(post.x,here.y+1.44,post.z,.14,2.88,.14,0x58676b);
      }
      part(v.x,here.y+2.47,v.z,3.55,1.06,.22,0x2d3a3b,angle);
      const face=offset(here,side*(here.width+1.6),-.13);
      sign(turn>0?'❮  ❮':'❯  ❯',face.x,here.y+2.47,face.z,3.4,.95,angle+Math.PI,'#303b40','#ffe27d');
    }
    const mat=new T.MeshStandardMaterial({roughness:.8});
    function flush(parent){
      for(const [shape,list] of items){
        const mesh=new T.InstancedMesh(shape,mat,list.length);
        list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c));});
        mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);
      }
      items=new Map();
    }
    for(let i=0;i<n;i+=13){
      const p=line[i],yaw=Math.atan2(p.dx,p.dz),side=i%2?1:-1;
      const lamp=offset(p,side*(p.width+2)),head=offset(p,side*(p.width+.65));
      part(lamp.x,(p.y+8)/2,lamp.z,.21,p.y+8,.21,0x59696e);
      part(head.x,p.y+8,head.z,3.2,.22,.38,0x435258,yaw);
      part(head.x,p.y+7.86,head.z,2.4,.15,.36,0xffdeb3,yaw);
    }
    flush(group);
    scenery=port;
    function container(x,y,z,color,len=11.6){
      const h=3.65,wide=4.4;
      part(x,y+h/2,z,len,h,wide,color);
      for(const side of [-1,1]){
        for(let r=-len/2+.5;r<len/2-.2;r+=.56)part(x+r,y+h/2,z+side*2.22,.10,h-.45,.11,color);
        for(const e of [-1,1])part(x+e*(len/2-.13),y+h/2,z+side*2.23,.23,h,.19,0x495b58);
        for(const yy of [.17,h-.17])part(x,y+yy,z+side*2.24,len,.13,.14,color);
        const door=x+side*(len/2+.035);
        for(const dz of [-1.48,-.58,.58,1.48]){part(door,y+h/2,z+dz,.12,h-.4,.10,0xa7aea0);
          part(door+side*.08,y+1.22,z+dz+.1,.12,.11,.34,0x424e50);}
      }
    }
    const cargo=[0x476d71,0xab553e,0x697f82,0xaf8142,0x41586a];
    // The west quay has a container apron, the rear boundary has scattered stacks and open bays.
    for(let i=0;i<11;i++){
      const x=-76+i*14;
      if(i===4||i===8)continue;
      container(x,0,-76,cargo[i%5]);if(i%3!==1)container(x,3.65,-76,cargo[(i+2)%5]);
      if(i%4===0)container(x,7.3,-76,cargo[(i+1)%5]);
    }
    for(let i=0;i<9;i++){
      const z=-55+i*13;container(-96,0,z,cargo[(i+1)%5]);
      if(i%3!==2)container(-96,3.65,z,cargo[(i+3)%5]);
    }
    for(const [x,z,count] of [[-10,-9,2],[4,-9,1],[-8,-15,2],[6,-15,2],[-46,30,1],[-60,29,2],[-54,34,1],[-50,-37,3],[-37,-34,2],[5,11,2],[12,-22,2]]){
      for(let k=0;k<count;k++)container(x,k*3.65,z,cargo[(count+k+2)%5]);
    }
    // Loading bays beyond the start straight, visible on the approach from above.
    for(let i=0;i<8;i++){
      const z=-55+i*14;
      for(const dz of [-5,5])part(106,0,z+dz,34,.04,.22,0xe3dbc1);
      if(i===2||i===6)continue;
      container(99,0,z,cargo[(i+2)%5]);
      if(i%3===0)container(99,3.65,z,cargo[i%5]);
      if(i%2===1)container(113,0,z,cargo[(i+4)%5]);
    }
    // A real water edge behind the loading apron; the freighter's hull narrows at both ends.
    const slab=document.createElement('canvas');slab.width=slab.height=512;
    const pavement=slab.getContext('2d');pavement.drawImage(canvas,0,0,512,512);
    for(let i=0;i<60;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;const x=seed%512,y=(seed>>>9)%512,r=8+(seed>>>18)%65;
      const stain=pavement.createRadialGradient(x,y,0,x,y,r);stain.addColorStop(0,'rgba(49,54,52,.16)');stain.addColorStop(1,'rgba(67,66,59,0)');
      pavement.fillStyle=stain;pavement.fillRect(x-r,y-r,2*r,2*r);
    }
    pavement.strokeStyle='#878a81';pavement.lineWidth=2;
    pavement.beginPath();pavement.moveTo(0,0);pavement.lineTo(512,0);pavement.moveTo(0,256);pavement.lineTo(512,256);
    pavement.moveTo(1,0);pavement.lineTo(1,256);pavement.moveTo(270,256);pavement.lineTo(270,512);pavement.stroke();
    const slabs=new T.CanvasTexture(slab);slabs.wrapS=slabs.wrapT=T.RepeatWrapping;
    slabs.repeat.set(28,16);slabs.colorSpace=T.SRGBColorSpace;slabs.anisotropy=4;
    const apron=new T.Mesh(new T.PlaneGeometry(315,182),new T.MeshStandardMaterial({map:slabs,color:0xbbbab0,roughness:.93}));
    apron.rotation.x=-Math.PI/2;apron.position.set(0,-.055,-23);apron.receiveShadow=true;port.add(apron);
    // Carry the sea beyond the aerial camera's frustum, under the entire quay.
    const sea=new T.Mesh(new T.PlaneGeometry(1500,1500),new T.MeshStandardMaterial({color:0x356475,roughness:.65}));
    sea.rotation.x=-Math.PI/2;sea.position.y=-.14;sea.receiveShadow=true;port.add(sea);
    part(0,-1,-23,315,1.72,182,0x6a7777);
    for(let i=0;i<114;i++){
      const x=(i*67%222)-111,z=69+((i*29+i*i*17)%97);
      part(x,.014,z,1.8+i%6,.018,.1+(i%4)*.06,i%3?0x729b9d:0xacc5bf,.08);
    }
    for(let x=-108;x<=108;x+=5){
      part(x,.12,67.1,4.95,.49,1.0,0x797f76);
      if(x%3===0){part(x,.55,66.8,.7,.8,.7,0x383e40,0,cyl);part(x,1,66.8,.97,.16,.97,0x565249,0,cyl);}
    }
    const hull=[],hullColors=[];
    const stations=[[-60,0],[-52,5.7],[-40,8.0],[30,8.0],[46,6.8],[58,2.4],[60,0]];
    function plate(a,b,c,d,colour){
      const col=new T.Color(colour);
      for(const v of [a,b,c,a,c,d]){hull.push(...v);hullColors.push(col.r,col.g,col.b);}
    }
    for(let i=1;i<stations.length;i++){
      const [x0,w0]=stations[i-1],[x1,w1]=stations[i];
      for(const side of [-1,1]){
        const edge=(x,w,y,flare)=>[x+14,y,85+side*w*flare];
        for(const [lo,hi,scale0,scale1,color] of [[-.35,1.35,.76,.93,0xad5945],[1.35,6.4,.93,1,0x294952],[6.4,6.74,1,1,0xd3c7a2]]){
          plate(edge(x0,w0,lo,scale0),edge(x1,w1,lo,scale0),edge(x1,w1,hi,scale1),edge(x0,w0,hi,scale1),color);
        }
      }
      plate([x0+14,6.72,85-w0],[x1+14,6.72,85-w1],[x1+14,6.72,85+w1],[x0+14,6.72,85+w0],0x75837a);
    }
    const hg=new T.BufferGeometry();hg.setAttribute('position',new T.Float32BufferAttribute(hull,3));hg.setAttribute('color',new T.Float32BufferAttribute(hullColors,3));hg.computeVertexNormals();
    const vessel=new T.Mesh(hg,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.76}));port.add(vessel);
    for(let x=-25;x<=41;x+=3.8){
      part(x,3.8,77.01,.07,4.7,.1,0x405961);
      if(Math.round(x)%2===0)part(x,5.65,76.94,.5,.5,.18,0x1d343b,0,cyl);
    }
    for(const x of [-18,7,30]){
      part(x,6.12,76.95,1.3,.16,.12,0xdbd3ba);
      beam([x,6.7,77.1],[x-3,1.05,67],.105,.105,0x605e50);
    }
    for(const x of [-69,-30,10,49,84]){
      for(let j=0;j<7;j++)part(x+j*.30,.055,65.85,.17,.025,1.12,0xbc954e,-.48);
    }
    // A tank farm and transfer pipe give the back straight its own skyline.
    for(const x of [-37,-24,-11]){
      for(const [y,h,r,col] of [[4.8,9.6,4.85,0xbdc1b6],[1.0,.38,4.91,0x5b7978],[8.65,.23,4.92,0x658383],[9.69,.2,5.02,0xd1d2c4]])
        part(x,y,-86,r*2,h,r*2,col,0,cyl);
      for(let j=0;j<9;j++){const a=j*Math.PI*2/9;
        part(x+4.68*Math.cos(a),10.2,-86+4.68*Math.sin(a),.09,1,.09,0x8e8257);
        const b=(j+1)*Math.PI*2/9;
        beam([x+4.68*Math.cos(a),10.68,-86+4.68*Math.sin(a)],[x+4.68*Math.cos(b),10.68,-86+4.68*Math.sin(b)],.1,.1,0x988c60);
      }
    }
    beam([-48,4.2,-79],[32,4.2,-79],.6,.6,0x82918b);
    sign('СЕВЕР',50,4.85,77.13,8,1.6,Math.PI,'#294952','#e1dfc7');
    for(let i=0;i<5;i++)for(let row=0;row<2;row++){
      const x=-21+i*12,z=82.3+row*5.2;
      container(x,6.74,z,cargo[(i+row)%5]);if((i+row)%3!==1)container(x,10.39,z,cargo[(i+2)%5]);
    }
    for(let deck=0;deck<3;deck++){
      const y=8.1+deck*2.6;
      part(48,y,85,11-deck,2.65,9.7,0xe4ddca);
      part(48,y+1.33,85,12-deck,.26,10.7,0x667776);
      for(let i=0;i<6;i++)part(44.6+i*1.35,y+.3,80.12,1.03,.82,.16,0x344c55);
    }
    part(44,16,85,2.45,3.6,2.7,0xac6749);part(44,17.9,85,2.6,.6,2.85,0x333e41);
    part(51,17,85,.22,8,.22,0xa8afa3);
    const radar=new T.Mesh(boxGeo,new T.MeshStandardMaterial({color:0xe1d6b8}));radar.scale.set(3.2,.22,.46);radar.position.set(51,19.7,85);port.add(radar);
    group.userData.animate=t=>{radar.rotation.y=t*.85;};
    function crane(x,z){
      const rust=0xaa6649,steel=0x5b6561;
      for(const dx of [-5,5])for(const dz of [-3.6,3.6]){
        part(x+dx,.65,z+dz,2,1.3,2.5,steel);
        beam([x+dx,.8,z+dz],[x+dx*.7,15,z+dz*.7],.68,.7,rust);
      }
      for(const dx of [-3.5,3.5]){
        beam([x+dx,15,z-2.6],[x+dx,15,z+2.6],.6,.54,rust);
        beam([x+dx,15,z-2.4],[x+dx,27,z+1.9],.56,.54,rust);
        beam([x+dx,27,z+1.9],[x+dx,18,z+20],.18,.18,steel);
        for(let j=0;j<6;j++){
          const a=z-7+j*4.5;
          for(const y of [15.5,17.4])beam([x+dx,y,a],[x+dx,y,a+4.5],.29,.34,rust);
          beam([x+dx,15.5,a],[x+dx,17.4,a+2.25],.21,.21,rust);
          beam([x+dx,17.4,a+2.25],[x+dx,15.5,a+4.5],.21,.21,rust);
        }
      }
      part(x,16.9,z-7,8,2.2,3.8,steel);part(x+3.6,14.4,z+.9,2.5,2.4,3.4,0xd8b97c);
      part(x+3.6,14.8,z-.83,1.98,.84,.12,0x365966);
      part(x,16,z+12,7.5,.65,1.6,0x414f51);
      for(const dx of [-2.7,2.7])beam([x+dx,15.8,z+12],[x+dx,9.6,z+12],.06,.06,0x354347);
      part(x,9.5,z+12,6.4,.38,1.2,0xc2904e);
    }
    crane(61,62);crane(-19,62);
    // Sawtooth workshop, loading doors and a compact pit lane in the infield.
    const wx=31,wz=2;
    part(wx,3.2,wz,14,6.4,24,0x7d9191);
    for(let z=-9;z<=12;z+=.65)part(wx+7.05,3.5,z,.12,5.75,.12,0x708485);
    for(let bay=0;bay<3;bay++){
      const z=wz-8+bay*8;
      part(wx+7.19,2.25,z,.2,4.5,5.45,0x3c5056);
      for(let j=0;j<9;j++)part(wx+7.33,.4+j*.44,z,.12,.38,4.95,0x9ba6a2);
      part(wx+7.2,5.05,z,2.2,.22,6.6,0xc2bca9);
      part(wx,6.6,z,14.5,.32,8.15,0x475c63);
      part(wx,7.5,z-2.7,12.9,1.75,1.5,0xaebbb4);
      for(let j=0;j<7;j++)part(wx-5.3+j*1.75,7.52,z-3.49,1.5,1.12,.12,0x526c75);
      for(const dz of [-3,3]){part(wx+7.9,.65,z+dz,.38,1.3,.38,0xe2b561,0,cyl);part(wx+7.9,.9,z+dz,.4,.26,.4,0x39464a,0,cyl);}
    }
    // The infield shed is seen from both halves of the loop.
    for(let i=0;i<8;i++){
      const z=wz-10.4+i*3;
      part(wx-7.06,4.2,z,.17,2.4,2.6,0xc0c3b6);
      part(wx-7.18,4.24,z,.09,2.08,2.28,0x405e69);
      part(wx-7.23,4.24,z,.1,2.1,.09,0x98a39a);
    }
    for(const z of [-8,12]){
      part(wx-7.44,2.95,z,.25,5.9,.25,0x587072);
      part(wx-7.4,1.3,z+2,.16,2.6,1.6,0x4c6164);
      part(wx-7.53,1.6,z+2.55,.09,.13,.32,0xdedbc8);
    }
    sign('04  /  СКЛАД',wx-7.18,5.98,wz,6.6,.86,-Math.PI/2);
    // Harbour control above the return straight, with wraparound bridge windows.
    const towerX=86,towerZ=-21;
    part(towerX,3.8,towerZ,5.5,7.6,5.5,0xa7a696);
    part(towerX,8.05,towerZ,9.3,.65,8.7,0x426064);
    part(towerX,9.55,towerZ,8.2,2.65,7.6,0x527581);
    for(const dx of [-4,0,4])for(const dz of [-3.8,3.8])part(towerX+dx,9.55,towerZ+dz,.21,2.7,.22,0xc7c8bb);
    for(const dx of [-4.12,4.12])for(const dz of [-1.4,1.4])part(towerX+dx,9.55,towerZ+dz,.22,2.7,.21,0xc7c8bb);
    part(towerX,11.02,towerZ,9.3,.4,8.7,0xc8c9bc);
    part(towerX+1.6,13.4,towerZ,.16,4.7,.16,0x454e50);
    sign('VTS  07',towerX-2.79,6.3,towerZ,3.8,1.2,-Math.PI/2);
    for(let z=6;z<40;z+=7){
      part(87,2.6,z,.16,5.2,.16,0x52605f);
      beam([87,2.4,z],[87,5.18,z+7],.08,.08,0x738685);
      part(87,5.2,z+3.45,.14,.12,7.1,0x52605f);
      part(87,2.38,z+3.45,.14,.12,7.1,0x738685);
    }
    sign('ДОК  04',wx+7.12,5.88,wz,7,.98,Math.PI/2);
    part(44,.015,2,12,.06,28,0x888d86);
    for(let i=0;i<7;i++)part(48.5,.059,-10+i*4,.2,.025,1.95,0xe3cc8c);
    function forklift(x,z){
      part(x,1.1,z,2.35,1.25,3.28,0xd49b3c);part(x,1.62,z+.15,1.65,.42,1.75,0x3e494b);
      for(const dx of [-1.11,1.11])for(const dz of [-1.06,1.06]){
        const wheel=new T.Vector3(x+dx,.61,z+dz);
        obj.position.copy(wheel);obj.rotation.set(0,0,Math.PI/2);obj.scale.set(1.13,.37,1.13);obj.updateMatrix();
        items.get(cyl).push([obj.matrix.clone(),0x323d3e]);
        part(x+dx*.78,2.4,z+dz*.71,.12,1.7,.12,0x405253);
      }
      part(x,3.35,z,2.1,.2,2.1,0xe0b75d);
      for(const dx of [-.77,.77]){part(x+dx,1.65,z-1.81,.16,3.3,.24,0x354247);part(x+dx,.25,z-2.6,.21,.13,1.85,0x49575a);}
    }
    forklift(44,7);forklift(-17,58);
    for(let k=0;k<8;k++){
      const x=43+k%3*2.2,z=-7+Math.floor(k/3)*2.1;
      part(x,.94,z,1.95,1.8,1.85,0xbd9769);
      for(const dx of [-.66,.66])part(x+dx,.96,z, .13,1.85,1.89,0x6a705e);
    }
    flush(port);
    port.scale.set(scale,1,scale);group.add(port);
    return group;
  }
  root.GarageCircuit={bounds,grid,gates,line,length,rails,railContact,nearest,slope,build,height,surface,jumps,obstacles,pickups,walls:[],crossings:[],spawn:{x:0,z:0},ceiling:()=>Infinity};
})(typeof window==='undefined'?globalThis:window);
