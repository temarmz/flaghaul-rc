/* Local relay: node tests/relay-browser.cjs
 * Published default transport: HOSTED_GAME=1 node tests/relay-browser.cjs
 * GAME_URL overrides the entry point, e.g. for staging.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{StringDecoder}=require('node:string_decoder'),assert=require('node:assert/strict');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const chooseChrome=()=>{
  const common=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser',
    process.env.PROGRAMFILES&&path.join(process.env.PROGRAMFILES,'Google/Chrome/Application/chrome.exe')];
  for(const bin of common)if(bin&&fs.existsSync(bin))return bin;
  throw Error('Cannot find Chrome. Set CHROME_BIN to an installed Chrome/Chromium executable.');
};
// Install trivial capture wrappers before a possibly eager lobby is created.
// The game receives its own unmodified transport, hooks and simulation object.
function observe(disableDirectTransport){
  if(disableDirectTransport){
    window.RTCPeerConnection=undefined;
    window.BroadcastChannel=undefined;
  }
  const qa=window.roomQA={net:null,sim:null,camera:null,hist:[],mineIDs:new Set(),oilIDs:new Set(),maxMine:0,maxOil:0};
  for(const [name,target] of [['GarageNet','net'],['GarageSim','sim']]){
    const capture=obj=>{
      const create=obj.create;obj.create=function(...args){const result=create.apply(this,args);qa[target]=result;return result;};return obj;
    };
    if(window[name])capture(window[name]);else Object.defineProperty(window,name,{configurable:true,set(obj){
      Object.defineProperty(window,name,{writable:true,configurable:true,enumerable:true,value:capture(obj)});}});
  }
  qa.state=()=>{
    const s=qa.sim,n=qa.net,slot=n?.slot,m=qa.camera;
    if(!s||!s.cars?.length)return null;const p=s.cars[slot];
    return {t:s.time,owner:s.owner,scores:s.scores?.slice(),flag:{x:s.flag?.x,z:s.flag?.z},
      x:p?.x,z:p?.z,slot,cam:m?{x:m.position.x,y:m.position.y,z:m.position.z}:null,
      mode:document.body.dataset.mode,cd:[p?.mineCd,p?.oilCd]};
  };
  function sample(){
    const s=qa.sim;if(s&&s.cars?.length&&qa.net?.slot>=0){
      const guest=s.cars[1];qa.maxMine=Math.max(qa.maxMine,guest?.mineCd||0);qa.maxOil=Math.max(qa.maxOil,guest?.oilCd||0);
      for(const h of s.hazards||[])if(h.owner===1&&(h.type==='mine'||h.type==='oil'))(h.type==='mine'?qa.mineIDs:qa.oilIDs).add(h.id);
      if(Number.isFinite(s.time)&&qa.hist[qa.hist.length-1]?.t!==s.time){const q=qa.state();qa.hist.push(q);if(qa.hist.length>220)qa.hist.shift();}
    }requestAnimationFrame(sample);
  }requestAnimationFrame(sample);
}
class Tab {
  constructor(name,bin){
    this.name=name;this.seq=0;this.pending=new Map();this.errors=[];this.external=[];this.failed=[];this.stderr='';
    this.dir=fs.mkdtempSync(path.join(os.tmpdir(),'garage-rtc-'+name+'-'));
    const flags=['--headless=new','--remote-debugging-pipe','--no-default-browser-check','--no-first-run','--disable-sync',
      '--disable-extensions','--disable-component-update','--disable-background-networking','--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding',
      
      '--autoplay-policy=no-user-gesture-required','--window-size=768,540','--force-device-scale-factor=1','--user-data-dir='+this.dir,'about:blank'];
    this.proc=spawn(bin,flags,{stdio:['ignore','ignore','pipe','pipe','pipe']});
    const decoder=new StringDecoder('utf8');let buf='';
    this.proc.stderr.on('data',x=>{this.stderr=(this.stderr+x.toString()).slice(-1800);});
    this.proc.stdio[4].on('data',x=>{buf+=decoder.write(x);let stop;while((stop=buf.indexOf('\0'))>=0){
      const row=buf.slice(0,stop);buf=buf.slice(stop+1);if(!row)continue;const msg=JSON.parse(row),p=this.pending.get(msg.id);
      if(p){this.pending.delete(msg.id);clearTimeout(p.timer);msg.error?p.reject(Error(this.name+' CDP '+p.method+': '+msg.error.message)):p.resolve(msg.result);}
      else if(msg.method==='Runtime.exceptionThrown'){const d=msg.params.exceptionDetails;this.errors.push(d.exception?.description||d.text);}
      else if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error')this.errors.push(msg.params.args.map(a=>a.description||a.value).join(' '));
      else if(msg.method==='Network.responseReceived'){const r=msg.params.response;if(r.status>=400&&r.url.includes('/flaghaul-rc/')&&!r.url.endsWith('/favicon.ico'))this.failed.push([r.status,r.url.split('/').pop()]);}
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
  async open(url){
    const ts=await this.send('Target.getTargets'),tab=ts.targetInfos.find(t=>t.type==='page');
    this.session=(await this.send('Target.attachToTarget',{targetId:tab.targetId,flatten:true})).sessionId;
    for(const domain of ['Page','Runtime','Network'])await this.send(domain+'.enable');
    await this.send('Emulation.setDeviceMetricsOverride',{width:768,height:540,deviceScaleFactor:1,mobile:false});
    await this.send('Page.addScriptToEvaluateOnNewDocument',{source:'('+observe.toString()+')('+String(!hosted)+')'});
    const nav=await this.send('Page.navigate',{url});if(nav.errorText)throw Error('Navigation: '+nav.errorText);
    await this.wait("document.readyState==='complete' && typeof GarageNet==='object' && !!document.querySelector('#online')",'load lobby');
    if(!new URL(url).hash)await this.eval("document.querySelector('#online').click();true");
    await this.wait("!!roomQA.net && document.querySelector('dialog')?.open",'open network lobby');
  }
  async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
    if(r.exceptionDetails)throw Error(this.name+': '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text));return r.result.value;}
  async wait(expression,label,timeout=20000){
    const start=Date.now();while(Date.now()-start<timeout){if(await this.eval(expression))return;await delay(90);}
    const state=await this.eval("({url:location.href,title:document.title,summary:document.body?.innerText.slice(0,160),mode:document.body?.dataset.mode,status:window.roomQA?.net?.status,slot:window.roomQA?.net?.slot,time:window.roomQA?.sim?.time,dialog:document.querySelector('#dialog-title')?.textContent,notice:document.querySelector('#network-status')?.textContent})");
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
    const val=await this.send('Runtime.callFunctionOn',{objectId:list.objects.objectId,functionDeclaration:`function(){roomQA.camera=Array.from(this).find(c=>c.isPerspectiveCamera&&!c.isArrayCamera&&c.fov>40&&c.fov<80&&c.far>80);return !!roomQA.camera;}`,returnByValue:true});
    await this.send('Runtime.releaseObjectGroup',{objectGroup:group});assert.equal(val.result.value,true,this.name+' chase camera found');
  }
  async close(){
    if(!this.dead){await Promise.race([this.send('Browser.close',{},null).catch(()=>{}),delay(1200)]);if(!this.dead)this.proc.kill('SIGKILL');}
    for(let i=0;i<20&&!this.dead;i++)await delay(60);
    for(const st of this.proc.stdio)st?.destroy();this.proc.unref();
    try{fs.rmSync(this.dir,{recursive:true,force:true,maxRetries:4,retryDelay:90});}catch{}
  }
}
const hosted=process.env.HOSTED_GAME==='1';
const live=process.env.GAME_URL||(hosted?'https://temarmz.github.io/flaghaul-rc/':'http://127.0.0.1:8787/');

async function copyInvitation(tab){
  await tab.eval("document.querySelector('#net-share').click();true");
  await tab.wait("!document.querySelector('#net-copy').hidden || document.querySelector('#network-status').textContent==='Скопировано.'",'copy room link');
  const selected=await tab.eval(`(()=>{
    const field=document.querySelector('#net-copy');
    return field.hidden?'':field.value.slice(field.selectionStart,field.selectionEnd);
  })()`);
  if(selected)return selected;

  // Paste from the actual clipboard with the browser's editing command. The
  // shortcut does not grant sites clipboard-read permission or stub writeText.
  await tab.eval(`(()=>{
    const input=document.createElement('textarea');
    input.id='qa-paste';
    document.querySelector('dialog').append(input);
    input.focus();
  })()`);
  await tab.send('Input.dispatchKeyEvent',{type:'keyDown',key:'v',code:'KeyV',windowsVirtualKeyCode:86,commands:['Paste']});
  await tab.send('Input.dispatchKeyEvent',{type:'keyUp',key:'v',code:'KeyV',windowsVirtualKeyCode:86});
  const pasted=await tab.eval("document.querySelector('#qa-paste').value");
  await tab.eval("document.querySelector('#qa-paste').remove()");
  assert(pasted,'copy must put an invitation on the clipboard');
  return pasted;
}
async function run(){

 const tabs=[],bin=chooseChrome();
 try{
  const host=new Tab('host',bin),guest=new Tab('guest',bin);tabs.push(host,guest);
  if(hosted){
    const entry=new URL(live);
    assert(!entry.search&&!entry.hash,'hosted mode starts at the plain game URL');
  }
  await host.open(hosted?live:process.env.HOST_GAME_URL||live);
  await host.eval("document.querySelector('#net-host').click();true");
  await host.wait("roomQA.net?.role==='host' && roomQA.net?.status==='lobby' && /^[A-Z0-9]{8}$/.test(document.querySelector('#net-room-output').textContent)",'published host room',75000);
  const code=await host.eval("document.querySelector('#net-room-output').textContent");
  const invitation=new URL(await copyInvitation(host));
  assert.equal(invitation.origin,new URL(live).origin,'guest opens the expected game host');
  assert.equal(invitation.pathname,new URL(live).pathname,'invitation opens the game');
  assert.equal(invitation.searchParams.get('roomServer'),new URL(live).searchParams.get('roomServer'),'server route matches the shared game');
  await guest.open(invitation.href);
  assert.equal(await guest.eval("document.querySelector('#net-room').value"),code,'invitation autofills guest room code');
  await guest.eval("document.querySelector('#net-join').click();true");
  await Promise.all([host.wait("roomQA.net?.count===2 && roomQA.net?.slot===0",'host + remote guest',75000),guest.wait("roomQA.net?.count===2 && roomQA.net?.slot===1",'guest registration',75000)]);
  console.log('PASS two isolated browsers joined from the copied invitation ('+(hosted?'default hosted transport':'direct WebRTC disabled')+').');
  await host.eval("document.querySelector('#network-host-start').click();true");
  await Promise.all(tabs.map(t=>t.wait("document.body.dataset.mode==='play' && roomQA.sim?.cars?.length===4",'shared hosted match',38000)));
  await guest.tap('KeyQ');
  await Promise.all(tabs.map(t=>t.wait("roomQA.mineIDs.size>0 && roomQA.maxMine>1",'identical guest mine',10000)));
  const ids=await Promise.all(tabs.map(t=>t.eval('Array.from(roomQA.mineIDs)')));
  assert(ids[0].some(id=>ids[1].includes(id)),'same host-created guest mine on both machines');
  const before=await host.eval('({x:roomQA.sim.cars[1].x,z:roomQA.sim.cars[1].z})');
  await guest.key('KeyW',true);
  try{await Promise.all(tabs.map(t=>t.wait('Math.hypot(roomQA.sim.cars[1].x-('+before.x+'),roomQA.sim.cars[1].z-('+before.z+'))>2.2','guest drove on both screens',10000)));}
  finally{await guest.key('KeyW',false);}
  console.log('PASS guest keyboard mine and acceleration reached authoritative host and replicated back; matching mine ID.');
  await Promise.all(tabs.map(t=>t.wait('roomQA.sim.scores.some(v=>v>.7)','natural capture + score',24000)));
  const hh=await host.eval('roomQA.hist.filter(q=>q.mode==="play"&&q.scores?.some(v=>v>.25)).slice(-55)');
  const gh=await guest.eval('roomQA.hist.filter(q=>q.mode==="play"&&q.scores?.some(v=>v>.25)).slice(-55)');
  let result=0;
  for(const g of gh)if(hh.some(h=>Math.abs(h.t-g.t)<.28&&h.owner===g.owner&&g.scores.every((v,i)=>Math.abs(v-h.scores[i])<.31)&&Math.hypot(g.flag.x-h.flag.x,g.flag.z-h.flag.z)<3.1))result++;
  assert(result>=1,'matching naturally obtained score and flag state');
  assert.deepEqual(tabs.flatMap(t=>t.failed),[],'no failed game resources on Pages');
  const err=tabs.flatMap(t=>t.errors).filter(e=>!/favicon/i.test(e));assert.deepEqual(err,[],'no runtime errors');
  console.log('PASS relay match: shared holder, position and cumulative score; all game assets loaded; no runtime errors.');
 }finally{await Promise.allSettled(tabs.map(t=>t.close()));}
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});