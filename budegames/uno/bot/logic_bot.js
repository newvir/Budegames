'use strict';
/* Bot de LÓGICA do Quatro Cores (complementar aos testes que já vêm no projeto).
   Uso: node logic_bot.js caminho/para/game.js [partidas]
   - Cenários dirigidos a pontos que os testes originais não cobrem.
   - Fuzz com MODELO DE REFERÊNCIA: antes de cada ação o bot calcula, por conta própria,
     o que as regras mandam acontecer (próximo jogador, sentido, compra pendente, tamanho
     das mãos, cor) e compara com o que o jogo fez. */
const vm = require('vm'), fs = require('fs');
const FILE = process.argv[2] || 'game.js';
const GAMES = +(process.argv[3] || 3000);
const SRC = fs.readFileSync(FILE, 'utf8');

function load() {
  const timers = []; let tid = 0; const toasts = [];
  const el = () => ({ innerHTML: '', textContent: '', className: '', style: {}, dataset: {}, children: [], firstElementChild: null,
    classList: { add() { }, remove() { }, contains() { return false; } }, appendChild(c) { toasts.push(c.textContent); }, remove() { } });
  const els = { '#app': el(), '#modal': el(), '#toasts': el() };
  const ctx = {
    console, Math, Date, JSON, Object, Array, String, Number, Promise, RegExp, Error, Set, Map, parseInt, parseFloat, isNaN,
    setTimeout: (f, ms) => { const t = { id: ++tid, f, ms }; timers.push(t); return t.id; },
    clearTimeout: id => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); },
    setInterval: () => 0,
    document: { querySelector: s => els[s] || null, addEventListener() { }, createElement: () => ({ textContent: '', className: '', remove() { }, style: {} }),
      body: { classList: { add() { }, remove() { }, contains() { return false; } } } },
    localStorage: { getItem: () => null, setItem() { } }, sessionStorage: { getItem: () => null, setItem() { } },
    location: { hash: '', href: 'http://x/', pathname: '/' }, history: { replaceState() { } }, navigator: {}
  };
  vm.createContext(ctx);
  vm.runInContext(SRC + `;globalThis.__t={get G(){return G},set G(v){G=v},me,set isHost(v){isHost=v},set conns(v){conns=v},get conns(){return conns},
    newGame,addPlayer,applySettings,startGame,startRound,handle,viewFor,gameHTML,lobbyHTML,endHTML,isPlayable,curPlayer,botMove,onTimeout,
    onClientMsg,onClientClose,dropPlayer,toLobby,onJoin,handValue};`, ctx, { filename: 'game.js' });
  const t = ctx.__t; t.timers = timers; t.toasts = toasts;
  t.fireOne = () => { const x = timers.shift(); if (x) x.f(); return !!x; };
  return t;
}

/* ---------- registro de achados ---------- */
const findings = new Map();
function report(key, msg, example) {
  if (!findings.has(key)) findings.set(key, { msg, count: 0, example });
  findings.get(key).count++;
}
const ok = [];
function check(name, fn) { try { const r = fn(); ok.push([name, r === undefined ? true : r]); } catch (e) { report('EXC:' + name, 'Exceção no cenário "' + name + '": ' + e.message, e.stack.split('\n').slice(0, 3).join(' | ')); } }

/* ---------- montagem de cenário ---------- */
let cid = 5000; const C = (c, v) => ({ id: ++cid, c, v });
function room(n, settings, bots) {
  const t = load(); t.newGame();
  const sent = {}; const conns = {};
  for (let i = 0; i < n; i++) {
    const p = t.addPlayer('P' + (i + 1), 'tok' + i, bots ? bots(i) : false);
    sent[p.id] = []; conns[p.id] = { open: true, _pid: p.id, send: m => sent[p.id].push(m), close() { } };
  }
  t.conns = conns; t.isHost = true; t.me.id = null; t.G.hostId = 'p1';
  t.applySettings(settings || {});
  return { t, G: t.G, sent, conns, P: i => t.G.players[i] };
}
function fixed(r, hands, top, o = {}) {
  const G = r.G; G.phase = 'playing'; G.round = 1;
  hands.forEach((h, i) => { G.players[i].hand = h.map(x => C(...x)); G.players[i].called = false; });
  const tp = C(...top); G.discard = [tp]; G.color = o.color || tp.c;
  G.deck = Array.from({ length: 60 }, (_, i) => C(['b', 'g', 'y'][i % 3], String(1 + i % 8)));
  G.cur = o.cur || 0; G.dir = o.dir || 1; G.pending = o.pending || 0; G.drawnId = null;
}
const find = (p, c, v) => p.hand.find(x => x.c === c && x.v === v);

