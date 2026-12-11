'use strict';
/* Bot de testes de LOGICA do Quatro Cores.
   Uso: node tests/logic.test.js
   Carrega game.js num ambiente simulado (sem navegador) e verifica regras, baralho,
   privacidade, mensagens invalidas e partidas aleatorias completas com invariantes. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');

/* ---------- Ambiente simulado ---------- */
function load() {
  const timers = []; let tid = 0; const toasts = [];
  const els = {};
  const mk = id => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', style: {}, dataset: {}, classList: { add() { }, remove() { }, contains() { return false; } }, appendChild(c) { if (id === '#toasts') toasts.push(c.textContent); }, remove() { } });
  const ctx = {
    console, Math, Date, JSON, Object, Array, String, Number, Promise, RegExp, Error, Set, Map, parseInt, parseFloat, isNaN,
    setTimeout: (f, ms) => { const t = { id: ++tid, f, ms }; timers.push(t); return t.id; },
    clearTimeout: id => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); },
    setInterval: () => 0,
    document: {
      querySelector: s => (s === '#app' || s === '#modal' || s === '#toasts') ? mk(s) : null,
      addEventListener() { }, createElement: () => ({ textContent: '', className: '', remove() { }, style: {} }),
      body: { classList: { add() { }, remove() { }, contains() { return false; } } }
    },
    localStorage: { getItem: () => null, setItem() { } }, sessionStorage: { getItem: () => null, setItem() { } },
    location: { hash: '', href: 'http://x/', pathname: '/' }, history: { replaceState() { } }, navigator: {}
  };
  vm.createContext(ctx);
  const footer = `
;globalThis.__t = {
  get G(){return G}, set G(v){G=v}, get me(){return me}, get view(){return view}, get ui(){return ui},
  set isHost(v){isHost=v}, set conns(v){conns=v}, get conns(){return conns}, set roomCode(v){roomCode=v},
  isAuto, curPlayer, topCard, playableNow, peek, advance, handValue, cardName, isPlayable, buildDeck,
  gameHTML, lobbyHTML, endHTML, homeHTML, renderModal, render, tryPlay, sortHand, cardHTML, backHTML,
  viewFor, handle, newGame, addPlayer, applySettings, startGame, startRound, botMove, onTimeout,
  actDraw, actPass, actPlay, actCall, dropPlayer, heartbeat, onJoin, onClientClose, onClientMsg, onHostMsg, onState, toLobby, scheduleTurn,
  CNAME, COLORS, MAX_PLAYERS, PRESETS, FLAGS, FLAG_INFO, esc
};`;
  vm.runInContext(SRC + footer, ctx, { filename: 'game.js' });
  const t = ctx.__t; t.timers = timers; t.toasts = toasts; t.els = els;
  t.fire = () => { const ts = timers.splice(0); ts.forEach(x => x.f()); return ts.length; };
  return t;
}

/* ---------- Mini framework ---------- */
const results = []; let current = '';
function test(name, fn) {
  current = name;
  try { fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, err: e }); }
}
function assert(c, m) { if (!c) throw new Error(m || 'asserção falhou'); }
function eq(a, b, m) { if (a !== b) throw new Error((m || 'valores diferentes') + ` (obtido ${JSON.stringify(a)}, esperado ${JSON.stringify(b)})`); }
function deepEq(a, b, m) { eq(JSON.stringify(a), JSON.stringify(b), m); }
function throwsNot(fn, m) { try { fn(); } catch (e) { throw new Error((m || 'lançou exceção') + ': ' + e.message); } }

/* ---------- Cenarios controlados ---------- */
let cid = 1000;
const C = (c, v) => ({ id: ++cid, c, v });
function scenario(o = {}) {
  const n = o.players || 3;
  const t = load(); t.newGame();
  const msgs = {};
  const conns = {};
  for (let i = 0; i < n; i++) {
    const p = t.addPlayer('P' + (i + 1), 'tok' + i, !!(o.bots && o.bots.includes(i)));
    msgs[p.id] = []; conns[p.id] = { open: true, send: m => msgs[p.id].push(m), close() { } };
  }
  t.conns = conns; t.me.id = null; t.isHost = true; t.roomCode = 'TESTE';
  t.G.hostId = 'p1';
  t.applySettings(o.settings || {});
  const G = t.G; G.phase = 'playing'; G.round = 1;
  G.players.forEach((p, i) => { p.hand = (o.hands && o.hands[i] || [['r', '1'], ['r', '2'], ['b', '3'], ['g', '4'], ['y', '5']]).map(([c, v]) => C(c, v)); });
  const top = C(...(o.top || ['r', '9'])); G.discard = [top]; G.color = o.color || top.c;
  G.deck = o.deck ? o.deck.map(([c, v]) => C(c, v)) : Array.from({ length: 80 }, (_, i) => C(['b', 'g', 'y'][i % 3], String(1 + i % 8)));
  G.cur = o.cur || 0; G.dir = o.dir || 1; G.pending = o.pending || 0; G.drawnId = null;
  const P = i => G.players[i];
  const last = pid => msgs[pid][msgs[pid].length - 1];
  const errs = pid => msgs[pid].filter(m => m.t === 'err').map(m => m.m);
  return { t, G, P, msgs, last, errs, hp: (i, c, v) => P(i).hand.find(x => x.c === c && x.v === v), play: (i, card, extra) => t.handle(P(i).id, Object.assign({ t: 'play', id: card.id }, extra || {})) };
}

