const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {WebSocket}=require('../relay/node_modules/ws');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('room lifecycle, capacity, missing codes and slot reuse',{timeout:15000},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flaghaul-test-')),portfile=path.join(dir,'port');
 const srv=spawn(process.execPath,[path.join(__dirname,'../relay/server.cjs')],{env:{...process.env,PORT:'0',HOST:'127.0.0.1',FLAGHAUL_PORT_FILE:portfile}});
 const clients=[];t.after(()=>{for(const ws of clients)ws.terminate();srv.kill();fs.rmSync(dir,{recursive:true,force:true})});
 for(let i=0;i<100&&!fs.existsSync(portfile);i++)await sleep(20);
 const base='127.0.0.1:'+fs.readFileSync(portfile,'utf8');
 async function connect(k,code='ABCDEFGH'){const ws=new WebSocket('ws://'+base+'/rooms',{origin:'http://'+base});clients.push(ws);
 const message=new Promise((resolve,reject)=>{ws.once('message',d=>resolve(JSON.parse(d)));ws.once('error',reject)});
 ws.once('open',()=>ws.send(JSON.stringify({k,code})));return [ws,await message]}
 assert.equal((await connect('guest'))[1].k,'error');const [h,registered]=await connect('host');assert.equal(registered.k,'online');
 const guests=[];for(let i=0;i<3;i++){const [g,m]=await connect('guest');assert.equal(m.k,'peer');guests.push(g)}
 assert.match((await connect('guest'))[1].m,/четыре/);const leave=new Promise(r=>h.once('message',d=>r(JSON.parse(d))));guests[0].close();assert.equal((await leave).k,'left');
 assert.equal((await connect('guest'))[1].k,'peer');
 const closed=new Promise(r=>guests[1].once('close',r));h.close();await closed;assert.match((await connect('guest'))[1].m,/не найдена/);
});
