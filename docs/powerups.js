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
    const enamel=color=>new T.MeshBasicMaterial({color,toneMapped:false});
    const disc=batch('Pickup backing',new T.CylinderGeometry(.81,.81,.14,36).rotateX(Math.PI/2),enamel(0x12212b));
    const hoops=batch('Pickup rims',new T.TorusGeometry(.735,.048,6,36),enamel(0xffffff));
    const stamp=shapes=>new T.ExtrudeGeometry(shapes,{depth:.04,bevelEnabled:false}).translate(0,0,.074);
    const arrows=[-.32,.10].map(y=>{
      const s=new T.Shape();
      s.moveTo(-.47,y-.12);s.lineTo(0,y+.19);s.lineTo(.47,y-.12);
      s.lineTo(.47,y+.12);s.lineTo(0,y+.43);s.lineTo(-.47,y+.12);s.closePath();
      return s;
    });
    // On the maze, a lightning bolt cannot be mistaken for a direction sign.
    const flash=new T.Shape();
    flash.moveTo(-.06,.54);flash.lineTo(.37,.54);flash.lineTo(.1,.11);
    flash.lineTo(.42,.11);flash.lineTo(-.32,-.59);flash.lineTo(-.1,-.05);
    flash.lineTo(-.43,-.05);flash.closePath();
    const boost=batch('Turbo emblem',stamp(arena.solo?flash:arrows),enamel(cyan));
    const barrel=new T.Shape();
    barrel.moveTo(-.27,.02);barrel.lineTo(.3,.47);barrel.lineTo(.49,.22);
    barrel.lineTo(-.08,-.18);barrel.closePath();
    const wheel=new T.Shape();wheel.absarc(-.24,-.19,.18,0,Math.PI*2);
    const base=new T.Shape();base.moveTo(0,-.17);base.lineTo(.31,-.17);
    base.lineTo(.38,-.34);base.lineTo(-.03,-.34);base.closePath();
    const cell=batch('Cannon emblem',stamp([barrel,wheel,base]),enamel(purple));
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
    function update(pickups,shots,time,cars=[],eye) {
      for(const mesh of batches)mesh.count=0;
      for(const item of pickups){
        if(item.cooldown>0)continue;
        const phase=time*1.65+item.id*1.39,y=item.y+1.23+.14*Math.sin(phase);
        const isBoost=item.type==='boost',color=isBoost?cyan:purple;
        // Face the chase camera so the symbol cannot rotate edge-on.
        const yaw=eye?Math.atan2(eye.x-item.x,eye.z-item.z):0;
        const pitch=eye?-Math.atan2(eye.y-y,Math.hypot(eye.x-item.x,eye.z-item.z)):0;
        place(disc,item.x,y,item.z,yaw,pitch,0,1,1,1);
        place(hoops,item.x,y,item.z,yaw,pitch,0,1,1,1,color);
        place(isBoost?boost:cell,item.x,y,item.z,yaw,pitch,0,1,1,1);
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
