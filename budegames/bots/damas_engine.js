/* ===== MOTOR DAS DAMAS (sem DOM; usado pelo anfitrião, pelos jogadores e pelos testes) =====
   Casas: índice r*N+c, linha 0 no topo. Peças: 1 pedra branca, 2 dama branca, -1 pedra preta, -2 dama preta.
   Brancas começam de baixo e sobem. Regras brasileiras (8x8) e internacionais (10x10):
   - pedra anda 1 casa na diagonal para a frente e captura para a frente e para trás;
   - dama anda e captura à distância (dama voadora);
   - captura é obrigatória e vale a LEI DA MAIORIA (sequência que captura mais peças; pedra e dama valem igual);
   - peças capturadas só saem no fim do lance e não podem ser puladas duas vezes;
   - pedra só vira dama se TERMINAR o lance na última linha. */
const DM = (() => {
  const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const dark = (r, c) => (r + c) % 2 === 1;
  function init(N) {
    const b = new Array(N * N).fill(0), rows = N === 8 ? 3 : 4;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (!dark(r, c)) continue;
      if (r < rows) b[r * N + c] = -1; else if (r >= N - rows) b[r * N + c] = 1;
    }
    return b;
  }
  function moves(b, N, side) {
    const caps = [];
    let best = 0;
    for (let s = 0; s < N * N; s++) {
      const p = b[s]; if (!p || Math.sign(p) !== side) continue;
      const king = Math.abs(p) === 2, r0 = (s / N) | 0, c0 = s % N;
      const empty = i => b[i] === 0 || i === s; // a casa de saída fica livre durante o lance
      const dfs = (r, c, path, capd) => {
        let ext = false;
        for (const [dr, dc] of DIRS) {
          if (!king) {
            const mr = r + dr, mc = c + dc, lr = r + 2 * dr, lc = c + 2 * dc;
            if (lr < 0 || lr >= N || lc < 0 || lc >= N) continue;
            const m = mr * N + mc, l = lr * N + lc;
            if (b[m] * side < 0 && !capd.includes(m) && empty(l)) { ext = true; dfs(lr, lc, path.concat(l), capd.concat(m)); }
          } else {
            let rr = r + dr, cc = c + dc;
            while (rr >= 0 && rr < N && cc >= 0 && cc < N && empty(rr * N + cc)) { rr += dr; cc += dc; }
            if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
            const x = rr * N + cc;
            if (!(b[x] * side < 0) || capd.includes(x)) continue;
            let r2 = rr + dr, c2 = cc + dc;
            while (r2 >= 0 && r2 < N && c2 >= 0 && c2 < N && empty(r2 * N + c2)) {
              ext = true; dfs(r2, c2, path.concat(r2 * N + c2), capd.concat(x)); r2 += dr; c2 += dc;
            }
          }
        }
        if (!ext && capd.length) { if (capd.length > best) best = capd.length; caps.push({ path, caps: capd }); }
      };
      dfs(r0, c0, [s], []);
    }
    if (caps.length) return caps.filter(m => m.caps.length === best);
    const out = [];
    for (let s = 0; s < N * N; s++) {
      const p = b[s]; if (!p || Math.sign(p) !== side) continue;
      const r0 = (s / N) | 0, c0 = s % N;
      if (Math.abs(p) === 1) {
        for (const dc of [-1, 1]) { const r = r0 - side, c = c0 + dc; if (r >= 0 && r < N && c >= 0 && c < N && !b[r * N + c]) out.push({ path: [s, r * N + c], caps: [] }); }
      } else {
        for (const [dr, dc] of DIRS) { let r = r0 + dr, c = c0 + dc; while (r >= 0 && r < N && c >= 0 && c < N && !b[r * N + c]) { out.push({ path: [s, r * N + c], caps: [] }); r += dr; c += dc; } }
      }
    }
    return out;
  }
  function apply(b, N, m) {
    const nb = b.slice(), from = m.path[0], to = m.path[m.path.length - 1];
    let p = nb[from]; nb[from] = 0;
    for (const x of m.caps) nb[x] = 0;
    const row = (to / N) | 0;
    if (Math.abs(p) === 1 && ((p > 0 && row === 0) || (p < 0 && row === N - 1))) p *= 2;
    nb[to] = p;
    return nb;
  }
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const find = (list, path) => list.find(m => same(m.path, path)) || null;
  const count = b => { const o = { wm: 0, wk: 0, bm: 0, bk: 0 }; for (const p of b) { if (p === 1) o.wm++; else if (p === 2) o.wk++; else if (p === -1) o.bm++; else if (p === -2) o.bk++; } return o; };

  /* ---------- robô: negamax com poda alfa-beta e aprofundamento iterativo ---------- */
  function evaluate(b, N, side) {
    let s = 0;
    for (let i = 0; i < N * N; i++) {
      const p = b[i]; if (!p) continue;
      const r = (i / N) | 0, c = i % N, own = Math.sign(p);
      let v = Math.abs(p) === 2 ? 330 : 100;
      if (Math.abs(p) === 1) {
        const adv = own > 0 ? N - 1 - r : r; v += adv * 4;
        if ((own > 0 && r === N - 1) || (own < 0 && r === 0)) v += 10; // guarda a última linha
        if (c === 0 || c === N - 1) v -= 3;
      } else v += 0;
      if (c > 1 && c < N - 2 && r > 1 && r < N - 2) v += 4;
      s += own === side ? v : -v;
    }
    return s;
  }
  function search(b, N, side, depth, alpha, beta, ctx) {
    if ((++ctx.nodes & 1023) === 0 && Date.now() > ctx.end) ctx.stop = true;
    const ms = moves(b, N, side);
    if (!ms.length) return -100000 + ctx.ply;
    if (depth <= 0 && !ms[0].caps.length) return evaluate(b, N, side);
    if (ctx.stop || ctx.ply > 40) return evaluate(b, N, side);
    let bestV = -Infinity;
    for (const m of ms) {
      ctx.ply++;
      const v = -search(apply(b, N, m), N, -side, depth - (ms.length === 1 ? 0 : 1) - (depth <= 0 ? 1 : 0), -beta, -alpha, ctx);
      ctx.ply--;
      if (v > bestV) bestV = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta || ctx.stop) break;
    }
    return bestV;
  }
  const LEVELS = { facil: { depth: 1, ms: 150, noise: 70 }, medio: { depth: 4, ms: 500, noise: 12 }, dificil: { depth: 12, ms: 1100, noise: 0 } };
  function bestMove(b, N, side, level) {
    const L = LEVELS[level] || LEVELS.medio, ms = moves(b, N, side);
    if (ms.length <= 1) return ms[0] || null;
    const ctx = { nodes: 0, end: Date.now() + L.ms, stop: false, ply: 0 };
    let best = ms[0], scored = ms.map(m => ({ m, v: 0 }));
    for (let d = 1; d <= L.depth; d++) {
      const cur = [];
      for (const it of scored) {
        ctx.ply = 1;
        const v = -search(apply(b, N, it.m), N, -side, d - 1, -Infinity, Infinity, ctx);
        if (ctx.stop) break;
        cur.push({ m: it.m, v: v + (L.noise ? (Math.random() - .5) * L.noise : 0) });
      }
      if (cur.length === scored.length) { cur.sort((a, x) => x.v - a.v); scored = cur; best = cur[0].m; }
      if (ctx.stop) break;
    }
    return best;
  }
  return { init, moves, apply, find, count, bestMove, evaluate, dark, LEVELS };
})();
if (typeof module !== 'undefined') module.exports = DM;
