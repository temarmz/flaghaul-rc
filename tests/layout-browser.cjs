// Run with node tests/layout-browser.cjs. Use the same isolated game server as the WebGL suite.
'use strict';
const assert=require('node:assert/strict');
const {Tab,chooseChrome,serve}=require('./room-browser.cjs');
const screens=[[320,568],[375,667],[390,844],[412,915],[568,320],[667,375],[844,390],
  [768,1024],[768,540],[800,600],[900,651],[1024,680],[1280,720],[1440,900],[1920,1080]];

function layoutProblems(selectors){
  const issues=[],boxes=[];
  for(const s of selectors){
    const node=document.querySelector(s),r=node?.getBoundingClientRect();
    if(!r?.width||!r.height){issues.push(s+' hidden');continue;}
    if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)
      issues.push(s+' outside screen');
    for(const [prev,b] of boxes){
      if(Math.min(r.right,b.right)-Math.max(r.left,b.left)>.5&&
         Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)>.5)issues.push(prev+' overlaps '+s);
    }
    boxes.push([s,r]);
  }
  return issues;
}

async function run(){
  const {server,url}=await serve(),tab=new Tab('layout',chooseChrome()),issues=[];
  try{
    await tab.prepare();
    await tab.send('Page.navigate',{url});
    await tab.wait("document.readyState==='complete' && document.querySelectorAll('.swatch').length===4",'menu');
    await tab.eval('document.fonts.ready.then(()=>true)');
    const click=selector=>tab.eval('document.querySelector('+JSON.stringify(selector)+').click();true');
    const check=async (name,selectors,sizes=screens)=>{
      for(const [width,height] of sizes){
        await tab.send('Emulation.setDeviceMetricsOverride',{width,height,mobile:width<900,deviceScaleFactor:1});
        await tab.wait('innerWidth==='+width+' && innerHeight==='+height,'viewport');
        const errors=await tab.eval('('+layoutProblems.toString()+')('+JSON.stringify(selectors)+')');
        for(const issue of errors)issues.push(name+' '+width+'×'+height+' '+issue);
      }
    };
    const dialog=['#dialog-title','#dialog-body','#dialog-actions'];
    for(const course of ['flag','pool','attic','circuit']){
      await click('[data-level='+course+']');
      await check(course,['.topbar','h1','.level-picker','#next-step']);
      assert(await tab.eval("document.title==='Flaghaul RC' && !document.querySelector('#help,#instructions,kbd') && getComputedStyle(document.querySelector('h1')).backgroundImage.includes('flaghaul.svg')"));
    }
    await click('#next-step');
    for(let i=1;i<=4;i++){
      await click('.swatch:nth-child('+i+')');
      await check('model '+i,['.topbar','#back-step','#truck-name','.specs','#colors','.selection .actions','.spin-control']);
    }
    await click('#online');
    await check('room',dialog);
    await click('#dialog-actions .minor');
    await tab.send('Emulation.setDeviceMetricsOverride',{width:844,height:390,mobile:true,deviceScaleFactor:1});
    await click('#start');
    for(let i=1;i<=3;i++){
      await tab.wait("!document.querySelector('#flyover').hidden && document.querySelector('#flyover').dataset.shot==='"+i+"'","camera "+i);
      assert(await tab.eval("roomQA.sim.time===0 && document.querySelector('#countdown').hidden"));
      assert.deepEqual(await tab.eval('('+layoutProblems.toString()+')(["#flyover .wordmark",".header-end",".scene-caption","#skip-intro"])'),[]);
    }
    await tab.wait("!document.querySelector('#countdown').hidden && document.querySelector('#flyover').hidden",'lights after the third shot');
    assert.equal(await tab.eval("roomQA.sim.time"),0);
    await tab.wait("document.body.dataset.mode==='play'",'race',45000);
    assert(await tab.eval("document.querySelectorAll('#positions .local em').length===1"));
    await tab.send('Emulation.setTouchEmulationEnabled',{enabled:true});
    await check('HUD',['#positions','.header-end','.radar','.power-rack','.touch-left','.touch-right','#touch-recover'],screens.slice(0,8));
    await click('#pause');
    await check('pause',dialog);
    await click('#dialog-actions .primary');
    await tab.eval("roomQA.sim.scores[0]=3;roomQA.sim.winner=0;true");
    await tab.wait("document.body.dataset.mode==='done'",'finish');
    assert(await tab.eval("document.querySelector('#dialog-label').textContent==='Портовое кольцо' && document.querySelector('.result-list .local b').textContent==='1 место'"));
    await check('result',dialog);
    assert.deepEqual(tab.errors,[]);
    assert.deepEqual(issues,[]);
    console.log('PASS level picker, three camera shots, four models, room, race, pause and results across '+screens.length+' sizes');
  }finally{await tab.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
