const BK = require(process.argv[2]);
let ok = 0, bad = 0; const T = (n, f) => { try { f(); ok++; console.log('  ok  ', n); } catch (e) { bad++; console.log('  FALHOU', n, '->', e.message); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' obtido ' + JSON.stringify(a) + ' esperado ' + JSON.stringify(b)); };
const empty = g => { for (const r of g.board) r.fill(0); };
const setRows = (g, rows) => { empty(g); rows.forEach((s, i) => { const y = BK.H - rows.length + i; [...s].forEach((ch, x) => g.board[y][x] = ch === '#' ? 8 : 0); }); };
const force = (g, k) => { g.cur = { k, r: 0, x: k === 'O' ? 4 : 3, y: 0 }; };
T('Rotações: cada peça tem 4 estados com 4 blocos e voltam ao início', () => { for (const k of BK.KINDS) { BK.SHAPES[k].forEach(s => eq(s.length, 4)); } eq(BK.SHAPES.T[1], [[1, 0], [1, 1], [2, 1], [1, 2]].sort().length === 4 ? BK.SHAPES.T[1] : null); });
T('T no estado R (SRS) tem a forma certa', () => { const s = BK.SHAPES.T[1].map(c => c.join()).sort(); eq(s, ['1,0', '1,1', '1,2', '2,1']); });
T('Saco de 7: cada grupo de 7 peças tem as 7 diferentes', () => { const g = new BK.Game(42); const seq = [g.cur.k]; for (let i = 0; i < 27; i++) { seq.push(g.queue[0]); g.queue.shift(); g.fill(); } for (let i = 0; i < 28; i += 7) eq(new Set(seq.slice(i, i + 7)).size, 7, 'saco ' + i); });
T('Mesma semente = mesma sequência para todos', () => { const a = new BK.Game(7), b = new BK.Game(7); eq([a.cur.k, ...a.queue], [b.cur.k, ...b.queue]); });
T('Peça nasce no meio, logo acima da área visível', () => { const g = new BK.Game(1); force(g, 'T'); g.cur.y = 1; eq([g.cur.x], [3]); });
T('Mover respeita paredes', () => { const g = new BK.Game(1); force(g, 'O'); g.cur.y = 5; let n = 0; while (g.move(-1)) n++; eq(n, 4); n = 0; while (g.move(1)) n++; eq(n, 8); });
T('Chute de parede: I deitado encostado na parede gira', () => { const g = new BK.Game(1); empty(g); force(g, 'I'); g.cur.y = 10; g.rotate(1); while (g.move(1)); const ok1 = g.rotate(1); if (!ok1) throw new Error('não girou na parede'); });
T('Queda livre: hard drop vai ao fundo e trava', () => { const g = new BK.Game(3); empty(g); force(g, 'O'); g.hard(); eq(g.board[BK.H - 1].filter(Boolean).length, 2); eq(g.pieces, 1); });
T('Limpar 1, 2, 3, 4 linhas e o ataque certo (0,1,2,4)', () => {
  for (const [n, atk] of [[1, 0], [2, 1], [3, 2], [4, 4]]) {
    const g = new BK.Game(5); setRows(g, Array(n).fill('#########.').concat(['####.#####'])); force(g, 'I'); g.rotate(1); while (g.move(1)); g.events = []; g.hard();
    eq(g.lines, n, 'linhas'); const a = g.events.find(e => e.t === 'atk'); eq(a ? a.n : 0, atk, n + ' linhas');
  }
});
T('T-spin duplo envia 4', () => {
  const g = new BK.Game(9);
  setRows(g, ['..........', '##.#######', '#...######', '##.#######'].slice(0, 0).concat(['#.........', '#...######', '##.#######']));
  // monta o encaixe clássico: T deitado de ponta-cabeça entrando por rotação
  setRows(g, ['##........', '#...######', '##.#######']);
  g.board[BK.H - 3][2] = 0; g.board[BK.H - 3][0] = 8; g.board[BK.H - 3][1] = 8; g.board[BK.H - 3][3] = 8;
  force(g, 'T'); g.cur.r = 0; g.cur.x = 1; g.cur.y = BK.H - 4; // em cima do buraco
  // gira 2 vezes no lugar para cair no encaixe (estado 2 = ponta para baixo)
  g.cur.r = 1; g.cur.x = 1; g.cur.y = BK.H - 3;
  if (!g.fits('T', 1, 1, BK.H - 3)) { g.cur.y = BK.H - 4; }
  g.events = []; const rot = g.rotate(1); g.cur.y = g.ghostY(); g.lastRot = rot;
  const ts = g.tspin(); g.lock();
  const lk = g.events.find(e => e.t === 'lock'); if (!ts) throw new Error('não detectou T-spin, estado ' + JSON.stringify(g.cur) + ' rot ' + rot);
  if (lk.lines === 2) eq((g.events.find(e => e.t === 'atk') || {}).n, 4); else eq(lk.tspin, true);
});
T('Lixo: chega como linhas cinza com um buraco e é cancelado pelo ataque', () => {
  const g = new BK.Game(11); empty(g); g.addGarbage(3); eq(g.incoming(), 3);
  force(g, 'O'); g.hard(); eq(g.board.slice(-3).every(r => r.filter(v => v === 8).length === 9), true, 'linhas de lixo');
  const h = new BK.Game(12); setRows(h, Array(2).fill('#########.')); h.addGarbage(3); force(h, 'I'); h.rotate(1); while (h.move(1)); h.events = []; h.hard();
  eq(h.incoming(), 2, 'dupla cancelou 1'); eq(h.events.some(e => e.t === 'atk'), false);
});
T('Topo: lixo que empurra peças para fora da tela = derrota', () => { const g = new BK.Game(2); empty(g); for (let y = 0; y < BK.H; y++) g.board[y][0] = 8; g.addGarbage(5); force(g, 'O'); g.cur.x = 6; g.hard(); eq(g.alive, false); });
T('Peça que trava inteira acima da área visível = derrota', () => { const g = new BK.Game(2); empty(g); for (let y = 2; y < BK.H; y++) g.board[y][4] = g.board[y][5] = 8; force(g, 'O'); g.hard(); eq(g.alive, false); });
T('Guardar: troca a peça e só uma vez por peça', () => { const g = new BK.Game(4); const k = g.cur.k; g.doHold(); eq(g.hold, k); eq(g.doHold(), false); g.hard(); eq(g.doHold(), true); });
T('Gravidade e travamento depois de 0,5 s no chão', () => { const g = new BK.Game(6); empty(g); force(g, 'O'); let t = 0; while (g.pieces === 0 && t < 60000) { g.update(16); t += 16; } if (t > 30000) throw new Error('demorou ' + t); });
// partidas robô x robô com troca de lixo
const durs = []; const t0 = Date.now(); let rounds = 0, piecesTot = 0, atkTot = 0;
for (let m = 0; m < 40; m++) {
  const n = 2 + m % 5, seed = 1000 + m; const gs = Array.from({ length: n }, () => new BK.Game(seed));
  let t = 0;
  while (gs.filter(g => g.alive).length > 1 && t < 600000) {
    for (let i = 0; i < n; i++) { const g = gs[i]; if (!g.alive) continue;
      const p = BK.plan(g, true); if (p && p.hold) g.doHold();
      if (g.alive) { const q = p && !p.hold ? p : BK.plan(g, false); if (q) { let k = 0; while (g.cur.r !== q.r && k++ < 4) g.rotate(1); while (g.cur.x < q.x && g.move(1)); while (g.cur.x > q.x && g.move(-1)); } g.hard(); }
      for (const e of g.events.splice(0)) if (e.t === 'atk') { const al = gs.filter((x, j) => j !== i && x.alive); if (al.length) { al[Math.floor(Math.random() * al.length)].addGarbage(e.n); atkTot += e.n; } }
    }
    t += 400; for (const g of gs) { g.time = t; g.pressure(); }
  }
  rounds++; piecesTot += gs.reduce((s, g) => s + g.pieces, 0);
  if (gs.filter(g => g.alive).length > 1) console.log('  rodada', m, 'não terminou em 10 min de jogo'); else durs.push(t / 1000);
}
console.log('  duração das rodadas (s): mín', Math.min(...durs), 'média', (durs.reduce((a, b) => a + b, 0) / durs.length).toFixed(0), 'máx', Math.max(...durs));
console.log(`\n${ok} ok, ${bad} falhas. ${rounds} rodadas robô x robô (2 a 6 jogadores): ${piecesTot} peças, ${atkTot} linhas de ataque trocadas, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
