const DM = require(process.argv[2]);
let ok = 0, bad = 0; const T = (n, f) => { try { f(); ok++; console.log('  ok  ', n); } catch (e) { bad++; console.log('  FALHOU', n, '->', e.message); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' obtido ' + JSON.stringify(a) + ' esperado ' + JSON.stringify(b)); };
const sq = (N, r, c) => r * N + c;
const empty = N => new Array(N * N).fill(0);
T('8x8: 12 pedras de cada lado, só casas escuras', () => { const b = DM.init(8), k = DM.count(b); eq([k.wm, k.bm], [12, 12]); b.forEach((p, i) => { if (p && !DM.dark((i / 8) | 0, i % 8)) throw new Error('peça em casa clara'); }); });
T('10x10: 20 pedras de cada lado', () => { const k = DM.count(DM.init(10)); eq([k.wm, k.bm], [20, 20]); });
T('Posição inicial: brancas têm 7 lances (8x8) e 9 (10x10)', () => { eq(DM.moves(DM.init(8), 8, 1).length, 7); eq(DM.moves(DM.init(10), 10, 1).length, 9); eq(DM.moves(DM.init(8), 8, -1).length, 7); });
T('Pedra captura para trás', () => { const N = 8, b = empty(N); b[sq(N, 3, 2)] = 1; b[sq(N, 4, 3)] = -1; const m = DM.moves(b, N, 1); eq(m.length, 1); eq(m[0].path, [sq(N, 3, 2), sq(N, 5, 4)]); });
T('Captura obrigatória: não deixa lance simples', () => { const N = 8, b = empty(N); b[sq(N, 5, 0)] = 1; b[sq(N, 5, 4)] = 1; b[sq(N, 4, 5)] = -1; const m = DM.moves(b, N, 1); eq(m.length, 1); eq(m[0].caps, [sq(N, 4, 5)]); });
T('Lei da maioria: escolhe a sequência que captura mais', () => {
  const N = 8, b = empty(N);
  b[sq(N, 7, 0)] = 1;                       // pedra A: captura 2 seguidas
  b[sq(N, 6, 1)] = -1; b[sq(N, 4, 3)] = -1;
  b[sq(N, 7, 6)] = 1; b[sq(N, 6, 7)] = -1;   // pedra B: só 1 (para a direita está a borda) -> e (6,5)?
  b[sq(N, 6, 5)] = -1;
  const m = DM.moves(b, N, 1);
  if (!m.every(x => x.caps.length === 2)) throw new Error('aceitou captura menor: ' + JSON.stringify(m.map(x => x.caps.length)));
});
T('Dama voadora: captura à distância e escolhe onde pousar', () => {
  const N = 8, b = empty(N); b[sq(N, 7, 0)] = 2; b[sq(N, 4, 3)] = -1;
  const m = DM.moves(b, N, 1); eq(m.map(x => x.path[1]).sort((a, c) => a - c), [sq(N, 0, 7), sq(N, 1, 6), sq(N, 2, 5), sq(N, 3, 4)], 'pousos além da peça');
});
T('Não pode pular a mesma peça duas vezes; peça capturada bloqueia', () => {
  // dama em (7,0); pretas em (5,2) e (2,5) na mesma diagonal: depois de capturar (5,2) não pode voltar por cima dela
  const N = 8, b = empty(N); b[sq(N, 7, 0)] = 2; b[sq(N, 5, 2)] = -1; b[sq(N, 2, 5)] = -1; b[sq(N, 3, 6)] = -1;
  const m = DM.moves(b, N, 1);
  m.forEach(x => { if (new Set(x.caps).size !== x.caps.length) throw new Error('capturou a mesma duas vezes'); });
  // não existe pulo sobre peça já capturada nem sobre duas peças juntas
  eq(Math.max(...m.map(x => x.caps.length)), 2);
  const b2 = empty(N); b2[sq(N, 7, 0)] = 2; b2[sq(N, 5, 2)] = -1; b2[sq(N, 4, 3)] = -1; eq(DM.moves(b2, N, 1).filter(x => x.caps.length).length, 0, 'pulou duas peças juntas');
});
T('Pedra que passa pela última linha no meio da captura NÃO vira dama', () => {
  const N = 8, b = empty(N); b[sq(N, 2, 1)] = 1; b[sq(N, 1, 2)] = -1; b[sq(N, 1, 4)] = -1;
  const m = DM.moves(b, N, 1); eq(m.length, 1); eq(m[0].caps.length, 2);
  const nb = DM.apply(b, N, m[0]); eq(nb[m[0].path[m[0].path.length - 1]], 1, 'virou dama no meio do lance');
});
T('Pedra que termina na última linha vira dama', () => { const N = 8, b = empty(N); b[sq(N, 1, 2)] = 1; const m = DM.moves(b, N, 1); const nb = DM.apply(b, N, m[0]); eq(nb[m[0].path[1]], 2); });
T('Casa de saída fica livre durante a captura (pode passar por ela)', () => {
  const N = 8, b = empty(N); b[sq(N, 4, 3)] = 1; b[sq(N, 3, 2)] = -1; b[sq(N, 1, 2)] = -1; b[sq(N, 1, 4)] = -1; b[sq(N, 3, 4)] = -1;
  const m = DM.moves(b, N, 1); eq(Math.max(...m.map(x => x.caps.length)), 4, 'volta em círculo até a casa inicial');
});
T('Sem peças ou sem lances = derrota (lista vazia)', () => { const N = 8, b = empty(N); b[sq(N, 0, 1)] = -1; b[sq(N, 1, 0)] = 1; b[sq(N, 2, 1)] = -1; b[sq(N, 3, 2)] = -1; eq(DM.moves(b, N, 1).length, 0); });
T('Robô escolhe lance legal nos 3 níveis e acha captura vencedora', () => {
  for (const lv of ['facil', 'medio', 'dificil']) { const b = DM.init(8); const m = DM.bestMove(b, 8, 1, lv); if (!DM.find(DM.moves(b, 8, 1), m.path)) throw new Error(lv); }
  const N = 8, b = empty(N); b[sq(N, 5, 2)] = 1; b[sq(N, 4, 3)] = -1; b[sq(N, 0, 1)] = -1;
  const m = DM.bestMove(b, N, 1, 'medio'); eq(m.caps.length, 1);
});
// partidas robô x robô
let games = 0, plies = 0, res = { w: 0, b: 0, d: 0 }; const t0 = Date.now();
for (let g = 0; g < 30; g++) {
  const N = g % 3 === 2 ? 10 : 8; let b = DM.init(N), side = 1, quiet = 0, n = 0; const seen = new Map();
  const lv = ['facil', 'facil', 'medio'][g % 3];
  for (; n < 400; n++) {
    const ms = DM.moves(b, N, side); if (!ms.length) { res[side > 0 ? 'b' : 'w']++; break; }
    const m = Math.random() < .5 ? ms[Math.floor(Math.random() * ms.length)] : DM.bestMove(b, N, side, lv);
    const before = DM.count(b);
    if (!DM.find(ms, m.path)) throw new Error('lance ilegal');
    const wasKing = Math.abs(b[m.path[0]]) === 2;
    b = DM.apply(b, N, m);
    const after = DM.count(b), tot = o => o.wm + o.wk + o.bm + o.bk;
    if (tot(before) - tot(after) !== m.caps.length) throw new Error('contagem de peças errada');
    quiet = (wasKing && !m.caps.length) ? quiet + 1 : 0;
    const key = side + b.join(''); seen.set(key, (seen.get(key) || 0) + 1);
    if (quiet >= 40 || seen.get(key) >= 3) { res.d++; break; }
    side = -side;
  }
  if (n >= 400) res.d++;
  games++; plies += n;
}
console.log(`\n${ok} ok, ${bad} falhas. Partidas robô x robô: ${games} (${plies} lances, ${((Date.now() - t0) / 1000).toFixed(1)}s) brancas ${res.w} pretas ${res.b} empates ${res.d}`);