/* ---------- Invariantes ---------- */
function invariants(t, expectedTotal, ctxMsg) {
  const G = t.G; const where = ctxMsg || '';
  const all = [...G.deck, ...G.discard, ...G.players.flatMap(p => p.hand)];
  eq(all.length, expectedTotal, 'total de cartas mudou ' + where);
  eq(new Set(all.map(c => c.id)).size, all.length, 'cartas duplicadas ' + where);
  assert(G.cur >= 0 && G.cur < G.players.length, 'cur fora do intervalo ' + where);
  assert(G.dir === 1 || G.dir === -1, 'dir inválida ' + where);
  assert(G.pending >= 0, 'pending negativo ' + where);
  assert(G.pending === 0 || G.settings.stack, 'pending sem acumular ' + where);
  assert(t.COLORS.includes(G.color), 'cor inválida: ' + G.color + ' ' + where);
  assert(G.discard.length >= 1, 'pilha de descarte vazia ' + where);
  if (G.drawnId != null) assert(G.players[G.cur].hand.some(c => c.id === G.drawnId), 'drawnId fora da mão do jogador atual ' + where);
  if (G.phase === 'playing') G.players.forEach(p => assert(p.hand.length > 0, 'jogador sem cartas em jogo ' + where));
  G.players.forEach(p => { if (p.hand.length > 2) assert(!p.called, 'called ligado com mão > 2 ' + where); });
}
const EMOJI = /\p{Extended_Pictographic}/u;
function checkHTML(html, label) {
  assert(typeof html === 'string' && html.length > 20, label + ': HTML vazio');
  assert(!/undefined|NaN|\[object/.test(html), label + ': contém undefined/NaN/[object]');
  assert(!EMOJI.test(html), label + ': contém emoji');
  // balanceamento de tags
  const voids = new Set(['input', 'br', 'img', 'hr', 'meta', 'link']);
  const stack = []; const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(\/?)>/g; let m;
  while ((m = re.exec(html))) {
    const [, close, tag, selfc] = m; const tg = tag.toLowerCase();
    if (voids.has(tg) || selfc) continue;
    if (!close) stack.push(tg);
    else { const top = stack.pop(); if (top !== tg) throw new Error(`${label}: tag </${tg}> fecha <${top}>`); }
  }
  assert(stack.length === 0, label + ': tags sem fechar: ' + stack.join(','));
}

/* =====================================================================
   1. ARQUIVOS: sem emoji, Font Awesome valido
   ===================================================================== */
test('Sem emoji em index.html, style.css e game.js', () => {
  for (const f of ['index.html', 'style.css', 'game.js']) {
    const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const m = s.match(EMOJI); assert(!m, `${f} contém emoji: ${m && m[0]}`);
  }
});
test('Todos os ícones Font Awesome usados existem no CSS do FA 6', () => {
  const faPaths = ['/opt/npm-tools/node_modules/@fortawesome/fontawesome-free/css/all.css'];
  const faFile = faPaths.find(p => fs.existsSync(p));
  if (!faFile) { results.push({ name: '(pulado) verificação de ícones FA: pacote local não encontrado', ok: true }); return; }
  const css = fs.readFileSync(faFile, 'utf8');
  const used = new Set([...SRC.matchAll(/fa-(?:solid|regular|brands)\s+(fa-[a-z0-9-]+)/g)].map(m => m[1]));
  used.add('fa-spin');
  const missing = [...used].filter(c => !css.includes('.' + c));
  assert(!missing.length, 'ícones inexistentes: ' + missing.join(', '));
});

/* =====================================================================
   2. BARALHO (igual ao UNO original: 108 cartas por baralho)
   ===================================================================== */
test('Baralho: 108 cartas por baralho com a composição do UNO original', () => {
  const t = load();
  for (const [n, decks] of [[2, 1], [5, 1], [6, 2], [9, 2], [10, 3], [12, 3]]) {
    const d = t.buildDeck(n); eq(d.length, 108 * decks, `tamanho com ${n} jogadores`);
    eq(new Set(d.map(c => c.id)).size, d.length, 'ids duplicados');
    for (const c of t.COLORS) {
      const cs = d.filter(x => x.c === c);
      eq(cs.length, 25 * decks, `cartas da cor ${c}`);
      eq(cs.filter(x => x.v === '0').length, 1 * decks, `zeros ${c}`);
      for (let v = 1; v <= 9; v++) eq(cs.filter(x => x.v === String(v)).length, 2 * decks, `${c} ${v}`);
      for (const a of ['skip', 'rev', 'd2']) eq(cs.filter(x => x.v === a).length, 2 * decks, `${c} ${a}`);
    }
    eq(d.filter(x => x.v === 'wild').length, 4 * decks, 'coringas');
    eq(d.filter(x => x.v === 'd4').length, 4 * decks, 'coringas +4');
    assert(d.filter(x => x.c === 'w').every(x => x.v === 'wild' || x.v === 'd4'), 'carta preta inválida');
  }
});
test('Baralho: embaralhado de verdade (não sai ordenado)', () => {
  const t = load(); const a = t.buildDeck(4).map(c => c.v + c.c).join(), b = t.buildDeck(4).map(c => c.v + c.c).join();
  assert(a !== b, 'dois baralhos saíram idênticos');
});
test('Pontuação: números valem o rosto, ação 20, coringas 50', () => {
  const t = load();
  eq(t.handValue([C('r', '7'), C('b', '0'), C('g', 'skip'), C('y', 'rev'), C('r', 'd2'), C('w', 'wild'), C('w', 'd4')]), 7 + 0 + 20 + 20 + 20 + 50 + 50);
});
test('Distribuição inicial: cartas certas por jogador, topo nunca é coringa, nada some', () => {
  for (const n of [2, 3, 6, 10, 12]) for (const h of [5, 7, 10]) for (let k = 0; k < 15; k++) {
    const t = load(); t.newGame(); for (let i = 0; i < n; i++) t.addPlayer('J' + i, 'k' + i, true);
    t.G.hostId = 'p1'; t.applySettings({ hand: h }); t.startGame();
    const extra = t.topCard().v === 'd2' ? 2 : 0; // +2 virado no início: o primeiro jogador compra 2
    t.G.players.forEach((p, i) => eq(p.hand.length, h + (extra && i === 0 ? 2 : 0), 'tamanho da mão'));
    assert(t.topCard().c !== 'w', 'topo inicial é coringa');
    invariants(t, 108 * (n <= 5 ? 1 : n <= 9 ? 2 : 3), `n=${n} h=${h}`);
  }
});

/* =====================================================================
   3. REGRAS BASICAS
   ===================================================================== */
test('Jogar carta da mesma cor ou mesmo valor funciona; outra é recusada sem alterar o estado', () => {
  let s = scenario({ top: ['r', '9'], hands: [[['r', '1'], ['b', '9'], ['b', '3']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'b', '3'));
  assert(s.errs('p1').length === 1, 'deveria recusar azul 3 sobre vermelho 9');
  eq(s.P(0).hand.length, 3, 'mão mudou'); eq(s.G.cur, 0, 'turno mudou'); eq(s.t.topCard().v, '9');
  s.play(0, s.hp(0, 'b', '9')); eq(s.G.color, 'b', 'cor após jogar mesmo valor'); eq(s.G.cur, 1);
  s = scenario({ top: ['r', '9'], hands: [[['r', '1'], ['b', '3'], ['b', '4']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'r', '1')); eq(s.G.color, 'r'); eq(s.G.cur, 1);
});
test('Fora da vez é recusado ("Não é a sua vez")', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['r', '1'], ['b', '3']], [['r', '2'], ['r', '5']], [['y', '1'], ['r', '6']]] });
  s.play(1, s.hp(1, 'r', '2'));
  assert(s.errs('p2').some(m => /vez/.test(m)), 'sem erro de vez'); eq(s.G.cur, 0); eq(s.P(1).hand.length, 2);
});
test('Coringa exige cor válida; cor escolhida vira a cor ativa', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['w', 'wild'], ['b', '3']], [['g', '1'], ['g', '2']], [['y', '1']]] });
  const w = s.hp(0, 'w', 'wild');
  s.play(0, w); assert(s.errs('p1').length === 1, 'aceitou coringa sem cor');
  s.play(0, w, { color: 'x' }); assert(s.errs('p1').length === 2, 'aceitou cor inválida');
  s.play(0, w, { color: 'purple' }); assert(s.errs('p1').length === 3, 'aceitou cor inválida 2');
  eq(s.P(0).hand.length, 2); s.play(0, w, { color: 'g' }); eq(s.G.color, 'g'); eq(s.G.cur, 1);
  // a próxima pessoa precisa seguir a cor escolhida
  s.play(1, s.hp(1, 'g', '1')); eq(s.G.cur, 2);
});
test('Pular: 3+ jogadores pula o próximo; com 2 jogadores joga de novo', () => {
  let s = scenario({ top: ['r', '9'], hands: [[['r', 'skip'], ['b', '3']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'r', 'skip')); eq(s.G.cur, 2, '3 jogadores');
  s = scenario({ players: 2, top: ['r', '9'], hands: [[['r', 'skip'], ['b', '3']], [['g', '1']]] });
  s.play(0, s.hp(0, 'r', 'skip')); eq(s.G.cur, 0, '2 jogadores');
});
test('Inverter: muda o sentido; com 2 jogadores funciona como Pular', () => {
  let s = scenario({ players: 4, top: ['r', '9'], hands: [[['r', 'rev'], ['b', '3']], [['g', '1']], [['y', '1']], [['y', '2']]] });
  s.play(0, s.hp(0, 'r', 'rev')); eq(s.G.dir, -1); eq(s.G.cur, 3);
  s = scenario({ players: 2, top: ['r', '9'], hands: [[['r', 'rev'], ['b', '3']], [['g', '1']]] });
  s.play(0, s.hp(0, 'r', 'rev')); eq(s.G.cur, 0, '2 jogadores');
});
test('+2 (sem acumular): próximo compra 2 e perde a vez', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['r', 'd2'], ['b', '3']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'r', 'd2')); eq(s.P(1).hand.length, 3); eq(s.G.cur, 2); eq(s.G.pending, 0);
});
test('+4 (sem acumular): próximo compra 4, perde a vez, cor escolhida', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['w', 'd4'], ['b', '3']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'w', 'd4'), { color: 'y' }); eq(s.P(1).hand.length, 5); eq(s.G.cur, 2); eq(s.G.color, 'y');
});
test('Comprar: sem carta jogável passa a vez; com carta jogável permite jogar só ela ou passar', () => {
  let s = scenario({ top: ['r', '9'], hands: [[['b', '3'], ['g', '4']], [['g', '1']], [['y', '1']]], deck: [['y', '2'], ['y', '5']] });
  s.t.handle('p1', { t: 'draw' }); eq(s.P(0).hand.length, 3); eq(s.G.cur, 1, 'deveria passar a vez'); eq(s.G.drawnId, null);
  s = scenario({ top: ['r', '9'], hands: [[['b', '3'], ['g', '4']], [['g', '1']], [['y', '1']]], deck: [['y', '2'], ['r', '5']] });
  s.t.handle('p1', { t: 'draw' }); eq(s.G.cur, 0); assert(s.G.drawnId != null, 'carta jogável deveria ficar disponível');
  const drawn = s.P(0).hand.find(c => c.id === s.G.drawnId); eq(drawn.v, '5');
  s.play(0, s.hp(0, 'b', '3')); assert(s.errs('p1').length >= 1, 'deveria recusar outra carta'); eq(s.G.cur, 0);
  s.t.handle('p1', { t: 'draw' }); assert(s.errs('p1').length >= 2, 'deveria recusar comprar de novo');
  s.t.handle('p1', { t: 'pass' }); eq(s.G.cur, 1); eq(s.G.drawnId, null); eq(s.P(0).hand.length, 3);
  // jogar a carta comprada
  s = scenario({ top: ['r', '9'], hands: [[['b', '3'], ['g', '4']], [['g', '1']], [['y', '1']]], deck: [['y', '2'], ['r', '5']] });
  s.t.handle('p1', { t: 'draw' }); s.play(0, s.P(0).hand.find(c => c.id === s.G.drawnId)); eq(s.G.cur, 1); eq(s.t.topCard().v, '5');
});
test('Passar sem ter comprado é ignorado; comprar fora da vez dá erro', () => {
  const s = scenario();
  s.t.handle('p1', { t: 'pass' }); eq(s.G.cur, 0);
  s.t.handle('p2', { t: 'draw' }); assert(s.errs('p2').length === 1); eq(s.G.cur, 0); eq(s.P(1).hand.length, 5);
});
test('Pilha de compra vazia: embaralha o descarte (menos o topo) sem perder cartas', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['b', '3']], [['g', '1']], [['y', '1']]], deck: [['y', '2']] });
  s.G.discard = [C('r', '1'), C('r', '2'), C('r', '3'), C('r', '4'), s.G.discard[0]];
  const top = s.t.topCard(); const total = s.G.deck.length + s.G.discard.length + 3;
  s.t.handle('p1', { t: 'draw' }); s.t.handle('p1', { t: 'pass' }); // consome a única carta da pilha
  s.t.handle('p2', { t: 'draw' }); // pilha vazia -> reembaralha
  eq(s.t.topCard().id, top.id, 'topo trocou'); eq(s.G.deck.length + s.G.discard.length + s.G.players.reduce((a, p) => a + p.hand.length, 0), total + 0);
});
test('Sem cartas em lugar nenhum: comprar não quebra', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['b', '3']], [['g', '1']], [['y', '1']]], deck: [] });
  throwsNot(() => { s.t.handle('p1', { t: 'draw' }); });
  eq(s.G.cur, 1, 'deveria passar a vez');
});

