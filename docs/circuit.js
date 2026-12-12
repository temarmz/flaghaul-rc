/* Dockyard sprint. The asphalt, checkpoint normals and driving line share the same samples. */
(function(root){
  'use strict';
  const n=64,width=6.4,bounds={x:76,z:58};
  function curve(t){return {x:49*Math.cos(t)+7*Math.cos(2*t)+11*Math.max(0,-Math.cos(t))**8*Math.exp(-6*Math.sin(t)**2),z:33*Math.sin(t)+5*Math.sin(3*t)+3*Math.cos(2*t)};}
  const line=Array.from({length:n},(_,i)=>{
    const t=i*2*Math.PI/n,p=curve(t),a=curve(t-.001),b=curve(t+.001);
    const len=Math.hypot(b.x-a.x,b.z-a.z);
    return {...p,dx:(b.x-a.x)/len,dz:(b.z-a.z)/len};
  });
  const gates=line.filter((_,i)=>i%4===0);
  function offset(p,side,ahead=0){return {x:p.x+p.dz*side+p.dx*ahead,z:p.z-p.dx*side+p.dz*ahead};}
  const grid=Array.from({length:4},(_,i)=>({...offset(line[0],i%2?2:-2,-2.5-Math.floor(i/2)*4),yaw:Math.atan2(line[0].dx,line[0].dz)}));
  const jumps=[[11,-2.8],[36,2.7]].map(([i,side])=>({...offset(line[i],side),a:Math.atan2(line[i].dx,line[i].dz),w:4.8,l:8.5,h:1.55}));
  const obstacles=[[7,4.9],[21,-4.8],[22,-4.9],[45,4.8],[51,-4.8]].map(([i,side])=>({...offset(line[i],side),r:.72,h:.7}));
  function height(x,z){
    for(const j of jumps){
      const dx=x-j.x,dz=z-j.z,c=Math.cos(j.a),s=Math.sin(j.a),t=(dx*s+dz*c)/j.l+.5;
      if(t>=0&&t<=1&&Math.abs(dx*c-dz*s)<=j.w/2)return j.h*t*t;
    }
    return 0;
  }
  function surface(x,z){
    if(height(x,z)>.003)return 'wood';
    for(let i=0;i<n;i++){
      const p=line[i],q=line[(i+1)%n],dx=q.x-p.x,dz=q.z-p.z;
      const t=Math.max(0,Math.min(1,((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz)));
      if((x-p.x-dx*t)**2+(z-p.z-dz*t)**2<width*width)return 'rubber';
    }
    return 'gravel';
  }
  const pickups=[3,9,15,20,26,32,38,43,49,54,59,62].map((i,id)=>{
    const p=offset(line[i],(id%3-1)*2.1);
    return {...p,id,type:id%2?'cannon':'boost',y:height(p.x,p.z)};
  });
  function build(T,scene){
    const group=new T.Group();scene.add(group);
    const sky=document.createElement('canvas');sky.width=2;sky.height=256;
    const brush=sky.getContext('2d'),gradient=brush.createLinearGradient(0,0,0,256);
    gradient.addColorStop(0,'#527c93');gradient.addColorStop(.63,'#c7c6b8');gradient.addColorStop(1,'#e3bd98');
    brush.fillStyle=gradient;brush.fillRect(0,0,2,256);
    scene.background=new T.CanvasTexture(sky);scene.background.colorSpace=T.SRGBColorSpace;scene.fog=new T.FogExp2(0xcabda9,.006);
    group.add(new T.HemisphereLight(0xffe6c6,0x697880,1.5));
    const key=new T.DirectionalLight(0xffd69a,2.4);key.position.set(-48,65,-40);key.castShadow=true;
    Object.assign(key.shadow.camera,{left:-82,right:82,top:69,bottom:-69,far:220});key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0003;group.add(key);
    const boxGeo=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(.5,.5,1,18),items=new Map(),obj=new T.Object3D();
    function part(x,y,z,w,h,d,color,yaw=0,geo=boxGeo){
      if(!items.has(geo))items.set(geo,[]);
      obj.position.set(x,y,z);obj.rotation.set(0,yaw,0);obj.scale.set(w,h,d);obj.updateMatrix();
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
    function band(p,q,l,r,color){
      quad(offset(p,l),offset(q,l),offset(q,r),offset(p,r),color);
    }
    for(let i=0;i<n;i++){
      const p=line[i],q=line[(i+1)%n];
      band(p,q,-width,width,0x414d55);
      for(const side of [-1,1])band(p,q,side*width,side*(width+.5),i%2?0xeedebd:0xc15539);
      if(i%4===2){const m=offset(p,0);part(m.x,.043,m.z,.12,.026,1.5,0xcac8b5,Math.atan2(p.dx,p.dz));}
    }
    part(0,-.17,0,350,.32,300,0xa09079);
    for(const j of jumps){
      const p={...j,dx:Math.sin(j.a),dz:Math.cos(j.a)};
      for(let k=0;k<12;k++){
        const a=k/12,b=(k+1)/12;
        const corner=(s,t)=>({...offset(p,s,(t-.5)*j.l),y:.05+j.h*t*t});
        quad(corner(-j.w/2,a),corner(-j.w/2,b),corner(j.w/2,b),corner(j.w/2,a),k%2?0xc3945e:0xbe8d56);
      }
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
    const road=new T.Mesh(geo,new T.MeshStandardMaterial({map:texture,vertexColors:true,side:T.DoubleSide,roughness:.93}));road.receiveShadow=true;group.add(road);
    for(const o of obstacles)for(let k=0;k<2;k++)part(o.x,.18+k*.35,o.z,o.r*2,.33,o.r*2,k?0x383c3e:0xc77a39,0,cyl);
    const p=line[0],yaw=Math.atan2(p.dx,p.dz);
    for(let i=0;i<16;i++)for(let row=0;row<2;row++){
      const v=offset(p,(i-7.5)*.8,(row-.5)*.65);part(v.x,.052,v.z,.8,.03,.65,(i+row)%2?0xf9eed2:0x232b30,yaw);
    }
    for(const s of [-7.8,7.8]){const v=offset(p,s);part(v.x,3.3,v.z,.45,6.6,.65,0xaf583a,yaw);}
    part(p.x,6.5,p.z,16,.85,.7,0x313d44,yaw);
    for(let i=-2;i<=2;i++){const v=offset(p,i*1.35);part(v.x,6.46,v.z-.4,.85,.3,.85,0xf6c776,yaw);}
    // Ribbed containers, corner castings and quayside cranes frame the open track.
    for(let row=0;row<2;row++)for(let i=0;i<12;i++){
      const x=-73+i*13,z=row?64:-64,layers=(i+row)%3===0?2:1;
      for(let k=0;k<layers;k++){
        const y=2.3+4.6*k,col=[0x447275,0xac6348,0x6a7987,0x976f43][(i+row+k)%4];
        part(x,y,z,12.4,4.5,5,col);
        for(let r=-5.7;r<6;r+=.7)part(x+r,y,z+(row?-2.52:2.52),.12,4.12,.16,col);
      }
    }
    for(const x of [-52,3,56]){
      for(const dx of [-5,5])part(x+dx,11,-77,.95,22,1.4,0x93624b);
      part(x,22,-77,28,1.3,1.5,0xa96a47);part(x+12,17,-77,.11,9,.11,0x49545b);
    }
    for(let i=0;i<n;i+=8){
      const p=line[i],yaw=Math.atan2(p.dx,p.dz),v=offset(p,8.1);
      part(v.x,1.3,v.z,.18,2.6,.18,0x596668,yaw);
      part(v.x,2.32,v.z,1.4,.84,.14,0xffd675,yaw);
      if(i%16===0){
        const lamp=offset(p,13);part(lamp.x,5,lamp.z,.2,10,.2,0x59696e);
        part(lamp.x,10,lamp.z,3.8,.22,.35,0x435258,yaw);
        for(const side of [-1,1]){const head=offset(p,13+side*1.5);part(head.x,9.82,head.z,.86,.23,.84,0xffdeb3,yaw);}
      }
    }
    const beacons=new T.Group();
    const markerMat=new T.MeshBasicMaterial({color:0xffe252});
    for(const side of [-1,1]){
      const marker=new T.Mesh(new T.OctahedronGeometry(.38),markerMat);
      marker.position.set(side*(width+.65),1.2,0);beacons.add(marker);
    }
    group.add(beacons);
    group.userData.markGate=index=>{const g=gates[index];beacons.position.set(g.x,0,g.z);beacons.rotation.y=Math.atan2(g.dx,g.dz);};
    const mat=new T.MeshStandardMaterial({roughness:.8});
    for(const [shape,list] of items){const mesh=new T.InstancedMesh(shape,mat,list.length);list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c));});mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}
    return group;
  }
  root.GarageCircuit={bounds,grid,gates,line,width,build,height,surface,jumps,obstacles,pickups,walls:[],crossings:[],spawn:{x:0,z:0},ceiling:()=>Infinity};
})(typeof window==='undefined'?globalThis:window);
