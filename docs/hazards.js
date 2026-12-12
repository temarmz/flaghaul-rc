/* Toy RC traps. Sim owns all locations, lifetimes and hits. Rendering never
 * mutates the authoritative list, so remote snapshots and local play agree. */
(function(host){
  'use strict';
  function create(T,scene,arena){
    const root=new T.Group();root.name='RC course traps';scene.add(root);
    const fill=new T.MeshStandardMaterial({roughness:.52,metalness:.26,vertexColors:true});
    const springMat=new T.MeshStandardMaterial({color:0xb1bab9,roughness:.30,metalness:.73});
    const indicatorMat=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false});
    const V=new T.Vector3(),S=new T.Vector3(),Q=new T.Quaternion(),E=new T.Euler(),M=new T.Matrix4(),C=new T.Color();
    const up=new T.Vector3(0,1,0),groundNormal=new T.Vector3(),normalQ=new T.Quaternion(),yawQ=new T.Quaternion();
    const box=new T.BoxGeometry(1,1,1),puck=new T.CylinderGeometry(1,1,1,14),round=new T.CylinderGeometry(1,1,1,30);
    function combined(parts){
      const ps=[],ns=[],cs=[],vs=new T.Vector3(),vn=new T.Vector3(),nm=new T.Matrix3(),tc=new T.Color();
      for(const [g,col,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0] of parts){
        M.compose(V.set(x,y,z),Q.setFromEuler(E.set(rx,ry,rz,'YXZ')),S.set(sx,sy,sz));nm.getNormalMatrix(M);tc.set(col);
        const pos=g.attributes.position,n=g.attributes.normal,ix=g.index,ct=ix?ix.count:pos.count;
        for(let i=0;i<ct;i++){const j=ix?ix.getX(i):i;
          vs.fromBufferAttribute(pos,j).applyMatrix4(M);vn.fromBufferAttribute(n,j).applyMatrix3(nm).normalize();
          ps.push(vs.x,vs.y,vs.z);ns.push(vn.x,vn.y,vn.z);cs.push(tc.r,tc.g,tc.b);}
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ps,3));g.setAttribute('normal',new T.Float32BufferAttribute(ns,3));g.setAttribute('color',new T.Float32BufferAttribute(cs,3));return g;
    }
    const baseParts=[[puck,0x303d42,0,.065,0,.71,.13,.71],[puck,0xe56438,0,.146,0,.68,.105,.68],[round,0x3e5257,0,.222,0,.40,.09,.40]];
    const capParts=[[round,0x263e48,0,0,0,.55,.09,.55],[puck,0xf39439,0,.069,0,.59,.12,.59],[round,0xce5834,0,.141,0,.45,.042,.45]];
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,si=Math.sin(a),co=Math.cos(a);
      baseParts.push([box,i%2?0xf9bd57:0xffe6ad,si*.565,.208,co*.565,.215,.022,.12,0,a]);
      capParts.push([box,0xfad394,si*.49,.14,co*.49,.15,.022,.10,0,a]);
    }
    // A thick double-chevron on a rubber press plate looks like a comic spring button.
    for(const z of [-.135,.09])for(const side of [-1,1])capParts.push([box,0xffe9bd,side*.114,.174,z-.03,.105,.032,.31,0,side*.74]);
    const baseG=combined(baseParts),capG=combined(capParts);
    const pts=[];for(let i=0;i<=72;i++){const t=i/72,a=t*2*Math.PI*3.1;pts.push(new T.Vector3(Math.cos(a)*.265,t,Math.sin(a)*.265));}
    const coilG=new T.TubeGeometry(new T.CatmullRomCurve3(pts),64,.070,7,false);
    const haloG=new T.TorusGeometry(.79,.019,5,45);haloG.rotateX(-Math.PI/2);
    const baseGroups=[];
    // Blocks grow only when needed; four cars usually fit in one instanced batch.
    function module(){
      const make=(geo,mat,shadow)=>{const o=new T.InstancedMesh(geo,mat,24);o.count=0;o.castShadow=shadow;o.receiveShadow=shadow;o.frustumCulled=false;o.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(o);return o;};
      return {base:make(baseG,fill,true),cap:make(capG,fill,true),coil:make(coilG,springMat,true),halo:make(haloG,indicatorMat,false),n:0};
    }
    function orient(x,z,y){
      const dx=(arena.height(x+.11,z,y)-arena.height(x-.11,z,y))/.22;
      const dz=(arena.height(x,z+.11,y)-arena.height(x,z-.11,y))/.22;
      // Do not lay a spring on its side at the squared-off tabletop edge.
      groundNormal.set(-Math.max(-1,Math.min(1,dx)),1,-Math.max(-1,Math.min(1,dz))).normalize();
      normalQ.setFromUnitVectors(up,groundNormal);
      yawQ.setFromAxisAngle(up,Math.sin(x*.72+z*.91)*.85);Q.multiplyQuaternions(normalQ,yawQ);
    }
    const oilVertex=`
      varying vec2 vUv;varying vec3 vWorld;
      void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.0);vWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}
    `;
    const oilFragment=`
      varying vec2 vUv;varying vec3 vWorld;
      uniform float uTime;uniform float uReady;uniform float uFade;
      float spot(vec2 p,vec2 c,float r){return length(p-c)-r;}
      void main(){
        vec2 p=vUv*2.0-1.0;float a=atan(p.y,p.x);float seed=vWorld.x*.061+vWorld.z*.14;
        vec2 q=p*vec2(1.05,1.13);
        float b=.77+.075*sin(3.0*a+seed)+.06*cos(5.0*a-seed)+.035*sin(8.0*a+.7);
        float d=length(q)-b;
        d=min(d,spot(p,vec2(.71,-.53),.086));d=min(d,spot(p,vec2(-.76,.49),.066));
        d=min(d,spot(p,vec2(.49,.73),.061));d=min(d,spot(p,vec2(-.58,-.69),.045));
        if(d>.018)discard;
        float coverage=(1.0-smoothstep(-.018,.018,d))*uFade;
        vec3 viewDir=normalize(cameraPosition-vWorld);
        float grazing=1.0-clamp(viewDir.y,0.0,1.0);
        float flow=1.7*p.x+1.4*p.y+.52*sin(3.0*p.y+2.6*p.x+seed)+.19*sin(6.0*p.x-2.0*p.y);
        float reflection=dot(viewDir.xz,vec2(.48,-.36));
        // A narrow patch of thin film catches the workshop light as the camera passes.
        float ribbon=1.0-smoothstep(.04,.37,abs(flow+reflection*.36));
        float phase=flow*7.0+p.y*2.7+reflection*3.6+.06*sin(uTime+seed);
        vec3 film=.55+.45*cos(phase+vec3(.2,2.35,4.5));
        float sheen=ribbon*smoothstep(.035,.23,-d)*(.26+.74*grazing);
        float edge=1.0-smoothstep(.014,.075,abs(d));
        float glint=1.0-smoothstep(.018,.085,abs(flow-.48+reflection*.30));
        vec3 col=vec3(.014,.019,.022)+sheen*(vec3(.021)+film*vec3(.13,.11,.14));
        col+=vec3(.064,.077,.081)*grazing*(edge+glint*.76);
        col=mix(col,vec3(.047,.054,.056),.18*(1.0-uReady));
        gl_FragColor=vec4(col,coverage*(.81+.12*edge));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;
    const oilPlanes=[],seg=12,N=seg+1;
    function oilPlane(){
      const g=new T.BufferGeometry(),ps=new Float32Array(N*N*3),uv=new Float32Array(N*N*2),idx=new Uint16Array(seg*seg*6);
      for(let j=0;j<N;j++)for(let i=0;i<N;i++){const h=j*N+i;uv[h*2]=i/seg;uv[h*2+1]=j/seg;}
      g.setAttribute('position',new T.BufferAttribute(ps,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(idx,1));
      const mat=new T.ShaderMaterial({vertexShader:oilVertex,fragmentShader:oilFragment,uniforms:{uTime:{value:0},uReady:{value:0},uFade:{value:1}},
        transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-2});
      const o=new T.Mesh(g,mat);o.renderOrder=4;o.frustumCulled=false;o.visible=false;root.add(o);
      return {o,x:NaN,y:NaN,z:NaN,id:null};
    }
    function layOil(p,h){
      const g=p.o.geometry,a=g.attributes.position.array,ix=g.index.array;
      const angle=Math.sin(h.x*3.4+h.z*.9)*1.8,s=Math.sin(angle),c=Math.cos(angle),r=2.02;
      for(let j=0;j<N;j++)for(let i=0;i<N;i++){
        const X=(i/seg*2-1)*r,Z=(j/seg*2-1)*r,k=(j*N+i)*3,x=c*X+s*Z,z=c*Z-s*X;
        a[k]=x;a[k+1]=arena.height(h.x+x,h.z+z,h.y)+.035;a[k+2]=z;
      }
      let at=0;
      function tri(a1,a2,a3){const u=a[a1*3+1],v=a[a2*3+1],w=a[a3*3+1];
        // Don't stretch an oil film into a vertical sheet at a drop-off.
        if(Math.max(u,v,w)-Math.min(u,v,w)>.56||Math.abs((u+v+w)/3-h.y)>1.45)return;
        ix[at++]=a1;ix[at++]=a2;ix[at++]=a3;}
      for(let j=0;j<seg;j++)for(let i=0;i<seg;i++){const n=j*N+i;tri(n,n+N,n+1);tri(n+N,n+N+1,n+1);}
      g.setDrawRange(0,at);g.index.needsUpdate=true;g.attributes.position.needsUpdate=true;
      p.o.position.set(h.x,0,h.z);p.x=h.x;p.y=h.y;p.z=h.z;p.id=h.id;
    }
    function update(hazards,time){
      const t=Number.isFinite(time)?time:0;let count=0,noil=0;for(const b of baseGroups)b.n=0;
      for(const h of hazards||[]){
        if(!h||!Number.isFinite(h.x)||!Number.isFinite(h.z)||(Number.isFinite(h.life)&&h.life<=0))continue;
        if(h.type==='oil'){
          const i=noil++;if(!oilPlanes[i])oilPlanes[i]=oilPlane();const p=oilPlanes[i];
          if(h.id!==p.id||p.x!==h.x||p.y!==h.y||p.z!==h.z)layOil(p,h);
          p.o.visible=true;const u=p.o.material.uniforms;u.uTime.value=t;u.uReady.value=h.armed?1:0;u.uFade.value=Number.isFinite(h.life)?Math.min(1,h.life*3):1;
        }else if(h.type==='mine'){
          const gi=(count/24)|0,ni=count++%24;if(!baseGroups[gi])baseGroups[gi]=module();
          const b=baseGroups[gi];b.n++;const y=h.y,blink=.5+.5*Math.sin(t*5+h.x*1.1+h.z);
          orient(h.x,h.z,y);
          const spring=h.armed?.41+.07*blink:.15,baseY=.037;
          function matrix(offset,xx,yy,zz){M.compose(V.set(h.x,y,h.z).addScaledVector(groundNormal,baseY+offset),Q,S.set(xx,yy,zz));return M;}
          b.base.setMatrixAt(ni,matrix(0,1,1,1));b.coil.setMatrixAt(ni,matrix(.23,1,spring,1));
          b.cap.setMatrixAt(ni,matrix(.235+spring,1,1,1));
          const pulse=h.armed?1+.16*blink:.90;b.halo.setMatrixAt(ni,matrix(.017,pulse,1,pulse));
          C.set(h.armed?0xff8448:0xffc867).multiplyScalar(h.armed?.63+.43*blink:.52);b.halo.setColorAt(ni,C);
        }
      }
      for(const b of baseGroups){for(const k of ['base','cap','coil','halo']){const o=b[k];o.count=b.n;o.visible=!!b.n;if(b.n)o.instanceMatrix.needsUpdate=true;}if(b.n)b.halo.instanceColor.needsUpdate=true;}
      for(let i=noil;i<oilPlanes.length;i++)oilPlanes[i].o.visible=false;
    }
    return {update};
  }
  host.GarageHazards={create};
})(typeof window!=='undefined'?window:globalThis);