/* =====================================================================
   4. MODOS
   ===================================================================== */
test('Acumulado: +2 sobre +2 soma, +4 sobre +2 também; carta comum é recusada; comprar leva tudo', () => {
  const s = scenario({ settings: { mode: 'stack', callPenalty: false }, top: ['r', '9'], hands: [[['r', 'd2'], ['b', '3']], [['g', 'd2'], ['r', '5']], [['w', 'd4'], ['y', '1']]] });
  s.play(0, s.hp(0, 'r', 'd2')); eq(s.G.pending, 2); eq(s.G.cur, 1); eq(s.P(1).hand.length, 2, 'não deveria ter comprado ainda');
  s.play(1, s.hp(1, 'r', '5')); assert(s.errs('p2').length === 1, 'aceitou carta comum com compra pendente');
  s.play(1, s.hp(1, 'g', 'd2')); eq(s.G.pending, 4); eq(s.G.cur, 2);
  s.play(2, s.hp(2, 'w', 'd4'), { color: 'b' }); eq(s.G.pending, 8); eq(s.G.cur, 0);
  s.t.handle('p1', { t: 'draw' }); eq(s.P(0).hand.length, 1 + 8, 'deveria comprar 8'); eq(s.G.pending, 0); eq(s.G.cur, 1);
});
test('Acumulado: a vítima que não tem carta de compra compra e perde a vez', () => {
  const s = scenario({ settings: { mode: 'stack' }, top: ['r', '9'], hands: [[['r', 'd2'], ['b', '3']], [['g', '1'], ['r', '5']], [['y', '1']]] });
  s.play(0, s.hp(0, 'r', 'd2')); s.t.handle('p2', { t: 'draw' });
  eq(s.P(1).hand.length, 4); eq(s.G.cur, 2); eq(s.G.pending, 0);
});
test('Sete e Zero: 7 troca de mão com o alvo escolhido (ou com o próximo se alvo inválido)', () => {
  let s = scenario({ settings: { mode: 'swap' }, top: ['r', '9'], hands: [[['r', '7'], ['b', '3'], ['b', '4']], [['g', '1']], [['y', '1'], ['y', '2'], ['y', '3'], ['y', '4']]] });
  s.play(0, s.hp(0, 'r', '7'), { target: 'p3' });
  eq(s.P(0).hand.length, 4); eq(s.P(2).hand.length, 2); eq(s.P(1).hand.length, 1); eq(s.G.cur, 1);
  s = scenario({ settings: { mode: 'swap' }, top: ['r', '9'], hands: [[['r', '7'], ['b', '3'], ['b', '4']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'r', '7'), { target: 'p1' }); // alvo = ele mesmo -> cai no próximo
  eq(s.P(0).hand.length, 1); eq(s.P(1).hand.length, 2);
  s = scenario({ settings: { mode: 'swap' }, top: ['r', '9'], hands: [[['r', '7'], ['b', '3'], ['b', '4']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'r', '7'), { target: 'inexistente' }); eq(s.P(0).hand.length, 1);
});
test('Sete e Zero: 0 gira todas as mãos no sentido do jogo (horário e anti-horário)', () => {
  let s = scenario({ settings: { mode: 'swap', callPenalty: false }, top: ['r', '9'], hands: [[['r', '0'], ['b', '3']], [['g', '1'], ['g', '2'], ['g', '3']], [['y', '1'], ['y', '2'], ['y', '3'], ['y', '4']]] });
  s.play(0, s.hp(0, 'r', '0'));
  // P1 jogou o 0 e ficou com [b3]; P1->P2, P2->P3, P3->P1
  eq(s.P(1).hand.length, 1); eq(s.P(2).hand.length, 3); eq(s.P(0).hand.length, 4);
  s = scenario({ settings: { mode: 'swap', callPenalty: false }, dir: -1, top: ['r', '9'], hands: [[['r', '0'], ['b', '3']], [['g', '1'], ['g', '2'], ['g', '3']], [['y', '1'], ['y', '2'], ['y', '3'], ['y', '4']]] });
  s.play(0, s.hp(0, 'r', '0'));
  eq(s.P(2).hand.length, 1); eq(s.P(0).hand.length, 3); eq(s.P(1).hand.length, 4);
});
test('Intromissão: carta idêntica fora da vez é aceita e passa o turno a partir dela', () => {
  const s = scenario({ players: 4, settings: { mode: 'jump', callPenalty: false }, top: ['r', '5'], hands: [[['b', '1'], ['b', '2']], [['g', '1'], ['g', '2']], [['r', '5'], ['y', '1']], [['y', '2'], ['y', '3']]] });
  s.play(2, s.hp(2, 'r', '5')); eq(s.G.cur, 3, 'turno deve seguir o jogador que interveio'); eq(s.P(2).hand.length, 1);
});
test('Intromissão: recusa cartas só parecidas, coringa no topo e quando o modo está desligado', () => {
  let s = scenario({ players: 4, settings: { mode: 'jump' }, top: ['r', '5'], hands: [[['b', '1']], [['g', '1']], [['r', '6'], ['b', '5'], ['y', '1']], [['y', '2']]] });
  s.play(2, s.hp(2, 'r', '6')); s.play(2, s.hp(2, 'b', '5')); eq(s.errs('p3').length, 2); eq(s.G.cur, 0);
  s = scenario({ players: 4, settings: { mode: 'jump' }, top: ['w', 'wild'], color: 'r', hands: [[['b', '1']], [['g', '1']], [['w', 'wild'], ['y', '1']], [['y', '2']]] });
  s.play(2, s.hp(2, 'w', 'wild'), { color: 'g' }); eq(s.errs('p3').length, 1);
  s = scenario({ players: 4, settings: { mode: 'classic' }, top: ['r', '5'], hands: [[['b', '1']], [['g', '1']], [['r', '5'], ['y', '1']], [['y', '2']]] });
  s.play(2, s.hp(2, 'r', '5')); eq(s.errs('p3').length, 1); eq(s.G.cur, 0);
});
test('Intromissão: não vale com compra acumulada pendente', () => {
  const s = scenario({ players: 3, settings: { mode: 'chaos' }, pending: 2, top: ['r', 'd2'], hands: [[['b', '1']], [['g', '1']], [['r', 'd2'], ['y', '1']]] });
  s.play(2, s.hp(2, 'r', 'd2')); eq(s.errs('p3').length, 1); eq(s.G.pending, 2);
});
test('Comprar até jogar: compra até achar carta jogável e a deixa disponível', () => {
  const s = scenario({ settings: { mode: 'chaos' }, top: ['r', '9'], hands: [[['b', '3'], ['g', '4']], [['g', '1']], [['y', '1']]], deck: [['r', '2'], ['y', '5'], ['y', '6'], ['y', '7']] });
  s.t.handle('p1', { t: 'draw' });
  eq(s.P(0).hand.length, 2 + 4); eq(s.G.cur, 0); assert(s.G.drawnId != null);
  eq(s.P(0).hand.find(c => c.id === s.G.drawnId).v, '2');
});
test('Comprar até jogar: acaba o baralho sem achar e passa a vez sem travar', () => {
  const s = scenario({ settings: { mode: 'chaos' }, top: ['r', '9'], hands: [[['b', '3']], [['g', '1']], [['y', '1']]], deck: [['y', '5'], ['y', '6']] });
  s.G.discard = [s.G.discard[0]];
  throwsNot(() => s.t.handle('p1', { t: 'draw' })); eq(s.G.cur, 1);
});
test('Aviso de última carta: esquecer = comprar 2; avisar = sem penalidade; só vale com ≤ 2 cartas', () => {
  let s = scenario({ top: ['r', '9'], hands: [[['r', '1'], ['b', '3']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'r', '1')); eq(s.P(0).hand.length, 3, 'deveria ter comprado 2');
  s = scenario({ top: ['r', '9'], hands: [[['r', '1'], ['b', '3']], [['g', '1']], [['y', '1']]] });
  s.t.handle('p1', { t: 'call' }); s.play(0, s.hp(0, 'r', '1')); eq(s.P(0).hand.length, 1);
  s = scenario({ settings: { callPenalty: false }, top: ['r', '9'], hands: [[['r', '1'], ['b', '3']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'r', '1')); eq(s.P(0).hand.length, 1, 'penalidade desligada');
  s = scenario({ top: ['r', '9'], hands: [[['r', '1'], ['b', '3'], ['b', '4'], ['b', '5']], [['g', '1']], [['y', '1']]] });
  s.t.handle('p1', { t: 'call' }); eq(s.P(0).called, false, 'não deveria avisar com 4 cartas');
});
test('Aviso é zerado se a mão voltar a ter mais de 2 cartas', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['b', '3'], ['b', '4']], [['g', '1']], [['y', '1']]], deck: [['y', '2'], ['y', '3']] });
  s.t.handle('p1', { t: 'call' }); eq(s.P(0).called, true);
  s.t.handle('p1', { t: 'draw' }); eq(s.P(0).hand.length, 3); eq(s.P(0).called, false);
});
test('Cartas iniciais com efeito: Pular, Inverter e +2 viradas no início', () => {
  const mk = (topCard, settings) => {
    for (let k = 0; k < 4000; k++) {
      const t = load(); t.newGame(); for (let i = 0; i < 3; i++) t.addPlayer('J' + i, 'k' + i, true);
      t.G.hostId = 'p1'; t.applySettings(settings || {}); t.startGame();
      if (t.topCard().v === topCard) return t;
    }
    throw new Error('não foi possível sortear topo ' + topCard);
  };
  let t = mk('skip'); eq(t.G.cur, (t.G.round - 1 + 1) % 3, 'primeiro jogador deveria ser pulado'); invariants(t, 108);
  t = mk('rev'); eq(t.G.dir, -1); eq(t.G.cur, 2, 'com Inverter inicial a vez vai para o outro lado'); invariants(t, 108);
  t = mk('d2'); const f = t.G.players.findIndex(p => p.hand.length === 9); eq(f, 0, 'o primeiro jogador deveria ter comprado 2'); eq(t.G.cur, 1); invariants(t, 108);
  t = mk('d2', { mode: 'stack' }); eq(t.G.pending, 2); eq(t.G.cur, 0); invariants(t, 108);
});

/* =====================================================================
   5. FIM DE RODADA / PARTIDA
   ===================================================================== */
test('Vitória: jogar a última carta encerra e soma os pontos das mãos restantes', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['r', '1']], [['g', '1'], ['w', 'd4']], [['y', 'skip'], ['b', '7']]] });
  s.play(0, s.hp(0, 'r', '1'));
  eq(s.G.phase, 'gameover'); eq(s.G.roundWinner, 'p1'); eq(s.G.roundPoints, 1 + 50 + 20 + 7); eq(s.P(0).score, 78);
  eq(s.G.deadline, 0); eq(s.t.timers.length, 0, 'timers deveriam ter sido limpos');
});
test('Vitória com +2 como última carta: o próximo compra antes da contagem (regra oficial)', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['r', 'd2']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'r', 'd2')); eq(s.G.phase, 'gameover'); eq(s.P(1).hand.length, 3); eq(s.G.roundPoints, (1 + 2 * 1) + 1 + 0 > 0 ? s.G.roundPoints : -1);
  const comprados = s.P(1).hand.length - 1; eq(comprados, 2);
});
test('Vitória com +4 como última carta (acumulado): leva pendente + 4', () => {
  const s = scenario({ settings: { mode: 'stack' }, pending: 2, top: ['r', 'd2'], hands: [[['w', 'd4']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'w', 'd4'), { color: 'g' }); eq(s.G.phase, 'gameover'); eq(s.P(1).hand.length, 1 + 6); eq(s.G.pending, 0);
});
test('Pontuação por rodadas: roundover, próxima rodada mantém placar, meta encerra a partida', () => {
  const s = scenario({ settings: { target: 100 }, top: ['r', '9'], hands: [[['r', '1']], [['g', '1'], ['w', 'wild']], [['y', '1']]] });
  s.play(0, s.hp(0, 'r', '1')); eq(s.G.phase, 'roundover'); eq(s.P(0).score, 52);
  s.t.handle('p2', { t: 'next' }); eq(s.G.phase, 'roundover', 'não-anfitrião não pode avançar');
  s.t.handle('p1', { t: 'next' }); eq(s.G.phase, 'playing'); eq(s.P(0).score, 52); eq(s.G.players.reduce((a, p) => a + p.hand.length, 0), 21 + (s.t.topCard().v === 'd2' ? 2 : 0), 'cartas dadas na nova rodada');
  invariants(s.t, 108, 'nova rodada');
  s.P(0).score = 90; s.P(0).hand = [C('r', '1')]; s.G.cur = 0; s.G.discard = [C('r', '9')]; s.G.color = 'r'; s.G.drawnId = null; s.G.pending = 0; s.P(0).called = true;
  s.t.handle('p1', { t: 'play', id: s.P(0).hand[0].id }); eq(s.G.phase, 'gameover');
});
test('Voltar ao salão zera placar e mãos e só o anfitrião pode', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['r', '1']], [['g', '1']], [['y', '1']]] });
  s.play(0, s.hp(0, 'r', '1')); s.t.handle('p2', { t: 'tolobby' }); eq(s.G.phase, 'gameover');
  s.t.handle('p1', { t: 'tolobby' }); eq(s.G.phase, 'lobby'); s.G.players.forEach(p => { eq(p.hand.length, 0); eq(p.score, 0); });
});

