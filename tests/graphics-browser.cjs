// Run with Chrome or Chromium: node tests/graphics-browser.cjs
'use strict';
const assert=require('node:assert/strict');
const {Tab,chooseChrome,serve}=require('./room-browser.cjs');

async function viewport(tab,width,height,mobile=true){
  await tab.send('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
  await tab.wait('innerWidth==='+width+' && innerHeight==='+height,'viewport resize');
}
async function assertMusicQuiet(tab,reason){
  // Allow the last scheduled note to decay, then monitor a whole beat.
  const peak=await tab.eval(`(async()=>{
    await new Promise(resolve=>setTimeout(resolve,650));
    let peak=0;
    for(let i=0;i<8;i++){
      peak=Math.max(peak,roomQA.guitarPeak());
      await new Promise(resolve=>setTimeout(resolve,55));
    }
    return peak;
  })()`);
  assert.ok(peak<.0005,reason+' guitar peak '+peak);
}
async function tapPower(tab,input){
  const point=await tab.eval(`(()=>{
    const b=document.querySelector('[data-input=${input}]'),r=b.getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  })()`);
  await tab.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await tab.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}

// Return actual rendered rectangles so hidden elements cannot satisfy the check.
async function assertSeparate(tab,a,b){
  const boxes=await tab.eval('('+function(selectors){
    return selectors.map(s=>document.querySelector(s).getBoundingClientRect().toJSON());
  }.toString()+')('+JSON.stringify([a,b])+')');
  const [first,second]=boxes;
  assert.ok(boxes.every(box=>box.width>0&&box.height>0),a+' and '+b+' must be visible');
  assert.ok(first.right<=second.left||second.right<=first.left||
    first.bottom<=second.top||second.bottom<=first.top,
    a+' overlaps '+b+': '+JSON.stringify(boxes));
}

async function run(){
  const bin=chooseChrome(),{server,url}=await serve();
  let tab;
  try{
    tab=new Tab('graphics',bin);
    await tab.prepare();
    await tab.send('Emulation.setTouchEmulationEnabled',{enabled:true});
    await tab.send('Page.navigate',{url});
    await tab.wait("document.readyState==='complete' && document.querySelectorAll('.swatch').length===4",'garage menu');
    await tab.eval(`{
      const create=BaseAudioContext.prototype.createWaveShaper;
      BaseAudioContext.prototype.createWaveShaper=function(){
        const node=create.call(this),probe=this.createAnalyser();
        const samples=new Float32Array(probe.fftSize);node.connect(probe);
        roomQA.guitarPeak=()=>{
          probe.getFloatTimeDomainData(samples);
          return samples.reduce((max,v)=>Math.max(max,Math.abs(v)),0);
        };
        return node;
      };
      const submit=THREE.Sprite.prototype.onBeforeRender;
      THREE.Sprite.prototype.onBeforeRender=function(...args){
        if(this.name==='Прицел пушки')roomQA.sight=this;
        return submit.apply(this,args);
      };
    }`);
    await viewport(tab,844,390);
    assert(await tab.eval("document.querySelector('#car-step').hidden && !document.querySelector('#level-step').hidden"));
    await tab.eval("document.querySelector('#next-step').click()");
    assert(await tab.eval("!document.querySelector('#car-step').hidden && document.querySelector('#start').offsetWidth>0"));
    await tab.eval("document.querySelector('#start').click()");
    await tab.wait("!document.querySelector('#flyover').hidden",'workshop opening');
    await tab.eval("document.querySelector('#pause').click()");
    assert.equal(await tab.eval('document.body.dataset.mode'),'paused');
    await tab.eval("document.querySelector('#dialog-actions .primary').click()");
    await tab.wait("!document.querySelector('#flyover').hidden",'resumed opening');
    await tab.eval("document.querySelector('#skip-intro').click()");
    await tab.wait("document.querySelector('#flyover').hidden && !document.querySelector('#countdown').hidden",'skip retains start lights',3500);
    await tab.wait("document.body.dataset.mode==='play' && roomQA.sim?.cars.length===4",'solo race',45000);
    // Stable layout fixture: the holder is directly to the right of the chase camera.
    // Keep rendering and HUD updates live while the four truck positions stay fixed.
    await tab.eval(`{
      const sim=roomQA.sim,[player,rival]=sim.cars;
      roomQA.advance=sim.step;sim.step=()=>{};
      sim.owner=rival.id;
      sim.scores.splice(0,4,0,15,9,3);
      Object.assign(player,{boostCharges:2,cannonReady:true,aimTarget:1});
      rival.x=player.x-30*Math.cos(player.yaw);
      rival.z=player.z+30*Math.sin(player.yaw);
      rival.y=player.y;
    }`);
    await tab.wait(`!document.querySelector('#target').hidden && document.querySelector('#target use').getAttribute('href')==='#i-flag' &&
      document.querySelector('#target').getBoundingClientRect().left>innerWidth*.65`,'right-hand pursuit marker');
    await assertSeparate(tab,'#target','.radar');
    await assertSeparate(tab,'.radar','.touch-right');
    await viewport(tab,320,568);
    await assertSeparate(tab,'#positions','.header-end');
    await assertSeparate(tab,'.power-rack','.touch-left');
    await assertSeparate(tab,'.power-rack','.touch-right');
    await assertSeparate(tab,'.radar','.touch-right');
    assert.ok(await tab.eval("document.querySelector('.radar').offsetWidth>102"));
    await tab.wait(`document.querySelectorAll('#positions>div').length===4 &&
      document.querySelector('#positions .leading svg use')?.getAttribute('href')==='#i-flag' &&
      document.querySelectorAll('[data-input=boostUse] .filled').length===2 &&
      document.querySelectorAll('[data-input=fire] .filled').length===1`,'four scores, holder flag and inventory pips');
    assert.equal(await tab.eval("document.querySelectorAll('#flag-status,#telemetry,#protected,#drive-hint,#hud .dash-cap').length"),0);
    await tab.eval("roomQA.sim.events.push({type:'capture',car:0});true");
    await tab.wait("!roomQA.sim.events.length && !document.querySelector('#callout').classList.contains('show')",'quiet flag pickup');
    console.log('PASS four scores, holder icon, quiet flag pickups and usable mobile controls at 844×390 and 320×568');

    await tab.eval(`{
      roomQA.pickupPixels=()=>{
        const map=document.querySelector('#map'),pixels=map.getContext('2d').getImageData(0,0,map.width,map.height).data;
        const counts={boost:0,cannon:0};
        for(let i=0;i<pixels.length;i+=4){
          const [r,g,b]=pixels.subarray(i,i+3);
          if(g>190&&g>r+90&&b>r+90)counts.boost++;
          if(b>205&&b>r+35&&b>g+55)counts.cannon++;
        }
        return counts;
      };
      roomQA.sim.pickups.forEach(p=>p.cooldown=0);
    }`);
    await tab.wait("Object.values(roomQA.pickupPixels()).every(n=>n>20)",'both pickup symbols visible on the radar');
    const populated=await tab.eval('roomQA.pickupPixels()');
    await tab.eval("roomQA.sim.pickups.forEach(p=>p.cooldown=8)");
    await tab.wait(`roomQA.pickupPixels().boost<${populated.boost-15} && roomQA.pickupPixels().cannon<${populated.cannon-15}`,'spent pickups disappear from the radar');
    console.log('PASS both active pickup types appear on the radar and disappear during cooldown');

    await tab.wait('roomQA.guitarPeak?.()>.01','audible guitar signal');
    await tab.eval("document.querySelector('#sound').click()");
    await assertMusicQuiet(tab,'mute stops music');
    await tab.eval("document.querySelector('#sound').click()");
    await tab.wait('roomQA.guitarPeak()>.01','music after unmuting');
    await tab.eval("document.querySelector('#pause').click()");
    await assertMusicQuiet(tab,'pause stops music');
    await tab.eval("document.querySelector('#dialog-actions button').click()");
    await tab.wait('roomQA.guitarPeak()>.01','music after continuing');
    console.log('PASS Web Audio guitar signal, mute, pause and both resume paths');

    await tab.send('Emulation.setTouchEmulationEnabled',{enabled:false});
    await viewport(tab,1280,720,false);
    assert.equal(await tab.eval("document.querySelectorAll('.power-button kbd').length"),0);
    assert.ok(await tab.eval("[...document.querySelectorAll('.power-button svg')].every(k=>k.getBoundingClientRect().width>0)"));
    // Compare the same eight-metre pursuit with the truck airborne. First
    // expose the cloth beside the cab, then put it behind the painted shell.
    await tab.eval(`{
      const [player,rival]=roomQA.sim.cars;
      Object.assign(player,{x:-5.4,y:3,z:-1.95,yaw:.66,pitch:.10,speed:13,grounded:false});
      Object.assign(rival,{x:-2.85,y:0,z:5.1,yaw:1.75});
    }`);
    await tab.wait("document.querySelector('#target').hidden",'nearby flag in clear view');
    await tab.wait(`roomQA.sight?.visible && roomQA.sight.material.depthTest &&
      roomQA.sight.parent.position.distanceTo(new THREE.Vector3(-2.85,0,5.1))<.01`,'brackets follow the selected vehicle');
    await tab.eval("Object.assign(roomQA.sim.cars[1],{x:-.65,z:4.5});true");
    await tab.wait(`(()=>{
      const marker=document.querySelector('#target'),box=marker.getBoundingClientRect();
      return !marker.hidden&&box.bottom<innerHeight*.5&&
        box.left>innerWidth*.35&&box.right<innerWidth*.65;
    })()`,'occluded cloth indicated above the cab');
    await tab.eval("Object.assign(roomQA.sim.cars[1],{x:-2.85,z:5.1});true");
    await tab.wait("document.querySelector('#target').hidden",'indicator clears after the cloth reappears');
    await tab.eval("Object.assign(roomQA.sim.cars[0],{cannonReady:false,aimTarget:-1,boostCharges:0});true");
    await tab.wait(`document.querySelectorAll('.charges .filled').length===0 &&
      !roomQA.sight.visible`,'spent equipment clears all slots and target brackets');
    console.log('PASS desktop ability controls, target brackets and flag guidance at close range');

    await tab.send('Emulation.setTouchEmulationEnabled',{enabled:true});
    await viewport(tab,844,390);
    await tab.eval(`{
      const sim=roomQA.sim,player=sim.cars[0];
      Object.assign(player,{boostCharges:2,cannonReady:true,aimTarget:1});
      sim.step=roomQA.advance;
    }`);
    await tab.wait("document.querySelector('[data-input=boostUse]').dataset.charge==='2'",'charged touch controls');
    await tapPower(tab,'boostUse');
    await tab.wait("roomQA.sim.cars[0].boostCharges===1 && document.querySelectorAll('[data-input=boostUse] .filled').length===1",'one charge spent per tap');
    await tapPower(tab,'fire');
    await tab.wait("!roomQA.sim.cars[0].cannonReady && document.querySelector('[data-input=fire]').dataset.charge==='0'",'cannon spent on touch');
    console.log('PASS actual touch input spends one boost charge and the cannon round');

    const lost=await tab.eval(`(()=>{
      const canvas=document.querySelector('#stage canvas');
      const gl=canvas.getContext('webgl2')||canvas.getContext('webgl');
      const extension=gl.getExtension('WEBGL_lose_context');
      if(!extension)return false;
      extension.loseContext();return true;
    })()`);
    assert.equal(lost,true,'Chrome provides WEBGL_lose_context');
    const reloadVisible=`document.querySelector('#modal').open &&
      document.querySelector('#dialog-actions button')?.textContent==='Перезагрузить' &&
      document.querySelector('#dialog-actions button').getBoundingClientRect().width>0`;
    await tab.wait(reloadVisible,'graphics recovery dialog');
    await tab.eval(`document.querySelector('#modal').addEventListener('cancel',
      e=>{e.currentTarget.dataset.sawEscape='yes'},{once:true})`);
    for(const type of ['keyDown','keyUp']){
      await tab.send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27,nativeVirtualKeyCode:27});
    }
    await tab.wait("document.querySelector('#modal').dataset.sawEscape==='yes'",'native Escape cancellation');
    assert.equal(await tab.eval(reloadVisible),true,'Escape preserves the recovery action');
    await tab.eval("document.querySelector('#dialog-actions button').click()");
    await tab.wait(`document.readyState==='complete' && document.body?.dataset.mode==='menu' &&
      document.querySelectorAll('.swatch').length===4 && !document.querySelector('#modal').open`,'garage after reload');
    assert.deepEqual(tab.errors,[]);
    console.log('PASS real WebGL context loss, Escape and reload back to the garage');
  }finally{
    if(tab)await tab.close();
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
}
run().catch(err=>{console.error(err.message);process.exitCode=1;});
