/* The room code is a rendezvous address; only the host advances the race. */
(()=>{'use strict';
const q=s=>document.querySelector(s),button=(id,t)=>'<button type="button" class="minor" id="'+id+'">'+t+'</button>';
function create(ui){let net=null,info={},channel='code',opened=false;
function close(){opened=false;const old=net;net=null;info={};if(old)old.close()}
function entry(){if(net)return net;let conn=GarageNet.create({model:ui.model,onState(s){if(conn!==net)return;info=s;paint();ui.change?.(s)},onSnapshot(pkt){if(conn===net)ui.snapshot(pkt)},onClose(msg){if(conn!==net)return;if(ui.isRace())ui.lost(msg);else status(msg)}});net=conn;return conn}
function status(s,invalid=false){
 const notice=q('#network-status');
 if(!opened||!notice)return;
 notice.textContent=s||'';
 notice.classList.toggle('error',invalid);
}
function paint(){if(!opened||!q('#network-host-start')||!net)return;const host=net.role==='host',guest=net.role==='guest',ready=host&&net.status!=='connecting';q('#network-host-start').hidden=!ready;
 q('#net-room-output').textContent=(ready||guest&&net.slot>0)&&net.room?net.room:'';q('#net-count').textContent=net.count?'Пилоты: '+net.count+' / 4':'';
 q('#net-share').hidden=!(ready&&channel==='code');q('#net-intro').hidden=q('#net-init').hidden=ready||(guest&&net.slot>0);
 const m=info.message||(guest&&net.slot>0?'Подключено. Ведущий запускает заезд.':ready?'Свободные места займут компьютерные соперники.':net.status==='connecting'?(host?'Получаем код комнаты…':'Ищем ведущего и проверяем прямую связь…'):'');status(m)}
async function action(which,fn){const b=q(which);if(!b)return;b.disabled=true;const c=entry();try{await fn(c);if(net===c)paint()}catch(e){if(net===c)status(e.message||'Не удалось подключиться.',true)}finally{b.disabled=false}}
async function copy(txt,field){try{await navigator.clipboard.writeText(txt);status('Скопировано.')}catch{field.value=txt;field.hidden=false;field.focus();field.select();status('Текст выделен. Скопируй его и отправь другу.')}}
function open(invite=''){if(!window.GarageNet){ui.unavailable();return}opened=true;entry();
const html='<p class="net-small" id="net-intro">Создай комнату для друзей или введи код приглашения.</p><div id="net-init"><label class="net-field" for="net-room">Код или ссылка друга</label><input id="net-room" class="net-input" autocomplete="off" placeholder="Код из 8 символов"><div class="net-options">'+button('net-host','Создать комнату')+button('net-join','Войти')+'</div></div><div class="net-code" id="net-room-output"></div><div class="net-room-count" id="net-count"></div><div class="net-options">'+button('net-share','Скопировать приглашение')+'</div><input id="net-copy" class="net-input" readonly hidden><p id="network-status" class="net-status" role="status"></p><p class="net-small" id="net-route"></p><details class="net-manual"><summary>Прямое соединение вручную</summary><p class="net-small">Для сетей с доступным WebRTC. Выберите свою роль. Если сеть блокирует прямую связь, обмен текстами не поможет.</p><div class="net-options">'+button('net-as-host','Я ведущий')+button('net-as-guest','Я гость')+'</div><section id="net-host-guide" hidden><p>1. Создай приглашение и отправь его одному гостю.</p>'+button('net-offer','Создать приглашение')+'<textarea id="net-offer-out" class="net-area" readonly aria-label="Приглашение для гостя"></textarea>'+button('net-copy-offer','Скопировать приглашение')+'<label class="net-field" for="net-answer-in">2. Вставь сюда ответ, полученный от гостя</label><textarea id="net-answer-in" class="net-area" spellcheck="false"></textarea>'+button('net-accept','Подключить гостя')+'</section><section id="net-guest-guide" hidden><label class="net-field" for="net-offer-in">1. Вставь приглашение от ведущего</label><textarea id="net-offer-in" class="net-area" spellcheck="false"></textarea>'+button('net-answer','Подготовить мой ответ')+'<label class="net-field" for="net-answer-out">2. Отправь этот ответ ведущему и оставь игру открытой</label><textarea id="net-answer-out" class="net-area" readonly></textarea>'+button('net-copy-answer','Скопировать ответ')+'</section></details>';
ui.panel('network','ГАРАЖНАЯ ЛИГА · 2–4 ПИЛОТА','Игра по сети',html,[['Начать заезд',()=>{opened=false;ui.start()},true],['В гараж',()=>{close();ui.dismiss()},false]]);
q('#dialog-actions button').id='network-host-start';q('#net-room').value=invite;q('#net-route').textContent='Ведущий запускает заезд и остаётся в игре до финиша.';paint();
q('#net-host').onclick=()=>action('#net-host',async c=>{channel='code';await c.host()});
q('#net-join').onclick=()=>action('#net-join',async c=>{channel='code';await c.join(q('#net-room').value)});
q('#net-room').oninput=()=>{if(q('#network-status').classList.contains('error'))status('')};
q('#net-room').onkeydown=e=>{if(e.key==='Enter')q('#net-join').click()};
q('#net-share').onclick=()=>{let base=location.href.split('#')[0];const publicHost=new URLSearchParams(location.search).get('inviteServer')||'';if(location.hostname==='127.0.0.1'&&/^[a-z0-9-]+\.app\.lhr\.life$/.test(publicHost))base='https://'+publicHost+'/';const addr=location.protocol==='file:'?net.room:base+'#room='+net.room;copy(addr,q('#net-copy'))};
for(const role of ['host','guest'])q('#net-as-'+role).onclick=()=>{q('#net-host-guide').hidden=role!=='host';q('#net-guest-guide').hidden=role!=='guest'};
for(const kind of ['offer','answer']){const field=q('#net-'+kind+'-out'),btn=q('#net-copy-'+kind);btn.disabled=true;btn.onclick=()=>copy(field.value,field)}
q('#net-offer').onclick=()=>action('#net-offer',async c=>{if(c.role==='none')channel='manual';q('#net-offer-out').value=await c.makeOffer();q('#net-copy-offer').disabled=false;info.message='Отправь приглашение гостю. В течение двух минут вставь его ответ ниже.'});
q('#net-answer').onclick=()=>action('#net-answer',async c=>{channel='manual';q('#net-answer-out').value=await c.answerOffer(q('#net-offer-in').value);q('#net-copy-answer').disabled=false;info.message='Отправь ответ ведущему и дождись подключения.'});
q('#net-accept').onclick=()=>action('#net-accept',async c=>{await c.acceptAnswer(q('#net-answer-in').value);info.message='Ответ принят. Проверяем прямую связь с гостем…'});
if(invite)q('#net-join').focus();requestAnimationFrame(()=>setTimeout(()=>{if(opened&&net)ui.warm?.()},0))}
return {open,close,get net(){return net},get info(){return info},hide(){opened=false}};
}window.GarageLobby={create};
})();