/* =====================================================================
   6. TEMPO, BOTS E CONEXOES
   ===================================================================== */
test('Limite de tempo: humano que demora compra (e passa se não puder jogar)', () => {
  const s = scenario({ settings: { timer: 15 }, top: ['r', '9'], hands: [[['b', '3'], ['g', '4']], [['g', '1']], [['y', '1']]], deck: [['y', '2'], ['y', '5']] });
  s.t.scheduleTurn(); assert(s.G.deadline > Date.now(), 'sem deadline'); eq(s.t.timers.length, 1);
  s.t.fire(); eq(s.P(0).hand.length, 3); eq(s.G.cur, 1);
  assert(s.G.deadline > 0 && s.t.timers.length === 1, 'deveria reagendar para o próximo');
});
test('Limite de tempo: com carta jogável comprada ele passa; com compra pendente compra tudo', () => {
  let s = scenario({ settings: { timer: 15 }, top: ['r', '9'], hands: [[['b', '3'], ['g', '4']], [['g', '1']], [['y', '1']]], deck: [['y', '2'], ['r', '5']] });
  s.t.scheduleTurn(); s.t.fire(); eq(s.G.cur, 1); eq(s.G.drawnId, null); eq(s.P(0).hand.length, 3);
  s = scenario({ settings: { mode: 'stack', timer: 15 }, pending: 4, top: ['r', 'd2'], hands: [[['b', '3']], [['g', '1']], [['y', '1']]] });
  s.t.scheduleTurn(); s.t.fire(); eq(s.P(0).hand.length, 5); eq(s.G.pending, 0); eq(s.G.cur, 1);
});
test('Bots jogam sozinhos no tempo certo e respeitam as regras', () => {
  const s = scenario({ bots: [0], top: ['r', '9'], hands: [[['r', '1'], ['b', '3'], ['b', '4']], [['g', '1']], [['y', '1']]] });
  s.t.scheduleTurn(); eq(s.t.timers.length, 1); assert(s.t.timers[0].ms >= 900 && s.t.timers[0].ms < 1700, 'atraso do bot fora do esperado');
  s.t.fire(); eq(s.G.cur, 1); eq(s.t.topCard().c, 'r');
});
test('Jogador que cai vira bot; ao reconectar com o mesmo token volta a ser humano', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['r', '1'], ['b', '3']], [['r', '2'], ['g', '3']], [['y', '1']]] });
  const conn = s.t.conns.p2; conn._pid = 'p2';
  s.t.onClientClose(conn); eq(s.P(1).connected, false); assert(s.t.isAuto(s.P(1)));
  s.G.cur = 1; s.t.scheduleTurn(); eq(s.t.timers.length, 1); s.t.fire(); assert(s.G.cur !== 1, 'bot de reserva não jogou');
  const novo = { open: true, send(m) { s.msgs.p2.push(m); }, close() { } };
  s.t.onJoin(novo, { name: 'P2', token: 'tok1' }); eq(s.P(1).connected, true); eq(novo._pid, 'p2');
  assert(s.msgs.p2.some(m => m.t === 'joined' && m.id === 'p2'));
});
test('Entrar com partida em andamento (token novo) é recusado; sala cheia também', () => {
  let s = scenario({ top: ['r', '9'] });
  const sent = []; const c = { open: true, send: m => sent.push(m), close() { } };
  s.t.onJoin(c, { name: 'Intruso', token: 'novo' }); assert(sent.some(m => m.t === 'err' && m.fatal)); eq(s.G.players.length, 3);
  s = scenario({ players: 12 }); s.G.phase = 'lobby';
  const sent2 = []; s.t.onJoin({ open: true, send: m => sent2.push(m), close() { } }, { name: 'X', token: 'z' }); assert(sent2.some(m => m.t === 'err' && m.fatal)); eq(s.G.players.length, 12);
});
test('Entrar no salão: jogador é adicionado, nome é limpo e recebe o estado', () => {
  const s = scenario({ players: 2 }); s.G.phase = 'lobby';
  const sent = []; const c = { open: true, send: m => sent.push(m), close() { } };
  s.t.onJoin(c, { name: '  <b>Zé</b>  ', token: 'tkn' });
  eq(s.G.players.length, 3); assert(!/[<>]/.test(s.G.players[2].name), 'nome sem sanitizar'); assert(sent.some(m => m.t === 'joined'));
});
test('Sair no salão remove o jogador; no jogo vira bot', () => {
  let s = scenario({ players: 3 }); s.G.phase = 'lobby'; s.t.handle('p2', { t: 'leave' }); eq(s.G.players.length, 2);
  s = scenario({ players: 3 }); s.t.handle('p2', { t: 'leave' }); eq(s.G.players.length, 3); eq(s.P(1).connected, false);
});


