(()=>{'use strict';
const $=s=>document.querySelector(s), A=window.GarageAudio;
const arenas={flag:window.GarageArena,pool:window.GaragePool,attic:window.GarageAttic,circuit:window.GarageCircuit};
let level='flag',GarageArena=arenas.flag,trackView;
const courseCache=new Map();
const shotTime=4.2,settle=3.65,introLength=settle+3*shotTime;
function solo(){return level==='attic'}
function race(){return GarageArena===arenas.circuit;}
function selectLevel(name){
 level=name;
 document.body.dataset.course=name;
 $('#online').hidden=solo();
 $('[data-input=boostUse] use').setAttribute('href',solo()?'#i-nitro':'#i-boost');
 $('#touch-recover').setAttribute('aria-label',solo()?'Начать заново':'Вернуть на колёса');
 const label=$('[data-level='+name+'] b').textContent;
 $('#back-step span').textContent=label;
 $('#back-step').setAttribute('aria-label','Назад к выбору уровня. '+label);
 $('#stage').setAttribute('aria-label',label);
 $('#map').setAttribute('aria-label',solo()?'Маршрут, машина и финиш':name==='circuit'?'Карта гонки, машин и предметов':'Радар машин, флага, ловушек и предметов');
 for(const b of document.querySelectorAll('[data-level]'))b.setAttribute('aria-pressed',String(b.dataset.level===name));
}
function menuStep(car){
 $('#level-step').hidden=car;$('#car-step').hidden=!car;
 $('#menu').classList.toggle('choosing',car);
 if(car)showroom.show();
 (car?$('.swatch[aria-pressed=true]'):$('[data-level][aria-pressed=true]')).focus({preventScroll:true});
}
function loadCourse(){
 GarageArena=arenas[level];
 A.course(level);
 let view=courseCache.get(level);
 if(view===trackView&&view)return;
 if(trackView)scene.remove(trackView.group);
 if(!view){
   const group=new THREE.Scene();
   const environment=GarageArena.build(THREE,group);
   view={group,environment,traps:GarageHazards.create(THREE,group,GarageArena),items:GaragePowerups.create(THREE,group,GarageArena),
     sim:solo()?GarageArena.createRun():GarageSim.create(GarageArena),radar:makeRadarFloor()};
   courseCache.set(level,view);
 }
 trackView=view;scene.add(view.group);scene.background=view.group.background;scene.fog=view.group.fog;
 $('#positions').setAttribute('aria-label',solo()?'Участок и время попытки':race()?'Порядок и круг гонщиков':'Суммарное время с флагом');
 trapVisual=view.traps;powerVisual=view.items;sim=view.sim;radarFloor=view.radar;
}
function startLights(remaining){
 const count=$('#countdown'),lamps=count.firstElementChild,green=remaining<=0;
 if(remaining<-.48&&count.hidden)return;
 count.hidden=remaining>3||remaining<-.48;
 if(count.hidden)return;
 const lit=green?3:4-Math.ceil(remaining);
 lamps.classList.toggle('go',green);
 Array.from(lamps.children).forEach((lamp,i)=>lamp.classList.toggle('lit',i<lit));
 if(cdLast!==(green?4:lit)){
   cdLast=green?4:lit;lamps.setAttribute('aria-label',green?'Старт':'Старт через '+Math.ceil(remaining));
   A.fx(green?'go':'count');
 }
}
const choices=[['#b74529','Кирпичный'],['#288d97','Бирюзовый'],['#e1bd60','Песочный'],['#708b57','Оливковый']];
const pilotNames=['Ведущий','Искра','Бур','Шмель'];
const store={get(k,d){try{return localStorage.getItem('garage-ctf.'+k)??d}catch{return d}},set(k,v){try{localStorage.setItem('garage-ctf.'+k,v)}catch{}}};
let livery=Math.max(0,Math.min(3,Math.trunc(Number(store.get('color','0'))||0))), muted=store.get('mute','0')==='1', far=store.get('camera','0')==='1';
let fleet=null,mode='menu',pausedFrom='',dialogContext='',loading=false,renderer,scene,cam,sim,visuals=[],flag,stageBuilt=false,visualClock=0,last=0,cd=0,cdLast=-1,calloutUntil=0,activeInput={},playerColors=[],camYaw=0,camFloor=0,camGrade=0,fxBag,skids,clockUI=0,perfSlow=0,reduceGuestShadows=false,drawShadow=0;
const presses=new Set();
const actions={Space:'jump',ShiftLeft:'boostUse',ShiftRight:'boostUse',KeyF:'fire',KeyQ:'mine',KeyE:'oil'};
const keys=new Set(), touch=new Set(), modal=$('#modal'), map=$('#map'), mctx=map.getContext('2d');let radarFloor,trapVisual,powerVisual,lobby,round=0,netClock=0,lastNet=-1,netEvents=[],easeCars=[],netRecover=false,remoteRecover={},roundStamp=0;
let recentHits=[],hitSequence=0,lastSeenHit=0,joinedAt=-1;
const guestMotion=GarageGuestMotion.create();
const dynamicFields="yawV vPitch vRoll air airImpact skid skidDir grip boostTime jumpDelay jumpLift".split(" ");
const carFields='x y z yaw pitch roll steer speed wheelSpin vx vz vy boost mineCd oilCd'.split(' ');
const me=()=>lobby?.net?.role==='guest'?Math.max(0,lobby.net.slot):0;
function pilot(id){if(id===me())return 'Ты';if(id===0)return 'Ведущий';return lobby?.net?.slots.includes(id)?'Пилот '+(id+1):pilotNames[id]}
const cap=(x,l,h)=>Math.max(l,Math.min(h,x)), lerp=(a,b,t)=>a+(b-a)*t, smooth=(s,dt)=>1-Math.exp(-s*dt), ang=a=>Math.atan2(Math.sin(a),Math.cos(a));
const fmt=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
function modeTo(s){mode=s;if(s!=='countdown')flyover.hidden=true;document.body.dataset.mode=s;$('#hud').hidden=s==='menu';$('#pause').hidden=!(s==='play'||s==='countdown');if(s==='menu'){A.enabled(false);$('#stage').style.visibility='hidden'}else $('#stage').style.visibility='visible'}
function mute(v){muted=v;store.set('mute',v?'1':'0');A.mute(v);$('#sound use').setAttribute('href',v?'#i-muted':'#i-sound');$('#sound').setAttribute('aria-label',v?'Включить звук':'Выключить звук');$('#sound').setAttribute('aria-pressed',String(!v))}
mute(muted);
function clearInput(){keys.clear();touch.clear();presses.clear();for(const b of document.querySelectorAll('[data-input].pressed'))b.classList.remove('pressed')}
function panel(context,label,title,html,buttons){dialogContext=context;$('#dialog-label').textContent=label;$('#dialog-title').textContent=title;$('#dialog-body').innerHTML=html;const row=$('#dialog-actions');row.replaceChildren();for(const [text,fn,primary] of buttons){let b=document.createElement('button');b.type='button';b.textContent=text;b.className=primary?'primary':'minor';b.onclick=fn;row.append(b)}modal.dataset.panel=context;
 if(!modal.open)modal.showModal();
 const body=$('#dialog-body');
 body.scrollTop=modal.scrollTop=0;
 body.tabIndex=body.scrollHeight>body.clientHeight?0:-1;
 const focus=context==='network'&&!matchMedia('(pointer:coarse)').matches?$('#net-room'):
   context==='network'?$('#dialog-title'):row.querySelector('button');
 focus?.focus({preventScroll:true});
}
function closePanel(){if(modal.open)modal.close();dialogContext=''}
const atticBestKey='attic-best-v4';
const touchControls=matchMedia('(pointer:coarse),(max-width:580px)');
function runHelp(){
 const goal='Остановись у жёлтого флага. При падении заезд начнётся сначала. ';
 return goal+(touchControls.matches
   ? 'Кнопка под таймером слева вернёт тебя на старт. Турбо и пушка появятся, когда понадобятся.'
   : 'Газ и руль — WASD или стрелки. Прыжок — пробел, турбо — Shift, выстрел — F. Тормоз — X. Начать заново — R.');
}
const clock=t=>fmt(Math.round(t*100)/100)+'.'+String(Math.round(t*100)%100).padStart(2,'0');
function confirmBestReset(best){
 panel('reset-best','ЛАБИРИНТ','Сбросить рекорд?',
   '<p class="dialog-text">Время '+clock(best)+' удалится только в этом браузере. Текущий заезд продолжится с места паузы.</p>',
   [['Отмена',pausePanel,true],['Сбросить',()=>{
     // A faster finish in another tab must survive this confirmation.
     try{
       if(Number(store.get(atticBestKey,'0'))===best)localStorage.removeItem('garage-ctf.'+atticBestKey);
     }catch{
       panel('reset-best','ЛАБИРИНТ','Не удалось сбросить рекорд','',[['Назад',pausePanel,true]]);
       return;
     }
     pausePanel();
   },false]]);
}
function pausePanel(){
 const guest=lobby?.net?.role==='guest';
 const best=solo()?Number(store.get(atticBestKey,'0')):0;
 const record=best>0&&Number.isFinite(best)?'<div class="run-results"><p>Лучшее время <b>'+clock(best)+'</b><button type="button" class="minor" id="reset-best">Сбросить</button></p></div>':'';
 panel('pause',guest?'СЕТЕВОЙ ЗАЕЗД':$('#back-step span').textContent,guest?'Меню пилота':'Пауза','<p class="dialog-text">'+(guest?'Пока меню открыто, твоя машина не получает команд. Остальные продолжают заезд.':solo()?runHelp():race()?'Гонка остановлена.':'Время с флагом не начисляется.')+'</p>'+record,[['Продолжить',resume,true],['В гараж',home,false]]);
 if(record)$('#reset-best').onclick=()=>confirmBestReset(best);
}
function pauseGame(){if(mode!=='play'&&mode!=='countdown')return;if(lobby?.net?.role==='guest'){clearInput();lobby.net.sendInput({});A.enabled(false);pausePanel();return}pausedFrom=mode;clearInput();A.enabled(false);modeTo('paused');pausePanel();sendWorld()}
function resume(){if(lobby?.net?.role==='guest'){closePanel();clearInput();A.enabled(mode==='play');return}if(mode!=='paused')return;closePanel();clearInput();modeTo(pausedFrom);A.enabled(mode==='play');last=performance.now();sendWorld()}
function home(){lobby?.close();closePanel();modeTo('menu');menuStep(false);clearInput();netEvents=[];easeCars=[];lastNet=-1;$('#callout').classList.remove('show');$('#countdown').hidden=true}
function announce(t,seconds=1.6,force=false){
 const el=$('#callout');
 if(!force&&el.classList.contains('impact')&&visualClock<calloutUntil)return;
 el.className='show';el.textContent=t;calloutUntil=visualClock+seconds;
}
function announceImpact(e){
 const el=$('#callout');
 el.className='show impact';
 const source=race()&&e.from>=0?' · '+pilot(e.from):'';
 el.textContent=(e.type==='shotHit'?'Попадание':e.type==='trapmine'?'Наезд на мину':'Занос на масле')+source;
 calloutUntil=visualClock+1.15;
}
function guardRemaining(){
 const age=lobby?.net?.role==='guest'&&mode==='play'?(performance.now()-roundStamp)/1000:0;
 return Math.max(0,sim.protection-age);
}
const showroom=GarageShowroom.create(choices,livery,index=>{
 livery=index;
 store.set('color',String(index));
});
function makeEnvironment(T){let el=document.createElement('canvas');el.width=256;el.height=128;let c=el.getContext('2d'),g=c.createLinearGradient(0,0,0,128);g.addColorStop(0,'#a49e8c');g.addColorStop(.38,'#dccaaa');g.addColorStop(.53,'#797467');g.addColorStop(.74,'#908777');g.addColorStop(1,'#968e80');c.fillStyle=g;c.fillRect(0,0,256,128);c.fillStyle='#ffefd5';for(let x of [22,49,76,103])c.fillRect(x,27,21,30);c.fillStyle='#4a4b41';c.fillRect(139,44,58,18);let tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.mapping=T.EquirectangularReflectionMapping;const pm=new T.PMREMGenerator(renderer);const rt=pm.fromEquirectangular(tex);scene.environment=rt.texture;pm.dispose();tex.dispose();scene.userData.envTarget=rt}
function createFX(T){
 const N=120,geo=new T.BufferGeometry(),velocity=new Float32Array(N*3),life=new Float32Array(N);
 const palette={dust:0,mine:1,oil:2,carve:3};
 function attribute(name,dimension){
   const data=new Float32Array(N*dimension);
   geo.setAttribute(name,new T.BufferAttribute(data,dimension).setUsage(T.DynamicDrawUsage));
   return data;
 }
 const position=attribute('position',3),size=attribute('size',1),alpha=attribute('alpha',1),kind=attribute('kind',1);
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{scale:{value:300}},
   vertexShader:`attribute float size,alpha,kind;
     varying float opacity,style;uniform float scale;
     void main(){opacity=alpha;style=kind;vec4 eye=modelViewMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*eye;gl_PointSize=min(52.,size*scale/max(1.,-eye.z));}`,
   fragmentShader:`varying float opacity,style;
     void main(){float r=length(gl_PointCoord-.5)*2.;
       vec3 color=vec3(.71,.64,.49);float edge=.05;
       if(style>.5){edge=.56;color=style<1.5?mix(vec3(1.,.98,.70),vec3(1.,.36,.06),r):mix(vec3(.50,.40,.48),vec3(.15,.105,.15),r);}
       if(style>2.5)color=vec3(.15,1.,.92);
       gl_FragColor=vec4(color,(1.-smoothstep(edge,1.,r))*opacity);}`
 });
 const mesh=new T.Points(geo,mat);mesh.frustumCulled=false;scene.add(mesh);let cursor=0;
 return {
   resize(){mat.uniforms.scale.value=innerHeight*renderer.getPixelRatio()*.9},
   reset(){life.fill(0);alpha.fill(0);geo.attributes.alpha.needsUpdate=true},
   burst(c,n,type='dust'){
     if(reduceMotion)return;
     const dust=type==='dust',mine=type==='mine',sn=Math.sin(c.yaw),cs=Math.cos(c.yaw);
     for(let i=0;i<n;i++){
       const j=cursor++%N,t=j*3,side=(i%2?1:-1)*(.68+Math.random()*.25),forward=(Math.random()-.5)*1.5;
       life[j]=.40+Math.random()*.32;kind[j]=palette[type];
       position[t]=c.x+side*cs+forward*sn;position[t+1]=c.y+(dust?.14:.29);position[t+2]=c.z-side*sn+forward*cs;
       const outward=side*(dust?.9:mine?4:3),along=(Math.random()-.5)*(mine?6:2);
       velocity[t]=cs*outward+sn*along-c.vx*.12;velocity[t+2]=-sn*outward+cs*along-c.vz*.12;
       velocity[t+1]=dust?.42+Math.random()*.7:(mine?2.2:1.6)+Math.random()*2.9;
     }
     geo.attributes.kind.needsUpdate=true;
   },
   tick(dt){
     for(let j=0;j<N;j++){
       if(life[j]<=0){alpha[j]=0;continue}
       life[j]=Math.max(0,life[j]-dt);const t=3*j;
       position[t]+=velocity[t]*dt;position[t+1]+=velocity[t+1]*dt;position[t+2]+=velocity[t+2]*dt;
       if(kind[j]===0){size[j]=.18+(.75-life[j])*.67;alpha[j]=Math.min(.31,life[j]*.5)}
       else {velocity[t+1]-=11*dt;size[j]=(kind[j]===1?.06:.11)+life[j]*.06;alpha[j]=Math.min(.95,life[j]*4)}
     }
     for(const key of ['position','size','alpha'])geo.attributes[key].needsUpdate=true;
   }
 };
}
// Small rubber deposits stay attached to the sampled lane, including the wooden ramps.
function makeSkids(T){
 const N=380, buf=new Float32Array(N*18), tint=new Float32Array(N*18), geom=new T.BufferGeometry(), prev=Array(8).fill(null);let cursor=0,count=0;
 const posAttr=new T.BufferAttribute(buf,3).setUsage(T.DynamicDrawUsage),colorAttr=new T.BufferAttribute(tint,3).setUsage(T.DynamicDrawUsage);geom.setAttribute('position',posAttr);geom.setAttribute('color',colorAttr);geom.setDrawRange(0,0);
 const m=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.30,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,side:T.DoubleSide});
 const marks=new T.Mesh(geom,m);marks.frustumCulled=false;marks.renderOrder=2;scene.add(marks);
 return {reset(){cursor=count=0;prev.fill(null);geom.setDrawRange(0,0)},tick(cars){
 let dirty=false;
 for(const c of cars){const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw),slip=Math.abs(c.vx*cs-c.vz*sn);
 for(let side=0;side<2;side++){const i=c.id*2+side,ox=side?-.82:.82, radius=.091, x=c.x+cs*ox-sn*.81,z=c.z-sn*ox-cs*.81,y=GarageArena.height(x,z,c.y)+.038;
 const active=c.grounded&&c.surface!=='gravel'&&(slip>2.1||c.boosting&&Math.abs(c.speed)<8||Math.abs(c.steer)>.65&&Math.abs(c.speed)>9);
 if(!active){prev[i]=null;continue}const q=prev[i],r=[x-cs*radius,y,z+sn*radius,x+cs*radius,y,z-sn*radius];if(q){const d=Math.hypot(q[0]-r[0],q[2]-r[2]);if(d<.13)continue;if(d<1.6&&Math.abs(q[1]-r[1])<.52){const j=(cursor++%N)*18, list=[q[0],q[1],q[2],q[3],q[4],q[5],r[0],r[1],r[2],r[0],r[1],r[2],q[3],q[4],q[5],r[3],r[4],r[5]];buf.set(list,j);const a=.08+Math.random()*.045;for(let n=0;n<18;n++)tint[j+n]=a;count=Math.min(N,count+1);dirty=true}}prev[i]=r}}
 if(dirty){posAttr.needsUpdate=colorAttr.needsUpdate=true;geom.setDrawRange(0,count*6)}
 }};
}
// Soft contact at each tyre is still visible where the roof blocks the sun.
function makeWheelContacts(T){
 const patches=16, corners=[[-.43,-.56],[-.43,.56],[.43,-.56],[.43,.56]];
 const pos=new T.BufferAttribute(new Float32Array(patches*4*3),3).setUsage(T.DynamicDrawUsage);
 const opacity=new T.BufferAttribute(new Float32Array(patches*4),1).setUsage(T.DynamicDrawUsage);
 const geom=new T.BufferGeometry(),uv=[],indices=[];
 for(let i=0;i<patches;i++){
   const k=i*4;
   uv.push(-1,-1,-1,1,1,-1,1,1);
   indices.push(k,k+1,k+2,k+2,k+1,k+3);
 }
 geom.setAttribute('position',pos);geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geom.setAttribute('strength',opacity);geom.setIndex(indices);geom.setDrawRange(0,0);
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
   vertexShader:`attribute float strength;varying float shade;varying vec2 footprint;
     void main(){shade=strength;footprint=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying float shade;varying vec2 footprint;
     void main(){float fade=1.-smoothstep(.015,1.,dot(footprint,footprint));
       gl_FragColor=vec4(.055,.058,.06,shade*fade*fade);}`});
 const mesh=new T.Mesh(geom,mat);mesh.name='Tyre contact shadows';mesh.frustumCulled=false;mesh.renderOrder=2;
 scene.add(mesh);
 return function updateContacts(models){
   let count=0;
   for(const model of models){
     const body=model.group.position,yaw=model.group.rotation.y,sn=Math.sin(yaw),cs=Math.cos(yaw);
     for(const {carrier} of model.wheels){
       const wheel=carrier.position,x=body.x+cs*wheel.x+sn*wheel.z,z=body.z-sn*wheel.x+cs*wheel.z;
       const tread=body.y+wheel.y-.43,floor=GarageArena.height(x,z,tread),gap=tread-floor;
       if(gap<-.36||gap>=.5)continue;
       const turn=yaw+carrier.rotation.y,si=Math.sin(turn),co=Math.cos(turn);
       let sum=0,largestStep=0;
       for(let j=0;j<4;j++){
         const [side,forward]=corners[j],px=x+co*side+si*forward,pz=z-si*side+co*forward;
         const h=GarageArena.height(px,pz,floor);
         pos.setXYZ(4*count+j,px,h+.037,pz);
         sum+=h;largestStep=Math.max(largestStep,Math.abs(h-floor));
       }
       // A quad must follow one continuous surface, even alongside a deck edge.
       if(largestStep>.48||Math.abs(sum*.25-floor)>.07)continue;
       const strength=.52*(1-Math.max(0,gap)*2)**2;
       opacity.array.fill(strength,count*4,count*4+4);count++;
     }
   }
   geom.setDrawRange(0,6*count);mesh.visible=count>0;
   if(count){pos.needsUpdate=true;opacity.needsUpdate=true}
 };
}
let updateWheelContacts;
function buildStage(){if(stageBuilt){loadCourse();return;}const T=window.THREE;if(!T||!window.GarageArena||!window.GarageTrucks||!window.GarageSim)throw Error('Не удалось загрузить файлы гаража.');renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.55));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.98;$('#stage').replaceChildren(renderer.domElement);scene=new T.Scene();cam=new T.PerspectiveCamera(54,1,.09,280);cam.name='Chase camera';loadCourse();makeEnvironment(T);flag=GarageTrucks.createFlag(T);scene.add(flag);flag.position.set(0,GarageArena.height(0,0),0);fxBag=createFX(T);skids=makeSkids(T);stageBuilt=true;resize();renderer.domElement.addEventListener('webglcontextlost',graphicsLost)}
function graphicsLost(event){
 event.preventDefault();
 pauseGame();
 clearInput();
 A.enabled(false);
 modeTo('error');
 panel('graphics-lost','ГРАФИКА','Потеряна связь с GPU',
   '<p class="dialog-text">Перезагрузи игру, чтобы восстановить трёхмерную сцену.</p>',
   [['Перезагрузить',()=>location.reload(),true]]);
}
function resize(){if(!stageBuilt)return;renderer.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/Math.max(1,innerHeight);cam.fov=cam.aspect<.86?66:54;cam.updateProjectionMatrix();fxBag.resize()}
function makeCars(ids=GarageSim.lineup(livery,lobby?.net?.models)){
 // A guest may pick the same model as the host. Share geometry, never moving parts.
 if(solo())ids=ids.slice(0,1);
 if(!fleet)fleet=choices.map(()=>[]);
 for(const v of visuals)scene.remove(v.group);
 const used=[0,0,0,0];
 playerColors=ids.map(i=>choices[i][0]);
 visuals=ids.map(i=>{
   const v=fleet[i][used[i]++]??=GarageTrucks.create(THREE,choices[i][0],i);
   scene.add(v.group);
   return v;
 });
 sim.reset(ids);
 if(!updateWheelContacts)updateWheelContacts=makeWheelContacts(THREE);
 for(const v of visuals)v.hitRemaining=0;
 fxBag.reset();$('#callout').className='';
 recentHits=[];hitSequence=0;lastSeenHit=0;joinedAt=-1;
}
function start(){if(loading||lobby?.net?.role==='guest')return;closePanel();clearInput();A.init();A.mute(muted);loading=true;document.body.classList.add('launching');$('#start').disabled=true;$('#start').lastChild.textContent=' ВЫЕЗЖАЕМ…';requestAnimationFrame(()=>setTimeout(()=>{try{buildStage();makeCars();skids.reset();round++;netClock=0;netEvents=[];remoteRecover={};easeCars=[];cd=introLength;cdLast=-1;visualClock=0;calloutUntil=0;clockUI=0;$('#callout').classList.remove('show');$('#countdown').hidden=false;$('#target').hidden=true;modeTo('countdown');startLights(cd);updateModel(0);director(1,true);updateUI();drawRadar();renderer.render(scene,cam);last=performance.now();sendWorld()}catch(e){console.error(e);modeTo('menu');panel('error','ЗАПУСК ГАРАЖА','Не удалось открыть 3D','<p class="dialog-text">Для заезда нужен WebGL. Открой игру в браузере с включённым аппаратным ускорением и попробуй снова.</p>',[['Понятно',closePanel,true]])}finally{document.body.classList.remove('launching');loading=false;$('#start').disabled=false;$('#start').lastChild.textContent='ОДИНОЧНЫЙ ЗАЕЗД'}},20))}
let drawnBall;
function updateModel(dt){
 const charge=guardRemaining()/GarageSim.rules.protection;trapVisual.update(sim.hazards,visualClock);const guest=lobby?.net?.role==='guest';
 if(guest)easeCars=guestMotion.frame(sim,me(),activeInput,performance.now(),dt);
 drawnBall=guest&&sim.ball?guestMotion.ball()||sim.ball:sim.ball;
 if(solo())trackView.environment.userData.animate(visualClock,sim,mode==='countdown'&&cd>introLength-shotTime);
 else trackView.environment.userData.animate?.(visualClock,drawnBall);
 powerVisual.update(sim.pickups,sim.shots,visualClock,guest?easeCars:sim.cars,cam.position);
 for(let i=0;i<visuals.length;i++){const draw=guest?easeCars[i]:sim.cars[i];
 GarageTrucks.update(visuals[i],draw,dt,visualClock,sim.owner===i,charge)}
 updateWheelContacts(visuals);
 flag.visible=!race()&&sim.owner<0;if(flag.visible){flag.scale.setScalar(solo()?2.45:1.55);flag.rotation.y=solo()?Math.PI/2:Math.atan2(cam.position.x-sim.flag.x,cam.position.z-sim.flag.z)+.16;flag.position.set(sim.flag.x,sim.flag.y,sim.flag.z);flag.userData.animate?.(visualClock,1.8)}}
