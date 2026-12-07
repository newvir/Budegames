/* ===== MOTOR DO DUELO DE BLOCOS (sem DOM: usado pelos jogadores, pelos robôs no anfitrião e pelos testes) =====
   Tabuleiro 10 x 22 (2 linhas escondidas no topo). Rotação SRS com chutes de parede, saco de 7 peças com
   semente comum (todos recebem a mesma sequência), guardar peça, peça fantasma, atraso de travamento,
   ataques: 2 linhas = 1, 3 = 2, 4 = 4, T-spin simples/duplo/triplo = 2/4/6, sequência (B2B) +1, combo, mesa limpa +10. */
const BK = (() => {
  const W = 10, H = 22, HID = 2;
  const KINDS = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
  const BASE = {
    I: { n: 4, c: [[0, 1], [1, 1], [2, 1], [3, 1]] }, O: { n: 2, c: [[0, 0], [1, 0], [0, 1], [1, 1]] },
    T: { n: 3, c: [[1, 0], [0, 1], [1, 1], [2, 1]] }, S: { n: 3, c: [[1, 0], [2, 0], [0, 1], [1, 1]] },
    Z: { n: 3, c: [[0, 0], [1, 0], [1, 1], [2, 1]] }, J: { n: 3, c: [[0, 0], [0, 1], [1, 1], [2, 1]] },
    L: { n: 3, c: [[2, 0], [0, 1], [1, 1], [2, 1]] }
  };
  const SHAPES = {};
  for (const k of KINDS) {
    const { n, c } = BASE[k], st = [c];
    for (let r = 1; r < 4; r++) st.push(st[r - 1].map(([x, y]) => [n - 1 - y, x]));
    SHAPES[k] = k === 'O' ? [c, c, c, c] : st;
  }
  // chutes SRS (y para cima na tabela oficial; aqui y cresce para baixo, por isso o sinal é invertido no uso)
  const KJ = { '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]] };
  const KI = { '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]], '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]], '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]] };
  const COLOR = { I: 1, O: 2, T: 3, S: 4, Z: 5, J: 6, L: 7 }; // 8 = lixo
  const COMBO = [0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4, 4, 5];
  const SPEEDS = [1, 1.4, 1.9, 2.6, 3.5, 4.8, 6.5, 9, 13, 20]; // linhas por segundo, sobe a cada 30 s

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const cells = (k, r, x, y) => SHAPES[k][r].map(([cx, cy]) => [x + cx, y + cy]);

  class Game {
    constructor(seed, opt = {}) {
      this.board = Array.from({ length: H }, () => new Array(W).fill(0));
      this.rand = rng(seed); this.grand = rng(seed ^ 0x9e3779b9); this.bag = []; this.queue = [];
      this.hold = null; this.canHold = true; this.combo = -1; this.b2b = false; this.pending = [];
      this.lines = 0; this.sent = 0; this.recv = 0; this.pieces = 0; this.alive = true; this.time = 0;
      this.speed0 = opt.speed0 || 0; this.fall = 0; this.lockT = 0; this.resets = 0; this.lastRot = false; this.lastKick = 0;
      this.events = []; this.pressN = 0;
      this.fill(); this.spawn();
    }
    fill() { while (this.queue.length < 6) { if (!this.bag.length) { this.bag = KINDS.slice(); for (let i = 6; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } } this.queue.push(this.bag.shift()); } }
    fits(k, r, x, y) { for (const [cx, cy] of cells(k, r, x, y)) { if (cx < 0 || cx >= W || cy >= H) return false; if (cy >= 0 && this.board[cy][cx]) return false; } return true; }
    spawn(k) {
      if (!k) { k = this.queue.shift(); this.fill(); }
      const x = k === 'O' ? 4 : 3;
      this.cur = { k, r: 0, x, y: 0 };
      this.fall = 0; this.lockT = 0; this.resets = 0; this.lastRot = false;
      if (!this.fits(k, 0, x, 0)) { this.die(); return; }
      if (this.fits(k, 0, x, 1)) this.cur.y = 1; // nasce logo acima da área visível
    }
    die() { if (!this.alive) return; this.alive = false; this.events.push({ t: 'dead' }); }
    grounded() { const c = this.cur; return !this.fits(c.k, c.r, c.x, c.y + 1); }
    touched() { if (this.grounded() && this.resets < 15) { this.lockT = 0; this.resets++; } }
    move(dx) { if (!this.alive) return false; const c = this.cur; if (this.fits(c.k, c.r, c.x + dx, c.y)) { c.x += dx; this.lastRot = false; this.touched(); return true; } return false; }
    rotate(dir) {
      if (!this.alive) return false; const c = this.cur; if (c.k === 'O') return false;
      const to = (c.r + (dir > 0 ? 1 : 3)) % 4, tab = (c.k === 'I' ? KI : KJ)['' + c.r + to];
      for (let i = 0; i < tab.length; i++) { const [dx, dyUp] = tab[i]; if (this.fits(c.k, to, c.x + dx, c.y - dyUp)) { c.x += dx; c.y -= dyUp; c.r = to; this.lastRot = true; this.lastKick = i; this.touched(); return true; } }
      return false;
    }
    soft() { if (!this.alive) return false; const c = this.cur; if (this.fits(c.k, c.r, c.x, c.y + 1)) { c.y++; this.fall = 0; this.lastRot = false; return true; } return false; }
    ghostY() { const c = this.cur; let y = c.y; while (this.fits(c.k, c.r, c.x, y + 1)) y++; return y; }
    hard() { if (!this.alive) return; const c = this.cur, y = this.ghostY(); if (y !== c.y) this.lastRot = false; c.y = y; this.lock(); }
    doHold() {
      if (!this.alive || !this.canHold) return false;
      const k = this.cur.k; this.canHold = false;
      if (this.hold) { const h = this.hold; this.hold = k; this.spawn(h); } else { this.hold = k; this.spawn(); }
      return true;
    }
    tspin() {
      const c = this.cur; if (c.k !== 'T' || !this.lastRot) return false;
      let n = 0; for (const [dx, dy] of [[0, 0], [2, 0], [0, 2], [2, 2]]) { const x = c.x + dx, y = c.y + dy; if (x < 0 || x >= W || y >= H || (y >= 0 && this.board[y][x])) n++; }
      return n >= 3;
    }
    lock() {
      const c = this.cur, ts = this.tspin(); let above = true;
      for (const [x, y] of cells(c.k, c.r, c.x, c.y)) { if (y >= 0) this.board[y][x] = COLOR[c.k]; if (y >= HID) above = false; }
      this.pieces++;
      const full = []; for (let y = 0; y < H; y++) if (this.board[y].every(v => v)) full.push(y);
      for (const y of full) { this.board.splice(y, 1); this.board.unshift(new Array(W).fill(0)); }
      const n = full.length; let atk = 0, label = '';
      if (n) {
        this.lines += n; this.combo++;
        const big = n === 4 || ts;
        atk = ts ? [0, 2, 4, 6][n] : [0, 0, 1, 2, 4][n];
        if (big && this.b2b) { atk += 1; label = 'B2B '; }
        this.b2b = big;
        atk += COMBO[Math.min(this.combo, COMBO.length - 1)];
        if (this.board.every(r => r.every(v => !v))) { atk += 10; label += 'MESA LIMPA! '; }
        label += ts ? ['', 'T-SPIN SIMPLES', 'T-SPIN DUPLO', 'T-SPIN TRIPLO'][n] : ['', '', 'DUPLA', 'TRIPLA', 'QUATRO LINHAS!'][n];
        if (this.combo > 0) label += ' · COMBO ' + this.combo;
        // o ataque primeiro cancela o lixo que estava chegando
        while (atk > 0 && this.pending.length) { const p = this.pending[0], d = Math.min(atk, p.n); p.n -= d; atk -= d; if (!p.n) this.pending.shift(); }
        if (atk > 0) { this.sent += atk; this.events.push({ t: 'atk', n: atk }); }
      } else {
        this.combo = -1;
        if (ts) label = 'T-SPIN';
        this.applyGarbage();
      }
      this.events.push({ t: 'lock', lines: n, label: label.trim(), tspin: ts });
      this.canHold = true;
      if (above && !n) { this.die(); return; }
      if (this.alive) this.spawn();
    }
    applyGarbage() {
      let cap = 8;
      while (cap > 0 && this.pending.length) {
        const p = this.pending[0], k = Math.min(cap, p.n);
        for (let i = 0; i < k; i++) {
          if (this.board[0].some(v => v)) { this.die(); }
          this.board.shift(); const row = new Array(W).fill(8); row[p.hole] = 0; this.board.push(row);
        }
        this.recv += k; p.n -= k; cap -= k; if (!p.n) this.pending.shift();
      }
      if (this.alive && this.cur && !this.fits(this.cur.k, this.cur.r, this.cur.x, this.cur.y)) { /* a próxima peça nasce depois */ }
    }
    addGarbage(n) { if (!this.alive || n <= 0) return; this.pending.push({ n, hole: Math.floor(this.grand() * W) }); }
    incoming() { return this.pending.reduce((s, p) => s + p.n, 0); }
    level() { return Math.min(SPEEDS.length - 1, this.speed0 + Math.floor(this.time / 30000)); }
    // pressão: depois de 2 min, 1 linha de lixo a cada 10 s; depois de 4 min, a cada 5 s (a rodada sempre termina)
    pressure() {
      const t = this.time; if (t < 120000) return;
      const due = t < 240000 ? Math.floor((t - 120000) / 10000) + 1 : 13 + Math.floor((t - 240000) / 5000);
      while (this.pressN < due) { this.pressN++; this.addGarbage(1); this.events.push({ t: 'press' }); }
    }
    update(dt, softHeld) {
      if (!this.alive) return;
      this.time += dt; this.pressure();
      const g = SPEEDS[this.level()] * (softHeld ? 20 : 1);
      if (this.grounded()) {
        this.lockT += dt; this.fall = 0;
        if (this.lockT >= 500) this.lock();
      } else {
        this.fall += dt * g / 1000;
        while (this.fall >= 1 && !this.grounded()) { this.cur.y++; this.fall -= 1; if (softHeld) this.lastRot = false; }
      }
    }
    snapshot() {
      // 20 linhas visíveis como texto (0-8), com a peça atual desenhada por cima
      const b = this.board.map(r => r.slice());
      if (this.alive && this.cur) for (const [x, y] of cells(this.cur.k, this.cur.r, this.cur.x, this.cur.y)) if (y >= 0) b[y][x] = COLOR[this.cur.k];
      return b.slice(HID).map(r => r.join('')).join('');
    }
  }

  /* ---------- robô: avalia todas as posições da peça atual (e da guardada) ---------- */
  function evalBoard(bd) {
    const hts = new Array(W).fill(0); let holes = 0, agg = 0, bump = 0, wells = 0;
    for (let x = 0; x < W; x++) { let seen = false; for (let y = 0; y < H; y++) { if (bd[y][x]) { if (!seen) { hts[x] = H - y; seen = true; } } else if (seen) holes++; } agg += hts[x]; }
    for (let x = 0; x < W - 1; x++) bump += Math.abs(hts[x] - hts[x + 1]);
    const maxH = Math.max(...hts);
    for (let x = 0; x < W; x++) { const l = x ? hts[x - 1] : 99, r = x < W - 1 ? hts[x + 1] : 99, d = Math.min(l, r) - hts[x]; if (d > 2) wells += d - 2; }
    return -0.51 * agg - 0.36 * holes * 2 - 0.18 * bump - (maxH > 14 ? (maxH - 14) * 3 : 0) - wells * .3;
  }
  function placements(g, k) {
    const out = [];
    for (let r = 0; r < (k === 'O' ? 1 : 4); r++) for (let x = -2; x < W; x++) {
      if (!g.fits(k, r, x, 0) && !g.fits(k, r, x, 1)) continue;
      let y = g.fits(k, r, x, 1) ? 1 : 0; while (g.fits(k, r, x, y + 1)) y++;
      const bd = g.board.map(row => row.slice()); let above = true;
      for (const [cx, cy] of cells(k, r, x, y)) { if (cy >= 0) bd[cy][cx] = 1; if (cy >= HID) above = false; }
      let lines = 0; for (let yy = H - 1; yy >= 0; yy--) if (bd[yy].every(v => v)) { bd.splice(yy, 1); bd.unshift(new Array(W).fill(0)); lines++; yy++; }
      if (above && !lines) continue;
      const score = evalBoard(bd) + 0.76 * lines * (lines >= 2 ? 1.6 : 1);
      out.push({ k, r, x, score, lines });
    }
    return out;
  }
  function plan(g, useHold) {
    let best = null;
    for (const p of placements(g, g.cur.k)) if (!best || p.score > best.score) best = Object.assign(p, { hold: false });
    if (useHold && g.canHold) { const hk = g.hold || g.queue[0]; if (hk && hk !== g.cur.k) for (const p of placements(g, hk)) if (!best || p.score > best.score + 0.3) best = Object.assign(p, { hold: true }); }
    return best;
  }
  return { W, H, HID, KINDS, SHAPES, COLOR, SPEEDS, Game, cells, rng, plan, evalBoard };
})();
if (typeof module !== 'undefined') module.exports = BK;