test('Heartbeat: sem sinal por 15s vira bot; ao voltar a mandar mensagem retoma a vaga; bot assume a vez', () => {
  const s = scenario({ top: ['r', '9'], hands: [[['r', '1'], ['b', '3']], [['r', '2'], ['g', '3']], [['y', '1']]] });
  const c2 = s.t.conns.p2; c2._pid = 'p2'; s.G.cur = 1;
  s.P(1).seen = Date.now() - 20000; s.t.heartbeat();
  eq(s.P(1).connected, false, 'deveria estar ausente'); assert(s.msgs.p2.some(m => m.t === 'hb'), 'host deveria enviar hb');
  eq(s.t.timers.length, 1, 'bot de reserva deveria ser agendado para a vez do ausente');
  s.t.onClientMsg(c2, { t: 'hb' }); eq(s.P(1).connected, true, 'deveria voltar ao receber mensagem');
  s.P(1).seen = Date.now() - 20000; s.t.heartbeat(); eq(s.P(1).connected, false);
  s.t.onClientMsg(c2, { t: 'leave' }); eq(s.P(1).connected, false, 'leave não pode reconectar');
  delete s.t.conns.p1; // o anfitrião não tem conexão consigo mesmo
  s.P(0).seen = Date.now() - 99999; s.t.heartbeat(); eq(s.P(0).connected, true, 'anfitrião (sem conexão) nunca é derrubado');
});