const vec={};
function point(n){return vec[n]||(vec[n]=new THREE.Vector3())}
// Keep the sight line from the bed to the camera inside the same passage.
function clearCameraBoom(car, pivot, eye){
 const arena=GarageArena, reach=Math.hypot(eye.x-pivot.x,eye.z-pivot.z);
 const steps=Math.max(1,Math.ceil(reach/.42));
 if(arena.bank){
   // Keep enough distance to see the truck even when reversing into the
   // terrace rail. The camera can look over the rail from the apron.
   const clip=arena.railContact(eye.x,eye.z,eye.y,.42);
   if(clip){
     eye.y=Math.max(eye.y,arena.deck+4.3);
     const excess=Math.max(0,clip.depth-3.5);
     eye.x+=clip.nx*excess;eye.z+=clip.nz*excess;
   }
   let limit=Infinity;
   for(let i=1;i<=steps;i++){
     const t=i/steps,x=lerp(pivot.x,eye.x,t),z=lerp(pivot.z,eye.z,t);
     let top=arena.height(x,z,car.y)+.65;
     if(arena.railContact(x,z,0,.45))top=Math.max(top,arena.deck+2.35);
     for(const o of arena.obstacles)if(Math.hypot(x-o.x,z-o.z)<o.r)top=Math.max(top,o.base+o.h+.45);
     eye.y=Math.max(eye.y,Math.min(pivot.y+reach*1.35,pivot.y+(top-pivot.y)/t));
     const roof=arena.ceiling(x,z,car.y);
     if(roof<Infinity){
       if(roof<=pivot.y+.35||top>roof-.4){
         eye.lerp(pivot,1-(i-1)/steps);break;
       }
       limit=Math.min(limit,pivot.y+(roof-.35-pivot.y)/t);
     }
   }
   eye.y=Math.min(eye.y,limit);
   return;
 }
 const onDeck=arena.surface(car.x,car.z,car.y)==='wood' && car.y>=arena.height(car.x,car.z)-.8;
 if(!onDeck){
   // The eye may be outside the far portal even while its sight line crosses the roof.
   for(let i=1;i<=steps;i++){
     const t=i/steps,x=lerp(pivot.x,eye.x,t),z=lerp(pivot.z,eye.z,t);
     const roof=arena.ceiling(x,z,car.y);
     if(roof>pivot.y+.3)eye.y=Math.min(eye.y,pivot.y+(roof-.3-pivot.y)/t);
   }
 }
 for(let i=1;i<=steps;i++){
   const t=i/steps,x=lerp(pivot.x,eye.x,t),z=lerp(pivot.z,eye.z,t),y=lerp(pivot.y,eye.y,t);
   const wall=arena.walls.some(w=>y<w.h+.2 && Math.abs(x-w.x)<w.w/2+.18 && Math.abs(z-w.z)<w.l/2+.18);
   const pier=arena.obstacles.some(o=>o.kind==='pier' && y<o.h+.18 && (x-o.x)**2+(z-o.z)**2<(o.r+.18)**2);
   if(wall||pier||arena.railContact?.(x,z,y-.14,.18)||y<arena.height(x,z,y)+.24||Math.abs(x)>arena.bounds.x+1.4||Math.abs(z)>arena.bounds.z+1.4){
     eye.lerp(pivot,1-(i-1)/steps);
     break;
   }
 }
}
// Each move has its own camera rail and focus rail. Both follow the host clock.
const rails={
 attic:[
  [[-20,133,44],[-5,116,31],[-6,0,10],[-5,0,8]],
  [[38,8,46],[48,6,40],[49,2,28],[49,2,28]],
  [[36,14,-22],[54,25,-20],[68,6,-44],[70,12,-42]]
 ],
 pool:[
  [[-10,140,38],[8,115,30],[-2,1,6],[3,2,4]],
  [[91,22,9],[64,20,4],[48,11,0],[32,7,0]],
  [[-7,2.1,-11],[-1,1.75,-9],[0,1.2,-15],[0,1.1,-15]]
 ],
 circuit:[
  [[48,197,-158],[-32,166,-131],[0,0,-18],[0,0,-10]],
  [[110,13,35],[98,14,57],[91,7,67],[63,9.5,76]],
  [[104,2.4,-16],[117,1.3,-16],[109,1,-23],[112,1,-23]]
 ],
 flag:[
  [[44,18,-34],[18,15,-32],[0,1,6],[0,1,6]],
  [[6,4,-7],[-3,2,-6.5],[0,1.35,0],[0,1.35,0]],
  [[6,2.7,-2.5],[5,1.2,7],[11,1,4],[11,1,4]]
 ]
};
const workshopRival=[[1,2.7,9],[-9,1.35,6],[-6,1,13],[-6,1,13]];
// In portrait, look along the long axis so both hairpins fit.
const verticalPort=[[115,287,15],[96,245,-18],[0,0,0],[-5,0,0]];
const flyover=$('#flyover'),skip=$('#skip-intro');
let shot=-1,viewTime=introLength;
function caption(i){
 const [title,detail]=solo()?[
  ['Лабиринт','После падения начинаешь сначала'],
  ['На время','Разбей щит и пройди повороты за '+GarageArena.sprint.limit+' с'],
  ['Спираль','Поднимись к флагу по узкой дороге']
 ][i]:[
  [$('#back-step span').textContent,race()?'3 круга по '+Math.round(GarageArena.length)+' м':'Захват флага · 60 с'],
  level==='pool'?['Прыжок с доски','Пролети сквозь кольцо · +2 турбо']:race()?['Эстакада','Подъём над причалом']:['Флаг','В центре мастерской'],
  ['Соперники','']
 ][i];
 flyover.dataset.shot=String(i+1);
 flyover.querySelector('small').textContent=solo()?'СОЛО':'0'+(i+1)+' / 03';
 flyover.querySelector('strong').textContent=title;
 const info=flyover.querySelector('.scene-detail');
 info.textContent=detail;
 if(i===2&&!solo())playerColors.forEach((color,id)=>{
   if(id===me())return;
   const driver=document.createElement('span');
   driver.style.setProperty('--paint',color);driver.textContent=pilot(id);
   info.append(driver);
 });
}
function lens(fov,farPlane,nearPlane=.09){
 if(Math.abs(cam.fov-fov)<.01&&cam.far===farPlane&&cam.near===nearPlane)return;
 cam.fov=fov;cam.far=farPlane;cam.near=nearPlane;cam.updateProjectionMatrix();
}
function director(dt,snap=false){
 const guest=lobby?.net?.role==='guest';
 // Interpolate between network updates without rewinding through a cut.
 if(snap)viewTime=introLength;
 const lag=guest?cap((performance.now()-roundStamp)*.001,0,.15):0;
 viewTime=Math.min(viewTime,cd-lag);
 if(mode!=='countdown'||viewTime<=settle){
   if(shot!==-1){flyover.hidden=true;shot=-1;snap=true}
   if(mode==='countdown')document.body.style.setProperty('--fade',cap(1-(settle-viewTime)/.46,0,1));
   scene.fog=trackView.group.fog;
   chase(dt,snap);return;
 }
 if(level==='pool')trackView.environment.userData.clearView();
 const elapsed=introLength-viewTime,i=Math.min(2,Math.floor(elapsed/shotTime));
 const local=elapsed-i*shotTime,u=local/shotTime;
 const t=reduceMotion ? .5 : u*(.5+u*(1.5-u));
 const visibility=cap(Math.min(local/(i ? .42 : .68),(shotTime-local)/.32),0,1);
 document.body.style.setProperty('--fade',1-visibility*visibility*(3-2*visibility));
 flyover.hidden=false;skip.hidden=guest;
 if(i!==shot||snap){shot=i;caption(i);A.fx('flyby')}
 const narrow=cam.aspect<.86,aerial=i===0&&(race()||solo());
 if(aerial&&!trackView.haze){
   trackView.haze=trackView.group.fog.clone();
   trackView.haze.density=.00115;
 }
 scene.fog=aerial?trackView.haze:trackView.group.fog;
 let rail=rails[level][i];
 if(aerial&&narrow)rail=verticalPort;
 if(solo()&&narrow&&i===0)rail=[[-76,196,9],[-61,170,-4],[-5,1,0],[-7,1,0]];
 if(i===2&&level==='flag'&&me()!==3)rail=workshopRival;
 if(level==='pool'&&i===0&&narrow)rail=[[-60,166,6],[-50,131,-4],[-12,0,0],[-8,1,0]];
 if(level==='pool'&&i===2&&me()===1)rail=[[7,3,12],[-4,1.9,9],[0,1,15],[0,1,15]];
 const [from,to,focus,end]=rail;
 const aim=point('introAim').set(lerp(focus[0],end[0],t),lerp(focus[1],end[1],t),lerp(focus[2],end[2],t));
 cam.position.set(lerp(from[0],to[0],t),lerp(from[1],to[1],t),lerp(from[2],to[2],t));
 if(i===2&&race())cam.position.z+=Math.sin(t*Math.PI)*(narrow?4:1.55);
 // At altitude a longer near plane prevents the quay from flickering through the road.
 if(solo()&&i===0)lens(narrow?cap(81+(.46-cam.aspect)*70,66,95):cap(65+(1.65-cam.aspect)*42,65,98),360,2);
 else if(aerial)lens(narrow?89:Math.max(62,85-15*cam.aspect),1000,10);
 else if(level==='pool'&&i===0)lens(narrow?82:cap(62+42*(1.68-cam.aspect),62,94),410,3);
 else lens((i===0?62:51)+(narrow?20:0),280);
 cam.lookAt(aim);
}
skip.onclick=()=>{
 if(mode!=='countdown'||lobby?.net?.role==='guest'||cd<=settle)return;
 cd=settle;director(0,true);sendWorld();
};
function chase(dt,snap=false){
 if(solo()){
   const c=sim.cars[0],portrait=cam.aspect<.86;
   camYaw+=ang(c.yaw-camYaw)*(snap?1:smooth(10,dt));
   const dx=Math.sin(camYaw),dz=Math.cos(camYaw),speed=Math.abs(c.speed);
   // The next turn of the helix is only eleven metres above the road.
   // Keep both cameras under it, and track the full rise of the lower deck.
   const helix=GarageArena.spiral;
   const nearSpiral=sim.checkpoint===7?(sim.climb>0?1:cap((c.x-helix.x+helix.r+4)/9,0,1)):0;
   const dist=lerp((far?10:7.25)+(portrait?1.15:0)+speed*.064,far?8.35:7.1,nearSpiral);
   camFloor=lerp(camFloor,Math.max(0,c.y),snap?1:smooth(12,dt));
   const air=sim.checkpoint===4&&!c.grounded?Math.min(1.7,camFloor*.19):0;
   const look=3.1+nearSpiral*.4;
   const aim=point('aim').set(c.x+dx*look,camFloor+.58-air,c.z+dz*look);
   const lift=lerp((far?9.5:6.25)+.036*speed,far?7.05:6.7,nearSpiral);
   const eye=point('eye').set(c.x-dx*dist,lift+camFloor,c.z-dz*dist);
   // Raise the camera over the workshop cabinet on a tight turn.
   if(eye.x>-25.8&&eye.x< -16.2&&eye.z>-9&&eye.z<5)eye.y=Math.max(eye.y,10);
   lens((portrait?70:58)+(reduceMotion?0:speed*.16),320);
   cam.position.copy(eye);cam.lookAt(aim);return;
 }
 const c=(lobby?.net?.role==='guest'&&easeCars[me()])||sim.cars[me()];
 camYaw+=ang(c.yaw-camYaw)*(snap?1:smooth(6.9,dt));
 const dx=Math.sin(camYaw),dz=Math.cos(camYaw),narrow=cam.aspect<.86;
 const pool=!!GarageArena.bank;
 const wide=reduceMotion?0:cap((Math.abs(c.speed)-10)*.35,0,7);
 lens(lerp(cam.fov,(narrow?66:pool?57:54)+wide,snap?1:smooth(4,dt)),280);
 const dist=(far?8.8:pool?6.45:5.65)*(cam.aspect<.80?1.18:1)+cap(Math.abs(c.speed)*.05,0,.98);
 const shoulder=narrow?.27:1.04,tx=c.x-dx*dist+dz*shoulder,tz=c.z-dz*dist-dx*shoulder;
 camFloor=lerp(camFloor,Math.max(c.y,GarageArena.height(c.x,c.z,c.y)-.1),snap?1:smooth(7.5,dt));
 const diving=pool&&c.x>=GarageArena.hoop.x&&c.x<=GarageArena.board.start&&
   Math.abs(c.z)<7&&c.y>GarageArena.board.top-1.6&&dx<-.45;
 const high=camFloor+(far?5:pool?3.54:3.34)+Math.abs(c.speed)*.012+(diving?1.34:0);
 const eye=point('eye').set(tx,Math.max(high,GarageArena.height(tx,tz,c.y)+(pool?3.35:.72)),tz);
 const pivot=point('pivot').set(c.x,c.y+1.2,c.z);
 if(!snap && cam.position.distanceToSquared(pivot)<4*dist*dist)eye.lerp(cam.position,1-smooth(6.6,dt));
 clearCameraBoom(c,pivot,eye);
 if(pool)trackView.environment.userData.clearView(pivot,eye);
 cam.position.copy(eye);
 const grade=GarageArena.slope?.(c.x,c.z,dx,dz,c.y)||0;
 camGrade=lerp(camGrade,diving?-.14:pool?cap(grade,-.25,.16):grade,snap?1:smooth(8,dt));
 // Keep a falling truck above the bottom HUD while the boom catches up.
 const focusY=pool?Math.min(camFloor,c.y+.48):camFloor;
 cam.lookAt(point('aim').set(c.x+dx*2.15-dz*.25,focusY+(pool?1.67:.75)+camGrade*4,c.z+dz*2.15+dx*.25));
}
const radarXY=c=>[(GarageArena.bounds.x-c.x)/(2*GarageArena.bounds.x)*232,(GarageArena.bounds.z-c.z)/(2*GarageArena.bounds.z)*178];
function atticRadar(c){
 const course=GarageArena;
 c.fillStyle='#192425';c.fillRect(0,0,232,178);
 c.save();c.translate(116,89);c.scale(116/course.bounds.x,89/course.bounds.z);
 for(const r of course.roads){
   if(r.type==='slider'||r.type==='bridge')continue;
   c.lineWidth=r.width;c.lineJoin='round';
   c.strokeStyle='#665f55';
   c.beginPath();r.points.forEach(([x,z],i)=>i?c.lineTo(x,z):c.moveTo(x,z));c.stroke();
 }
 c.fillStyle='#807666';
 for(const p of course.pads)c.fillRect(p.x-p.w/2,p.z-p.d/2,p.w,p.d);
 c.restore();
}
function drawRun(){
 mctx.drawImage(radarFloor,0,0);mctx.save();
 mctx.translate(116,89);mctx.scale(116/GarageArena.bounds.x,89/GarageArena.bounds.z);
 const c=sim.cars[0],{sprint,slider,weights}=GarageArena;
 mctx.lineJoin='round';mctx.strokeStyle='#7edcca';
 for(const r of GarageArena.roads){
   if(r.stage!==sim.checkpoint||r.type==='slider'||r.type==='bridge')continue;
   mctx.lineWidth=r.width;mctx.beginPath();
   r.points.forEach(([x,z],i)=>i?mctx.lineTo(x,z):mctx.moveTo(x,z));mctx.stroke();
 }
 mctx.fillStyle=sim.bridge===1?'#5df2d0':'#735182';
 mctx.fillRect(sprint.x-sprint.width/2,sprint.end,sprint.width,sprint.lip-sprint.end);
 mctx.fillStyle=['boarding','docked'].includes(sim.ferry)?'#5df2d0':'#ec9a52';
 mctx.fillRect(slider.x+sim.slide-slider.width/2,slider.far,slider.width,slider.near-slider.far);
 mctx.fillStyle='#ff5a37';
 weights.forEach((w,i)=>{
   if(sim.passed&(1<<i))return;
   mctx.beginPath();mctx.arc(w.x+sim.swings[i],w.z,2.1,0,2*Math.PI);mctx.fill();
 });
 // Only the flag and the driver's dot need to stay readable on a phone.
 const scale=Math.max(1,145/(map.clientWidth||145));
 mctx.save();mctx.translate(sim.flag.x,sim.flag.z);mctx.scale(scale,scale);
 mctx.strokeStyle='#101b1a';mctx.lineWidth=1.5;mctx.fillStyle='#ffda35';
 mctx.beginPath();mctx.moveTo(-2,3);mctx.lineTo(-2,-7);mctx.lineTo(6,-7);
 mctx.lineTo(6,-1);mctx.lineTo(-2,-1);mctx.fill();mctx.stroke();mctx.restore();
 mctx.translate(c.x,c.z);mctx.rotate(c.yaw);mctx.scale(scale,scale);
 mctx.beginPath();mctx.arc(0,0,4.6,0,2*Math.PI);
 mctx.strokeStyle='#101b1a';mctx.lineWidth=1.8;mctx.fillStyle='#fff';mctx.fill();mctx.stroke();
 mctx.beginPath();mctx.arc(0,2,1.35,0,2*Math.PI);mctx.fillStyle='#101b1a';mctx.fill();
 mctx.restore();
}
function makeRadarFloor(){
 const s=document.createElement('canvas');s.width=232;s.height=178;
 const c=s.getContext('2d'),arena=GarageArena,b=arena.bounds,kx=s.width/(2*b.x),kz=s.height/(2*b.z);
 if(solo()){atticRadar(c);return s;}
 c.fillStyle='#34423d';c.fillRect(0,0,s.width,s.height);
 if(arena.bank){
   for(let v=0;v<s.height;v++)for(let u=0;u<s.width;u++){
     const x=b.x-(u+.5)/kx,z=b.z-(v+.5)/kz,r=arena.radius(x,z);
     c.fillStyle=arena.railContact(x,z,0,0)?'#111e20':
       r>22?'#695e47':r>20.5?'#e7d8b7':r>10?'#2d7c89':'#164b57';
     c.fillRect(u,v,1,1);
   }
   for(const [x,side] of arena.exits){
     const z=arena.contour(x,side*27)[1],u=(b.x-x)*kx,v=(b.z-z)*kz;
     c.strokeStyle='#ffefad';c.lineWidth=1.5;c.beginPath();c.moveTo(u-3,v);c.lineTo(u,v-3*side);c.lineTo(u+3,v);c.stroke();
   }
   const board=arena.board;
   c.fillStyle='#25bfae';c.fillRect((b.x-board.start)*kx,(b.z-board.half)*kz,(board.start-board.tip)*kx,board.half*2*kz);
   c.fillStyle='#fff4c0';
   for(let x=board.tip+5;x<board.start;x+=10){
     const u=(b.x-x)*kx;c.beginPath();c.moveTo(u,84);c.lineTo(u+5,89);c.lineTo(u,94);c.fill();
   }
   c.strokeStyle='#ffcb31';c.lineWidth=3;
   c.beginPath();c.ellipse(...radarXY({x:arena.hoop.x,z:0}),3,arena.hoop.r*kz,0,0,Math.PI*2);c.stroke();
   for(const r of arena.ramps){
     c.save();c.translate(...radarXY(r));c.scale(-r.dir*kx/1.55,kz/2.6);
     c.fillStyle='#cc9559';c.fillRect(-14,-14,22,28);
     c.beginPath();c.moveTo(-7,-8);c.lineTo(1,0);c.lineTo(-7,8);c.strokeStyle='#fff0c7';c.lineWidth=2;c.stroke();c.restore();
   }
   for(const o of arena.obstacles){
     c.beginPath();c.ellipse(...radarXY(o),o.r*kx*.8,o.r*kz*.8,0,0,Math.PI*2);
     c.strokeStyle=o.kind==='island'?'#86b75d':o.kind==='duck'?'#ffc630':'#ff8750';
     c.lineWidth=o.r>3?4:2;c.stroke();
   }
   return s;
 }
 const earth=['#637165','#78836c','#8b8d72','#a09b7d'];
 for(let v=0;v<s.height;v+=2)for(let u=0;u<s.width;u+=2){
   const x=b.x-(u+1)/kx,z=b.z-(v+1)/kz,surface=arena.surface(x,z);
   if(surface==='concrete')continue;
   c.fillStyle=surface==='gravel'?earth[Math.min(3,Math.floor(arena.height(x,z)))]:surface==='wood'?'#9b7955':'#202f2b';
   c.fillRect(u,v,2,2);
 }
 c.strokeStyle='#596860';c.lineWidth=.6;
 for(let i=1;i<6;i++){c.beginPath();c.moveTo(i*s.width/6,0);c.lineTo(i*s.width/6,s.height);c.stroke()}
 for(let i=1;i<5;i++){c.beginPath();c.moveTo(0,i*s.height/5);c.lineTo(s.width,i*s.height/5);c.stroke()}
 for(const j of arena.crossings){
   c.save();c.translate(...radarXY(j));c.scale(kx,kz);c.rotate(-j.a);
   c.strokeStyle='#d5bc87';c.lineWidth=.7;
   for(const side of [-1,1]){
     c.beginPath();c.moveTo(side*j.w/2,-j.l/2);c.lineTo(side*j.w/2,j.l/2);c.stroke();
   }
   c.strokeStyle='#d7e3cc';c.setLineDash([1.5,1.3]);c.beginPath();
   c.moveTo(-j.w/2-3,0);c.lineTo(j.w/2+3,0);c.stroke();c.restore();
 }
 // The two solid jambs frame the traversable tunnel shown by the dashed line.
 c.fillStyle='#212c29';
 if(arena.rails){
   c.strokeStyle='#bac9bf';c.lineWidth=.85;c.beginPath();
   for(const r of arena.rails){c.moveTo(...radarXY(r));c.lineTo(...radarXY({x:r.x+r.dx,z:r.z+r.dz}));}
   c.stroke();
 }
 for(const wall of arena.walls){
   const [x,y]=radarXY(wall),width=wall.w*kx,depth=Math.max(2.8,wall.l*kz);
   c.fillRect(x-width/2,y-depth/2,width,depth);
 }
 for(const o of arena.obstacles){
   c.fillStyle='#18221f';c.beginPath();c.arc(...radarXY(o),o.r*kx,0,Math.PI*2);c.fill();
 }
 return s;
}
function drawRadar(){
 if(solo())return drawRun();
 mctx.drawImage(radarFloor,0,0);
 // World positions follow the map scale. Symbols keep their size in CSS pixels.
 const unit=map.width/(map.clientWidth||map.width);
 function symbolAt(object){
   const [x,y]=radarXY(object);
   mctx.setTransform(unit,0,0,unit,x,y);
   mctx.strokeStyle='#12201c';
   mctx.lineWidth=1.15;
   mctx.lineJoin='round';
   mctx.beginPath();
 }
 mctx.save();
 if(sim.ball){
   symbolAt(sim.ball);mctx.arc(0,0,3.3,0,Math.PI*2);mctx.fillStyle='#ffedb9';mctx.fill();mctx.stroke();
 }
 for(const item of sim.pickups||[]){
   if(item.cooldown>0)continue;
   symbolAt(item);
   if(item.type==='boost'){
     mctx.fillStyle='#57e9db';
     mctx.moveTo(-2.2,-4.6);mctx.lineTo(3.5,-4.6);mctx.lineTo(1,.1);mctx.lineTo(3.4,.1);
     mctx.lineTo(-2.8,5);mctx.lineTo(-1.3,1);mctx.lineTo(-3.4,1);
   }else{
     mctx.fillStyle='#c197ff';
     mctx.moveTo(-3.7,1);mctx.lineTo(.9,-3.6);mctx.lineTo(3.8,-.7);
     mctx.lineTo(-.8,3.8);mctx.lineTo(-3.7,3.8);
   }
   mctx.closePath();mctx.fill();mctx.stroke();
 }
 for(const h of sim.hazards){
   symbolAt(h);
   if(h.type==='mine'){
     mctx.fillStyle='#ffae59';
     mctx.moveTo(0,-3.8);mctx.lineTo(3.9,3);mctx.lineTo(-3.9,3);mctx.closePath();
   }else{
     mctx.fillStyle='#d5bcf6';
     mctx.ellipse(0,0,4.1,2.1,-.38,0,Math.PI*2);
   }
   mctx.fill();mctx.stroke();
 }
 for(let i=sim.cars.length-1;i>=0;i--){
   const car=sim.cars[(me()+i)%sim.cars.length];
   symbolAt(car);
   if(car.id===sim.owner){
     mctx.arc(0,0,5.9,0,Math.PI*2);mctx.lineWidth=2.8;mctx.stroke();
     mctx.lineWidth=1.5;mctx.strokeStyle='#ffe449';mctx.stroke();
     mctx.strokeStyle='#12201c';mctx.lineWidth=1.15;mctx.beginPath();
   }
   mctx.fillStyle=car.id===me()?'#fff':playerColors[car.id];
   if(car.id===me()){
     mctx.rotate(car.yaw);mctx.scale(1.35,1.35);
     mctx.moveTo(0,-4.8);mctx.lineTo(3.5,3.3);mctx.lineTo(0,1.9);mctx.lineTo(-3.5,3.3);mctx.closePath();
   }else mctx.arc(0,0,2.9,0,Math.PI*2);
   mctx.fill();mctx.stroke();
 }
 if(!race()&&sim.owner<0){
   symbolAt(sim.flag);mctx.fillStyle='#ffdb35';
   mctx.moveTo(0,-4.6);mctx.lineTo(4.6,0);mctx.lineTo(0,4.6);mctx.lineTo(-4.6,0);mctx.closePath();
   mctx.fill();mctx.stroke();
 }
 mctx.restore();
}
let boardKey='',swingSignal,deckSignal;
const boostButton=$('[data-input=boostUse]'),fireButton=$('[data-input=fire]');
function setCharge(button,count,label){
 if(button.dataset.charge!==String(count)){
   button.dataset.charge=String(count);
   button.setAttribute('aria-disabled',String(count===0));
   button.querySelectorAll('.charges i').forEach((slot,i)=>slot.classList.toggle('filled',i<count));
 }
 if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
}
function runHud(car){
 swingSignal=sim.signals;deckSignal=sim.ferry;
 const stage=GarageArena.checkpoints[sim.checkpoint],n=stage.id;
 const limit=GarageArena.sprint.limit,timed=sim.remaining>0;
 const el=$('#positions'),board='attic-'+n+(timed?'-sprint':'');
 if(board!==boardKey){
   el.innerHTML='<section><strong></strong><small></small></section>'+
     '<progress aria-label="'+(timed?'Осталось времени':'Пройдено')+'" max="'+(timed?limit:GarageArena.checkpoints.length-1)+'"></progress>';
   boardKey=board;
 }
 const timer=timed?(sim.remaining<=3?'urgent':'active'):'';
 if(el.dataset.timer!==timer)el.dataset.timer=timer;
 const tenths=Math.ceil(sim.remaining*10)/10;
 const climbing=n===7&&sim.balance===1;
 const title=timed?tenths.toFixed(1).replace('.',',')+' с':climbing?(sim.climb>=.99?'Финиш':'Спираль'):stage.title;
 const detail=timed?'до ворот':fmt(sim.time);
 const heading=el.querySelector('strong'),caption=el.querySelector('small'),progress=el.querySelector('progress');
 if(heading.textContent!==title)heading.textContent=title;
 if(caption.textContent!==detail)caption.textContent=detail;
 const value=timed?tenths:n+(climbing ? .2+.75*sim.climb : 0);
 if(progress.value!==value)progress.value=value;
 const touchMode=touchControls.matches;
 const brake=touchMode?'':' · X';
 let tip=stage.hint;
 if(n===0)tip=touchMode?'Падение вернёт на старт':'WASD · X тормоз · R заново';
 if(n===1)tip='Выровняйся перед балкой';
 if(n===2||n===6)tip=car.grounded?(touchMode?'Прыжок у белой полосы':'Пробел у белой полосы'):'Держи прямо!';
 if(n===2&&car.x> -31.5)tip='Сбавь скорость перед поворотом';
 if(n===3){
   // The three middle pendulums share one launch signal and one stop line.
   const middle=(1<<1)|(1<<2)|(1<<3);
   const i=!(sim.passed&1)?0:(sim.passed&middle)!==middle?1:4;
   const w=GarageArena.weights[i],line=w.z-6.5;
   if(sim.passed&(1<<4))tip='Сбавь скорость перед трамплином';
   else if(car.z>8.5&&car.x< -30&&car.vz>3)tip='Тормози!'+brake;
   else if(Math.abs(car.x-w.x)>2||car.z<line-1.6||Math.cos(car.yaw)<.92)
     tip=i===1?'Три шара · стой у полосы':'Остановись у полосы';
   else if(car.z>line+.6||(activeInput.throttle>0&&car.vz>2))tip=i===1?'Не отпускай газ до третьего шара':'Держи газ!';
   else if(car.vz>3)tip='Остановись у полосы';
   else tip=(sim.signals&(1<<i))?'Газ!':'Жди зелёного';
 }
 if(n===4){
   const boost=touchMode?'Турбо':'Shift';
   const {landing,start}=GarageArena.launch;
   if(car.x>landing-7)tip='Тормози при посадке'+brake;
   else if(!car.grounded||car.boosting)tip='Держи прямо!';
   else if(car.x<start-2)tip='Разгон по центру · '+boost+' на бирюзовом';
   else if(car.boostCharges)tip=boost+' · полный газ!';
   else tip='Держи газ!';
 }
 if(n===5){
   if(car.cannonReady&&car.vx>16)tip='Тормози!'+brake;
   else if(car.cannonReady){
     if(Math.abs(car.x-GarageArena.sprint.x)>2.6)tip='Выровняйся перед мишенью';
     else tip=car.aimTarget===0?(touchMode?'Пушка':'F')+' · После выстрела '+limit+' с до ворот':'Наведи пушку на мишень';
   }
   else if(!timed)tip='Дождись моста';
   else tip='Успей в ворота!';
 }
 if(n===6&&car.x<28&&car.grounded){
   const {near,far,zone}=GarageArena.slider,mid=(near+far)/2;
   if(sim.ferry==='docked')tip='Съезжай с парома';
   else if(sim.ferry==='moving')tip='Стой до зелёного сигнала';
   else if(sim.ferry==='returning')tip='Жди паром у полосы';
   else if(car.z<=near){
     if(car.z<mid-zone)tip='Сдай назад в рамку';
     else tip=sim.park>0?'Не двигайся · '+Math.floor(sim.park*100)+'%':'Остановись в рамке'+brake;
   }else if(car.x>17||Math.cos(car.yaw)>-.78)tip='Выровняйся перед паромом';
   else tip='Заезжай и тормози в рамке'+brake;
 }
 if(n===7){
   const t=GarageArena.tilt;
   if(sim.balance===1){
     if(sim.climb>=.99)tip='Затормози у флага'+brake;
     else if(sim.climb>0)tip='Держись центра · полтора витка';
     else tip='Сбавь скорость перед подъёмом';
   }else if(car.x>t.x+t.zone)tip='Сдай назад до жёлтой рамки';
   else if(sim.balance>0)tip='Держи равновесие · '+Math.floor(sim.balance*100)+'%';
   else tip='Стой в рамке 1,25 с'+brake;
 }
 if(sim.fall)tip='';
 if($('#run-tip').textContent!==tip)$('#run-tip').textContent=tip;
 $('#target').hidden=true;if(cannonSight)cannonSight.visible=false;
 drawRadar();
}
function updateUI(){
 const car=sim.cars[me()],charges=car.boostCharges||0,armed=!!car.cannonReady,locked=armed&&car.aimTarget>=0;
 setCharge(boostButton,charges,'Ускорение, зарядов '+charges+(solo()?' из 1':' из 3'));
 setCharge(fireButton,Number(armed),armed?(locked?'Пушка, цель захвачена':'Пушка заряжена'):'Пушка, нет заряда');
 fireButton.classList.toggle('locked',locked);
 if(solo())return runHud(car);
 for(const [key,field,name] of [['mine','mineCd','Мина'],['oil','oilCd','Масло']]){
   const cd=Math.ceil(car[field]),button=$('[data-input='+key+']'),remaining=cd>0?cd+' с':'';
   if(button.dataset.cooldown!==remaining){
     button.dataset.cooldown=remaining;
     button.setAttribute('aria-label',cd>0?name+', перезарядка '+remaining:name);
   }
 }
 const board=sim.scores.map((t,i)=>({t,i})).sort((a,b)=>b.t-a.t).map(({t,i},rank)=>{
   const holder=sim.owner===i,driver=sim.cars[i];
   const status=race()?'<span class="race-status">'+
     (driver.boosting?'<svg role="img" aria-label="Ускорение"><use href="#i-boost"/></svg>':'')+
     (driver.cannonReady?'<svg role="img" aria-label="Пушка"><use href="#i-cannon"/></svg>':'')+'</span>':'';
   const place=race()?'<em aria-label="Место '+(rank+1)+'">'+(rank+1)+'</em>':'';
   return '<div class="'+(holder?'leading ':'')+(i===me()?'local':'')+'">'+place+'<i style="background:'+playerColors[i]+'"></i><span>'+pilot(i)+'</span><b>'+(race()?Math.min(3,Math.floor(sim.cars[i].gatesPassed/GarageArena.gates.length)+1)+'/3':fmt(t))+'</b>'+
     (holder?'<svg role="img" aria-label="С флагом"><use href="#i-flag"/></svg>':status)+'</div>';
 }).join('');
 if(board!==boardKey){$('#positions').innerHTML=board;boardKey=board;}
 drawRadar();updateTarget();
}
const targetObstacles=document.querySelectorAll(
 '.header-end,#positions,#callout,.power-rack,.radar,.touch-left,.touch-right,#touch-recover'
);
function targetPosition(el,x,y){
 const halfWidth=el.offsetWidth/2+5,halfHeight=el.offsetHeight/2+5;
 x=cap(x,halfWidth,innerWidth-halfWidth);y=cap(y,halfHeight,innerHeight-halfHeight);
 const blocks=[];
 for(const node of targetObstacles){
   if(node.id==='callout'&&!node.classList.contains('show'))continue;
   const box=node.getBoundingClientRect();
   if(box.width&&box.height)blocks.push({left:box.left-halfWidth,right:box.right+halfWidth,top:box.top-halfHeight,bottom:box.bottom+halfHeight});
 }
 const free=(cx,cy)=>!blocks.some(b=>cx>b.left&&cx<b.right&&cy>b.top&&cy<b.bottom);
 if(free(x,y))return {x,y};
 // The nearest free centre lies on an expanded panel edge or where two edges meet.
 const xs=[x],ys=[y];
 for(const b of blocks){xs.push(b.left,b.right);ys.push(b.top,b.bottom);}
 let best={x,y},distance=Infinity;
 for(const cx of xs)for(const cy of ys){
   if(cx<halfWidth||cx>innerWidth-halfWidth||cy<halfHeight||cy>innerHeight-halfHeight)continue;
   const d=(cx-x)**2+(cy-y)**2;
   if(d<distance&&free(cx,cy)){best={x:cx,y:cy};distance=d;}
 }
 return best;
}
let flagSightRay;
const flagSightHits=[];
const clothSamples=[[.12,.14],[.5,.75],[.88,.14]];
function occludedFlagTop(projected){
 const {shell,roofCorners}=visuals[me()],mount=sim.owner<0?flag:visuals[sim.owner].flag;
 const cloth=mount.userData.cloth;
 shell.updateWorldMatrix(true,false);cloth.updateWorldMatrix(true,false);
 const {widthSegments:cols,heightSegments:rows}=cloth.geometry.parameters;
 const pos=cloth.geometry.attributes.position,world=point('sightPoint');
 flagSightRay??=new THREE.Raycaster();
 const ray=flagSightRay.ray;ray.origin.copy(cam.position);
 // Only the player's painted shell can obscure these three samples. Glass,
 // wheels and the gaps around the suspension are deliberately excluded.
 for(const [u,v] of clothSamples){
   const index=Math.round(v*rows)*(cols+1)+Math.round(u*cols);
   world.fromBufferAttribute(pos,index).applyMatrix4(cloth.matrixWorld);
   ray.direction.subVectors(world,ray.origin);const distance=ray.direction.length();
   if(distance<.01)return null;
   ray.direction.multiplyScalar(1/distance);flagSightRay.far=distance-.005;
   flagSightHits.length=0;
   flagSightRay.intersectObject(shell,false,flagSightHits);
   if(!flagSightHits.length)return null;
 }
 const centre=Math.round(rows/2)*(cols+1)+Math.round(cols/2);
 projected.fromBufferAttribute(pos,centre).applyMatrix4(cloth.matrixWorld).project(cam);
 let top=-Infinity;
 for(const corner of roofCorners){
   world.fromArray(corner).applyMatrix4(shell.matrixWorld).project(cam);
   top=Math.max(top,world.y);
 }
 return (.5-.5*top)*innerHeight;
}
let cannonSight;
function updateCannonSight(){
 const car=sim.cars[me()],target=mode==='play'&&car.cannonReady&&visuals[car.aimTarget];
 if(!target){if(cannonSight)cannonSight.visible=false;return;}
 if(!cannonSight){
   const canvas=document.createElement('canvas');canvas.width=96;canvas.height=64;
   const ctx=canvas.getContext('2d');ctx.beginPath();
   for(const [x,y,dx,dy] of [[4,4,1,1],[92,4,-1,1],[4,60,1,-1],[92,60,-1,-1]]){
     ctx.moveTo(x+dx*16,y);ctx.lineTo(x,y);ctx.lineTo(x,y+dy*12);
   }
   ctx.lineJoin='round';ctx.lineWidth=7;ctx.strokeStyle='#352341';ctx.stroke();
   ctx.lineWidth=3.5;ctx.strokeStyle='#e7c7ff';ctx.stroke();
   const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
   cannonSight=new THREE.Sprite(new THREE.SpriteMaterial({map,depthWrite:false,toneMapped:false}));
   cannonSight.name='Прицел пушки';cannonSight.renderOrder=5;
   cannonSight.position.y=1.05;
 }
 if(cannonSight.parent!==target.group)target.group.add(cannonSight);
 // A depth-tested billboard follows the target through interpolation and behind scenery.
 const distance=target.group.position.distanceTo(cam.position);
 const width=Math.max(3.35,22*distance*2*Math.tan(cam.fov*Math.PI/360)/innerHeight);
 cannonSight.scale.set(width,width*2/3,1);cannonSight.visible=true;
}
function updateTarget(){
 updateCannonSight();
 const el=$('#target');
 if(race()||sim.owner===me()||mode!=='play'){el.hidden=true;return;}
 const goal=sim.owner<0?sim.flag:sim.cars[sim.owner],player=sim.cars[me()];
 cam.updateWorldMatrix(true,false);
 const p=point('proj').set(goal.x,goal.y+(sim.owner<0?2.45:3.1),goal.z).project(cam);
 const off=p.z>1||p.z< -1||Math.abs(p.x)>.87||p.y<-.74||p.y>.72;
 const range=Math.hypot(goal.x-player.x,goal.z-player.z);
 const stacked=GarageArena.height(goal.x,goal.z)-GarageArena.height(goal.x,goal.z,0)>2;
 const otherLevel=stacked&&Math.abs(goal.y-player.y)>2.25;
 const near=!off&&range<11&&!otherLevel;
 let covered=false;
 if(GarageArena.bank&&!off){
   const dx=goal.x-cam.position.x,dz=goal.z-cam.position.z;
   const blocked=(o,r,top)=>{
     const t=((o.x-cam.position.x)*dx+(o.z-cam.position.z)*dz)/(dx*dx+dz*dz||1);
     return t>0&&t<1&&lerp(cam.position.y,goal.y+2.55,t)<top&&
       Math.hypot(cam.position.x+dx*t-o.x,cam.position.z+dz*t-o.z)<r;
   };
   covered=GarageArena.obstacles.some(o=>blocked(o,o.r,o.base+o.h))||blocked(drawnBall,GarageArena.ballRadius,drawnBall.y+GarageArena.ballRadius);
   // A carrier can disappear behind the lip or under the cantilever without
   // leaving the screen. Keep the direction marker in those cases as well.
   const steps=Math.ceil(Math.hypot(dx,dz)/1.5);
   for(let i=1;i<steps&&!covered;i++){
     const t=i/steps,x=cam.position.x+t*dx,z=cam.position.z+t*dz;
     const y=lerp(cam.position.y,goal.y+2.55,t);
     covered=y<GarageArena.height(x,z,0)||
       (GarageArena.onBoard(x,z)&&Math.abs(y-GarageArena.boardY(x)+.27)<.68);
   }
 }
 const aboveShell=near?occludedFlagTop(p):null;
 if(!off&&!otherLevel&&!covered&&aboveShell===null){el.hidden=true;return;}
 el.hidden=false;
 let x,y,angle=Math.PI/2;
 if(off){
   const rel=ang(Math.atan2(goal.x-player.x,goal.z-player.z)-camYaw),sx=-Math.sin(rel),sy=-Math.cos(rel);
   x=cap(.5+sx*.43,.12,.88)*innerWidth;y=cap(.5+sy*.33,.22,.78)*innerHeight;
   angle=Math.atan2(sy,sx);
 }else{
   x=cap(.5+.5*p.x,.12,.88)*innerWidth;y=cap(.5-.5*p.y,.20,.77)*innerHeight;
 }
 const anchorY=aboveShell===null?y:Math.min(y,aboveShell-el.offsetHeight/2-5);
 const safe=targetPosition(el,x,anchorY);
 if(!off&&(safe.x!==x||safe.y!==y))angle=Math.atan2(y-safe.y,x-safe.x);
 el.style.left=safe.x+'px';el.style.top=safe.y+'px';
 el.firstElementChild.style.transform='rotate('+angle+'rad)';
}
function finishRun(){
 A.enabled(false);clearInput();modeTo('done');
 const time=Math.round(sim.clearTime*100)/100;
 const key=atticBestKey,best=Number(store.get(key,'0')),record=!best||time<best;
 if(record)store.set(key,String(time));
 const report=[['Время заезда',clock(time)],['Лучшее время',clock(record?time:best)],['Участок на время',clock(sim.sprintTime)]];
 panel('result','ЛАБИРИНТ',record&&best?'Новый рекорд!':'Лабиринт пройден!',
   '<div class="run-results">'+report.map(([label,value])=>'<p>'+label+'<b>'+value+'</b></p>').join('')+'</div>',
   [['Ещё заезд',start,true],['В гараж',home,false]]);
}
function finish(){if(sim.winner<0)return;if(solo())return finishRun();A.enabled(false);clearInput();modeTo('done');const won=sim.winner===me(),guest=lobby?.net?.role==='guest';const top=sim.scores.map((t,i)=>({t,i})).sort((a,b)=>b.t-a.t);
 const html='<p class="dialog-text">'+(race()?(won?'Ты первым прошёл все три круга.':'Твоё место — '+(top.findIndex(e=>e.i===me())+1)+' из 4.'):won?(level==='pool'?'Минута с флагом! Бассейн твой.':'Ты набрал минуту с флагом. Кубок гаража твой!'):pilot(sim.winner)+' набрал минуту с флагом.')+'</p><p class="dash-cap">'+(race()?'ИТОГОВЫЕ МЕСТА':'СУММАРНОЕ ВРЕМЯ С ФЛАГОМ')+'</p><ol class="result-list">'+top.map((e,rank)=>'<li class="'+(e.i===me()?'local':'')+'"><i style="background:'+playerColors[e.i]+'"></i><span>'+pilot(e.i)+'</span><b>'+(race()?(rank+1)+' место':fmt(e.t))+'</b></li>').join('')+'</ol>'+(guest?'<p class="net-small">Можно дождаться следующего заезда ведущего.</p>':'');panel('result',$('#back-step span').textContent,won?'Победа!':'Финиш',html,guest?[['В гараж',home,true]]:[['Ещё заезд',start,true],['В гараж',home,false]])}
