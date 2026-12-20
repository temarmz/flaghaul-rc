/*
 * Real two-player browser smoke test. Run: node tests/room-browser.cjs
 * Requires a local Chrome/Chromium; use CHROME_BIN=/path/to/chrome if needed.
 * No Node packages, external signaling service or mocked RTC. After the ordinary
 * race, a host-side placement fixture exercises pickups in two real browsers.
 * The static HTTP origin exists only on 127.0.0.1 for the lifetime of this test.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {spawn}=require('node:child_process'),{StringDecoder}=require('node:string_decoder'),assert=require('node:assert/strict');
const dist=path.resolve(__dirname,fs.existsSync(path.resolve(__dirname,'../dist/index.html'))?'../dist':'../docs'),delay=ms=>new Promise(r=>setTimeout(r,ms));
const chooseChrome=()=>{
  const common=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser',
    process.env.PROGRAMFILES&&path.join(process.env.PROGRAMFILES,'Google/Chrome/Application/chrome.exe')];
  for(const bin of common)if(bin&&fs.existsSync(bin))return bin;
  throw Error('Cannot find Chrome. Set CHROME_BIN to an installed Chrome/Chromium executable.');
};
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'};
function serve(){
  const server=http.createServer((req,res)=>{
    let file;try{const p=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);file=path.resolve(dist,'.'+(p==='/'?'/index.html':p));}
    catch{res.writeHead(400).end();return;}
    if(!file.startsWith(dist+path.sep)||req.method!=='GET'){res.writeHead(404).end();return;}
    fs.readFile(file,(err,b)=>{if(err){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(b);});
  });
  return new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',()=>ok({server,url:'http://127.0.0.1:'+server.address().port+'/'}));});
}
// Install trivial capture wrappers before a possibly eager lobby is created.
// Transport and simulation are genuine; observation hooks forward every argument.
function observe(){
  const qa=window.roomQA={net:null,sim:null,camera:null,hist:[],mineIDs:new Set(),oilIDs:new Set(),maxMine:0,maxOil:0,shots:new Map(),sawBoost:false,log:[],largestRAF:0,npack:0,lastPack:null};
  const trace=o=>{qa.log.push([Math.round(performance.now()),o]);if(qa.log.length>20)qa.log.shift();};
  for(const [name,target] of [['GarageNet','net'],['GarageSim','sim']]){
    const capture=obj=>{
      const create=obj.create;obj.create=function(...args){if(target==='net'&&args[0]){
        const original=args[0],hooked={...original};
        for(const name of ['onState','onClose','onSnapshot'])if(typeof original[name]==='function')hooked[name]=function(value){
          if(name==='onSnapshot'){qa.npack++;qa.lastPack=[value.phase,value.t];}
          else trace(name==='onState'?[name,value.status,value.message]:[name,value]);
          return original[name].apply(this,arguments);
        };
        args[0]=hooked;
      }const result=create.apply(this,args);qa[target]=result;return result;};return obj;
    };
    if(window[name])capture(window[name]);else Object.defineProperty(window,name,{configurable:true,set(obj){
      Object.defineProperty(window,name,{writable:true,configurable:true,enumerable:true,value:capture(obj)});}});
  }
  qa.state=()=>{
    const s=qa.sim,n=qa.net,slot=n?.slot,m=qa.camera;
    if(!s||!s.cars?.length)return null;const p=s.cars[slot];
    return {t:s.time,owner:s.owner,scores:s.scores?.slice(),flag:{x:s.flag?.x,z:s.flag?.z},
      x:p?.x,y:p?.y,z:p?.z,yaw:p?.yaw,speed:p?.speed,slot,cam:m?{x:m.position.x,y:m.position.y,z:m.position.z,aspect:m.aspect}:null,
      mode:document.body.dataset.mode,cd:[p?.mineCd,p?.oilCd]};
  };
  let lastFrame=performance.now(),lastMode='';
  function sample(){const now=performance.now();qa.largestRAF=Math.max(qa.largestRAF,now-lastFrame);lastFrame=now;
    const mode=document.body?.dataset.mode||'';if(mode!==lastMode){lastMode=mode;trace(['phase',mode]);}
    const s=qa.sim;if(s&&s.cars?.length&&qa.net?.slot>=0){
      const guest=s.cars[1];qa.maxMine=Math.max(qa.maxMine,guest?.mineCd||0);qa.maxOil=Math.max(qa.maxOil,guest?.oilCd||0);
      if(guest?.boosting)qa.sawBoost=true;
      for(const shot of s.shots||[])if(shot.owner===1)qa.shots.set(shot.id,shot.target);
      for(const h of s.hazards||[])if(h.owner===1&&(h.type==='mine'||h.type==='oil'))(h.type==='mine'?qa.mineIDs:qa.oilIDs).add(h.id);
      if(Number.isFinite(s.time)&&qa.hist[qa.hist.length-1]?.t!==s.time){const q=qa.state();qa.hist.push(q);if(qa.hist.length>220)qa.hist.shift();}
    }requestAnimationFrame(sample);
  }requestAnimationFrame(sample);
}
class Tab {
  constructor(name,bin){
    this.name=name;this.seq=0;this.pending=new Map();this.errors=[];this.external=[];this.stderr='';
    this.dir=fs.mkdtempSync(path.join(os.tmpdir(),'garage-rtc-'+name+'-'));
    const flags=['--headless=new','--remote-debugging-pipe','--no-default-browser-check','--no-first-run','--disable-sync',
      '--disable-extensions','--disable-component-update','--disable-background-networking','--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--use-fake-device-for-media-stream','--allow-loopback-in-peer-connection',
      '--disable-features=WebRtcHideLocalIpsWithMdns','--host-resolver-rules=MAP stun.l.google.com ~NOTFOUND, MAP stun.cloudflare.com ~NOTFOUND',
      '--autoplay-policy=no-user-gesture-required','--window-size=768,540','--force-device-scale-factor=1','--user-data-dir='+this.dir,'about:blank'];
    this.proc=spawn(bin,flags,{stdio:['ignore','ignore','pipe','pipe','pipe']});
    const decoder=new StringDecoder('utf8');let buf='';
    this.proc.stderr.on('data',x=>{this.stderr=(this.stderr+x.toString()).slice(-1800);});
    this.proc.stdio[4].on('data',x=>{buf+=decoder.write(x);let stop;while((stop=buf.indexOf('\0'))>=0){
      const row=buf.slice(0,stop);buf=buf.slice(stop+1);if(!row)continue;const msg=JSON.parse(row),p=this.pending.get(msg.id);
      if(p){this.pending.delete(msg.id);clearTimeout(p.timer);msg.error?p.reject(Error(this.name+' CDP '+p.method+': '+msg.error.message)):p.resolve(msg.result);}
      else if(msg.method==='Runtime.exceptionThrown'){const d=msg.params.exceptionDetails;this.errors.push(d.exception?.description||d.text);}
      else if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')this.errors.push(msg.params.args.map(a=>a.description||a.value).join(' '));
      else if(msg.method==='Network.requestWillBeSent'){const u=new URL(msg.params.request.url);if(/^https?:$/.test(u.protocol)&&!['127.0.0.1','localhost'].includes(u.hostname))this.external.push(u.origin);}
    }});
    const stopped=err=>{this.dead=true;for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error(this.name+' Chrome stopped: '+String(err)+' '+this.stderr));}this.pending.clear();};
    this.proc.once('error',stopped);this.proc.once('exit',stopped);this.proc.stdio[3].on('error',()=>{});
  }
  send(method,params={},session=this.session){
    if(this.dead)return Promise.reject(Error(this.name+' Chrome is unavailable: '+this.stderr));
    return new Promise((resolve,reject)=>{const id=++this.seq;const timer=setTimeout(()=>{this.pending.delete(id);reject(Error(this.name+' CDP timeout: '+method));},25000);
      this.pending.set(id,{resolve,reject,timer,method});this.proc.stdio[3].write(JSON.stringify({id,method,params,...(session?{sessionId:session}:{})})+'\0');});
  }
  async prepare(){
    const ts=await this.send('Target.getTargets'),tab=ts.targetInfos.find(t=>t.type==='page');
    this.session=(await this.send('Target.attachToTarget',{targetId:tab.targetId,flatten:true})).sessionId;
    for(const domain of ['Page','Runtime','Network'])await this.send(domain+'.enable');
    await this.send('Page.addScriptToEvaluateOnNewDocument',{source:'('+observe.toString()+')()'});
  }
  async open(url,level='flag',model=0){
    await this.prepare();
    await this.send('Emulation.setDeviceMetricsOverride',{width:768,height:540,deviceScaleFactor:1,mobile:false});
    // Test-profile-only fake device permission exposes loopback ICE candidates
    // in headless Chrome. No getUserMedia call or real device is ever used.
    await this.send('Browser.grantPermissions',{origin:new URL(url).origin,permissions:['videoCapture']},null);
    await this.send('Page.navigate',{url});
    await this.wait("document.readyState==='complete' && typeof GarageNet==='object' && !!document.querySelector('#online')",'load lobby');
    await this.eval(`document.querySelector('[data-level="${level}"]').click();document.querySelector('#next-step').click();document.querySelectorAll('.swatch')[${model}].click();document.querySelector('#online').click();true`);
    await this.wait("!!roomQA.net && document.querySelector('dialog')?.open",'open network lobby');
  }
  async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
    if(r.exceptionDetails)throw Error(this.name+': '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text));return r.result.value;}
  async wait(expression,label,timeout=20000){
    const start=Date.now();while(Date.now()-start<timeout){if(await this.eval(expression))return;await delay(90);}
    const state=await this.eval("({mode:document.body?.dataset.mode,status:window.roomQA?.net?.status,slot:window.roomQA?.net?.slot,time:window.roomQA?.sim?.time,hidden:document.hidden,dialog:document.querySelector('#dialog-title')?.textContent,body:document.querySelector('#dialog-body')?.textContent.slice(0,200),n:roomQA.npack,last:roomQA.lastPack,raf:Math.round(roomQA.largestRAF),trace:roomQA.log})");
    throw Error(this.name+': timeout waiting for '+label+'; '+JSON.stringify(state)+'; '+this.errors.join(' | '));
  }
  async key(code,down){const char=code.slice(3).toLowerCase(),v=char.toUpperCase().charCodeAt(0);await this.send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',code,key:char,windowsVirtualKeyCode:v,nativeVirtualKeyCode:v});}
  async tap(code){await this.key(code,true);await delay(180);await this.key(code,false);}
  async rtcState(){
    const proto=await this.send('Runtime.evaluate',{expression:'RTCPeerConnection.prototype',objectGroup:'rtc-diag'});
    const list=await this.send('Runtime.queryObjects',{prototypeObjectId:proto.result.objectId,objectGroup:'rtc-diag'});
    const val=await this.send('Runtime.callFunctionOn',{objectId:list.objects.objectId,functionDeclaration:`async function(){return Promise.all(Array.from(this).map(async p=>{const out={ice:p.iceConnectionState,state:p.connectionState,sctp:p.sctp?.state,signaling:p.signalingState,local:[],remote:[],pairs:[]};for(const s of (await p.getStats()).values()){if(s.type==='local-candidate'||s.type==='remote-candidate')out[s.type.split('-')[0]].push([s.candidateType,s.protocol,s.address?.endsWith('.local')?'mDNS':s.address?'IP':'hidden']);if(s.type==='candidate-pair')out.pairs.push([s.state,s.requestsSent,s.responsesReceived]);}return out;}));}`,awaitPromise:true,returnByValue:true});
    await this.send('Runtime.releaseObjectGroup',{objectGroup:'rtc-diag'});return val.result?.value;
  }
  async camera(){
    // Inspect the camera already allocated by the renderer via the debugger —
    // no monkeypatching WebGL/THREE, no creating another camera.
    const group='room-camera',proto=await this.send('Runtime.evaluate',{expression:'THREE.PerspectiveCamera.prototype',objectGroup:group});
    const list=await this.send('Runtime.queryObjects',{prototypeObjectId:proto.result.objectId,objectGroup:group});
    const val=await this.send('Runtime.callFunctionOn',{objectId:list.objects.objectId,functionDeclaration:`function(){const all=Array.from(this).filter(c=>c.isPerspectiveCamera&&!c.isArrayCamera);const game=all.filter(c=>c.name==='Chase camera');roomQA.camera=game.length===1?game[0]:null;return {found:game.length,known:all.map(c=>[c.fov,c.near,c.far,c.position.x,c.position.z])};}`,returnByValue:true});
    await this.send('Runtime.releaseObjectGroup',{objectGroup:group});const data=val.result.value;assert.equal(data.found,1,this.name+' unique chase camera: '+JSON.stringify(data.known));
  }
  async close(){
    if(!this.dead){await Promise.race([this.send('Browser.close',{},null).catch(()=>{}),delay(1200)]);if(!this.dead)this.proc.kill('SIGKILL');}
    for(let i=0;i<20&&!this.dead;i++)await delay(60);
    for(const st of this.proc.stdio)st?.destroy();this.proc.unref();
    try{fs.rmSync(this.dir,{recursive:true,force:true,maxRetries:4,retryDelay:90});}catch{}
  }
}
function pose(s,far=false){
  const dx=s.cam.x-s.x,dz=s.cam.z-s.z,si=Math.sin(s.yaw),co=Math.cos(s.yaw),speed=Math.abs(s.speed||0);
  // Express the camera position in local truck coordinates, rather than
  // comparing two unsynchronized world-space views during a live race.
  return {behind:-(dx*si+dz*co),side:dx*co-dz*si,lift:s.cam.y-s.y,
    target:(far?8.8:5.65)*(s.cam.aspect<.8?1.18:1)+Math.min(.98,speed*.05),shoulder:s.cam.aspect<.86?.27:1.04};
}
function cameraMatches(s,far=false){const c=pose(s,far);return Math.abs(c.behind-c.target)<(Math.abs(s.speed)<1?.80:2.05)&&Math.abs(c.side-c.shoulder)<1.9&&c.lift>1.3&&c.lift<10;}
function camRead(s,far=false){const rnd=n=>Number(n.toFixed(2)),c=pose(s,far);
  return {slot:s.slot,car:[s.x,s.y,s.z].map(rnd),yaw:rnd(s.yaw),speed:rnd(s.speed),cam:[s.cam.x,s.cam.y,s.cam.z].map(rnd),behind:rnd(c.behind),expected:rnd(c.target),side:rnd(c.side)};}
async function framed(tab,far=false){let s;for(let i=0;i<34;i++){s=await tab.eval('roomQA.state()');if(s?.cam&&cameraMatches(s,far))return s;await delay(90);}
  throw Error(tab.name+' camera did not frame its own slot: '+JSON.stringify(s?.cam?camRead(s,far):s));
}
async function run(){
  const bin=chooseChrome(),{server,url}=await serve(),tabs=[];
  try{
    const host=new Tab('host',bin);tabs.push(host);const guest=new Tab('guest',bin);tabs.push(guest);
    const circuit=process.argv.includes('--circuit'),pool=process.argv.includes('--pool');
    await Promise.all([host.open(url,circuit?'circuit':pool?'pool':'flag'),guest.open(url.replace('127.0.0.1','localhost'),'flag',circuit?3:0)]);console.log('READY host and guest isolated lobbies');
    const offer=await host.eval('roomQA.net.makeOffer()'),answer=await guest.eval('roomQA.net.answerOffer('+JSON.stringify(offer)+')');
    await host.eval('roomQA.net.acceptAnswer('+JSON.stringify(answer)+').then(()=>true)');
    try{await Promise.all([host.wait("roomQA.net.count===2 && roomQA.net.slot===0",'host + guest'),guest.wait("roomQA.net.count===2 && roomQA.net.slot===1",'guest slot')]);}catch(e){const diag=await Promise.all(tabs.map(t=>t.rtcState().catch(err=>err.message)));throw Error(e.message+'; ICE (host,guest): '+JSON.stringify(diag));}
    const transports=await Promise.all(tabs.map(t=>t.rtcState()));assert(transports.every(arr=>arr?.some(p=>p.sctp==='connected')),'both clients use real SCTP');
    assert.equal(await host.eval('roomQA.net.room'),await guest.eval('roomQA.net.room'));
    console.log('PASS real manual RTC handshake between isolated profiles; host 0, guest 1');
    await host.wait("Boolean(document.querySelector('#network-host-start') && !document.querySelector('#network-host-start').disabled)",'host start control');
    await host.eval("document.querySelector('#network-host-start').click();true");
    try{await Promise.all(tabs.map(t=>t.wait("document.body.dataset.mode==='play' && roomQA.sim?.cars?.length===4",'shared race',45000)));}catch(e){const diags=await Promise.all(tabs.map(t=>t.eval("({log:roomQA.log,s:roomQA.sim?.time,mode:document.body.dataset.mode,raf:Math.round(roomQA.largestRAF),n:roomQA.npack,last:roomQA.lastPack})")));throw Error(e.message+'; peers '+JSON.stringify(diags));}
    for(const tab of tabs)assert.deepEqual(await tab.eval('roomQA.sim.models'),circuit?[0,3,1,2]:[0,0,1,2]);
    if(circuit){
      await Promise.all(tabs.map(t=>t.wait("document.querySelector('[data-level=circuit]').getAttribute('aria-pressed')==='true' && roomQA.sim.owner===-1 && roomQA.sim.cars.some(c=>c.gatesPassed>1)",'synchronized checkpoint',30000)));
      assert(await guest.eval("document.querySelector('#positions').textContent.includes('1/3')"));
      for(const t of tabs)assert.deepEqual(t.errors,[]);
      const moved=await host.eval(`(()=>{
        const sim=roomQA.sim,p=sim.pickups[0];
        p.cooldown=0;
        Object.assign(sim.cars[0],{x:p.x,y:p.y,z:p.z,vx:0,vz:0,boostCharges:0});
        return (p.slot+1)%p.spots.length;
      })()`);
      await guest.wait('roomQA.sim.pickups[0].slot==='+moved+' && roomQA.sim.pickups[0].cooldown>0','shared next spawn');
      const coords='roomQA.sim.pickups.slice(0,1).map(p=>[p.x,p.y,p.z])';
      assert.deepEqual(await host.eval(coords),await guest.eval(coords));
      console.log('PASS guest adopts host circuit, sees lap standings and receives checkpoint progress');
      return;
    }
    if(pool){
      await guest.wait("document.body.dataset.course==='pool' && !!roomQA.sim.ball",'guest loads pool');
      await host.eval(`(()=>{
        const s=roomQA.sim,c=s.cars[1];
        Object.assign(c,{x:-56,z:0,y:4,vx:-19,vz:0,yaw:-Math.PI/2});
        return true;
      })()`);
      await Promise.all(tabs.map(t=>t.wait("Math.abs(roomQA.sim.ball.spinZ)>.3",'kick visible on both clients')));
      await Promise.all(tabs.map(t=>t.wait("roomQA.sim.scores.some(s=>s>1)",'pool flag time')));
      for(const t of tabs)assert.deepEqual(t.errors,[]);
      console.log('PASS pool selection, shared ball and timed capture');
      return;
    }
    console.log('PASS both tabs rendered the live game');
    await Promise.all(tabs.map(t=>t.camera()));
    const [hc,gc]=await Promise.all(tabs.map(t=>framed(t)));
    console.log('CAMERA local frames:',JSON.stringify([camRead(hc),camRead(gc)]));
    await guest.tap('KeyC');
    await guest.wait("localStorage.getItem('garage-ctf.camera')==='1'",'guest camera setting');
    const gf=await framed(guest,true);assert(pose(gf,true).behind>pose(gc).behind+1.4,'guest chase view moves behind its own truck');
    assert.notEqual(await host.eval("localStorage.getItem('garage-ctf.camera')"),'1');
    await framed(host);console.log('PASS separate chase cameras and independent guest camera toggle:',JSON.stringify(camRead(gf,true)));
    // Deploy from the guest's uncontested starting space, then make sure both
    // authoritative and replicated states contain the very same trap identities.
    for(const [key,which,cd] of [['KeyQ','mine','maxMine'],['KeyE','oil','maxOil']]){
      await guest.tap(key);
      await Promise.all(tabs.map(t=>t.wait('roomQA.'+which+'IDs.size>0 && roomQA.'+cd+'>1','remote '+which+' + cooldown')));
      const ids=await Promise.all(tabs.map(t=>t.eval('Array.from(roomQA.'+which+'IDs)')));
      assert(ids[0].some(id=>ids[1].includes(id)),which+' ID replicated');
      const count=ids[0].length;await guest.tap(key);await delay(300);
      assert.equal(await host.eval('roomQA.'+which+'IDs.size'),count,which+' cooldown blocks repeated activation');
    }
    console.log('PASS remote spring and oil, matching trap IDs and independent cooldowns');
    const before=await host.eval('({x:roomQA.sim.cars[1].x,z:roomQA.sim.cars[1].z})');
    await guest.key('KeyW',true);
    try{await Promise.all(tabs.map(t=>t.wait('Math.hypot(roomQA.sim.cars[1].x-('+before.x+'),roomQA.sim.cars[1].z-('+before.z+'))>3.1','guest driving')));}
    finally{await guest.key('KeyW',false);}
    console.log('PASS guest input moved the guest truck on host and guest');
    await Promise.all(tabs.map(t=>t.wait('roomQA.sim.scores.some(s=>s>0.85)','nonzero accumulated flag score',24000)));
    const [hh,gh]=await Promise.all(tabs.map(t=>t.eval("roomQA.hist.filter(q=>q.mode==='play' && q.scores?.some(v=>v>.30)).slice(-45)")));
    let matches=0;for(const g of gh){const prior=hh.reduce((best,h)=>!best||Math.abs(h.t-g.t)<Math.abs(best.t-g.t)?h:best,null);
      if(prior&&Math.abs(prior.t-g.t)<.28&&prior.owner===g.owner&&g.scores.every((v,i)=>Math.abs(v-prior.scores[i])<.31)&&Math.hypot(prior.flag.x-g.flag.x,prior.flag.z-g.flag.z)<3.1)matches++;}
    assert(matches>=3,'at least three matching nonzero scores, flag carriers and positions at the same simulation time; got '+matches);
    console.log('PASS synchronized flag owner, position and cumulative scores ('+matches+' frames)');
    // Place the guest at real distant pickups on the host. Normal simulation,
    // keyboard input, packets and rendering perform every subsequent action.
    async function placeAt(type){
      return host.eval(`(()=>{
        const s=roomQA.sim,p=s.pickups.find(p=>p.type===${JSON.stringify(type)}&&p.cooldown===0&&p.x>30&&p.z<0);
        const car=s.cars[1];
        Object.assign(car,{x:p.x,y:p.y,z:p.z,vx:0,vy:0,vz:0,speed:0,yaw:-Math.PI/2});
        if(p.type==='cannon'){
          const target=s.cars[0],x=p.x-18,z=p.z;
          Object.assign(target,{x,y:GarageArena.height(x,z,0),z,vx:0,vy:0,vz:0,speed:0});
          s.owner=0;s.protection=0;
        }
        return p.id;
      })()`);
    }
    const boost=await placeAt('boost');
    await Promise.all(tabs.map(t=>t.wait('roomQA.sim.cars[1].boostCharges>0 && roomQA.sim.pickups['+boost+'].cooldown>0','collected boost')));
    const charges=await guest.eval('roomQA.sim.cars[1].boostCharges');
    await guest.tap('ShiftLeft');
    await Promise.all(tabs.map(t=>t.wait('roomQA.sawBoost && roomQA.sim.cars[1].boostCharges==='+ (charges-1),'spent boost')));
    const cannon=await placeAt('cannon');
    await Promise.all(tabs.map(t=>t.wait('roomQA.sim.cars[1].cannonReady && roomQA.sim.cars[1].aimTarget===0 && roomQA.sim.pickups['+cannon+'].cooldown>0','armed guest aiming at host')));
    await guest.tap('KeyF');
    await Promise.all(tabs.map(t=>t.wait('!roomQA.sim.cars[1].cannonReady && roomQA.shots.size>0','guest fired')));
    const seenShots=await Promise.all(tabs.map(t=>t.eval('Array.from(roomQA.shots.entries())')));
    assert(seenShots[0].some(([id,target])=>target===0&&seenShots[1].some(([other,aim])=>other===id&&aim===target)),'same guest shot and target on host and guest');
    console.log('PASS guest picked up and spent boost and cannon, matching cooldowns, target and shot ID');
    const hostTime=await host.eval('roomQA.sim.time');
    await guest.eval('roomQA.net.close();true');
    await host.wait("roomQA.net.role==='host'&&roomQA.net.count===1&&roomQA.net.slots[0]===0",'guest departure');
    await host.wait("document.body.dataset.mode==='play' && roomQA.sim.time>"+(hostTime+.4),'host continues after disconnect');
    for(const t of tabs){assert.deepEqual(t.errors,[],t.name+' unexpected browser errors');assert.deepEqual(t.external,[],t.name+' external page requests');}
    console.log('PASS disconnect, host continues, no runtime errors or external page requests');
  }finally{await Promise.allSettled(tabs.map(t=>t.close()));server.closeAllConnections();await new Promise(r=>server.close(r));}
}
module.exports={Tab,chooseChrome,serve};
if(require.main===module)run().catch(err=>{console.error(err.message);process.exitCode=1;});