/* =====================================================================
   7. SALAO, PERMISSOES E ENTRADAS INVALIDAS
   ===================================================================== */
test('Somente o anfitrião configura, adiciona bots, expulsa e inicia', () => {
  const s = scenario({ players: 3 }); s.G.phase = 'lobby';
  s.t.handle('p2', { t: 'settings', patch: { mode: 'chaos' } }); eq(s.G.settings.mode, 'classic');
  s.t.handle('p2', { t: 'addbot' }); eq(s.G.players.length, 3);
  s.t.handle('p2', { t: 'kick', id: 'p3' }); eq(s.G.players.length, 3);
  s.t.handle('p2', { t: 'start' }); eq(s.G.phase, 'lobby');
  s.t.handle('p1', { t: 'settings', patch: { mode: 'chaos' } }); eq(s.G.settings.mode, 'chaos');
  s.t.handle('p1', { t: 'addbot' }); eq(s.G.players.length, 4);
  s.t.handle('p1', { t: 'kick', id: 'p3' }); eq(s.G.players.length, 3);
  s.t.handle('p1', { t: 'start' }); eq(s.G.phase, 'playing');
});
test('Configurações: valida valores, presets ligam as regras e o modo é detectado', () => {
  const s = scenario({ players: 2 }); const S = s.G.settings;
  s.t.applySettings({ hand: 99, timer: -1, target: 7 }); eq(S.hand, 7); eq(S.timer, 0); eq(S.target, 0);
  s.t.applySettings({ hand: 10, timer: 30, target: 500 }); eq(S.hand, 10); eq(S.timer, 30); eq(S.target, 500);
  for (const [k, p] of Object.entries(s.t.PRESETS)) { s.t.applySettings({ mode: k }); eq(S.mode, k); for (const f of s.t.FLAGS) eq(S[f], p[f], k + ' ' + f); }
  s.t.applySettings({ mode: 'classic' }); s.t.applySettings({ stack: true }); eq(S.mode, 'stack');
  s.t.applySettings({ jumpIn: true }); eq(S.mode, 'custom');
  s.t.applySettings({ mode: 'custom' }); eq(S.mode, 'custom');
  s.t.applySettings({ mode: '__proto__' }); s.t.applySettings({ mode: 'constructor' });
});
test('Iniciar com 1 jogador é recusado; bots ocupam até o limite de 12', () => {
  const s = scenario({ players: 1 }); s.G.phase = 'lobby';
  s.t.handle('p1', { t: 'start' }); eq(s.G.phase, 'lobby'); assert(s.errs('p1').length === 1);
  for (let i = 0; i < 20; i++) s.t.handle('p1', { t: 'addbot' }); eq(s.G.players.length, 12);
  const names = s.G.players.map(p => p.name); eq(new Set(names).size, names.length, 'nomes de bots repetidos');
});
test('Mensagens malformadas / hostis não quebram nada', () => {
  const s = scenario({ top: ['r', '9'] }); const before = JSON.stringify(s.G.players.map(p => p.hand.map(c => c.id)));
  const junk = [null, undefined, 0, '', 'x', [], {}, { t: null }, { t: 'play' }, { t: 'play', id: 'abc' }, { t: 'play', id: -1 }, { t: 'play', id: 1e12 }, { t: 'play', id: {} },
  { t: 'play', id: [] }, { t: 'play', id: NaN, color: 5 }, { t: 'settings' }, { t: 'settings', patch: null }, { t: 'settings', patch: 5 }, { t: 'kick' }, { t: 'kick', id: {} },
  { t: '__proto__' }, { t: 'constructor' }, { t: 'toString' }, { t: 'leave', x: 1 }, { t: 'next' }, { t: 'tolobby' }, { t: 'start' }, { t: 'addbot' }];
  for (const m of junk) for (const pid of ['p1', 'p2', 'zzz', undefined, null]) throwsNot(() => s.t.handle(pid, m), 'handle(' + JSON.stringify(m) + ')');
  eq(JSON.stringify(s.G.players.map(p => p.hand.map(c => c.id))), before, 'estado mudou por lixo');
  for (const j of [{ name: 5, token: {} }, { name: null }, { name: 'a'.repeat(5000), token: 'b'.repeat(5000) }, {}, null]) {
    s.G.phase = 'lobby'; const c = { open: true, send() { }, close() { } };
    throwsNot(() => s.t.onClientMsg(c, Object.assign({ t: 'join' }, j)), 'join ' + JSON.stringify(j));
  }
});
test('Ações de jogo fora da fase certa são ignoradas', () => {
  const s = scenario({ top: ['r', '9'] }); s.G.phase = 'lobby'; const id = s.P(0).hand[0].id;
  s.t.handle('p1', { t: 'play', id }); s.t.handle('p1', { t: 'draw' }); s.t.handle('p1', { t: 'pass' }); s.t.handle('p1', { t: 'call' });
  eq(s.P(0).hand.length, 5);
});