function processEvents(events=sim.events.splice(0)){for(const e of events){const c=sim.cars[e.car];if(!c)continue;const local=e.car===me()||e.from===me(),close=Math.hypot(c.x-sim.cars[me()].x,c.z-sim.cars[me()].z)<11;
 if(solo()){
   if(e.type==='retry'){
     skids.reset();fxBag.reset();chase(1,true);updateUI();$('#countdown').hidden=true;
     if(e.reason==='timeout')A.fx('drop');
     announce(e.reason==='timeout'?'Время вышло':e.reason==='ferry'?'Пропущен паром':e.reason==='swing'?'Удар маятника':'Новая попытка',1);
   }
   if(e.type==='fall')A.fx('drop');
   if(e.type==='swing'){A.fx('hit',1);fxBag.burst(c,16,'carve');}
   if(e.type==='wall'){A.fx('hit',1);announce('Мост опускается',.8);}
   if(e.type==='sprint'){A.fx('go');announce(GarageArena.sprint.limit+' с до ворот!',1);}
   if(e.type==='warning')A.fx('count');
   if(e.type==='dock'||e.type==='depart')A.fx('hoop');
   if(e.type==='balanced'){A.fx('hoop');announce('Шлагбаум открыт',.95);}
   if(e.type==='aim'||e.type==='blocked')announce(c.cannonReady?'Наведи пушку на мишень':'Дождись моста',1.3);
   if(e.type==='lineup')announce('Развернись к трамплину',1.3);
 }
 if((e.type==='capture'||e.type==='steal')&&(local||e.type==='capture'))A.fx(e.type);
 if(e.type==='hoop'){
   fxBag.burst(c,28,'carve');
   if(e.car===me()){A.fx('hoop');announce(e.strength?'Кольцо · +'+e.strength+' турбо':'Точно в кольцо!',1.4);}
 }
 if(e.type==='carve'){
   fxBag.burst(c,16,'carve');
   if(e.car===me()){A.fx('pickupBoost');announce('Вираж · +1 турбо',1.25);}
 }
 if(e.type==='bounce'&&(local||close))A.fx('bounce',e.strength*(local?1:.5));
 if(e.type==='drop')A.fx('drop');
 if(e.type==='pickup'&&local)A.fx(e.item==='boost'?'pickupBoost':'pickupCannon');
 if(e.type==='boost'&&(local||close))A.fx('boost',local?1:.4);
 if(e.type==='fire'&&(local||close))A.fx('fire',local?1:.5);
 if((race()||level==='pool')&&e.type==='fire'&&e.from===me())announce(pilot(e.car)+' стреляет!',.95);
 if(e.type==='shotHit'){
   if((race()||level==='pool')&&e.car===me())announceImpact(e);
   GarageTrucks.impact(visuals[e.car],'trapoil');
   if(local||close){A.fx('shotHit',local?1:.55);fxBag.burst(c,16,'oil');}
 }
 if(e.type==='trapmine'||e.type==='trapoil'){
   GarageTrucks.impact(visuals[e.car],e.type);
   if(local||close){
     A.fx(e.type,e.car===me()?1:close?.54:.35);
     const mine=e.type==='trapmine';fxBag.burst(c,mine?22:16,mine?'mine':'oil');
   }
   if(e.car===me())announceImpact(e);
 }
 if((e.type==='mine'||e.type==='oil')&&(local||close))A.fx(e.type,local?1:.4);
 if(e.type==='win')A.fx('win');if(e.type==='jump'&&e.car===me())A.fx('jump');if(e.type==='land'||e.type==='hit'){if(local||close)A.fx(e.type,(e.strength||.5)*(local?1:.35));fxBag.burst(c,e.type==='land'?8:4)}}}
