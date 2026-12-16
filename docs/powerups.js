/* Collectibles and pulse shots share geometry across the arena. */
(() => {
  'use strict';
  function create(T,scene,arena) {
    const root=new T.Group();
    root.name='Garage pickups and pulses';
    scene.add(root);
    const capacity=Math.max(1,arena.pickups.length),batches=[];
    function batch(name,geometry,material,size=capacity) {
      const mesh=new T.InstancedMesh(geometry,material,size);
      mesh.name=name;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      batches.push(mesh);root.add(mesh);return mesh;
    }

    const cyan=new T.Color(0x53f1dd),purple=new T.Color(0xce9bff);
    const luminous=(color)=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.55,roughness:.36,metalness:.18});
    const chevrons=[-.27,.16].map(y=>{
      const s=new T.Shape();
      s.moveTo(-.53,y-.16);s.lineTo(0,y+.24);s.lineTo(.53,y-.16);
      s.lineTo(.53,y+.06);s.lineTo(0,y+.46);s.lineTo(-.53,y+.06);
      s.closePath();return s;
    });
    const boostShape=new T.ExtrudeGeometry(chevrons,{depth:.23,bevelEnabled:true,bevelSegments:1,bevelSize:.038,bevelThickness:.038});
    boostShape.translate(0,-.07,-.115);
    const boost=batch('Turbo chevrons',boostShape,luminous(0x2cd8bc));
    const cell=batch('Pulse crystals',new T.OctahedronGeometry(.46,0),luminous(0xb78af5));
    const hoops=batch('Pickup frames',new T.TorusGeometry(.7,.058,6,36),
      new T.MeshBasicMaterial({color:0xffffff,toneMapped:false}),2*capacity);

    const auraMaterial=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`varying vec3 tint;varying float rim;
        void main(){
          mat4 mv=modelViewMatrix*instanceMatrix;vec4 eye=mv*vec4(position,1.);
          vec3 n=normalize(mat3(mv)*normal);
          rim=pow(1.-clamp(dot(n,normalize(-eye.xyz)),0.,1.),2.5);
          tint=instanceColor;gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`varying vec3 tint;varying float rim;
        void main(){
          gl_FragColor=vec4(tint,.035+.57*rim);
          #include <colorspace_fragment>
        }`
    });
    const aura=batch('Pickup auras',new T.SphereGeometry(.97,18,12),auraMaterial);
    aura.setColorAt(0,cyan);
    const shotMaterial=new T.MeshBasicMaterial({color:0xffe6ff,toneMapped:false});
    const bolt=batch('Pulse shot cores',new T.IcosahedronGeometry(1,1),shotMaterial,32);
    const trailShape=new T.ConeGeometry(1,1,10);
    trailShape.rotateX(-Math.PI/2);
    const tail=batch('Pulse shot trails',trailShape,new T.MeshBasicMaterial({
      color:0xb06aff,transparent:true,opacity:.75,depthWrite:false,toneMapped:false
    }),32);
    const jets=batch('Turbo trails',trailShape,new T.MeshBasicMaterial({
      color:0x39ffdf,transparent:true,opacity:.84,depthWrite:false,toneMapped:false
    }),8);
    const p=new T.Vector3(),scale=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler(),matrix=new T.Matrix4();
    function place(mesh,x,y,z,yaw,pitch,roll,sx,sy,sz,color){
      q.setFromEuler(e.set(pitch,yaw,roll,'YXZ'));
      matrix.compose(p.set(x,y,z),q,scale.set(sx,sy,sz));
      mesh.setMatrixAt(mesh.count,matrix);
      if(color)mesh.setColorAt(mesh.count,color);
      mesh.count++;
    }
    function update(pickups,shots,time,cars=[]) {
      for(const mesh of batches)mesh.count=0;
      for(const item of pickups){
        if(item.cooldown>0)continue;
        const phase=time*1.65+item.id*1.39,y=item.y+1.23+.14*Math.sin(phase);
        const isBoost=item.type==='boost',color=isBoost?cyan:purple;
        place(aura,item.x,y,item.z,0,0,0,1,1,1,color);
        if(isBoost){
          place(boost,item.x,y,item.z,phase,0,0,1,1,1);
          place(hoops,item.x,y,item.z,phase,0,0,1.05,1.05,.95,color);
        }else{
          place(cell,item.x,y,item.z,-phase,.21,.23,1,1.30,1);
          place(hoops,item.x,y,item.z,phase,.78,.26,1,1,1,color);
          place(hoops,item.x,y,item.z,phase,-.78,-.26,1,1,1,color);
        }
      }
      for(const c of cars)if(c.boosting){
        const length=1.65+.22*Math.sin(time*28+c.id);
        const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw),back=1.3+length/2;
        const d=back*Math.cos(c.pitch),y=c.y+.67-back*Math.sin(c.pitch);
        for(const side of [-.48,.48]){
          place(jets,c.x-sn*d+cs*side,y,c.z-cs*d-sn*side,c.yaw,-c.pitch,0,.15,.13,length);
        }
      }
      for(const s of shots){
        const cp=Math.cos(s.pitch),dx=Math.sin(s.yaw)*cp,dy=Math.sin(s.pitch),dz=Math.cos(s.yaw)*cp;
        place(bolt,s.x,s.y,s.z,s.yaw,-s.pitch,0,.19,.19,.30);
        place(tail,s.x-1.15*dx,s.y-1.15*dy,s.z-1.15*dz,s.yaw,-s.pitch,0,.22,.22,2.2);
      }
      for(const mesh of batches){
        mesh.visible=mesh.count>0;
        if(!mesh.visible)continue;
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      }
    }
    update(arena.pickups,[],0);
    return {update};
  }
  window.GaragePowerups={create};
})();
