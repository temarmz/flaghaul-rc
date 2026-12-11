/* VDO.Ninja SDK 1.6.2, MPL-2.0. Unmodified SDK source:
 * https://unpkg.com/@vdoninja/sdk@1.6.2/vdoninja-sdk.js
 * A room has one data-only publisher (the race host) and at most three viewers.
 * Only the official SDK handles signaling and TURN. All game packets use RTC.
 */
(() => {
  'use strict';
  class GarageCloudRoom {
    constructor({forceTURN = false} = {}) {
      this.forceTURN = forceTURN;
      this.readyState = 0;
      this.peers = new Map();       // local link ID -> SDK UUID
      this.ids = new Map();         // authenticated data-channel UUID -> link ID
      this.nextId = 1;
      queueMicrotask(() => {
        if (this.readyState !== 0) return;
        this.readyState = 1;
        this.onopen?.();
      });
    }

    get bufferedAmount() {
      let largest = 0;
      for (const uuid of this.peers.values()) {
        const pair = this.sdk?.connections.get(uuid);
        const channel = pair?.[this.host ? 'publisher' : 'viewer']?.dataChannel;
        largest = Math.max(largest, channel?.bufferedAmount || 0);
      }
      return largest;
    }

    notify(frame) {
      if (this.readyState === 1) this.onmessage?.({data: JSON.stringify(frame)});
    }

    async register(role, code) {
      this.host = role === 'host';
      try {
        const sdk = this.sdk = new VDONinjaSDK({
          password: code,
          salt: 'flaghaul-rc-v1',
          forceTURN: this.forceTURN
        });
        sdk.addEventListener('dataChannelOpen', ({detail}) => this.openPeer(detail.uuid));
        sdk.addEventListener('dataChannelClose', ({detail}) => this.removePeer(detail.uuid));
        sdk.addEventListener('dataReceived', ({detail}) => this.receive(detail.uuid, detail.data));
        sdk.addEventListener('alert', ({detail}) => {
          if (this.host && detail.message?.includes('Stream ID is already in use'))
            this.notify({k: 'error', m: 'Этот код уже занят. Создай комнату ещё раз.'});
        });
        const options = {streamID: 'flaghaul' + code, dataOnly: true};
        if (this.host) {
          // A stream with zero tracks never requests access to camera or microphone.
          await sdk.quickPublish({...options, stream: new MediaStream()});
          this.notify({k: 'online'});
        } else {
          const connection = await sdk.quickView(options);
          if (!connection && !this.peers.size)
            this.notify({k: 'error', m: 'Ведущий не ответил. Проверь ссылку и убедись, что комната открыта.'});
        }
      } catch {
        if (this.readyState === 1) this.notify({k: 'error', m: 'Не удалось подключиться к сервису комнат. Попробуй ещё раз.'});
      }
    }

    openPeer(uuid) {
      if (this.readyState !== 1 || this.ids.has(uuid)) return;
      if (this.peers.size >= (this.host ? 3 : 1)) {
        if (this.host) this.sdk.sendData({fhClose: 'Все четыре места в комнате заняты.'}, uuid);
        return;
      }
      const id = this.host ? this.nextId++ : 0;
      this.peers.set(id, uuid);
      this.ids.set(uuid, id);
      this.notify({k: 'peer', id});
    }

    removePeer(uuid) {
      if (!this.ids.has(uuid)) return;
      const id = this.ids.get(uuid);
      this.ids.delete(uuid);
      this.peers.delete(id);
      if (this.host) this.notify({k: 'left', id});
      else this.close();
    }

    receive(uuid, packet) {
      if (!this.ids.has(uuid) || !packet) return;
      if (!this.host && typeof packet.fhClose === 'string') {
        this.notify({k: 'error', m: packet.fhClose.slice(0, 120)});
        return;
      }
      const limit = this.host ? 1024 : 32768;
      if (typeof packet.fh === 'string' && packet.fh.length <= limit)
        this.notify({k: 'data', id: this.ids.get(uuid), d: packet.fh});
    }

    send(raw) {
      const msg = JSON.parse(raw);
      if (!this.sdk && (msg.k === 'host' || msg.k === 'guest')) {
        this.register(msg.k, msg.code);
        return;
      }
      const uuid = this.peers.get(msg.id);
      if (!uuid || this.readyState !== 1) return;
      if (msg.k === 'data') {
        if (!this.sdk.sendData({fh: msg.d}, uuid)) this.removePeer(uuid);
      } else if (msg.k === 'kick' && this.host) {
        this.sdk.sendData({fhClose: 'Ведущий закрыл подключение.'}, uuid);
        this.removePeer(uuid);
      }
    }

    close() {
      if (this.readyState === 3) return;
      this.readyState = 3;
      this.peers.clear();
      this.ids.clear();
      if (this.sdk) this.sdk.disconnect().catch(() => {});
      this.onclose?.();
    }
  }
  window.GarageCloudRoom = GarageCloudRoom;
})();