/* ================= CENÁRIOS DIRIGIDOS ================= */

check('7 com a penúltima carta sem avisar: quem esqueceu deve levar a multa', () => {
  const r = room(3, { mode: 'swap', callPenalty: true });
  fixed(r, [[['r', '7'], ['b', '1']], [['g', '1'], ['g', '2'], ['g', '3'], ['g', '4'], ['g', '5']], [['y', '1'], ['y', '2']]], ['r', '2']);
  const p1 = r.P(0), p2 = r.P(1);
  r.t.handle('p1', { t: 'play', id: find(p1, 'r', '7').id, target: 'p2' });
  // Correto: P1 esqueceu -> P1 compra 2. Depois da troca P1 fica com a mão de P2 (5) e P2 com a carta de P1.
  // Se a multa entra antes da troca, P2 recebe 3 cartas (a carta de P1 + a multa) e P1 escapa.
  if (p2.hand.length !== 1) report('PEN7', 'Multa de "última carta" é aplicada ANTES da troca do 7: quem esqueceu de avisar passa a multa para o alvo da troca (e escapa dela).',
    `P1 (2 cartas, não avisou) joga 7 e troca com P2 (5 cartas): P1 ficou com ${p1.hand.length}, P2 com ${p2.hand.length}. Esperado: P1 7 (5+2), P2 1.`);
});
check('0 com a penúltima carta sem avisar: multa deve ficar com quem esqueceu', () => {
  const r = room(3, { mode: 'swap', callPenalty: true });
  fixed(r, [[['r', '0'], ['b', '1']], [['g', '1'], ['g', '2'], ['g', '3']], [['y', '1'], ['y', '2'], ['y', '3'], ['y', '4']]], ['r', '2']);
  r.t.handle('p1', { t: 'play', id: find(r.P(0), 'r', '0').id });
  // Mãos giram no sentido do jogo: P2 recebe a mão de P1. Correto: P2 com 1 carta.
  if (r.P(1).hand.length !== 1) report('PEN0', 'Mesma falha com o 0 (girar mãos): a multa de 2 cartas vai junto com a mão para o vizinho.',
    `P1 (2 cartas, não avisou) joga 0: P2 recebeu ${r.P(1).hand.length} cartas (esperado 1); P1 ficou com ${r.P(0).hand.length}.`);
});
check('Cliente que sai no meio da partida: log não pode duplicar', () => {
  const r = room(3, {});
  fixed(r, [[['r', '1'], ['r', '2']], [['g', '1'], ['g', '2']], [['y', '1'], ['y', '2']]], ['r', '9']);
  const conn = r.conns.p2;
  r.t.onClientMsg(conn, { t: 'leave' });
  r.t.onClientClose(conn);
  const n = r.G.logs.filter(l => /P2 saiu/.test(l.m)).length;
  if (n > 1) report('DUPLOG', 'Quando um jogador clica em Sair durante a partida, o aviso "X saiu. Um bot assumiu o lugar." aparece 2 vezes (mensagem "leave" + fechamento da conexão).', `log com ${n} linhas "P2 saiu"`);
});
check('Voltar ao salão com jogador desconectado', () => {
  const r = room(4, {});
  fixed(r, [[['r', '1']], [['g', '1']], [['y', '1']], [['b', '1']]], ['r', '9']);
  r.t.dropPlayer(r.P(2)); // P3 caiu
  r.t.handle('p1', { t: 'play', id: r.P(0).hand[0].id }); // P1 vence
  r.t.handle('p1', { t: 'tolobby' });
  const ghost = r.G.players.find(p => p.name === 'P3');
  const v = r.t.viewFor(r.P(0));
  const html = r.t.lobbyHTML(Object.assign(v, { me: 'p1' }));
  if (ghost && !ghost.connected) report('GHOST', 'Jogador que caiu durante a partida continua na lista do salão depois de "Voltar ao salão", sem nenhum aviso de desconectado, ocupa vaga e na próxima partida é jogado por bot como se fosse humano (sem ícone de robô).',
    `P3 desconectado segue em G.players (connected=false). Salão mostra ${(html.match(/class="pl /g) || []).length} jogadores, nenhum marcado como ausente: ${/away|plug/.test(html) ? 'marcado' : 'não marcado'}.`);
});
check('Escolher "Personalizado" no seletor de modo', () => {
  const r = room(2, { mode: 'stack' });
  const html = r.t.lobbyHTML(Object.assign(r.t.viewFor(r.P(0)), { me: 'p1' }));
  r.t.handle('p1', { t: 'settings', patch: { mode: 'custom' } });
  if (/value="custom"/.test(html) && r.G.settings.mode !== 'custom') report('CUSTOM', 'A opção "Personalizado" no seletor de modo não faz nada: o seletor volta sozinho para o modo anterior (só dá para chegar em Personalizado mexendo nas chaves).', `após escolher custom, mode=${r.G.settings.mode}`);
});
check('+4 jogável mesmo tendo carta da cor (regra oficial proíbe)', () => {
  const r = room(2, {});
  fixed(r, [[['w', 'd4'], ['r', '5'], ['b', '1']], [['g', '1'], ['g', '2']]], ['r', '9']);
  const okPlay = r.t.isPlayable(find(r.P(0), 'w', 'd4'), { top: r.G.discard[0], color: 'r', pending: 0, myTurn: true, drawnId: null });
  if (okPlay && process.env.REGRAS) report('D4RULE', 'Regra: o +4 pode ser jogado mesmo tendo carta da cor atual (no UNO oficial só vale sem carta da cor, ou com desafio). Se for regra da casa, vale avisar na descrição do Clássico.', 'mão: +4, 5 vermelho; cor ativa vermelho -> +4 aceito');
});
check('Acumulado: +2 por cima de +4 de outra cor', () => {
  const r = room(3, { mode: 'stack' });
  fixed(r, [[['w', 'd4'], ['r', '5']], [['g', 'd2'], ['g', '2']], [['y', '1'], ['y', '2']]], ['r', '9']);
  r.t.handle('p1', { t: 'play', id: find(r.P(0), 'w', 'd4').id, color: 'b' });
  r.t.handle('p2', { t: 'play', id: find(r.P(1), 'g', 'd2').id });
  if (r.G.pending === 6 && process.env.REGRAS) report('D2ONd4', 'Regra (Acumulado): +2 de qualquer cor pode ser empilhado em cima de um +4 (a maioria das variantes só permite +4 sobre +4, ou +2 da cor escolhida). E a cor ativa muda para a do +2.', `+4 (azul escolhido) seguido de +2 verde: pendente=${r.G.pending}, cor=${r.G.color}`);
});
check('Inverter como carta inicial (3+ jogadores)', () => {
  const r = room(4, {});
  const t = r.t;
  // força carta inicial = inverter
  let tries = 0;
  do { t.startGame(); tries++; } while (r.G.discard[0].v !== 'rev' && tries < 3000);
  if (r.G.discard[0].v === 'rev') {
    // regra oficial: quem distribui joga primeiro e o jogo vai para a direita; aqui quem ia abrir continua abrindo
    if (r.G.cur === 0) report('STARTREV', 'Regra: Inverter virado no início só troca o sentido; quem ia abrir continua abrindo. No oficial, a vez vai para o outro lado (o "carteador" joga primeiro). Diferença pequena, só para registro.', 'cur=0 dir=-1');
  }
});
check('Intromissão: cartas trocadas por 7 não carregam aviso antigo', () => {
  const r = room(3, { mode: 'swap', callPenalty: true });
  fixed(r, [[['r', '7'], ['b', '1'], ['b', '2']], [['g', '1'], ['g', '2']], [['y', '1'], ['y', '2'], ['y', '3']]], ['r', '2']);
  r.t.handle('p2', { t: 'call' }); // P2 avisou com 2 cartas
  r.t.handle('p1', { t: 'play', id: find(r.P(0), 'r', '7').id, target: 'p2' }); // P1 fica com as 2 de P2, P2 fica com 2 de P1
  if (r.P(0).called === false && r.P(1).called === true && r.P(1).hand.length === 2) report('CALLSTALE', 'Aviso de "última carta" fica preso à pessoa e não à mão: depois de um 7, quem recebe uma mão de 2 cartas que já tinha sido avisada não está avisado, e quem ficou com outra mão de 2 continua "avisado" sem ter avisado nada.', 'P2 avisou, P1 trocou com P2: P2.called=true com a mão nova; P1.called=false');
});
check('Sem cartas em lugar nenhum (baralho e descarte esgotados) – o jogo termina?', () => {
  const r = room(2, { mode: 'chaos' }, () => true);
  fixed(r, [[['r', '1'], ['r', '2'], ['r', '3']], [['g', '1'], ['g', '2'], ['g', '3']]], ['b', '9']);
  r.G.deck = []; // ninguém pode jogar nem comprar
  r.t.botMove(r.G.players[r.G.cur]);
  let steps = 0; while (r.G.phase === 'playing' && steps < 2000 && r.t.fireOne()) steps++;
  if (r.G.phase === 'playing') report('STALE', 'Partida pode travar para sempre: se ninguém tem carta jogável e o baralho e o descarte acabaram, os jogadores só passam a vez infinitamente (não há empate nem fim de rodada). Raro, mas possível com 2 jogadores + "comprar até jogar".', `após ${steps} jogadas de bot a rodada continua; mãos ${r.P(0).hand.length} e ${r.P(1).hand.length}`);
});