function inputs(){
 const has=(...ks)=>ks.some(k=>keys.has(k)||touch.has(k));
 return {
   throttle:Number(has('KeyW','ArrowUp','gas'))-Number(has('KeyS','ArrowDown','back')),
   steer:Number(has('KeyA','ArrowLeft','left'))-Number(has('KeyD','ArrowRight','right')),
   mine:has('KeyQ','mine'),oil:has('KeyE','oil'),jump:has('Space','jump'),brake:has('KeyX','brake'),
   boostUse:has('ShiftLeft','ShiftRight','boostUse'),fire:has('KeyF','fire')
 };
}
function simInput(){
 const d=inputs();
 d.jumpPress=presses.has('jump');
 d.boostUse=presses.has('boostUse');d.fire=presses.has('fire');
 d.mine||=presses.has('mine');d.oil||=presses.has('oil');
 presses.clear();
 return d;
}
function controlChanged(action,pressed){
 if(mode!=='play'||modal.open)return;
 if(lobby?.net?.role==='guest')lobby.net.sendInput(inputs());
 else if(pressed&&action)presses.add(action);
}
function recover(){if(mode!=='play')return;if(lobby?.net?.role==='guest'){netRecover=true;lobby.net.sendInput({...inputs(),recover:true});return}if(sim.recover(0)){if(solo())return;chase(1,true);announce('Пикап на колёсах',1)}else if(sim.owner===0)announce('С флагом возврат недоступен',1.2)}
function toggleCamera(){far=!far;store.set('camera',far?'1':'0');announce(far?'Камера: дальняя':'Камера: ближняя',1)}
// Relays can replace a pending snapshot with a newer one. Keep recent trap hits
// in that snapshot so a driver still sees the cause when a flag disappears.
function outboundEvents(){
 const next=netEvents.splice(0,55);
 recentHits=recentHits.filter(e=>sim.time-e.hitAt<1.6);
 const replay=recentHits.slice(0,55-next.length);
 for(const e of next){
   if(!['trapmine','trapoil','shotHit','fire','pickup','boost','carve','hoop'].includes(e.type))continue;
   e.hitSequence=++hitSequence;e.hitAt=sim.time;recentHits.push(e);
 }
 return replay.concat(next);
}
function remoteEvents(packet,fresh){
 if(fresh)joinedAt=packet.t;
 return packet.events.filter(e=>{
   if(!e||!index(e.car)||e.car<0||typeof e.type!=='string')return false;
   if(Number.isSafeInteger(e.hitSequence)){
     if(e.hitSequence<=lastSeenHit)return false;
     lastSeenHit=e.hitSequence;
     if(e.hitAt<=joinedAt)return false;
   }
   return !fresh;
 });
}
const q=n=>Math.round(n*1000)/1000;
const num=(n,l,h)=>Number.isFinite(n)&&n>=l&&n<=h;
const index=n=>Number.isInteger(n)&&n>=-1&&n<4;
function sendWorld(){
 const n=lobby?.net;
 if(!sim||n?.role!=='host'||!['countdown','play','paused','done'].includes(mode))return;
 const cars=sim.cars.map(c=>{
   const out={id:c.id,grounded:c.grounded,boosting:c.boosting,surface:c.surface,wheelY:c.wheelY.map(q),
     boostCharges:c.boostCharges,cannonReady:c.cannonReady,aimTarget:c.aimTarget,turretYaw:q(c.turretYaw)};
   for(const k of [...carFields,...dynamicFields])out[k]=q(c[k]||0);
   return out;
 });
 const hazards=sim.hazards.map(h=>({id:h.id,type:h.type,x:q(h.x),y:q(h.y),z:q(h.z),owner:h.owner,armed:h.armed,life:q(h.life)}));
 const shots=sim.shots.map(s=>({id:s.id,owner:s.owner,target:s.target,x:q(s.x),y:q(s.y),z:q(s.z),yaw:q(s.yaw),pitch:q(s.pitch),life:q(s.life)}));
 n.broadcast({kind:'race6',level,passed:sim.cars.map(c=>c.gatesPassed),round,phase:mode,cd:q(Math.max(0,cd)),t:q(sim.time),paint:livery,models:sim.models,owner:sim.owner,winner:sim.winner,
   scores:race()?sim.scores.map(t=>Math.round(t*1e6)/1e6):sim.scores.map(q),protection:q(sim.protection),flag:{...sim.flag},cars,hazards,shots,ball:sim.ball,
   pickupTimers:sim.pickups.map(p=>q(p.cooldown)),pickupSlots:sim.pickups.map(p=>p.slot||0),events:outboundEvents()});
 netClock=0;
}
function validWorld(p){
 if(!p||p.level==='attic'||!Object.hasOwn(arenas,p.level))return false;
 const GarageArena=arenas[p.level];
 const point=v=>v&&num(v.x,-GarageArena.bounds.x-4,GarageArena.bounds.x+4)&&num(v.z,-GarageArena.bounds.z-4,GarageArena.bounds.z+4)&&num(v.y,-10,100);
 if(GarageArena.createBall&&(!point(p.ball)||!['spinX','spinZ','vx','vy','vz'].every(k=>Number.isFinite(p.ball[k]))))return false;
 return p&&p.kind==='race6'&&Array.isArray(p.passed)&&p.passed.length===4&&p.passed.every(n=>Number.isInteger(n)&&num(n,0,(GarageArena.gates?.length||0)*3))&&Number.isSafeInteger(p.round)&&p.round>0&&['countdown','play','paused','done'].includes(p.phase)
   &&num(p.cd,0,introLength)&&num(p.t,0,1e8)&&Array.isArray(p.models)&&p.models.length===4&&p.models.every(i=>Number.isInteger(i)&&num(i,0,3))&&index(p.owner)&&index(p.winner)&&num(p.protection,0,2.1)&&point(p.flag)
   &&Array.isArray(p.scores)&&p.scores.length===4&&p.scores.every(n=>num(n,0,60.01))
   &&Array.isArray(p.cars)&&p.cars.length===4&&p.cars.every((c,i)=>c&&c.id===i&&carFields.every(k=>num(c[k],-1e5,1e5))
     &&Array.isArray(c.wheelY)&&c.wheelY.length===4&&c.wheelY.every(n=>num(n,-2,4))&&typeof c.grounded==='boolean'
     &&typeof c.boosting==='boolean'&&['wood','gravel','concrete','rubber'].includes(c.surface)&&Number.isInteger(c.boostCharges)
     &&num(c.boostCharges,0,3)&&typeof c.cannonReady==='boolean'&&index(c.aimTarget)&&Number.isFinite(c.turretYaw))
   &&Array.isArray(p.hazards)&&p.hazards.length<=128&&p.hazards.every(h=>point(h)&&Number.isInteger(h.id)&&['mine','oil'].includes(h.type)&&index(h.owner)&&num(h.life,-.1,100))
   &&Array.isArray(p.pickupTimers)&&p.pickupTimers.length===GarageArena.pickups.length&&p.pickupTimers.every(t=>num(t,0,120))
   &&Array.isArray(p.pickupSlots)&&p.pickupSlots.length===GarageArena.pickups.length
   &&p.pickupSlots.every((k,i)=>Number.isInteger(k)&&k>=0&&k<(GarageArena.pickups[i].spots?.length||1))
   &&Array.isArray(p.shots)&&p.shots.length<=32&&p.shots.every(s=>point(s)&&Number.isSafeInteger(s.id)&&index(s.owner)&&s.owner>=0
     &&index(s.target)&&Number.isFinite(s.yaw)&&Number.isFinite(s.pitch)&&num(s.life,0,30))
   &&Array.isArray(p.events)&&p.events.length<=55;
}
function receiveWorld(p){if(dialogContext==='graphics-lost'||lobby?.net?.role!=='guest'||!validWorld(p)||p.round<lastNet)return;const fresh=p.round!==lastNet;
try{if(fresh){selectLevel(p.level);lobby.hide();closePanel();buildStage();makeCars(p.models);skids.reset();easeCars=[];lastNet=p.round;calloutUntil=0;$('#callout').classList.remove('show');cdLast=-1;boardKey='';clearInput()}roundStamp=performance.now();guestMotion.receive(p,roundStamp,lobby.net.appliedAt,fresh);sim.owner=p.owner;sim.winner=p.winner;sim.time=p.t;sim.scores.splice(0,4,...p.scores);sim.hold=p.owner<0?0:p.scores[p.owner];sim.protection=p.protection;Object.assign(sim.flag,p.flag);if(sim.ball)sim.ball=p.ball;sim.hazards=p.hazards;sim.shots=p.shots;sim.pickups.forEach((v,i)=>{
  v.cooldown=p.pickupTimers[i];
  if(v.spots){v.slot=p.pickupSlots[i];Object.assign(v,v.spots[v.slot]);}
});for(let i=0;i<4;i++){const c=p.cars[i],dest=sim.cars[i];for(const k of carFields)dest[k]=c[k];for(const k of dynamicFields)if(Number.isFinite(c[k]))dest[k]=c[k];dest.gatesPassed=p.passed[i];dest.wheelY=c.wheelY;dest.surface=c.surface;dest.grounded=c.grounded;dest.boosting=c.boosting;dest.boostCharges=c.boostCharges;dest.cannonReady=c.cannonReady;dest.aimTarget=c.aimTarget;dest.turretYaw=c.turretYaw}
if(fresh||p.phase!==mode){if(p.phase==='done'){if(fresh||mode!=='done')finish()}else if(p.phase==='paused'){modeTo('paused');A.enabled(false);clearInput();panel('hostpause','СЕТЕВОЙ ЗАЕЗД','Пауза у ведущего','<p class="dialog-text">Матч продолжится, когда вернётся ведущий.</p>',[['Выйти из комнаты',home,false]])}
else {if(fresh||['hostpause','result'].includes(dialogContext))closePanel();modeTo(p.phase);A.enabled(p.phase==='play')}}
cd=p.cd;if(p.phase==='countdown')startLights(cd);else if(p.phase==='play')startLights(-p.t);else $('#countdown').hidden=true;
if(fresh){visualClock=p.t;updateModel(0);director(1,true);updateUI();renderer.render(scene,cam)}const events=remoteEvents(p,fresh);if(p.phase==='play'||p.phase==='done')processEvents(events)}
catch(e){console.error(e);home();panel('error','СЕТЕВОЙ ЗАЕЗД','Не удалось открыть заезд','<p class="dialog-text">Проверь поддержку WebGL и попробуй войти снова.</p>',[['В гараж',closePanel,true]])}}
function frame(ts){requestAnimationFrame(frame);let raw=Math.max(0,(ts-(last||ts))/1000);last=ts;if(!stageBuilt||document.hidden||!(mode==='play'||mode==='countdown'))return;
const dt=cap(raw,0,.12),n=lobby?.net,guest=n?.role==='guest';visualClock+=dt;
if(mode==='countdown'){if(!guest){cd-=raw;if(cd<=0){modeTo('play');A.enabled(true);}}startLights(cd);}
if(mode==='play'&&(!solo()||!$('#countdown').hidden))startLights(-sim.time);
if(mode==='play'){activeInput=modal.open?{}:(guest?inputs():simInput());if(guest){n.sendInput({...activeInput,recover:netRecover});netRecover=false}
else{const other=n?.inputs()||{};for(const [id,d] of Object.entries(other)){if(d.recover&&!remoteRecover[id])sim.recover(Number(id));remoteRecover[id]=d.recover}sim.step(dt,activeInput,other);const events=sim.events.splice(0);if(n?.role==='host')netEvents.push(...events);processEvents(events);if(sim.winner>=0)finish()}
A.frame(sim.cars[me()],activeInput.throttle||0,sim.cars);skids.tick(sim.cars);for(let c of sim.cars){if(c.grounded&&Math.abs(c.speed)>4&&(c.surface==='gravel'||c.boosting)&&Math.random()<dt*12)fxBag.burst(c,1)}}
if(n?.role==='host'){netClock+=dt;if(netClock>=.05||mode==='done')sendWorld()}
updateModel(dt);director(dt);fxBag.tick(dt);clockUI+=dt;
// Change the driving instruction in the same frame as the physical signal.
if(clockUI>=.07||(solo()&&(swingSignal!==sim.signals||deckSignal!==sim.ferry))){clockUI=0;updateUI()}
if(visualClock>calloutUntil)$('#callout').classList.remove('show');cam.updateMatrixWorld();const minRatio=guest ? .65 : .8;
 if(raw>(guest ? .036 : .048)&&raw<.8)perfSlow+=dt;
 else perfSlow=Math.max(0,perfSlow-dt*.24);
 if(perfSlow>2.7){
   if(guest)reduceGuestShadows=true;
   if(renderer.getPixelRatio()>minRatio+.01){
     renderer.setPixelRatio(Math.max(minRatio,renderer.getPixelRatio()*.8));resize();
   }
   perfSlow=0;
 }
 renderer.shadowMap.autoUpdate=false;drawShadow+=dt;
 if(drawShadow>=(guest&&reduceGuestShadows?1/15:1/32)||mode==='countdown'){renderer.shadowMap.needsUpdate=true;drawShadow=0}renderer.render(scene,cam)}
