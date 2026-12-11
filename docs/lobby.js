/* The room code is a rendezvous address; only the host advances the race. */
(()=>{'use strict';
const q=s=>document.querySelector(s),button=(id,t)=>'<button type="button" class="minor" id="'+id+'">'+t+'</button>';
function create(ui){let net=null,info={},channel='code',opened=false;
function close(){opened=false;const old=net;net=null;info={};if(old)old.close()}
function entry(){if(net)return net;let conn=GarageNet.create({onState(s){if(conn!==net)return;info=s;paint();ui.change?.(s)},onSnapshot(pkt){if(conn===net)ui.snapshot(pkt)},onClose(msg){if(conn!==net)return;if(ui.isRace())ui.lost(msg);else status(msg)}});net=conn;return conn}
function status(s){if(opened&&q('#network-status'))q('#network-status').textContent=s||''}
function paint(){if(!opened||!q('#network-host-start')||!net)return;const host=net.role==='host',guest=net.role==='guest',ready=host&&net.status!=='connecting';q('#network-host-start').hidden=!ready;
 q('#net-room-output').textContent=(host||guest)&&net.room?net.room:'';q('#net-count').textContent=net.count?'Пилоты: '+net.count+' / 4':'';
 q('#net-share').hidden=!(ready&&channel==='code');q('#net-init').hidden=ready||(guest&&net.slot>0);
 const m=info.message||(guest&&net.slot>0?'Подключено. Ведущий запускает заезд.':ready?'Свободные места займут компьютерные соперники.':net.status==='connecting'?'Устанавливаем соединение…':'');status(m)}
async function action(which,fn){const b=q(which);if(!b)return;b.disabled=true;const c=entry();try{await fn(c);if(net===c)paint()}catch(e){if(net===c)status(e.message||'Не удалось подключиться.')}finally{b.disabled=false}}
async function copy(txt,field){try{await navigator.clipboard.writeText(txt);status('Скопировано.')}catch{field.value=txt;field.hidden=false;field.focus();field.select();status('Текст выделен. Скопируй его и отправь другу.')}}
function open(invite=''){if(!window.GarageNet){ui.unavailable();return}opened=true;entry();
const html='<p class="net-small">До четырёх пилотов. Ведущий оставляет игру открытой; за свободные пикапы играют боты.</p><div id="net-init"><label class="net-field" for="net-room">Код или ссылка друга</label><input id="net-room" class="net-input" autocomplete="off" placeholder="Код из 8 символов"><div class="net-options">'+button('net-host','Создать комнату')+button('net-join','Войти')+'</div></div><div class="net-code" id="net-room-output"></div><div class="net-room-count" id="net-count"></div><div class="net-options">'+button('net-share','Скопировать приглашение')+'</div><input id="net-copy" class="net-input" readonly hidden><p id="network-status" class="net-status" role="status"></p><details class="net-manual"><summary>Ручное подключение WebRTC</summary><p class="net-small">Если код не сработал: ведущий создаёт приглашение. Гость вставляет его и создаёт ответ. Ведущий вставляет ответ и принимает его.</p><label class="net-field" for="net-rtc">Приглашение или ответ</label><textarea class="net-area" id="net-rtc" spellcheck="false"></textarea><div class="net-options">'+button('net-offer','Создать приглашение')+button('net-answer','Создать ответ')+button('net-accept','Принять ответ')+button('net-copy-rtc','Скопировать текст')+'</div></details>';
ui.panel('network','FLAGHAUL RC · 2–4 ПИЛОТА','Сетевая мастерская',html,[['Начать заезд',()=>{opened=false;ui.start()},true],['В гараж',()=>{close();ui.dismiss()},false]]);
q('#dialog-actions button').id='network-host-start';q('#net-room').value=invite;paint();
q('#net-host').onclick=()=>action('#net-host',async c=>{channel='code';await c.host()});
q('#net-join').onclick=()=>action('#net-join',async c=>{channel='code';await c.join(q('#net-room').value)});
q('#net-room').onkeydown=e=>{if(e.key==='Enter')q('#net-join').click()};
q('#net-share').onclick=()=>{const addr=location.protocol==='file:'?net.room:location.href.split('#')[0]+'#room='+net.room;copy(addr,q('#net-copy'))};
q('#net-offer').onclick=()=>action('#net-offer',async c=>{if(c.role==='none')channel='manual';q('#net-rtc').value=await c.makeOffer();q('#net-rtc').select()});
q('#net-answer').onclick=()=>action('#net-answer',async c=>{channel='manual';q('#net-rtc').value=await c.answerOffer(q('#net-rtc').value);q('#net-rtc').select()});
q('#net-accept').onclick=()=>action('#net-accept',async c=>{await c.acceptAnswer(q('#net-rtc').value)});
q('#net-copy-rtc').onclick=()=>copy(q('#net-rtc').value,q('#net-rtc'));
if(invite)q('#net-join').focus();requestAnimationFrame(()=>setTimeout(()=>{if(opened&&net)ui.warm?.()},0))}
return {open,close,get net(){return net},get info(){return info},hide(){opened=false}};
}window.GarageLobby={create};
})();
