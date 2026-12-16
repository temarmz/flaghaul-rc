/* Private four-truck rooms. PeerJS only introduces peers; the host runs every physics tick. */
(function(root){
  'use strict';
  const V=6, PREFIX='garage-ctf-'+V+'-', ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ23456789', MAN='GL'+V+'.', LABEL='garage-ctf/'+V;
  const fields=['jump','boostUse','fire','mine','oil','recover'], clamp=x=>Number.isFinite(x)?Math.max(-1,Math.min(1,x)):0;
  const now=()=>Date.now(), obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const number=n=>Number.isSafeInteger(n)&&n>=0, fail=s=>new Error(s);
  // The field order is negotiated at join so already-open tabs keep the object format.
  const poseFields='id x y z yaw pitch roll steer speed wheelSpin vx vz vy boost mineCd oilCd grounded boosting surface wheelY yawV vPitch vRoll air airImpact skid skidDir grip boostTime jumpDelay jumpLift boostCharges cannonReady aimTarget turretYaw'.split(' ');
  function unpackWorld(packet) {
    if(packet.pose!==1)return packet.d;
    const rows=packet.d.cars;
    if(!Array.isArray(rows)||rows.length!==4||!rows.every(row=>Array.isArray(row)&&row.length===poseFields.length))return null;
    return {...packet.d,cars:rows.map(row=>{
      const car={};
      poseFields.forEach((key,i)=>{car[key]=row[i]});
      return car;
    })};
  }
  function random(n){const a=new Uint8Array(n);root.crypto.getRandomValues(a);return Array.from(a,x=>ALPHA[x%ALPHA.length]).join('');}
  function code(s){const txt=String(s||'').trim(),m=txt.match(/[#?&]room=([A-Z0-9]+)/i);return (m?m[1]:txt).replace(/[\s-]/g,'').toUpperCase();}
  const validCode=s=>typeof s==='string'&&s.length===8&&Array.from(s).every(c=>ALPHA.includes(c));
  function input(raw){raw=obj(raw)?raw:{};return {throttle:clamp(raw.throttle),steer:clamp(raw.steer),brake:raw.brake===true,jump:raw.jump===true,boostUse:raw.boostUse===true,fire:raw.fire===true,mine:raw.mine===true,oil:raw.oil===true,recover:raw.recover===true};}
  function sorted(s){return [0,...Array.from(s).filter(x=>x.slot>0&&!x.dead).map(x=>x.slot)].sort((a,b)=>a-b);}
  function safeRoster(r){return Array.isArray(r)&&r.length>0&&r.length<=4&&r[0]===0&&r.every((x,i)=>Number.isInteger(x)&&x>=0&&x<4&&(!i||x>r[i-1]));}
  function packRTC(type,room,id,sdp){return MAN+root.btoa(JSON.stringify({v:V,t:type,r:room,i:id,s:sdp})).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');}
  function readRTC(txt,type){
    try{
      const data=String(txt||'').trim();if(!data.startsWith(MAN)||data.length>36000)throw 0;
      const parsed=JSON.parse(root.atob(data.slice(MAN.length).replace(/-/g,'+').replace(/_/g,'/')));
      if(!obj(parsed)||parsed.v!==V||parsed.t!==type||!validCode(parsed.r)||typeof parsed.i!=='string'||!/^[A-Z2-9]{12}$/.test(parsed.i)||
        typeof parsed.s!=='string'||parsed.s.length>25000||!/^v=0\r?\n/.test(parsed.s)||!/^m=application /m.test(parsed.s)||/^m=(?!application )/m.test(parsed.s))throw 0;
      return parsed;
    }catch(_){throw fail(type==='offer'?'Нужен полный текст приглашения GL'+V+' от ведущего.':'Нужен полный текст ответа GL'+V+' от гостя.');}
  }
  function humanError(e){
    switch(e&&e.type){
      case 'peer-unavailable':return 'Комната не найдена. Проверь код и оставь игру ведущего открытой.';
      case 'unavailable-id':return 'Этот код уже занят. Создай другую комнату.';
      case 'browser-incompatible':return 'Этот браузер не поддерживает WebRTC.';
      case 'ssl-unavailable':case 'server-error':case 'network':case 'socket-error':case 'socket-closed':return 'Сервис поиска комнат недоступен. Попробуй ручное подключение.';
      default:return 'Не удалось соединиться. Проверь сеть или используй ручное подключение.';
    }
  }
  function create(hooks){
    hooks=hooks||{};let role='none',slot=-1,room='',slots=[],status='closed',message='',generation=0;
    let appliedAt=0;let socket=null;let peer=null,pulse=0,promiseState=null,main=null,manualGuest=null,reconnectAt=0,reconnecting=false,signalReady=false;
    let bus=null,addr='',localLinks=new Map(),localMode='',localAuth='',localAt=0;
    let clocks=[],links=new Set(),offers=new Map(),seq=0,snapshotSeq=-1,cachedSnap=null,lastInput=0,lastSent=null;
    const api={host,join,close,makeOffer,answerOffer,acceptAnswer,inputs,broadcast,sendInput,
      get models(){
        return Object.fromEntries([...links].filter(t=>t.slot>0&&!t.dead&&t.model!==undefined).map(t=>[t.slot,t.model]));
      },get appliedAt(){return appliedAt},get role(){return role},get room(){return room},get slot(){return slot},get count(){return slots.length},get slots(){return slots.slice()},get status(){return status}};
    const info=()=>({role,slot,room,count:slots.length,slots:slots.slice(),status,message});
    const invoke=(name,arg)=>{if(typeof hooks[name]==='function')hooks[name](arg);};
    function state(s,m=''){status=s;message=m;invoke('onState',info());}
    function timer(fn,ms){const g=generation,k=setTimeout(()=>{if(g===generation)fn();},ms);clocks.push(k);return k;}
    function settle(error){if(!promiseState)return;const p=promiseState;promiseState=null;clearTimeout(p.timer);if(error)p.reject(fail(error));else p.resolve(info());}
    function waitFor(ms){return new Promise((resolve,reject)=>{promiseState={resolve,reject,timer:timer(()=>lost('Связь не установлена вовремя. Проверь, что у обоих открыта игра и код совпадает.'),ms)};});}
    function stop(why,asError,announce){
      const wasOpen=(role==='guest'&&slot>=1)||(role==='host'&&status!=='connecting');generation++;
      if(promiseState)settle(why||'Подключение отменено.');
      for(const q of clocks)clearTimeout(q);clocks=[];clearInterval(pulse);pulse=0;
      const keep=Array.from(links);links.clear();for(const t of keep){t.dead=true;clearTimeout(t.flush);t.deferred=null;try{t.end()}catch(_){}}
      if(socket){socket.onclose=socket.onerror=socket.onmessage=null;socket.close();socket=null;}if(bus)try{bus.close()}catch(_){}bus=null;addr='';localMode='';localAuth='';localAt=0;localLinks.clear();
      for(const p of offers.values())try{p.pc.close()}catch(_){}offers.clear();if(manualGuest){try{manualGuest.close()}catch(_){}manualGuest=null;}
      if(peer){const p=peer;peer=null;try{p.destroy()}catch(_){}}
      appliedAt=0;role='none';slot=-1;slots=[];room='';main=null;lastInput=0;lastSent=null;seq=0;cachedSnap=null;snapshotSeq=-1;reconnectAt=0;reconnecting=false;signalReady=false;
      if(announce)state(asError?'error':'closed',why||'');else {status='closed';message='';}
      if(asError&&wasOpen)invoke('onClose',why);
    }
    function close(){stop('',false,true);}
    function lost(reason){stop(reason,true,true);}
    function init(r,c,useLocal=true){if(role!=='none')stop('Подключение заменено.',false,false);role=r;room=c;slot=r==='host'?0:-1;slots=r==='host'?[0]:[];if(useLocal)startBus();state('connecting');pulse=setInterval(heartbeat,1100);}
    function send(t,o,skip=false){if(!t||t.dead||!t.ready)return false;
      try{if(skip&&t.buffer()>64000)return false;const s=typeof o==='string'?o:JSON.stringify(o);if(s.length>32768)return false;t.write(s);return true;}catch(_){drop(t);return false;}
    }
    function roster(){
      if(role!=='host')return;slots=sorted(links);const msg={k:'roster',s:slots};
      for(const t of links)if(t.slot>0)send(t,msg);
      state(slots.length>1?'connected':'lobby',(!signalReady&&peer)?'Сервис кодов временно недоступен.':'');
    }
    function drop(t,reason){
      if(!t||t.dead)return;t.dead=true;links.delete(t);clearTimeout(t.flush);t.deferred=null;
      try{t.end()}catch(_){}
      if(role==='guest'&&main===t){main=null;lost(reason||'Связь с ведущим прервалась. Можно войти снова по коду.');}
      else if(role==='host'&&t.slot>0)roster();
    }
    function reject(t,why){send(t,{k:'no',m:why});t.blocked=true;timer(()=>drop(t),180);}
    function receive(t,raw,draining=false){
      if(t.dead||t.blocked)return;const ts=now(),limit=role==='host'?1024:32768;
      if(typeof raw!=='string'||raw.length>limit){drop(t);return;}
      if(ts-t.window>=1000){t.window=ts;t.rate=0;t.controlRate=0;}
      // Chromium can deliver several seconds of valid SCTP messages in one event-loop turn
      // after WebGL compiles its first frame. Limit decoding work, never eject a joined pilot
      // just because those queued messages arrived together. Keep one bounded latest packet.
      if(!draining&&++t.rate>100){
        const joined=role==='host'?t.slot>0:slot>0;
        if(!joined){drop(t,'Слишком много сообщений до входа в комнату.');return;}
        // Control frames must not replace the only pending input or final race snapshot.
        const dataPacket=raw.startsWith(role==='host'?'{"k":"input",':'{"k":"snap",');
        if(dataPacket){
          t.deferred=raw;
          if(!t.flush)t.flush=setTimeout(()=>{t.flush=0;const latest=t.deferred;t.deferred=null;if(latest&&!t.dead)receive(t,latest,true);},35);
          return;
        }
        if(++t.controlRate>12)return;
      }
      let a;try{a=JSON.parse(raw);}catch(_){return;}if(!obj(a)||typeof a.k!=='string')return;
      t.last=ts;t.probe=0;
      if(a.k==='seen'&&role==='host'&&socket&&t.pendingFrames?.includes(a.n)){
        t.pendingFrames.splice(0,t.pendingFrames.indexOf(a.n)+1);
        if(t.nextSnap){const [raw,n]=t.nextSnap;t.nextSnap=null;pace(t,raw,n);}
        return;
      }
      if(a.k==='ping'){send(t,{k:'pong'});return;}if(a.k==='pong')return;
      if(role==='host'){
        if(t.slot>0&&a.k==='hello'){
          // An open RTC channel is not an application-level acknowledgement. The original
          // welcome may have arrived while the other tab was still wiring its listener.
          if(a.r===room&&a.v===V&&ts-t.welcomedAt>=250){
            t.welcomedAt=ts;const s=sorted(links);send(t,{k:'welcome',v:V,r:room,i:t.slot,s});
            send(t,{k:'roster',s});if(cachedSnap)send(t,cachedSnap,true);
          }return;
        }
        if(t.slot<1){
          if(a.k!=='hello'||a.v!==V||a.r!==room){reject(t,'Несовместимая версия или неверная комната.');return;}
          const occupied=sorted(links),free=[1,2,3].find(n=>!occupied.includes(n));
          if(!free){reject(t,'Комната заполнена: уже играют четыре человека.');return;}
          if(t.offerId){const p=offers.get(t.offerId);if(p){offers.delete(t.offerId);if(p.link)drop(p.link);else p.pc.close();}}
          if(Number.isInteger(a.model)&&a.model>=0&&a.model<4)t.model=a.model;
          t.packedPoses=a.pose===1;t.slot=free;t.welcomedAt=ts;t.lastInput=0;t.seq=-1;t.control=input(null);t.edge={};
          send(t,{k:'welcome',v:V,r:room,i:free,s:sorted(links)});roster();if(cachedSnap)send(t,cachedSnap,true);return;
        }
        // Every identity, trap, score and timestamp is determined by the host. A client only supplies controls.
        if(a.k!=='input'||!number(a.n)||a.n<=t.seq||!obj(a.d))return;
        t.seq=a.n;t.clientTime=number(a.ms)?a.ms:0;t.lastInput=ts;const next=input(a.d);
        for(const f of fields)if(next[f]&&!t.control[f])t.edge[f]=true;t.control=next;
      }else if(role==='guest'&&main===t){
        if(a.k==='no'){drop(t,typeof a.m==='string'?a.m.slice(0,170):'Вход отклонён.');return;}
        if(slot<0){if(a.k!=='welcome'||a.v!==V||a.r!==room||!Number.isInteger(a.i)||a.i<1||a.i>3||!safeRoster(a.s)||!a.s.includes(a.i))return;
          slot=a.i;slots=a.s.slice();state('connected');settle();return;}
        if(a.k==='roster'&&safeRoster(a.s)&&a.s.includes(slot)){slots=a.s.slice();state('connected');}
        if(a.k==='snap'&&number(a.n)&&a.n>snapshotSeq&&obj(a.d)){snapshotSeq=a.n;appliedAt=Number.isFinite(a.applied?.[slot])?a.applied[slot]:0;if(socket)send(t,{k:'seen',n:a.n});const world=unpackWorld(a);if(world)invoke('onSnapshot',world);}
      }
    }
    function bind(o,isGuest){
      if(role==='none'||links.size>=7){o.end();return null;}
      const t=Object.assign(o,{slot:-1,ready:false,dead:false,blocked:false,born:now(),last:now(),window:now(),rate:0,controlRate:0,probe:0,flush:0,deferred:null});links.add(t);if(isGuest)main=t;return t;
    }
    // A second tab on the same origin can reach its host even when privacy-filtered local ICE
    // addresses cannot hairpin on one machine. Other devices always use an RTC data channel.
    function startBus(){
      if(typeof root.BroadcastChannel!=='function')return;
      try{addr=random(16);bus=new root.BroadcastChannel('flaghaul.rc.v'+V+'.'+room);bus.onmessage=({data:m})=>{
        if(!obj(m)||typeof m.a!=='string'||!/^[A-Z2-9]{16}$/.test(m.a)||m.a===addr||(m.b&&m.b!==addr))return;
        if(role==='host'&&m.k==='find'){
          const manual=offers.get(m.i),can=(m.i&&manual?.used)||(!m.i&&signalReady);
          if(!can)return;
          let l=localLinks.get(m.a);
          if(!l){l=localWire(m.a,false);if(!l)return;l.offerId=m.i||'';}
          localPost('here',m.a);return;
        }
        if(role==='guest'&&m.k==='here'&&slot<1&&localMode){
          if(localLinks.has(m.a))return;
          if(main){const old=main;main=null;old.dead=true;links.delete(old);try{old.end()}catch(_){}}
          if(manualGuest){const pc=manualGuest;manualGuest=null;pc.onconnectionstatechange=null;pc.close();}
          const l=localWire(m.a,true);if(l)ready(l);return;
        }
        const l=localLinks.get(m.a);if(!l)return;
        if(m.k==='bytes')receive(l,m.d);else if(m.k==='bye')drop(l);
      };}catch(_){bus=null;}
    }
    function localPost(k,b,d,i){if(bus)try{bus.postMessage({a:addr,b,k,d,i});}catch(_){}}
    function localWire(remote,isGuest){const l=bind({write:s=>localPost('bytes',remote,s),buffer:()=>0,end:()=>{localLinks.delete(remote);localPost('bye',remote);}},isGuest);
      if(l){localLinks.set(remote,l);if(!isGuest)ready(l);}return l;}
    function ready(t){if(!t||t.dead||t.ready)return;t.ready=true;t.last=t.born=now();if(role==='guest'&&t===main)send(t,{k:'hello',v:V,r:room,pose:1,model:hooks.model?.()});}
    function peerLink(c,isGuest){
      if(c.serialization!=='raw'||c.label!==LABEL){c.close();return;}
      const t=bind({write:s=>c.send(s),buffer:()=>c.dataChannel?c.dataChannel.bufferedAmount:0,end:()=>c.close()},isGuest);if(!t)return;
      c.on('open',()=>ready(t));c.on('data',s=>receive(t,s));c.on('close',()=>drop(t));c.on('error',()=>drop(t));
      if(c.open)ready(t);
    }
    function sign(r,c){
      if(root.FLAGHAUL_RELAY || root.GarageCloudRoom)return relay(r,c);
      if(typeof root.Peer!=='function')return Promise.reject(fail('Клиент поиска комнат не загружен. Доступно ручное подключение.'));
      init(r,c);if(r==='guest'){localMode='code';localAt=now()+2800;}const g=generation,pending=waitFor(r==='host'?12000:22000);
      try{
        const p=peer=new root.Peer(PREFIX+(r==='host'?c:'guest-'+random(16)),{debug:0,secure:true});
        p.on('connection',dc=>{if(g!==generation||role!=='host'){dc.close();return;}peerLink(dc,false);});
        p.on('open',()=>{
          if(g!==generation)return;signalReady=true;reconnecting=false;reconnectAt=0;
          if(role==='host'){roster();settle();}
          else if(!main){try{peerLink(p.connect(PREFIX+room,{label:LABEL,serialization:'raw',reliable:true}),true);}catch(e){lost(humanError(e));}}
        });
        p.on('disconnected',()=>{if(g!==generation)return;signalReady=false;
          if(role==='host'&&!promiseState){reconnectAt=now()+1600;reconnecting=false;state('warning','Связь для поиска комнат потеряна. Текущий заезд продолжается.');}});
        p.on('error',e=>{if(g!==generation)return;if(promiseState)lost(humanError(e));else if(role==='host'){reconnecting=false;reconnectAt=now()+5000;state('warning','Сервис поиска комнат недоступен. Текущие соединения продолжают работать.');}else if(slot<1)lost(humanError(e));});
        p.on('close',()=>{if(g===generation&&role!=='none')lost('Сетевая сессия закрыта.');});
      }catch(e){lost(humanError(e));}return pending;
    }
    function relay(r,c){
      init(r,c,false);const pending=waitFor(65000),g=generation,wires=new Map();
      state('connecting',root.FLAGHAUL_RELAY?'Связываемся с сервером комнат. Первый запуск может занять до минуты.':'Подключаемся к службе комнат…');
      try{
      const ws=socket=root.FLAGHAUL_RELAY
        ? new root.WebSocket(root.FLAGHAUL_RELAY)
        : new root.GarageCloudRoom();
      const post=m=>ws.send(JSON.stringify(m));
      ws.onopen=()=>{if(g===generation){post({k:r,code:c});state('connecting',r==='host'?'Регистрируем комнату…':'Проверяем код и ждём подтверждения ведущего…')}};
      ws.onmessage=e=>{if(g!==generation)return;let m;try{m=JSON.parse(e.data)}catch{return}
        if(m.k==='error')return lost(m.m);
        if(m.k==='online'&&r==='host'){signalReady=true;roster();settle();return}
        if(m.k==='peer'){const id=m.id,t=bind({write:d=>post({k:'data',id,d}),buffer:()=>ws.bufferedAmount,end:()=>{wires.delete(id);if(r==='host'&&ws.readyState===1)post({k:'kick',id})}},r==='guest');if(t){wires.set(id,t);ready(t)}}
        if(m.k==='data'&&wires.has(m.id))receive(wires.get(m.id),m.d);
        if(m.k==='left'&&wires.has(m.id))drop(wires.get(m.id));
      };
      ws.onerror=()=>{if(g===generation)lost('Не удалось связаться с сервером комнат. Проверь интернет и повтори вход.')};
      ws.onclose=()=>{if(g===generation)lost(r==='guest'?'Комната закрылась или связь с сервером потеряна.':'Связь с сервером комнат потеряна.')};
      }catch{lost('Не удалось открыть серверное соединение.')}return pending;
    }
    function host(){return sign('host',random(8));}
    function join(raw){const c=code(raw);return validCode(c)?sign('guest',c):Promise.reject(fail('Код комнаты состоит из 8 латинских букв и цифр.'));}
    function heartbeat(){
      const ts=now();
      if(role==='guest'&&slot<0&&bus&&localMode&&localAt&&ts>=localAt){localPost('find','',null,localAuth);localAt=ts+1500;}
      for(const t of Array.from(links)){
        const waiting=role==='host'?t.slot<1:slot<1;
        if(waiting&&(t.ready||!t.awaitOffer)&&ts-t.born>20000){drop(t,'Не удалось завершить подключение. Попробуй войти снова.');continue;}
        if(!waiting&&ts-t.last>18000){
          // A delayed timer may run just BEFORE message callbacks queued during GPU warm-up.
          // Start a real probe from the current time; a single late wake-up is not a lost link.
          if(!t.probe)t.probe=ts;
          else if(ts-t.probe>24000){drop(t,'Связь долго не отвечает. Проверь соединение и войди снова.');continue;}
        }
        if(t.ready){
          if(role==='guest'&&slot<0&&t===main)send(t,{k:'hello',v:V,r:room,pose:1,model:hooks.model?.()});
          else send(t,{k:'ping'},true);
        }
      }
      for(const [id,p] of offers)if(ts-p.created>120000){offers.delete(id);if(p.link)drop(p.link);else p.pc.close();}
      if(role==='host'&&peer&&peer.disconnected&&!peer.destroyed&&!reconnecting&&reconnectAt&&ts>=reconnectAt){reconnecting=true;try{peer.reconnect()}catch(_){reconnecting=false;reconnectAt=ts+5000;}}
    }
    function inputs(){
      const out={};if(role!=='host')return out;const ts=now();
      for(const t of links){if(t.slot<1||t.dead||t.blocked)continue;t.applied=t.clientTime?t.clientTime+Math.min(750,ts-t.lastInput):0;const d=ts-t.lastInput<750?Object.assign({},t.control):input(null);
        if(ts-t.lastInput<750){
          d.jumpPress=!!t.edge.jump;
          d.boostUse=!!t.edge.boostUse;
          d.fire=!!t.edge.fire;
          for(const f of ['mine','oil','recover'])d[f]=d[f]||!!t.edge[f];
        }
        t.edge={};out[t.slot]=d;
      }return out;
    }
    function sendInput(raw){
      if(role!=='guest'||slot<1||!main)return false;
      const d=input(raw),ts=now(),edge=!lastSent||fields.some(f=>d[f]!==lastSent[f])||lastSent.brake!==d.brake||lastSent.steer!==d.steer||lastSent.throttle!==d.throttle;
      if(!edge&&ts-lastInput<100)return false;
      if(send(main,{k:'input',n:++seq,ms:Math.round(root.performance?.now()||0),d},!edge)){lastSent=d;lastInput=ts;return true;}return false;
    }
    function pace(t,raw,n){
      if(!socket)return send(t,raw,true);
      // Pipeline across the round trip, but retain only the latest unsent frame.
      const pending=t.pendingFrames||(t.pendingFrames=[]);
      if(pending.length>=8){t.nextSnap=[raw,n];return;}
      if(send(t,raw))pending.push(n);
    }
    function broadcast(s){
      if(role!=='host'||!obj(s))return false;
      const pilots=[...links].filter(t=>t.slot>0);
      const applied=Object.fromEntries(pilots.map(t=>[t.slot,t.applied||0]));
      const frame={k:'snap',n:++seq,applied,d:s};
      try{
        const raw=JSON.stringify(frame);
        if(raw.length>32768)return false;
        cachedSnap=raw;
        let compact;
        for(const t of pilots){
          if(t.packedPoses && s.kind==='race6' && s.cars?.length===4){
            compact??=JSON.stringify({...frame,pose:1,d:{...s,cars:s.cars.map(c=>poseFields.map(key=>c[key]))}});
            pace(t,compact,seq);
          }else pace(t,raw,seq);
        }
        return true;
      }catch{return false;}
    }
    // No registration service is necessary for this path. One offer belongs to exactly one guest.
    function rtc(){
      if(typeof root.RTCPeerConnection!=='function')throw fail('WebRTC не поддерживается этим браузером.');
      return new root.RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun.cloudflare.com:3478'}]});
    }
    function rtcLink(pc,dc,isGuest,onOpen){
      if(dc.label!==LABEL){dc.close();pc.close();return;}
      const t=bind({write:s=>dc.send(s),buffer:()=>dc.bufferedAmount,end:()=>{dc.close();pc.close();},awaitOffer:!!onOpen},isGuest);if(!t)return;
      const opened=()=>{if(t.dead||t.ready)return;if(onOpen)onOpen();ready(t);};
      dc.onopen=opened;dc.onmessage=e=>{if(!t.ready&&dc.readyState==='open')opened();receive(t,e.data);};dc.onclose=()=>drop(t);dc.onerror=()=>drop(t);
      pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'||pc.connectionState==='closed')drop(t);};
      if(dc.readyState==='open')opened();return t;
    }
    async function gather(pc,sdp){
      await pc.setLocalDescription(sdp);
      if(pc.iceGatheringState!=='complete'){
        await new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(t);pc.removeEventListener('icegatheringstatechange',changed);resolve();};
          const changed=()=>{if(pc.iceGatheringState==='complete'||pc.signalingState==='closed')finish();};
          const t=setTimeout(finish,4200);pc.addEventListener('icegatheringstatechange',changed);changed();
        });
      }
      const s=pc.localDescription&&pc.localDescription.sdp;
      if(!s||!/^a=candidate:/m.test(s))throw fail('Браузер не нашёл сетевого маршрута WebRTC. Проверь доступ к локальной сети и попробуй снова.');
      return s;
    }
    async function makeOffer(){
      if(role==='guest')throw fail('Только ведущий может создать приглашение.');
      if(role==='host'&&promiseState)throw fail('Дождись создания комнаты или отмени подключение.');
      const pc=rtc();if(role==='none'){init('host',random(8));state('lobby');}
      if(slots.length>=4||offers.size>=3){pc.close();throw fail('Все места или приглашения уже заняты. Неиспользованное приглашение действует две минуты.');}
      const g=generation,id=random(12),p={pc,created:now(),used:false};offers.set(id,p);
      const dc=pc.createDataChannel(LABEL,{ordered:true});
      // Register data listeners before publishing the offer, not from a later open callback.
      const channel=rtcLink(pc,dc,false,()=>offers.delete(id));p.link=channel;
      if(!channel){offers.delete(id);throw fail('Слишком много ожидающих подключений.');}
      try{const s=await gather(pc,await pc.createOffer());if(g!==generation)throw fail('Приглашение отменено.');return packRTC('offer',room,id,s);}
      catch(e){offers.delete(id);drop(channel);throw e;}
    }
    async function answerOffer(text){
      const o=readRTC(text,'offer');if(role==='host')throw fail('Выйди из своей комнаты, чтобы войти в другую.');
      const pc=rtc();init('guest',o.r);const g=generation;manualGuest=pc;localMode='manual';localAuth=o.i;
      try{
        pc.ondatachannel=e=>{if(g===generation&&!main)rtcLink(pc,e.channel,true);else e.channel.close();};
        pc.onconnectionstatechange=()=>{if(g===generation&&pc.connectionState==='failed')lost('Прямое соединение не установлено. Попробуй другую сеть или вход по коду.');};
        await pc.setRemoteDescription({type:'offer',sdp:o.s});const s=await gather(pc,await pc.createAnswer());
        if(g!==generation)throw fail('Подключение отменено.');
        timer(()=>{if(role==='guest'&&slot<0)lost('Ответ не принят за две минуты. Запроси новое приглашение.');},120000);
        localAt=now()+3100;return packRTC('answer',room,o.i,s);
      }catch(e){if(g===generation)stop('Не удалось создать ответ WebRTC.',true,true);throw e;}
    }
    async function acceptAnswer(text){
      const o=readRTC(text,'answer'),p=offers.get(o.i);
      if(role!=='host'||!p||o.r!==room||p.used)throw fail('Этот ответ не относится к открытому приглашению.');
      p.used=true;
      try{await p.pc.setRemoteDescription({type:'answer',sdp:o.s});timer(()=>{if(offers.get(o.i)===p){offers.delete(o.i);if(p.link)drop(p.link);else p.pc.close();if(role==='host')state('warning','Не удалось проложить прямой маршрут к гостю. Попробуйте вход по коду или другую сеть.');}},22000);return info();}
      catch(e){p.used=false;throw fail('Браузер отклонил ответ. Запроси новое приглашение.');}
    }
    return api;
  }
  root.GarageNet={create,normalizeRoom:code};
})(typeof window==='undefined'?globalThis:window);