function keyboard(e,down){if((e.code==='Space'||e.code==='Enter')&&e.target.closest?.('.power-button'))return;if(e.type==='keydown'&&e.repeat&&['Escape','KeyP','KeyC','KeyR','KeyM'].includes(e.code))return;if(modal.open){if(down&&e.code==='KeyP'&&dialogContext==='pause'){e.preventDefault();resume()}return}if(e.code==='KeyM'&&down){A.init();mute(!muted);return}if(mode!=='play'&&mode!=='countdown')return;const handled=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyX','KeyF','ShiftLeft','ShiftRight','Escape','KeyP','KeyC','KeyR'];if(!handled.includes(e.code))return;e.preventDefault();const pressed=down&&!keys.has(e.code);if(down){keys.add(e.code);if(e.code==='Escape'||e.code==='KeyP')pauseGame();if(e.code==='KeyR')recover();if(e.code==='KeyC')toggleCamera()}else keys.delete(e.code);controlChanged(actions[e.code],pressed)}
window.addEventListener('keydown',e=>keyboard(e,true));window.addEventListener('keyup',e=>keyboard(e,false));window.addEventListener('resize',resize);window.addEventListener('blur',()=>{clearInput();if(!lobby?.net)pauseGame();else lobby.net.sendInput({})});document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(lobby?.net?.role!=='guest')pauseGame();else lobby.net.sendInput({})}});
modal.addEventListener('cancel',e=>{e.preventDefault();if(dialogContext==='graphics-lost')return;if(dialogContext==='network'){lobby.close();closePanel()}else if(dialogContext==='hostpause'){}else if(dialogContext==='reset-best')pausePanel();else if(dialogContext==='pause')resume();else if(dialogContext==='result')home();else closePanel()});
$('#sound').onclick=()=>{A.init();mute(!muted);$('#sound').blur()};if(!document.documentElement.requestFullscreen)$('#full').hidden=true;$('#full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}$('#full').blur()};
for(const b of document.querySelectorAll('[data-level]'))b.onclick=()=>selectLevel(b.dataset.level);
$('#next-step').onclick=()=>menuStep(true);$('#back-step').onclick=()=>menuStep(false);
$('#pause').onclick=pauseGame;$('#start').onclick=()=>{lobby.close();start()};$('#touch-recover').onclick=recover;
for(const button of document.querySelectorAll('[data-input]')){
 const action=button.dataset.input;
 button.addEventListener('pointerdown',e=>{
   if(mode!=='play'&&mode!=='countdown')return;
   e.preventDefault();button.setPointerCapture(e.pointerId);
   touch.add(action);button.classList.add('pressed');controlChanged(action,true);
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,()=>{
   if(touch.delete(action))controlChanged(action,false);
   button.classList.remove('pressed');
 });
 if(button.classList.contains('power-button'))button.addEventListener('click',e=>{
   if(e.detail!==0||mode!=='play'||touch.has(action))return;
   touch.add(action);controlChanged(action,true);
   touch.delete(action);controlChanged(action,false);
 });
 button.oncontextmenu=e=>e.preventDefault();
}
function warmRoom(){if(stageBuilt||mode!=='menu')return;try{buildStage();makeCars();updateModel(0);chase(1,true);renderer.shadowMap.needsUpdate=true;renderer.render(scene,cam)}catch(e){home();panel('error','ЗАПУСК ГАРАЖА','Не удалось открыть 3D','<p class="dialog-text">Открой игру в браузере с включённым WebGL.</p>',[['В гараж',closePanel,true]])}}
lobby=GarageLobby.create({model:()=>livery,panel,dismiss:closePanel,start,warm:warmRoom,snapshot:receiveWorld,isRace:()=>mode!=='menu',lost(msg){if(dialogContext==='graphics-lost')return;home();panel('netlost','КАНАЛ ЗАКРЫТ','Связь прервалась','<p class="dialog-text"></p>',[['К сетевой игре',()=>lobby.open(),true],['В гараж',closePanel,false]]);$('#dialog-body p').textContent=msg},unavailable(){panel('error','СЕТЕВОЙ ЗАЕЗД','Нет сетевого модуля','<p>Открой полную версию игры.</p>',[['В гараж',closePanel,true]])}});
document.addEventListener('pointerdown',()=>{if(dialogContext==='network')A.init()});document.addEventListener('keydown',e=>{if(dialogContext==='network'&&e.key==='Enter')A.init()});
$('#online').onclick=()=>{A.init();lobby.open()};
const invitation=new URLSearchParams(location.hash.slice(1)).get('room');
const requestedLevel=new URLSearchParams(location.search).get('level');
selectLevel(!invitation&&Object.hasOwn(arenas,requestedLevel)?requestedLevel:level);
modeTo('menu');requestAnimationFrame(frame);
if(invitation)lobby.open(invitation.slice(0,80));
})();
