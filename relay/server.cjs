'use strict';
const http=require('node:http'), fs=require('node:fs'),path=require('node:path');
const {WebSocketServer,WebSocket}=require('ws');
const base=['docs','dist'].map(x=>path.resolve(__dirname,'..',x)).find(x=>fs.existsSync(path.join(x,'index.html')));
const server=http.createServer((req,res)=>{
 let u;try{u=decodeURIComponent(new URL(req.url,'http://local').pathname)}catch{return res.writeHead(400).end()}
 if(u==='/health')return res.end('ok');
 if(u==='/relay-config.js'){res.setHeader('content-type','text/javascript');return res.end("window.FLAGHAUL_RELAY=(location.protocol==='https:'?'wss://':'ws://')+location.host+'/rooms';")}
 const f=path.resolve(base,'.'+(u==='/'?'/index.html':u));if(!f.startsWith(base+path.sep))return res.writeHead(404).end();
 const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2'};
 if(!mime[path.extname(f)])return res.writeHead(404).end();
 res.setHeader('content-type',mime[path.extname(f)]);fs.createReadStream(f).on('error',()=>res.writeHead(404).end()).pipe(res);
});
const wss=new WebSocketServer({noServer:true,maxPayload:48000,perMessageDeflate:{threshold:300,concurrencyLimit:8}}), rooms=new Map();
server.on('upgrade',(req,socket,head)=>{
 let origin;try{origin=new URL(req.headers.origin)}catch{return socket.destroy()}
 if(req.url!=='/rooms'||wss.clients.size>=400||!(origin.host===req.headers.host||origin.origin==='https://temarmz.github.io'))return socket.destroy();
 wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));
});
function tell(ws,msg){if(ws.readyState===WebSocket.OPEN){if(ws.bufferedAmount>512000)return ws.terminate();ws.send(JSON.stringify(msg))}}
const errors={missing:'Комната не найдена. Проверь код и уточни, открыта ли игра у ведущего.',full:'Все четыре места заняты.',busy:'Сервер занят. Попробуй ещё раз.'};
wss.on('connection',ws=>{
 let room,id=0,n=0,stamp=Date.now();ws.alive=true;ws.on('pong',()=>ws.alive=true);ws.on('error',()=>ws.terminate());
 const deadline=setTimeout(()=>{if(!room)ws.close()},10000);
 ws.on('message',(buf,binary)=>{
  if(Date.now()-stamp>1000){stamp=Date.now();n=0}if(binary||++n>350)return ws.close(1008);
  let m;try{m=JSON.parse(buf)}catch{return ws.close(1008)}if(!m||typeof m!=='object')return ws.close(1008);
  if(!room){
   if(!/^[A-HJ-NP-Z2-9]{8}$/.test(m.code)||!['host','guest'].includes(m.k))return ws.close(1008);
   const existing=rooms.get(m.code);const err=m.k==='host'?(existing||rooms.size>=100?'busy':''):!existing?'missing':existing.guests.size>=3?'full':'';
   if(err){tell(ws,{k:'error',m:errors[err]});return ws.close()}
   clearTimeout(deadline);
   if(m.k==='host'){room={code:m.code,host:ws,guests:new Map(),seq:0};rooms.set(m.code,room);tell(ws,{k:'online'});}
   else{room=existing;id=++room.seq;room.guests.set(id,ws);tell(room.host,{k:'peer',id});tell(ws,{k:'peer',id:0})}return;
  }
  if(m.k==='kick'&&!id){room.guests.get(m.id)?.close();return}
  if(m.k!=='data'||typeof m.d!=='string'||m.d.length>(id?1024:32768))return ws.close(1008);
  const target=id?room.host:room.guests.get(m.id);if(target)tell(target,{k:'data',id:id||0,d:m.d});
 });
 ws.on('close',()=>{clearTimeout(deadline);if(!room)return;if(id){room.guests.delete(id);tell(room.host,{k:'left',id})}else{rooms.delete(room.code);for(const g of room.guests.values())g.close(1001,'host left')}});
});
setInterval(()=>{for(const ws of wss.clients){if(!ws.alive)ws.terminate();else{ws.alive=false;ws.ping()}}},30000).unref();
server.listen(Number(process.env.PORT??8787),process.env.HOST||'0.0.0.0',()=>{if(process.env.FLAGHAUL_PORT_FILE)fs.writeFileSync(process.env.FLAGHAUL_PORT_FILE,String(server.address().port),{mode:0o600});});