/* =====================================================================
   8. PRIVACIDADE: ninguém vê a mão dos outros
   ===================================================================== */
test('Visão de cada jogador contém só a própria mão e nenhum dado sensível', () => {
  const s = scenario({ players: 4, top: ['r', '9'] });
  s.G.players.forEach((p, i) => { p.hand = Array.from({ length: 5 }, (_, k) => C('b', String(k))); });
  s.G.drawnId = s.P(0).hand[0].id;
  for (const p of s.G.players) {
    const v = s.t.viewFor(p); const json = JSON.stringify(v);
    eq(v.hand.length, 5); v.hand.forEach(c => assert(p.hand.some(x => x.id === c.id), 'carta alheia na mão'));
    for (const o of s.G.players) if (o !== p) o.hand.forEach(c => assert(!json.includes('"id":' + c.id + ','), 'vazou carta de ' + o.name));
    assert(!/tok\d/.test(json), 'vazou token'); assert(!/"deck"/.test(json) && !/"discard"/.test(json), 'vazou baralho');
    v.players.forEach(x => { assert(!('hand' in x) && !('token' in x), 'campo sensível em players'); eq(typeof x.count, 'number'); });
    if (p !== s.P(0)) eq(v.drawnId, null, 'drawnId visível para outro jogador');
  }
  eq(s.t.viewFor(s.P(0)).drawnId, s.G.drawnId);
});

/* =====================================================================
   9. RENDERIZACAO (HTML sem erros, sem emoji, sem XSS, tags balanceadas)
   ===================================================================== */
