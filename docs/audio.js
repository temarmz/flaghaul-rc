/* The garage's RC soundscape is synthesised locally. No samples to download. */
(()=>{
  'use strict';
  let ac,mix,bus,road,slide,noise,player,muted=false,active=false,lastTime=-1;
  let lastFwd=0,roughTime=0;
  let music,guitar,transport=null,nextBeat=0,beat=0;
  let summer=false,eighth=60/152/2;
  function course(level){
    summer=level==='pool';eighth=30/(summer?126:152);beat=0;
  }
  const roots=[40,40,43,38,40,45,43,38];
  const riff=[[0,2,3,5,6],[0,2,4,5,7],[0,3,4,6],[0,2,4,7]];
  const neighbours=new Map(),quietUntil=Object.create(null),ZERO=.0001;
  const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
  const abs=Math.abs;
  function gain(dest,value=0){
    const g=ac.createGain();g.gain.value=value;g.connect(dest);return g;
  }
  function filter(type,f,q,dest){
    const x=ac.createBiquadFilter();x.type=type;x.frequency.value=f;x.Q.value=q;
    if(dest)x.connect(dest);return x;
  }
  function oscillator(type,f,dest){
    const o=ac.createOscillator();o.type=type;o.frequency.value=f;o.connect(dest);o.start();return o;
  }
  function set(param,value,lag=.055){param.setTargetAtTime(value,ac.currentTime,lag);}
  function makeVoice(place){
    let out=bus,pan=null;
    if(place && ac.createStereoPanner){
      pan=ac.createStereoPanner();pan.connect(out);out=pan;
    }
    const group=gain(out,0);
    // Motor rotor, higher electrical commutation harmonic and a narrow gear mesh.
    // These are intentionally quieter than a petrol engine: idle has a faint ESC hum.
    const body=gain(group,.22), upper=gain(group,.1);
    const core=oscillator('triangle',64,body);
    const harmonic=oscillator('sine',220,upper);
    let mesh=null,meshBand=null,meshGain=null,winding=null,windingGain=null;
    if(!place){
      meshGain=gain(group,.13);meshBand=filter('bandpass',540,1.3,meshGain);
      mesh=oscillator('sawtooth',220,meshBand);
      windingGain=gain(group,.13);winding=oscillator('sine',52,windingGain);
    }
    return {group,core,harmonic,upper,meshBand,mesh,meshGain,winding,windingGain,pan,rpm:0};
  }
  function noiseLayer(kind,hz,q){
    const g=gain(bus,0), f=filter(kind,hz,q,g);
    const src=ac.createBufferSource();src.buffer=noise;src.loop=true;src.connect(f);
    src.start(0,Math.random()*.4);
    return {g,f};
  }
  function init(){
    if(!ac){
      const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
      try{ac=new C();}catch(e){return;}
      mix=gain(ac.destination,muted?0:.58);
      const limiter=ac.createDynamicsCompressor();limiter.threshold.value=-16;limiter.knee.value=9;
      limiter.ratio.value=3.1;limiter.attack.value=.005;limiter.release.value=.13;
      limiter.connect(mix);bus=gain(limiter,.77);
      // A quiet, single damped reflection gives impacts and tyres a hard garage wall.
      if(ac.createDelay){
        const d=ac.createDelay(.16),reflection=gain(limiter,.075);
        d.delayTime.value=.063;bus.connect(d);d.connect(filter('lowpass',2400,.6,reflection));
      }
      const n=Math.floor(ac.sampleRate*1.72);noise=ac.createBuffer(1,n,ac.sampleRate);
      const samples=noise.getChannelData(0);let seed=151967;
      for(let i=0;i<n;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        samples[i]=((seed/4294967296)*2-1)*Math.min(1,i/96,(n-1-i)/96);
      }
      player=makeVoice(false);road=noiseLayer('bandpass',620,.69);slide=noiseLayer('bandpass',1470,1.3);
      music=gain(limiter,0);
      const cabinet=filter('lowpass',2450,.68,gain(music,.51));
      const drive=ac.createWaveShaper(),curve=new Float32Array(513);
      for(let i=0;i<curve.length;i++)curve[i]=Math.tanh(3.2*(2*i/(curve.length-1)-1));
      drive.curve=curve;drive.connect(cabinet);
      guitar=gain(drive,.95);
      syncMusic();
    }
    if(ac.state==='suspended'&&ac.resume)ac.resume().catch(()=>{});
  }
  function envelope(g,t,d,v,attack=.01){
    const peak=Math.max(ZERO,v);g.gain.setValueAtTime(ZERO,t);
    g.gain.exponentialRampToValueAtTime(peak,t+Math.min(d*.34,attack));
    g.gain.exponentialRampToValueAtTime(ZERO,t+d);
  }
  function note(f,to,d,type='sine',v=.23,delay=0,dest=bus){
    if(!ac||muted)return;
    const t=ac.currentTime+delay,o=ac.createOscillator(),g=gain(dest,0);
    o.type=type;o.frequency.setValueAtTime(Math.max(8,f),t);
    o.frequency.exponentialRampToValueAtTime(Math.max(8,to),t+d);
    envelope(g,t,d,v);o.connect(g);o.onended=()=>{o.disconnect();g.disconnect();};
    o.start(t);o.stop(t+d+.016);
  }
  function burst(f,to,d,v,kind='bandpass',q=.8,delay=0,dest=bus){
    if(!ac||muted)return;
    const t=ac.currentTime+delay,g=gain(dest,0),b=filter(kind,f,q,g),n=ac.createBufferSource();
    n.buffer=noise;n.connect(b);b.frequency.setValueAtTime(f,t);
    b.frequency.exponentialRampToValueAtTime(Math.max(20,to),t+d);
    envelope(g,t,d,v,.003);
    n.onended=()=>{n.disconnect();b.disconnect();g.disconnect();};
    n.start(t,Math.random()*.9);n.stop(t+d+.018);
  }
  const hz=midi=>440*Math.pow(2,(midi-69)/12);
  function pick(midi,t,length,level,detune=0){
    const o=ac.createOscillator(),g=gain(guitar,0);
    o.type='sawtooth';o.frequency.value=hz(midi);o.detune.value=detune;
    g.gain.setValueAtTime(ZERO,t);g.gain.linearRampToValueAtTime(level,t+.004);
    g.gain.exponentialRampToValueAtTime(level*.43,t+length*.64);
    g.gain.exponentialRampToValueAtTime(ZERO,t+length);
    o.connect(g);o.onended=()=>{o.disconnect();g.disconnect();};
    o.start(t);o.stop(t+length+.01);
  }
  // Syncopated mallets and muted offbeat guitar over a two-bar bass figure.
  function poolBeat(index,t){
    const step=index%8,bar=Math.floor(index/8),delay=Math.max(0,t-ac.currentTime);
    const root=[50,50,45,45,47,47,43,45][bar];
    if(step%2) {
      pick(root+12,t,.074,.105);pick(root+19,t+.003,.078,.073);
    }
    if([0,3,4,6].includes(step)){
      const bass=hz(root-12+(step===6?7:0));
      note(bass*1.04,bass,step===0?.37:.24,'triangle',.64,delay,music);
    }
    const melody=[[74,0,78,81,0,78,0,76],[0,74,0,69,0,0,71,73],
      [76,0,73,69,0,76,0,78],[0,0,81,0,78,76,0,0],
      [71,0,74,78,0,74,0,76],[0,78,0,81,0,0,78,74],
      [79,0,78,74,0,71,0,69],[73,0,76,0,81,0,0,73]][bar][step];
    if(melody){
      const f=hz(melody);
      note(f*1.009,f,.36,'sine',.28,delay,music);
      note(f*3,f*3,.085,'sine',.062,delay,music);
      note(f,f,.19,'sine',.05,delay+eighth*1.5,music);
    }
    if(!(step%2))note(147,42,.155,'sine',.76,delay,music);
    if(step===2||step===6)burst(3100,1430,.123,.61,'bandpass',.76,delay,music);
    burst(8700,5900,.075,step%2?.33:.11,'highpass',.75,delay,music);
  }
  function playBeat(index,t){
    if(summer)return poolBeat(index,t);
    const bar=Math.floor(index/8)%roots.length,step=index%8,root=roots[bar],delay=Math.max(0,t-ac.currentTime);
    // Choked low-string gallops alternate with ringing fifths and two turnarounds.
    if(riff[bar%4].includes(step)){
      const open=step===0||(bar%2===0&&step===6),length=open?eighth*1.72:eighth*.61;
      pick(root,t,length,open?.53:.36,-3);
      pick(root+7,t+.006,length*.97,open?.32:.18,4);
    }
    if((bar===3||bar===7)&&step>=4){
      const melody=bar===3?[64,62,59,57]:[67,64,62,59];
      pick(melody[step-4],t+.009,eighth*.80,.19);
    }
    if(step%2===0||step===7){
      const pitch=hz(root-12+(step===7&&bar%2===1?7:0));
      note(pitch*1.013,pitch,eighth*(step%4===0?1.7:.9),'triangle',.80,delay,music);
    }
    if(step===0||step===4||step===(bar%2?7:3)){
      note(132,43,.16,'sine',.98,delay,music);burst(2950,650,.027,.29,'bandpass',.8,delay,music);
    }
    if(step===2||step===6||(bar===7&&step===7)){
      const accent=step===7?.50:1;
      burst(3350,1360,.155,.92*accent,'bandpass',.7,delay,music);
      note(199,133,.10,'triangle',.48*accent,delay,music);
    }
    const openHat=step===7&&bar%2===0;
    burst(7700,openHat?5100:6700,openHat?.16:.048,step%2?.24:.36,'highpass',.74,delay,music);
  }
  function scheduleMusic(){
    if(ac.state!=='running')return;
    const now=ac.currentTime;
    if(nextBeat<now-.06)nextBeat=now+.018;
    while(nextBeat<now+.14){
      playBeat(beat,Math.max(now+.003,nextBeat));
      beat=(beat+1)%64;nextBeat+=eighth;
    }
  }
  function syncMusic(){
    if(!music)return;
    const play=active&&!muted&&!document.hidden;
    if(play===(transport!==null))return;
    set(music.gain,play?.33:0,.015);
    if(play){
      nextBeat=ac.currentTime+.035;scheduleMusic();transport=setInterval(scheduleMusic,45);
    }else{
      clearInterval(transport);transport=null;
    }
  }
  function fx(k,strength=.75){
    if(!ac||muted||document.hidden)return;
    const t=ac.currentTime,v=clamp(strength>1?strength/6:strength,0,1);
    if((quietUntil[k]||0)>t)return;
    quietUntil[k]=t+({hit:.085,land:.07,trapoil:.09,trapmine:.08,mine:.045,oil:.04,boost:.06}[k]||.018);
    switch(k){
      case 'hoop':
        [587,740,880,1175].forEach((f,i)=>note(f,f,.21,'sine',.26,i*.057));break;
      case 'bounce':note(225,82,.15,'sine',.36*v);note(310,515,.09,'triangle',.2*v,.04);break;
      case 'flyby':burst(160,740,1.4,.09,'lowpass',.8);note(90,49,1.2,'sine',.13);break;
      case 'count':note(448,432,.075,'sine',.22);break;
      case 'go':note(662,930,.18,'triangle',.24);break;
      case 'jump':
        burst(1300,360,.105,.23);note(118,93,.09,'triangle',.07);break;
      case 'land':
        note(116+v*34,42,.13+v*.08,'sine',.12+v*.29);
        burst(1450,270,.10+v*.08,.14+v*.29);
        note(255,131,.076,'triangle',.065+v*.075,.022);break;
      case 'hit':
        burst(2450,470,.08+v*.063,.20+v*.38);
        note(225,74,.11,'triangle',.12+v*.19);
        note(102,42,.16,'sine',.14+v*.36,.009);
        burst(3420,940,.049,.10+v*.17,'bandpass',1.8,.032);break;
      case 'capture':case 'steal':
        note(524,658,.11,'sine',.22);note(710,950,.16,'sine',.19,.092);break;
      case 'drop':
        note(369,330,.13,'triangle',.26,.08);
        note(247,220,.19,'triangle',.24,.22);
        note(165,131,.26,'sine',.27,.39);break;
      case 'pickupBoost':
        note(590,780,.09,'triangle',.24);note(985,1180,.12,'sine',.25,.075);break;
      case 'pickupCannon':
        note(320,480,.11,'triangle',.27);note(720,665,.16,'sine',.24,.088);break;
      case 'boost':
        burst(380,2600,.27,.39*v,'bandpass',.67);
        note(215,860,.29,'triangle',.19*v);break;
      case 'fire':
        burst(3900,890,.09,.38*v,'bandpass',1.2);
        note(640,145,.16,'triangle',.42*v);note(119,55,.12,'sine',.37*v);break;
      case 'shotHit':
        burst(2400,330,.18,.56*v,'bandpass',.84);
        note(184,52,.21,'sine',.51*v);note(470,214,.12,'triangle',.22*v,.024);break;
      case 'mine': // little magnetic latch touching the floor
        burst(2100,840,.049,.21);note(538,346,.082,'triangle',.133,.018);break;
      case 'oil': // two soft liquid gulps from a squeeze bottle
        note(386,146,.115,'sine',.22);note(300,128,.095,'sine',.16,.055);
        burst(940,420,.15,.13);break;
      case 'trapmine':
        burst(2550,300,.13,.58*v,'bandpass',1.1);
        note(156,44,.24,'sine',.52*v);
        note(420,122,.24,'triangle',.27*v,.025);
        note(184,103,.18,'sawtooth',.09*v,.12);break;
      case 'trapoil':
        burst(2500,530,.47,.56*v,'bandpass',1.45);
        note(710,285,.32,'triangle',.22*v,.015);
        note(155,76,.30,'sawtooth',.115*v,.085);break;
      case 'win':
        [524,660,784,1048].forEach((n,i)=>note(n,n*1.02,.22,'triangle',.21,i*.105));break;
    }
  }
  function runVoice(v,speed,power,load,air,boost,dt,volume){
    const s=clamp(speed/29,0,1);
    const requested=clamp(.035+.79*s+.18*power+(air?.12*power:0)+(boost?.09:0),0,1.2);
    // Flywheel slows more gently during lift-off and overspeeds with the wheels unloaded.
    const rise=requested>v.rpm;v.rpm+=(requested-v.rpm)*(1-Math.exp(-dt/(rise?.13:.31)));
    const rpm=v.rpm;
    set(v.core.frequency,58+265*rpm+.9*Math.sin(ac.currentTime*18)*rpm,.04);
    set(v.harmonic.frequency,186+925*rpm+load*34,.05);
    set(v.upper.gain,.08+.14*power+.09*rpm,.07);
    if(v.mesh){
      set(v.winding.frequency,45+102*rpm+11*load,.047);set(v.windingGain.gain,.20+.39*load,.075);
      set(v.mesh.frequency,156+535*rpm,.046);set(v.meshBand.frequency,326+815*rpm+load*180,.063);
      set(v.meshGain.gain,.105+.16*load+.06*s,.07);
    }
    set(v.group.gain,volume*(.005+.10*rpm+.074*power+.035*load),.065);
  }
  function frame(c,gas=0,all){
    if(!ac||!c||!active||muted||document.hidden)return;
    const t=ac.currentTime,dt=clamp(lastTime<0?.016:t-lastTime,.001,.1);
    lastTime=t;
    const fwd=Number(c.speed)||0,speed=abs(fwd),s=clamp(speed/28,0,1),pwr=clamp(abs(Number(gas)||0),0,1);
    const accel=clamp(abs(fwd-lastFwd)/Math.max(.009,dt)/33,0,1);
    lastFwd=fwd;
    const load=c.grounded?clamp(.44*pwr+.41*accel+.34*pwr*(1-s),0,1):pwr*.13;
    runVoice(player,speed,pwr,load,!c.grounded,c.boosting,dt,1);
    const yaw=Number(c.yaw)||0,side=abs((c.vx||0)*Math.cos(yaw)-(c.vz||0)*Math.sin(yaw));
    const slip=clamp((side-.65)/6+(c.skid>0?.4:0),0,1);
    const ground=c.grounded?1:0,surface=c.surface;
    const palette=surface==='gravel'?[1020,.29]:surface==='wood'?[480,.105]:
      surface==='rubber'?[370,.055]:[682,.135];
    set(road.f.frequency,palette[0]*(.65+.8*s));set(road.g.gain,ground*palette[1]*Math.pow(s,.76),.08);
    set(slide.f.frequency,840+s*1050+slip*400,.065);
    set(slide.g.gain,ground*(.34*slip+.033*s)*(surface==='gravel'?.69:1),.072);
    if(ground&&s>.22&&surface==='gravel'&&t>=roughTime){
      roughTime=t+.07+Math.random()*.145;
      burst(980+Math.random()*580,436,.034,.034+.04*s,'bandpass',1.7);
    }
    if(Array.isArray(all)){
      const seen=new Set();
      for(const other of all){
        if(!other||other.id===c.id)continue;const dx=other.x-c.x,dz=other.z-c.z,dd=Math.hypot(dx,dz);
        if(dd>26)continue;
        seen.add(other.id);
        let v=neighbours.get(other.id);if(!v){v=makeVoice(true);neighbours.set(other.id,v);}
        const pan=clamp((-dx*Math.cos(yaw)+dz*Math.sin(yaw))/Math.max(dd,2),-1,1);
        if(v.pan)set(v.pan.pan,pan,.12);
        const os=abs(other.speed||0),gainNear=.36*Math.pow(1-clamp(dd/26,0,1),1.3);
        runVoice(v,os,clamp(os/16,0,1),.35,other.grounded===false,other.boosting,dt,gainNear);
      }
      for(const [id,v] of neighbours)if(!seen.has(id))set(v.group.gain,0,.12);
    }else for(const v of neighbours.values())set(v.group.gain,0,.1);
  }
  function silence(){
    if(!ac)return;
    for(const v of [player,...neighbours.values()])if(v)set(v.group.gain,0,.028);
    set(road.g.gain,0,.028);set(slide.g.gain,0,.028);
    lastTime=-1;lastFwd=0;
  }
  function enabled(v){active=!!v;if(!active)silence();syncMusic();}
  function mute(v){muted=!!v;if(mix)set(mix.gain,v||document.hidden?0:.58,.023);if(muted)silence();syncMusic();}
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)silence();
    else if(ac&&active&&!muted)init();
    if(mix)set(mix.gain,muted||document.hidden?0:.58,.018);
    syncMusic();
  });
  window.GarageAudio={course,init,frame,fx,enabled,mute};
})();
