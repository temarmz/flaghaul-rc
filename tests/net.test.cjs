'use strict';
const appDir=require('node:fs').existsSync(require('node:path').join(__dirname,'../dist/index.html'))?'../dist/':'../docs/';
// Deterministic signaling fixture: it only carries bytes. Room and authority assertions exercise net.js itself.
const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const registry=new Map(),wired=[],tick=()=>new Promise(r=>setImmediate(r));
class Wire extends EventEmitter{
  constructor(opts){super();Object.assign(this,opts);this.open=false;this.dataChannel={bufferedAmount:0};}
  send(raw){if(!this.open)throw Error('closed');queueMicrotask(()=>{if(this.to.open)this.to.emit('data',raw);});}
  close(){for(const w of [this,this.to])if(w&&w.open){w.open=false;queueMicrotask(()=>w.emit('close'));}}
}
class Peer extends EventEmitter{
  constructor(id){super();this.id=id;this.conns=[];registry.set(id,this);queueMicrotask(()=>this.emit('open',id));}
  connect(id,opts){const remote=registry.get(id),a=new Wire(opts),b=new Wire(opts);a.to=b;b.to=a;
    if(!remote){queueMicrotask(()=>this.emit('error',{type:'peer-unavailable'}));return a;}
    this.conns.push(a);remote.conns.push(b);wired.push([a,b]);
    queueMicrotask(()=>{remote.emit('connection',b);a.open=b.open=true;b.emit('open');a.emit('open');});return a;}
  destroy(){registry.delete(this.id);this.destroyed=true;this.conns.forEach(c=>c.close());}
}
global.Peer=Peer;
require(appDir+'net.js');
test('private room, four fixed slots, snapshots, validated controller input, short taps, leave and rejoin',async t=>{
  const events=[],h=GarageNet.create({onState:s=>events.push(s)}),gs=[],seen=[];
  t.after(()=>{gs.forEach(g=>g.close());h.close();});
  const ready=await h.host();assert.equal(ready.role,'host');assert.equal(ready.room.length,8);
  for(let i=1;i<=3;i++){const g=GarageNet.create({onSnapshot:s=>seen.push(s)});gs.push(g);const info=await g.join('https://example.test/garage/#room='+h.room.toLowerCase());assert.equal(info.slot,i);}
  await tick();assert.deepEqual(h.slots,[0,1,2,3]);assert.equal(gs[0].count,4);
  const surplus=GarageNet.create();gs.push(surplus);await assert.rejects(surplus.join(h.room),/заполнена/);
  assert.deepEqual(Object.keys(h.inputs()),['1','2','3']);
  gs[0].sendInput({throttle:10,steer:-5,brake:'yes',mine:true,jump:true,boostUse:true,fire:true});gs[0].sendInput({throttle:1,steer:-1,mine:false,jump:false});await tick();
  const c=h.inputs()[1];assert.equal(c.throttle,1);assert.equal(c.steer,-1);assert.equal(c.brake,false);assert.equal(c.mine,true);assert.equal(c.jump,false);assert.equal(c.jumpPress,true);assert.equal(c.boostUse,true);assert.equal(c.fire,true);
  const released=h.inputs()[1];for(const k of ['jumpPress','boostUse','fire','mine'])assert.equal(released[k],false);
  gs[0].sendInput({jump:true,fire:true});await tick();const held=h.inputs()[1];assert.equal(held.jump,true);assert.equal(held.fire,true);
  const next=h.inputs()[1];assert.equal(next.jump,true);assert.equal(next.jumpPress,false);assert.equal(next.fire,false);
  gs[1].sendInput({oil:true});await tick();assert.equal(h.inputs()[2].oil,true);
  const s={cars:[{x:13,z:-4}],race:'arena'};assert.equal(h.broadcast(s),true);await tick();assert.equal(seen.length,3);assert.deepEqual(seen[0],s);
  wired[0][0].send(JSON.stringify({k:'snap',n:99999,d:{winner:1}}));await tick();assert.equal(seen.length,3);assert.equal(h.slot,0);
  assert.equal(gs[0].broadcast({fake:true}),false);
  gs[0].close();await tick();assert.deepEqual(Object.keys(h.inputs()),['2','3']);
  const replacement=GarageNet.create();gs.push(replacement);assert.equal((await replacement.join(h.room)).slot,1);
  assert.ok(events.some(e=>e.count===4));
  h.close();await tick();assert.equal(gs[1].role,'none');
});
test('rejects invalid codes and incomplete pasted invitations without starting a room',async()=>{
  const n=GarageNet.create();await assert.rejects(n.join('DROP'),/8/);await assert.rejects(n.answerOffer('GL4.helloworld'),/полный текст/);assert.equal(n.role,'none');
});
test('pool room carries an authoritative moving ball alongside the four trucks',async t=>{
  require(appDir+'pool.js');require(appDir+'sim.js');
  const sim=GarageSim.create(GaragePool);
  const host=GarageNet.create(),frames=[],guest=GarageNet.create({onSnapshot:s=>frames.push(s)});
  t.after(()=>{guest.close();host.close();});
  await host.host();await guest.join(host.room);await tick();
  Object.assign(sim.cars[1],{x:-56,z:0,y:4,vx:-20,yaw:-Math.PI/2});
  guest.sendInput({throttle:1});await tick();
  sim.step(.16,{},host.inputs());
  assert.ok(sim.ball.vx<0);
  assert.ok(host.broadcast({kind:'race6',level:'pool',cars:sim.cars,ball:sim.ball,t:sim.time}));
  await tick();
  assert.equal(frames[0].level,'pool');
  assert.equal(frames[0].cars.length,4);
  assert.deepEqual(frames[0].ball,sim.ball);
});
