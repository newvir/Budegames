/* PeerJS falso: as abas do mesmo navegador se conectam por BroadcastChannel.
   Mesma API usada pelo jogo: new Peer(id), on('open'|'connection'|'error'|'disconnected'),
   connect(id) -> conexão com send/close/on('open'|'data'|'close'|'error'), destroy(), reconnect(). */
(function () {
  const bc = new BroadcastChannel('fakepeer');
  const peers = {}; // peers desta aba
  const rid = () => Math.random().toString(36).slice(2, 10);
  class Em { constructor() { this._h = {}; } on(e, f) { (this._h[e] = this._h[e] || []).push(f); return this; } emit(e, ...a) { (this._h[e] || []).slice().forEach(f => { try { f(...a); } catch (x) { console.error(x); } }); } }
  class Conn extends Em {
    constructor(peer, remote, cid) { super(); this.peer = remote; this._p = peer; this.connectionId = cid; this.open = false; }
    send(d) { if (!this.open) return; bc.postMessage({ k: 'data', to: this.peer, from: this._p.id, cid: this.connectionId, d: JSON.parse(JSON.stringify(d)) }); }
    close() { if (!this.open && this._closed) return; this._closed = true; const was = this.open; this.open = false; delete this._p._conns[this.connectionId]; if (was) bc.postMessage({ k: 'close', to: this.peer, cid: this.connectionId }); this.emit('close'); }
  }
  class Peer extends Em {
    constructor(id) {
      super(); this.id = id || 'anon-' + rid(); this.destroyed = false; this._conns = {}; peers[this.id] = this;
      bc.postMessage({ k: 'claim', id: this.id, from: this.id, nonce: this._n = rid() });
      setTimeout(() => { if (!this.destroyed) this.emit('open', this.id); }, 30);
    }
    connect(id) {
      const c = new Conn(this, id, 'c' + rid()); this._conns[c.connectionId] = c;
      bc.postMessage({ k: 'conn', to: id, from: this.id, cid: c.connectionId });
      c._to = setTimeout(() => { if (!c.open) this.emit('error', { type: 'peer-unavailable' }); }, 2500);
      return c;
    }
    reconnect() { }
    destroy() { if (this.destroyed) return; this.destroyed = true; Object.values(this._conns).forEach(c => c.close()); delete peers[this.id]; }
  }
  bc.onmessage = ({ data: m }) => {
    if (m.k === 'claim') { if (peers[m.id] && peers[m.id]._n !== m.nonce) bc.postMessage({ k: 'taken', to: m.id, nonce: m.nonce }); return; }
    if (m.k === 'taken') { const p = peers[m.to]; if (p && p._n === m.nonce) { p.emit('error', { type: 'unavailable-id' }); } return; }
    const p = peers[m.to]; if (!p || p.destroyed) return;
    if (m.k === 'conn') {
      const c = new Conn(p, m.from, m.cid); p._conns[m.cid] = c; c.open = true;
      p.emit('connection', c);
      bc.postMessage({ k: 'ack', to: m.from, cid: m.cid });
      setTimeout(() => c.emit('open'), 0);
    } else if (m.k === 'ack') { const c = p._conns[m.cid]; if (c) { clearTimeout(c._to); c.open = true; c.emit('open'); } }
    else if (m.k === 'data') { const c = p._conns[m.cid]; if (c && c.open) c.emit('data', m.d); }
    else if (m.k === 'close') { const c = p._conns[m.cid]; if (c) { c.open = false; delete p._conns[m.cid]; c.emit('close'); } }
  };
  addEventListener('pagehide', () => Object.values(peers).forEach(p => p.destroy()));
  window.Peer = Peer;
})();