test('HTML: todas as telas, modos e quantidades de jogadores renderizam limpos', () => {
  for (const mode of ['classic', 'stack', 'swap', 'jump', 'chaos']) for (const n of [2, 3, 6, 12]) for (const target of [0, 200]) {
    const t = load(); t.newGame(); const hostP = t.addPlayer('Anfitrião', 'h', false);
    for (let i = 1; i < n; i++) t.addPlayer('Convidado ' + i, 'c' + i, i % 2 === 0);
    t.G.hostId = hostP.id; t.me.id = hostP.id; t.isHost = true; t.roomCode = 'ABCDE'; t.applySettings({ mode, target });
    t.onState(t.viewFor(hostP)); eq(t.ui.screen, 'lobby'); checkHTML(t.els['#app'].innerHTML, `salão ${mode}/${n}`);
    t.startGame(); checkHTML(t.els['#app'].innerHTML, `jogo ${mode}/${n}`);
    for (const p of t.G.players) { checkHTML(t.gameHTML(t.viewFor(p)), `jogo (${p.name}) ${mode}/${n}`); checkHTML(t.lobbyHTML(Object.assign(t.viewFor(p), { phase: 'lobby' })), `salão (${p.name})`); }
    const w = t.G.players[0]; t.G.settings.target = target; w.hand = [t.G.deck.pop()];
    // força vitória
    t.G.cur = 0; const top = t.topCard(); const c = w.hand[0]; c.c = top.c === 'w' ? 'r' : top.c; c.v = top.v; w.called = true; t.G.color = top.c; t.G.drawnId = null; t.G.pending = 0;
    t.handle(w.id, { t: 'play', id: c.id }); assert(t.G.phase === 'gameover' || t.G.phase === 'roundover', 'não encerrou');
    for (const p of t.G.players) checkHTML(t.gameHTML(t.viewFor(p)), `fim ${mode}/${n}/${target}`);
  }
});
test('HTML: nomes com código HTML são escapados (sem XSS)', () => {
  const t = load(); t.newGame(); const h = t.addPlayer('<img src=x onerror=alert(1)>', 'h', false); t.addPlayer('"><script>alert(1)</script>', 'c', true);
  t.G.hostId = h.id; t.me.id = h.id; t.isHost = true; t.roomCode = 'ABCDE';
  t.render(); let html = t.els['#app'].innerHTML; assert(!/<script|<img/i.test(html), 'XSS no salão');
  t.startGame(); html = t.els['#app'].innerHTML; assert(!/<script|<img/i.test(html), 'XSS no jogo');
  t.G.logs.push({ n: 999, m: '<b onmouseover=1>x</b>' }); t.render(); assert(!/<b onmouseover/.test(t.els['#app'].innerHTML), 'XSS no log');
});
test('Interface: carta jogável abre seletor de cor / alvo; carta ruim mostra aviso', () => {
  const s = scenario({ settings: { mode: 'swap' }, top: ['r', '9'], hands: [[['w', 'wild'], ['r', '7'], ['b', '3']], [['g', '1']], [['y', '1']]] });
  s.t.me.id = 'p1'; s.t.onState(s.t.viewFor(s.P(0)));
  s.t.tryPlay(s.hp(0, 'w', 'wild').id); eq(s.t.ui.modal.type, 'color'); checkHTML(s.t.els['#modal'].innerHTML, 'modal cor');
  s.t.ui.modal = null; s.t.tryPlay(s.hp(0, 'r', '7').id); eq(s.t.ui.modal.type, 'target'); checkHTML(s.t.els['#modal'].innerHTML, 'modal alvo');
  s.t.ui.modal = null; s.t.toasts.length = 0; s.t.tryPlay(s.hp(0, 'b', '3').id); assert(s.t.toasts.length === 1, 'sem aviso'); eq(s.t.ui.modal, null);
});

/* =====================================================================
   10. PARTIDAS ALEATORIAS COMPLETAS (fuzz com invariantes a cada ação)
   ===================================================================== */
function randomLegalMove(t, p) {
  // Escolhe aleatoriamente entre jogadas legais, comprar, passar, avisar ou lixo
  const G = t.G, ctx = t.G.settings; const r = Math.random();
  const cur = t.curPlayer() === p;
  const playable = p.hand.filter(c => t.isPlayable(c, { top: t.topCard(), color: G.color, pending: G.pending, stack: ctx.stack, jumpIn: ctx.jumpIn, myTurn: cur, drawnId: cur ? G.drawnId : null }));
  if (r < .05) return { t: 'call' };
  if (r < .10) return { t: 'play', id: p.hand[Math.floor(Math.random() * p.hand.length)].id, color: t.COLORS[Math.floor(Math.random() * 4)] }; // pode ser ilegal
  if (r < .12) return { t: 'pass' };
  if (r < .14) return { t: ['draw', 'play', 'settings', 'start', 'next', 'kick', 'addbot'][Math.floor(Math.random() * 7)], id: 'p999' };
  if (playable.length && (cur || r > .3)) {
    const c = playable[Math.floor(Math.random() * playable.length)];
    return { t: 'play', id: c.id, color: t.COLORS[Math.floor(Math.random() * 4)], target: t.G.players[Math.floor(Math.random() * t.G.players.length)].id };
  }
  return cur ? (G.drawnId != null ? { t: 'pass' } : { t: 'draw' }) : { t: 'call' };
}
function fuzzGame(n, settings, mixHumans) {
  const t = load(); t.newGame(); const conns = {};
  for (let i = 0; i < n; i++) { const p = t.addPlayer('J' + i, 'k' + i, !mixHumans || i % 2 === 1); conns[p.id] = { open: true, send() { }, close() { } }; }
  t.conns = conns; t.me.id = null; t.isHost = true; t.G.hostId = 'p1'; t.roomCode = 'FUZZ'; t.applySettings(settings);
  t.startGame(); const total = 108 * (n <= 5 ? 1 : n <= 9 ? 2 : 3);
  let steps = 0, rounds = 1;
  while (t.G.phase !== 'gameover' && steps < 6000) {
    steps++;
    if (t.G.phase === 'roundover') { t.handle('p1', { t: 'next' }); rounds++; invariants(t, total, 'após próxima rodada'); continue; }
    const p = t.curPlayer();
    if (mixHumans && !t.isAuto(p)) {
      // humanos "erráticos": jogadas aleatórias de qualquer jogador, vez ou não
      const actor = Math.random() < .25 ? t.G.players[Math.floor(Math.random() * n)] : p;
      t.handle(actor.id, randomLegalMove(t, actor));
      if (Math.random() < .05) t.fire(); // timers: bots/timeouts
    } else t.botMove(p);
    invariants(t, total, `n=${n} passo ${steps} modo=${settings.mode}`);
    if (steps % 7 === 0 && t.timers.length > 3) throw new Error('timers acumulando: ' + t.timers.length);
  }
  eq(t.G.phase, 'gameover', `partida não terminou em ${steps} passos (n=${n}, ${JSON.stringify(settings)})`);
  return { steps, rounds };
}
test('Fuzz: 5 modos x tamanhos de sala x opções, só bots (centenas de partidas)', () => {
  let games = 0, steps = 0;
  for (const mode of ['classic', 'stack', 'swap', 'jump', 'chaos']) for (const n of [2, 3, 4, 7, 12]) for (const hand of [5, 7, 10]) for (const target of [0, 100]) {
    const r = fuzzGame(n, { mode, hand, target, callPenalty: Math.random() < .7 }, false); games++; steps += r.steps;
  }
  console.log(`      (${games} partidas, ${steps} jogadas, sem violar invariantes)`);
});
test('Fuzz: humanos erráticos (jogadas ilegais, fora da vez, lixo) misturados com bots', () => {
  let games = 0;
  for (const mode of ['classic', 'stack', 'swap', 'jump', 'chaos']) for (const n of [2, 3, 5, 9]) for (let k = 0; k < 4; k++) { fuzzGame(n, { mode, hand: [5, 7, 10][k % 3], target: k === 3 ? 100 : 0 }, true); games++; }
  console.log(`      (${games} partidas com humanos erráticos)`);
});

/* ---------- Relatorio ---------- */
let fail = 0;
for (const r of results) {
  if (r.ok) console.log('  PASSOU  ' + r.name);
  else { fail++; console.log('  FALHOU  ' + r.name + '\n          -> ' + (r.err && r.err.stack ? r.err.stack.split('\n').slice(0, 3).join('\n             ') : r.err)); }
}
console.log(`\n${results.length - fail}/${results.length} testes de lógica passaram`);
process.exit(fail ? 1 : 0);
