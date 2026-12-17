/* One on-demand renderer for the turntable and its four paint previews. */
window.GarageShowroom={
  create(choices,initial,choose){
    const $=selector=>document.querySelector(selector);
    const models=GarageSim.models;
    const canvas=$('#preview'),strip=$('#colors');
    let index=initial,yaw=-.86,render=null,drag=null;
    function select(i){
      index=i;
      const number=String(i+1).padStart(2,'0');
      $('#truck-name').textContent=models[i].name;
      $('#race-number').textContent=number;
      $('#truck-id').textContent='RC–'+number;
      const {role,speed,drive,turn}=models[i];
      $('#finish-name').textContent=role;
      // Compare with a fixed range for each stat. Values come from the physics profile.
      const stats=[
        [speed,21.5,25.5,(speed*3.6).toFixed(1).replace('.',',')+' км/ч'],
        [drive,21,40,drive.toFixed(1).replace('.',',')+' м/с²'],
        [turn,0,1.25,Math.round(turn*80)+' / 100']
      ];
      document.querySelectorAll('.specs>div').forEach((row,k)=>{
        const [value,min,max,label]=stats[k];
        row.style.setProperty('--level',Math.min(100,Math.max(0,100*(value-min)/(max-min)))+'%');
        row.querySelector('b').textContent=label;
      });
      $('#car-step').style.setProperty('--paint',choices[i][0]);
      Array.from(strip.children).forEach((el,k)=>el.setAttribute('aria-pressed',String(k===i)));
      if(render)render();
    }
    choices.forEach(([color,finish],i)=>{
      const tile=document.createElement('button');
      tile.className='swatch';
      tile.style.setProperty('--swatch',color);
      tile.setAttribute('aria-label',models[i].name+', '+finish);
      tile.innerHTML='<canvas width="244" height="152" aria-hidden="true"></canvas><span>'+models[i].name+'</span>';
      tile.onclick=()=>{select(i);choose(i);};
      strip.append(tile);
    });
    select(index);
    strip.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      const next=strip.children[(index+(e.key==='ArrowLeft'?-1:1)+choices.length)%choices.length];
      next.click();next.focus();
    };
    function build(){
      const T=window.THREE;
      const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
      renderer.outputColorSpace=T.SRGBColorSpace;
      renderer.toneMapping=T.ACESFilmicToneMapping;
      const stage=new T.Scene(),camera=new T.PerspectiveCamera(28,1,.1,30);
      stage.add(new T.HemisphereLight(0xfff6e1,0x939cb1,1.65));
      function light(x,y,z,color,intensity){
        const lamp=new T.DirectionalLight(color,intensity);
        lamp.position.set(x,y,z);stage.add(lamp);
      }
      light(-4,6,4,0xffe6c6,2.1);
      light(3,3,-4,0xffedbd,3.8);
      light(5,2,2,0xc0e2ff,1.35);
      const trucks=choices.map(([color],i)=>{
        const truck=GarageTrucks.create(T,color,i);
        stage.add(truck.group);
        return truck.group;
      });
      function draw(i,w,h,angle){
        if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false);
        camera.aspect=w/h;
        const distance=Math.max(5.45,8.05/camera.aspect);
        camera.position.set(0,.82+distance*.245,distance);
        camera.lookAt(0,.82,0);camera.updateProjectionMatrix();
        trucks.forEach((g,k)=>g.visible=k===i);
        trucks[i].rotation.y=angle;
        renderer.render(stage,camera);
      }
      Array.from(strip.children).forEach((tile,i)=>{
        const target=tile.querySelector('canvas');
        draw(i,target.width,target.height,-1.13);
        target.getContext('2d').drawImage(canvas,0,0);
      });
      render=()=>{
        if(!canvas.clientWidth||!canvas.clientHeight)return;
        const ratio=Math.min(devicePixelRatio,2,1500/canvas.clientWidth);
        draw(index,Math.round(canvas.clientWidth*ratio),Math.round(canvas.clientHeight*ratio),yaw);
      };
      new ResizeObserver(render).observe(canvas);
    }
    function turn(delta){yaw+=delta;if(render)render();}
    $('#spin-left').onclick=()=>turn(-Math.PI/6);
    $('#spin-right').onclick=()=>turn(Math.PI/6);
    canvas.onkeydown=e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();turn((e.key==='ArrowLeft'?-1:1)*Math.PI/12);
      }
    };
    canvas.onpointerdown=e=>{
      canvas.setPointerCapture(e.pointerId);
      drag=e.clientX;
    };
    canvas.onpointermove=e=>{
      if(drag===null||!canvas.hasPointerCapture(e.pointerId))return;
      turn((e.clientX-drag)*6/canvas.clientWidth);
      drag=e.clientX;
    };
    canvas.onlostpointercapture=()=>drag=null;
    return {show(){
      if(!render){
        try{build();}
        catch(e){console.warn('3D preview unavailable',e);$('#car-step').classList.add('no-preview');return;}
      }
      render();
    }};
  }
};