/* ================= FUZZ COM MODELO DE REFERÊNCIA ================= */
const MODES = ['classic', 'stack', 'swap', 'jump', 'chaos'];
const total = G => G.deck.length + G.discard.length + G.players.reduce((a, p) => a + p.hand.length, 0);
function legal(card, S, pIdx) {
  const top = S.top, myTurn = S.cur === pIdx;
  if (myTurn) {
    if (S.drawnId != null) return card.id === S.drawnId;
    if (S.pending > 0) return S.stack && (card.v === 'd2' || card.v === 'd4');
    return card.c === 'w' || card.c === S.color || card.v === top.v;
  }
  return S.jumpIn && !S.pending && top.c !== 'w' && card.c === top.c && card.v === top.v;
}
function snap(G) {
  return { cur: G.cur, dir: G.dir, pending: G.pending, color: G.color, top: G.discard[G.discard.length - 1], drawnId: G.drawnId,
    stack: G.settings.stack, jumpIn: G.settings.jumpIn, hands: G.players.map(p => p.hand.length), called: G.players.map(p => p.called),
    handIds: G.players.map(p => p.hand.map(c => c.id).sort((a, b) => a - b).join(',')), phase: G.phase, deck: G.deck.length, disc: G.discard.length };
}
const mod = (a, n) => ((a % n) + n) % n;
function expectPlay(S, G, pIdx, card, msg) {
  // devolve lista de discrepâncias entre o esperado e o real
  const n = S.hands.length, out = [], s = G.settings;
  const handAfter = S.hands[pIdx] - 1;
  if (handAfter === 0) { if (G.phase === 'playing') out.push('jogou a última carta e a rodada não acabou'); return out; }
  let dir = S.dir, adv = 1;
  const v = card.v;
  if (v === 'skip') adv = 2;
  else if (v === 'rev') { dir = -dir; if (n === 2) adv = 2; }
  else if ((v === 'd2' || v === 'd4') && !s.stack) adv = 2;
  const expCur = mod(pIdx + dir * adv, n);
  if (G.cur !== expCur) out.push(`próximo jogador errado depois de ${v}: esperado índice ${expCur}, veio ${G.cur}`);
  if (G.dir !== dir) out.push('sentido errado depois de ' + v);
  const expPend = (s.stack && (v === 'd2' || v === 'd4')) ? S.pending + (v === 'd2' ? 2 : 4) : (s.stack ? S.pending : 0);
  if (G.pending !== expPend) out.push(`compra pendente errada: esperado ${expPend}, veio ${G.pending}`);
  const expColor = card.c === 'w' ? msg.color : card.c;
  if (G.color !== expColor) out.push('cor ativa errada');
  if (G.drawnId != null) out.push('drawnId não foi limpo após jogar');
  return out;
}

