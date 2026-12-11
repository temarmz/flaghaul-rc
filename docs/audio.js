/* The garage's RC soundscape is synthesised locally. No samples to download. */
(()=>{
  'use strict';
  let ac,mix,bus,road,slide,noise,player,muted=false,active=false,lastTime=-1;
  let lastFwd=0,roughTime=0;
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
    let mesh=null,meshBand=null,meshGain=null;
    if(!place){
      meshGain=gain(group,.13);meshBand=filter('bandpass',540,1.3,meshGain);
      mesh=oscillator('sawtooth',220,meshBand);
    }
    return {group,core,harmonic,upper,meshBand,mesh,meshGain,pan,rpm:0};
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
    }
    if(ac.state==='suspended'&&ac.resume)ac.resume().catch(()=>{});
  }
  function envelope(g,t,d,v,attack=.01){
    const peak=Math.max(ZERO,v);g.gain.setValueAtTime(ZERO,t);
    g.gain.exponentialRampToValueAtTime(peak,t+Math.min(d*.34,attack));
    g.gain.exponentialRampToValueAtTime(ZERO,t+d);
  }
  function note(f,to,d,type='sine',v=.23,delay=0){
    if(!ac||muted)return;
    const t=ac.currentTime+delay,o=ac.createOscillator(),g=gain(bus,0);
    o.type=type;o.frequency.setValueAtTime(Math.max(8,f),t);
    o.frequency.exponentialRampToValueAtTime(Math.max(8,to),t+d);
    envelope(g,t,d,v);o.connect(g);o.onended=()=>{o.disconnect();g.disconnect();};
    o.start(t);o.stop(t+d+.016);
  }
  function burst(f,to,d,v,kind='bandpass',q=.8,delay=0){
    if(!ac||muted)return;
    const t=ac.currentTime+delay,g=gain(bus,0),b=filter(kind,f,q,g),n=ac.createBufferSource();
    n.buffer=noise;n.connect(b);b.frequency.setValueAtTime(f,t);
    b.frequency.exponentialRampToValueAtTime(Math.max(20,to),t+d);
    envelope(g,t,d,v,.003);
    n.onended=()=>{n.disconnect();b.disconnect();g.disconnect();};
    n.start(t,Math.random()*.9);n.stop(t+d+.018);
  }
  function fx(k,strength=.75){
    if(!ac||muted)return;
    const t=ac.currentTime,v=clamp(strength>1?strength/6:strength,0,1);
    if((quietUntil[k]||0)>t)return;
    quietUntil[k]=t+({hit:.065,land:.055,trapoil:.09,trapmine:.08,mine:.045,oil:.04,pad:.06}[k]||.018);
    switch(k){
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
        note(225,74,.11,'triangle',.12+v*.19);break;
      case 'capture':case 'steal':
        note(524,658,.11,'sine',.22);note(710,950,.16,'sine',.19,.092);break;
      case 'drop':
        note(520,319,.14,'triangle',.18);note(322,233,.15,'sine',.14,.085);break;
      case 'pad':
        burst(380,2600,.19,.3,'bandpass',.67);
        note(266,765,.23,'triangle',.13);note(499,1170,.18,'sine',.087,.047);break;
      case 'mine': // little magnetic latch touching the floor
        burst(2100,840,.049,.21);note(538,346,.082,'triangle',.133,.018);break;
      case 'oil': // two soft liquid gulps from a squeeze bottle
        note(386,146,.115,'sine',.22);note(300,128,.095,'sine',.16,.055);
        burst(940,420,.15,.13);break;
      case 'trapmine': // a toy spring unwinds; no explosive report
        note(105,480,.15,'triangle',.23);note(608,215,.27,'sine',.15,.048);
        burst(2070,560,.12,.19,'bandpass',1.25);break;
      case 'trapoil':
        burst(2200,620,.40,.48,'bandpass',.98);
        note(545,190,.25,'sine',.11,.03);break;
      case 'win':
        [524,660,784,1048].forEach((n,i)=>note(n,n*1.02,.22,'triangle',.21,i*.105));break;
    }
  }
  function runVoice(v,speed,power,load,air,boost,dt,volume){
    const s=clamp(speed/21,0,1);
    const requested=clamp(.035+.79*s+.18*power+(air?.12*power:0)+(boost?.09:0),0,1.2);
    // Flywheel slows more gently during lift-off and overspeeds with the wheels unloaded.
    const rise=requested>v.rpm;v.rpm+=(requested-v.rpm)*(1-Math.exp(-dt/(rise?.13:.31)));
    const rpm=v.rpm;
    set(v.core.frequency,58+265*rpm+.9*Math.sin(ac.currentTime*18)*rpm,.04);
    set(v.harmonic.frequency,186+925*rpm+load*34,.05);
    set(v.upper.gain,.08+.14*power+.09*rpm,.07);
    if(v.mesh){
      set(v.mesh.frequency,156+535*rpm,.046);set(v.meshBand.frequency,326+815*rpm+load*180,.063);
      set(v.meshGain.gain,.105+.16*load+.06*s,.07);
    }
    set(v.group.gain,volume*(.005+.10*rpm+.074*power+.035*load),.065);
  }
  function frame(c,gas=0,all){
    if(!ac||!c||!active||muted)return;
    const t=ac.currentTime,dt=clamp(lastTime<0?.016:t-lastTime,.001,.1);
    lastTime=t;
    const fwd=Number(c.speed)||0,speed=abs(fwd),s=clamp(speed/20,0,1),pwr=clamp(abs(Number(gas)||0),0,1);
    const accel=clamp(abs(fwd-lastFwd)/Math.max(.009,dt)/20,0,1);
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
  function enabled(v){active=!!v;if(!active)silence();}
  function mute(v){muted=!!v;if(mix)set(mix.gain,v?0:.58,.023);if(muted)silence();}
  window.GarageAudio={init,frame,fx,enabled,mute};
})();
