/* Pool Party. The mesh, radar, host and guest prediction all sample the same
   warped basin. +X points to the springboard, the XZ plane is horizontal. */
(function(root){
  'use strict';
  const bounds={x:100,z:56},corner=18,ix=bounds.x-corner,iz=bounds.z-corner;
  const deck=8.5,lip=21,innerX=54,innerZ=13;
  const board={start:91,tip:55,half:5.5,top:14,run:18,blend:13};
  const hoop={x:37,y:11.6,r:8.6};
  const exits=[[-36,-1],[-7,1],[32,-1],[52,1]];
  const ramps=[
    {x:-43,z:-14,dir:1},{x:-42,z:14,dir:-1},{x:48,z:11,dir:-1},
    {x:-82,z:0,dir:1}
  ];
  const grid=[[-15,0],[0,-15],[15,0],[0,15]].map(([x,z])=>({x,z,yaw:Math.atan2(-x,-z)}));
  const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
  function depth(x){
    const t=clamp((-18-x)/24,0,1);
    return 4*t*t*(3-2*t);
  }
  // Opposing coves pinch the middle and leave two unequal bowls. Warp only
  // the transverse axis so the two ends retain their semicircular noses.
  function lobe(x,center,width){
    const d=(x-center)/width;
    return Math.abs(d)>=1?0:(1-d*d)**3;
  }
  function width(x,side){
    return side<0?34+8*lobe(x,-37,32)-10*lobe(x,-14,20)+7*lobe(x,37,35):
      34+6*lobe(x,-48,25)-8*lobe(x,20,23)+8*lobe(x,51,25);
  }
  function radius(x,z){
    const a=Math.max(0,Math.abs(x)-innerX),b=Math.max(0,Math.abs(z)*34/width(x,z)-innerZ);
    return b?(a?Math.sqrt(a*a+b*b):b):a;
  }
  function contour(x,z){return [x,z*width(x,z)/34];}
  function bank(x,z){
    const toe=5+5*clamp((-54-x)/8,0,1);
    const t=clamp((radius(x,z)-toe)/(lip-toe),0,1);
    return (deck-depth(x))*t*t*(3-2*t);
  }
  function basin(x,z){return depth(x)+bank(x,z);}
  function lift(r,x,z){
    const u=(x-r.x)*r.dir;
    return Math.max(0,Math.min((u+10)*.24,(6-u)*.72,(6-Math.abs(z-r.z))*.78));
  }
  function rampHeight(x,z){
    if(x< -75)return lift(ramps[3],x,z);
    if(x>41&&x<59)return lift(ramps[2],x,z);
    return x<-31&&x>-54?lift(ramps[0],x,z)+lift(ramps[1],x,z):0;
  }
  // The cantilever is a separate surface: trucks can pass underneath while
  // a carrier drives off the end. Projectiles also see its underside.
  function onBoard(x,z){return x>=board.tip&&x<=board.start&&Math.abs(z)<=board.half;}
  // Ease the last part of the climb into a horizontal takeoff. The wheels
  // should stay in contact until the tip, even with a running start.
  const grade=(board.top-deck)/board.run,flat=board.start-board.run-board.blend/2;
  function boardY(x){
    if(x>=flat+board.blend)return deck+grade*Math.max(0,board.start-x);
    return board.top-grade*Math.max(0,x-flat)**2/(2*board.blend);
  }
  function height(x,z,y=Infinity){
    if(onBoard(x,z)&&y>=boardY(x)-1.45)return boardY(x);
    return basin(x,z)+rampHeight(x,z);
  }
  function ceiling(x,z,y){
    return onBoard(x,z)&&y<boardY(x)-1.45?boardY(x)-.54:Infinity;
  }
  function surface(x,z,y=Infinity){
    if(onBoard(x,z)&&y>=boardY(x)-1.45)return 'rubber';
    return rampHeight(x,z)>0?'wood':'concrete';
  }
  function slope(x,z,dx,dz,y=Infinity){
    if(onBoard(x,z)&&y>=boardY(x)-1.45)return -grade*clamp((x-flat)/board.blend,0,1)*dx;
    // Do not differentiate across the vertical drop at the lip of the board.
    return ((height(x+.18,z,-Infinity)-height(x-.18,z,-Infinity))*dx+
      (height(x,z+.18,-Infinity)-height(x,z-.18,-Infinity))*dz)/.36;
  }
  function railContact(x,z,y,r){
    const a=x-clamp(x,-ix,ix),b=z-clamp(z,-iz,iz),d=Math.hypot(a,b);
    if(d>corner-r)return {nx:-a/d,nz:-b/d,depth:d+r-corner};
  }
  const obstacles=[
    {kind:'float',x:17,z:-15,r:5,h:2.9,restitution:.79},
    {kind:'float',x:28,z:16,r:6.1,h:3.25,restitution:.79},
    {kind:'island',x:-28,z:1,r:5.1,h:3.4},
    {kind:'island',x:47,z:-15,r:4.7,h:3.4},
    {kind:'duck',x:-18,z:18,r:3.7,h:4.2,restitution:.68},
    ...[-1,1].map(side=>({kind:'buoy',x:hoop.x,z:side*hoop.r,r:1.55,h:3.1,restitution:.6}))
  ];
  for(const o of obstacles)o.base=basin(o.x,o.z);
  function launch(c,x,z){
    if(x>board.tip&&c.x<=board.tip&&Math.abs(z)<board.half&&c.vx< -5&&
       c.y>board.top-.85&&c.y<board.top+.85&&c.air<.12){
      c.vx=Math.min(-24,c.vx);c.vy=Math.max(c.vy,6.8);c.vPitch+=.32;
      c.jumpDelay=.65;c.grounded=false;c.air=.02;
      return true;
    }
    if(c.jumpDelay>0||c.air>.09)return false;
    for(const r of ramps){
      if((x-r.x)*r.dir<1.6&&(c.x-r.x)*r.dir>=1.6&&Math.abs(z-r.z)<3.15&&
        c.vx*r.dir>8&&Math.abs(c.y-height(x,z))<.55){
        c.vy=Math.max(c.vy,4+c.vx*r.dir*.22);
        c.vPitch+=.36;c.jumpDelay=.55;c.grounded=false;c.air=.02;
        return true;
      }
    }
    return false;
  }
  // Reward a clean flight; driving under the hoop on the floor does not count.
  function trick(c,dt,event,maxBoost){
    if(c.grounded)c.flew=false;
    if(!c.flew&&!c.grounded&&c.vx<0&&c.x<=hoop.x&&c.x-c.vx*dt>hoop.x&&
        Math.hypot(c.z,c.y+.8-hoop.y)<hoop.r-1.5){
      c.flew=true;
      const bonus=Math.min(2,maxBoost-c.boostCharges);
      c.boostCharges+=bonus;event('hoop',c.id,-1,bonus);
    }
    const h=bank(c.x,c.z);
    if(h<.12||radius(c.x,c.z)>=lip)c.carved=false;
    if(c.carved||h<.65||!c.grounded||Math.abs(c.roll)<.28||c.speed<12||c.skid>0){
      c.carveDistance=0;return;
    }
    const a=basin(c.x+.25,c.z)-basin(c.x-.25,c.z);
    const b=basin(c.x,c.z+.25)-basin(c.x,c.z-.25);
    const speed=Math.abs(a*c.vz-b*c.vx)/(Math.hypot(a,b)||1);
    c.carveDistance=speed<12?0:(c.carveDistance||0)+speed*dt;
    if(c.carveDistance>=12){
      c.carved=true;
      if(c.boostCharges<maxBoost){c.boostCharges++;event('carve',c.id);}
    }
  }
  // A flag left on the upper surface needs a run-up from the terrace.
  function route(c,goal){
    if(!goal||!onBoard(goal.x,goal.z)||goal.y<boardY(goal.x)-1)return;
    if(onBoard(c.x,c.z)&&c.y>=boardY(c.x)-1.45)return {x:goal.x-2,z:goal.z};
    if(c.x<90&&Math.abs(c.z)<7)return {x:92,z:c.z<0?-10:10};
    if(c.x<92||Math.abs(c.z)>5)return {x:96,z:0};
    return {x:75,z:0};
  }
  function detour(c,tx,tz){
    for(const o of obstacles){
      if(c.y>o.base+o.h+.1)continue;
      const vx=tx-c.x,vz=tz-c.z,d=Math.hypot(vx,vz)||1;
      const x=o.x-c.x,z=o.z-c.z,along=(x*vx+z*vz)/d,side=(x*vz-z*vx)/d;
      if(along<0||along>d||along>23||Math.abs(side)>o.r+2)continue;
      const sign=side<0?-1:1;
      return {x:o.x-sign*vz*(o.r+3.4)/d,z:o.z+sign*vx*(o.r+3.4)/d};
    }
  }
  const pickups=[];
  for(const [type,spots] of [
    ['boost',[[-57,-14],[-30,14],[-4,-33],[4,28],[45,0],[87,0],[-84,12],[48,47],[-45,-48]]],
    ['cannon',[[-57,14],[-28,-15],[-13,21],[14,-24],[54,21],[45,-26],[79,-28],[-37,45]]]
  ])for(const [x,z] of spots)pickups.push({id:pickups.length,type,x,z,y:height(x,z)});
  const ballRadius=3.1;
  function createBall(){return {x:-62,y:basin(-62,0)+ballRadius,z:0,vx:0,vy:0,vz:0,spinX:0,spinZ:0};}
  function moveBall(b,cars,dt,event){
    const r=ballRadius;
    b.vy-=17*dt;
    b.x+=b.vx*dt;b.z+=b.vz*dt;b.y+=b.vy*dt;
    const roof=ceiling(b.x,b.z,b.y-r);
    if(b.y+r>roof){
      if(roof-basin(b.x,b.z)<2*r){b.x-=b.vx*dt;b.z-=b.vz*dt;b.vx*=-.75;b.vz*=-.75;}
      else {b.y=roof-r;b.vy=-Math.abs(b.vy)*.62;}
    }
    const floor=height(b.x,b.z,b.y-r)+r;
    if(b.y<floor){
      b.y=floor;
      b.vy=b.vy< -2?-b.vy*.57:0;
      b.vx-=slope(b.x,b.z,1,0,b.y-r)*16*dt;b.vz-=slope(b.x,b.z,0,1,b.y-r)*16*dt;
    }
    function bounce(nx,nz,overlap){
      b.x+=nx*overlap;b.z+=nz*overlap;
      const v=Math.min(0,b.vx*nx+b.vz*nz);
      b.vx-=1.77*v*nx;b.vz-=1.77*v*nz;
    }
    for(const o of obstacles){
      const d=Math.hypot(b.x-o.x,b.z-o.z)||.001;
      if(d<r+o.r&&b.y<o.base+o.h+r)bounce((b.x-o.x)/d,(b.z-o.z)/d,r+o.r-d);
    }
    for(const c of cars){
      const x=b.x-c.x,z=b.z-c.z,d=Math.hypot(x,z);
      if(d>r+1.25||b.y>c.y+r+1.45||b.y+r<c.y)continue;
      const nx=d?x/d:Math.sin(c.yaw),nz=d?z/d:Math.cos(c.yaw);
      const closing=(c.vx-b.vx)*nx+(c.vz-b.vz)*nz;
      if(closing<=.2)continue;
      const kick=Math.min(38,closing*1.52+2);
      b.vx+=nx*kick;b.vz+=nz*kick;b.vy=Math.max(b.vy,Math.min(11,2+closing*.47));
      c.vx-=nx*kick*.075;c.vz-=nz*kick*.075;
      if(closing>3)event('bounce',c.id,-1,Math.min(1,closing/16));
    }
    const rail=railContact(b.x,b.z,b.y,r);
    if(rail)bounce(rail.nx,rail.nz,rail.depth);
    const drag=Math.exp(-dt*(b.y<=floor?.67:.25))*Math.min(1,35/(Math.hypot(b.vx,b.vz)||1));
    b.vx*=drag;b.vz*=drag;b.spinX+=b.vz*dt/r;b.spinZ-=b.vx*dt/r;
  }

  root.GaragePool={bounds,corner,ix,iz,deck,lip,innerX,innerZ,board,hoop,exits,boardY,onBoard,
    contour,radius,depth,bank,basin,ramps,lift,ballRadius,height,slope,railContact,
    launch,trick,route,detour,createBall,moveBall,obstacles,grid,pickups,surface,
    walls:[],crossings:[],ceiling,spawn:{x:0,z:0},
    build:(T,scene)=>root.buildPool(T,scene,root.GaragePool)};
})(globalThis);