const stats = { games: 0, actions: 0, plays: 0, jumpins: 0, draws: 0, timeouts: 0, drops: 0, rejoins: 0, html: 0, finished: 0, stuck: 0, maxHand: 0, longest: 0 };
function fuzzGame(gi) {
  const n = 2 + (gi % 11);
  const mode = MODES[gi % 5];
  const humans = new Set(); for (let i = 0; i < n; i++) if (Math.random() < 0.6) humans.add(i);
  const r = room(n, { mode, callPenalty: Math.random() < .7, hand: [5, 7, 10][gi % 3], timer: Math.random() < .3 ? 15 : 0, target: Math.random() < .3 ? 100 : 0 }, i => !humans.has(i));
  const { t, G } = r;
  t.startGame();
  const TOT = total(G);
  let steps = 0;
  const ctxLabel = () => `partida #${gi} (${n} jog., modo ${mode}, mão ${G.settings.hand})`;
  while (steps < 4000) {
    steps++; stats.actions++;
    if (G.phase === 'roundover') { t.handle('p1', { t: 'next' }); continue; }
    if (G.phase !== 'playing') break;
    if (total(G) !== TOT) { report('CARDS', 'Cartas somem ou aparecem do nada', ctxLabel() + `: total ${total(G)} != ${TOT}`); break; }
    const ids = new Set(); let dup = false; [G.deck, G.discard, ...G.players.map(p => p.hand)].forEach(a => a.forEach(c => { if (ids.has(c.id)) dup = true; ids.add(c.id); }));
    if (dup) { report('DUP', 'Carta duplicada (mesmo id em dois lugares)', ctxLabel()); break; }
    if (!['r', 'y', 'g', 'b'].includes(G.color)) report('COLOR', 'Cor ativa inválida', ctxLabel() + ' cor=' + G.color);
    if (G.pending && !G.settings.stack) report('PENDNS', 'Compra pendente sem modo Acumulado', ctxLabel());
    stats.maxHand = Math.max(stats.maxHand, ...G.players.map(p => p.hand.length));
    // render de todas as visões
    if (steps % 7 === 0) for (const p of G.players) {
      const v = t.viewFor(p); stats.html++;
      if (v.hand !== p.hand && JSON.stringify(v.hand) !== JSON.stringify(p.hand)) report('VIEW', 'visão com mão errada', ctxLabel());
      if (JSON.stringify(v).includes('tok')) report('LEAK', 'Visão vaza token de outro jogador', ctxLabel());
      let html; try { html = t.gameHTML(Object.assign({}, v)); } catch (e) { report('RENDER', 'Exceção ao desenhar a mesa: ' + e.message, ctxLabel()); continue; }
      if (/undefined|NaN|\[object/.test(html)) report('HTMLBAD', 'HTML da mesa contém undefined/NaN', ctxLabel());
    }
    const cp = G.players[G.cur]; const ci = G.cur;
    const S = snap(G);
    // eventos aleatórios: queda e volta de humanos
    if (Math.random() < 0.01) {
      const vi = [...humans][Math.floor(Math.random() * humans.size)];
      if (vi != null && vi !== 0) { const p = G.players[vi]; if (p.connected) { t.dropPlayer(p); stats.drops++; } else { t.onJoin(Object.assign(r.conns[p.id], {}), { t: 'join', name: p.name, token: 'tok' + vi }); stats.rejoins++; } }
      continue;
    }
    // intromissão de alguém fora da vez
    if (G.settings.jumpIn && Math.random() < 0.3) {
      const cand = G.players.map((p, i) => [p, i]).filter(([p, i]) => i !== G.cur && humans.has(i) && p.connected).map(([p, i]) => [p, i, p.hand.find(c => legal(c, S, i))]).filter(x => x[2]);
      if (cand.length) {
        const [p, i, c] = cand[0];
        const msg = { t: 'play', id: c.id, color: 'g', target: G.players[(i + 1) % n].id };
        if (p.hand.length === 2 && Math.random() < .8) t.handle(p.id, { t: 'call' });
        const S2 = snap(G);
        t.handle(p.id, msg); stats.jumpins++;
        expectPlay(Object.assign(S2, { cur: i }), G, i, c, msg).filter(x => !/^(próximo|compra pendente)/.test(x) || !G.settings.sevenZero || !/^[70]$/.test(c.v)).forEach(d => report('JUMP:' + d.split(':')[0], 'Intromissão: ' + d, ctxLabel()));
        continue;
      }
    }
    if (!humans.has(ci) || !cp.connected) {
      // turno automático: dispara o timer do bot e confere legalidade
      const before = S;
      if (!t.fireOne()) { report('NOTIMER', 'Turno de bot/ausente sem timer agendado: partida trava', ctxLabel()); stats.stuck++; break; }
      const after = snap(G);
      const playedTop = after.disc > before.disc || after.top !== before.top;
      if (playedTop && after.top !== before.top) {
        const card = after.top;
        if (!legal(card, before, ci) && G.players.indexOf(cp) === ci) report('BOTILLEGAL', 'Bot fez jogada ilegal', ctxLabel() + ' carta ' + card.c + card.v);
        stats.plays++;
      }
      continue;
    }
    // humano no turno: escolhe ação aleatória (às vezes ilegal)
    const roll = Math.random();
    if (G.settings.timer && roll < 0.04) { // deixa o tempo acabar
      const tm = t.timers.find(x => x.ms === G.settings.timer * 1000);
      if (tm) { t.timers.splice(t.timers.indexOf(tm), 1); tm.f(); stats.timeouts++; if (G.phase === 'playing' && G.players[G.cur] === cp && G.drawnId == null && S.drawnId == null) report('TIMEOUT', 'Tempo esgotado não passou a vez', ctxLabel()); }
      continue;
    }
    if (roll < 0.08) { // tenta carta ilegal
      const bad = cp.hand.find(c => !legal(c, S, ci));
      if (bad) { t.handle(cp.id, { t: 'play', id: bad.id, color: 'r' }); const A = snap(G); if (A.handIds.join('|') !== S.handIds.join('|') || A.cur !== S.cur) report('ILLEGALOK', 'Jogada ilegal foi aceita pelo anfitrião', ctxLabel()); continue; }
    }
    if (cp.hand.length === 2 && Math.random() < 0.75) t.handle(cp.id, { t: 'call' });
    const S1 = snap(G);
    const opts = cp.hand.filter(c => legal(c, S1, ci));
    if (opts.length && Math.random() < 0.85) {
      const c = opts[Math.floor(Math.random() * opts.length)];
      const others = G.players.filter(x => x !== cp);
      const msg = { t: 'play', id: c.id, color: ['r', 'y', 'g', 'b'][Math.floor(Math.random() * 4)], target: others[Math.floor(Math.random() * others.length)].id };
      const forgot = S1.hands[ci] === 2 && !cp.called && G.settings.callPenalty;
      t.handle(cp.id, msg); stats.plays++;
      const A = snap(G);
      if (A.disc === S1.disc && A.top === S1.top && A.phase === 'playing') { report('LEGALREFUSED', 'Jogada legal foi recusada', ctxLabel() + ' ' + c.c + c.v); continue; }
      const sz = G.settings.sevenZero && /^[70]$/.test(c.v);
      if (!sz) expectPlay(S1, G, ci, c, msg).forEach(d => report('PLAY:' + d.split(':')[0], d, ctxLabel()));
      if (forgot && G.phase === 'playing' && !sz && cp.hand.length !== 3) report('PENALTY', 'Multa de aviso não aplicada corretamente', ctxLabel());
      if (forgot && sz && G.phase === 'playing' && cp.hand.length !== (c.v === '7' ? (S1.hands[G.players.findIndex(p => p.id === msg.target)] + 2) : NaN)) {
        if (c.v === '7') report('FUZZPEN7', '(fuzz) multa de aviso + 7 caiu na mão errada', ctxLabel());
      }
    } else if (S1.drawnId != null) { t.handle(cp.id, { t: 'pass' }); }
    else { const before = cp.hand.length; t.handle(cp.id, { t: 'draw' }); stats.draws++; if (cp.hand.length === before && G.deck.length + G.discard.length > 1 && G.phase === 'playing') report('DRAWNONE', 'Comprar não deu carta mesmo com baralho', ctxLabel()); }
  }
  stats.longest = Math.max(stats.longest, steps);
  if (G.phase === 'gameover') stats.finished++;
  else if (G.phase === 'playing') { stats.stuck++; report('LONG', 'Partida passou de 4000 ações sem terminar (possível empate infinito)', ctxLabel() + ` mãos ${G.players.map(p => p.hand.length)} baralho ${G.deck.length} descarte ${G.discard.length}`); }
}
const t0 = Date.now();
for (let i = 0; i < GAMES; i++) { stats.games++; try { fuzzGame(i); } catch (e) { report('FUZZEXC', 'Exceção durante a partida: ' + e.message, e.stack.split('\n').slice(0, 4).join(' | ')); } }

console.log(`\n=== BOT DE LÓGICA: ${stats.games} partidas, ${stats.actions} ações em ${((Date.now() - t0) / 1000).toFixed(1)}s ===`);
console.log(JSON.stringify(stats));
console.log(`\nCenários dirigidos executados: ${ok.length}`);
console.log(`\n=== ACHADOS (${findings.size}) ===`);
for (const [k, f] of findings) console.log(`\n[${k}] x${f.count}\n  ${f.msg}\n  ex.: ${f.example}`);
fs.writeFileSync(process.env.OUT || 'logic_findings.json', JSON.stringify({ stats, findings: [...findings].map(([k, f]) => Object.assign({ key: k }, f)) }, null, 1));
