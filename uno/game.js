'use strict';
/* =====================================================================
   Quatro Cores - jogo de cartas multiplayer (WebRTC via PeerJS)
   O anfitriao e a autoridade do jogo; os demais jogadores enviam acoes
   e recebem uma "visao" personalizada do estado (so veem a propria mao).
   ===================================================================== */

/* ---------- Constantes ---------- */
const COLORS = ['r', 'y', 'g', 'b'];
const CNAME = { r: 'Vermelho', y: 'Amarelo', g: 'Verde', b: 'Azul' };
const VNAME = { skip: 'Pular', rev: 'Inverter', d2: '+2', wild: 'Coringa', d4: '+4' };
const MAX_PLAYERS = 12;
const PEER_PREFIX = 'quatrocores-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FLAGS = ['stack', 'sevenZero', 'jumpIn', 'drawUntil'];
const AVATARS = ['#e53935', '#8e24aa', '#3949ab', '#039be5', '#00897b', '#7cb342', '#f9a825', '#fb8c00', '#6d4c41', '#546e7a', '#d81b60', '#00acc1'];
const BOT_NAMES = ['Bia', 'Caio', 'Duda', 'Edu', 'Fabi', 'Gabo', 'Hugo', 'Iara', 'Joca', 'Lia', 'Malu', 'Nico', 'Otto', 'Pami', 'Rafa'];

const PRESETS = {
  classic: { label: 'Clássico', desc: 'Regras tradicionais, sem extras.', stack: false, sevenZero: false, jumpIn: false, drawUntil: false },
  stack: { label: 'Acumulado', desc: 'Responda um +2 ou +4 com outro e passe a compra adiante.', stack: true, sevenZero: false, jumpIn: false, drawUntil: false },
  swap: { label: 'Sete e Zero', desc: 'O 7 troca sua mão com a de alguém. O 0 gira todas as mãos.', stack: false, sevenZero: true, jumpIn: false, drawUntil: false },
  jump: { label: 'Intromissão', desc: 'Jogue uma carta idêntica à do topo mesmo fora da sua vez.', stack: false, sevenZero: false, jumpIn: true, drawUntil: false },
  chaos: { label: 'Caos total', desc: 'Tudo ligado: acumular, 7 e 0, intromissão e comprar até jogar.', stack: true, sevenZero: true, jumpIn: true, drawUntil: true }
};
const FLAG_INFO = {
  stack: ['Acumular compras', 'Responda +2 ou +4 com outra carta de compra.'],
  sevenZero: ['Sete e Zero', '7 troca de mão com alguém, 0 gira todas as mãos.'],
  jumpIn: ['Intromissão', 'Carta idêntica ao topo pode ser jogada fora da vez.'],
  drawUntil: ['Comprar até jogar', 'Sem carta jogável, compra até achar uma.'],
  callPenalty: ['Avisar última carta', 'Esqueceu de avisar antes da penúltima jogada? Compra 2.']
};

/* ---------- Utilidades ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rnd = n => Math.floor(Math.random() * n);
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; }
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
const sstore = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } };
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
const initial = n => (String(n).trim()[0] || '?').toUpperCase();
const randomCode = () => Array.from({ length: 5 }, () => CODE_CHARS[rnd(CODE_CHARS.length)]).join('');

function cardName(c) {
  if (c.c === 'w') return c.v === 'd4' ? 'Coringa +4' : 'Coringa';
  return (VNAME[c.v] || c.v) + ' ' + CNAME[c.c];
}
function handValue(h) { return h.reduce((a, c) => a + (/^\d$/.test(c.v) ? +c.v : c.c === 'w' ? 50 : 20), 0); }

/* ---------- Regras (compartilhadas entre host e clientes) ---------- */
function isPlayable(card, x) {
  if (x.myTurn) {
    if (x.drawnId != null) return card.id === x.drawnId;
    if (x.pending > 0) return !!x.stack && (card.v === 'd2' || card.v === 'd4');
    return card.c === 'w' || card.c === x.color || card.v === x.top.v;
  }
  // Fora da vez: so intromissao (carta identica ao topo)
  return !!x.jumpIn && !x.pending && !!x.top && x.top.c !== 'w' && card.c === x.top.c && card.v === x.top.v;
}

function buildDeck(n) {
  const decks = n <= 5 ? 1 : n <= 9 ? 2 : 3;
  const d = []; let id = 0;
  for (let k = 0; k < decks; k++) {
    for (const c of COLORS) {
      d.push({ id: id++, c, v: '0' });
      for (let v = 1; v <= 9; v++) { d.push({ id: id++, c, v: String(v) }); d.push({ id: id++, c, v: String(v) }); }
      for (const v of ['skip', 'rev', 'd2']) { d.push({ id: id++, c, v }); d.push({ id: id++, c, v }); }
    }
    for (let i = 0; i < 4; i++) { d.push({ id: id++, c: 'w', v: 'wild' }); d.push({ id: id++, c: 'w', v: 'd4' }); }
  }
  return shuffle(d);
}

/* ---------- Estado global ---------- */
let G = null;                     // estado completo (somente no anfitriao)
let me = { id: null, name: '', token: '' };
let isHost = false, peer = null, hostConn = null, conns = {}, view = null, roomCode = '';
let botTimer = null, turnTimer = null, lastHost = 0;
const ui = { screen: 'home', name: '', code: '', busy: '', modal: null, deadline: 0, topChanged: false };

/* =====================================================================
   LOGICA DO ANFITRIAO
   ===================================================================== */
function newGame() {
  G = {
    phase: 'lobby', players: [],
    settings: { mode: 'classic', stack: false, sevenZero: false, jumpIn: false, drawUntil: false, callPenalty: true, hand: 7, timer: 0, target: 0 },
    deck: [], discard: [], cur: 0, dir: 1, color: 'r', pending: 0, drawnId: null, deadline: 0,
    round: 0, roundWinner: null, roundPoints: 0, logs: [], seq: 0, pid: 0, hostId: null
  };
}
function addPlayer(name, token, isBot) {
  const p = { id: 'p' + (++G.pid), token, name: cleanName(name) || 'Jogador', hand: [], score: 0, called: false, isBot: !!isBot, connected: true, seen: Date.now(), av: G.pid % AVATARS.length };
  G.players.push(p); return p;
}
function botName() {
  const used = G.players.map(p => p.name);
  const free = BOT_NAMES.filter(n => !used.includes(n));
  return (free.length ? free[rnd(free.length)] : 'Bot' + (G.pid + 1));
}
function log(m) { G.logs.push({ n: ++G.seq, m }); if (G.logs.length > 30) G.logs.shift(); }
const isAuto = p => p.isBot || !p.connected;
const curPlayer = () => G.players[G.cur];
const topCard = () => G.discard[G.discard.length - 1];
function peek(k) { const n = G.players.length; return G.players[((G.cur + G.dir * k) % n + n) % n]; }
function advance(k) { const n = G.players.length; G.cur = ((G.cur + G.dir * k) % n + n) % n; }
function clearTimers() { clearTimeout(botTimer); clearTimeout(turnTimer); botTimer = turnTimer = null; }

function detectMode(s) {
  for (const [k, p] of Object.entries(PRESETS)) if (FLAGS.every(f => s[f] === p[f])) return k;
  return 'custom';
}
function applySettings(patch) {
  const s = G.settings;
  if (patch.mode && PRESETS[patch.mode]) for (const f of FLAGS) s[f] = PRESETS[patch.mode][f];
  for (const f of FLAGS.concat('callPenalty')) if (f in patch) s[f] = !!patch[f];
  if ([5, 7, 10].includes(+patch.hand)) s.hand = +patch.hand;
  if ([0, 15, 30, 60].includes(+patch.timer)) s.timer = +patch.timer;
  if ([0, 100, 200, 500].includes(+patch.target)) s.target = +patch.target;
  s.mode = detectMode(s);
}

function startGame() {
  G.round = 0; G.players.forEach(p => { p.score = 0; });
  startRound();
}
function startRound() {
  const n = G.players.length;
  G.deck = buildDeck(n); G.discard = [];
  G.players.forEach(p => { p.hand = []; p.called = false; });
  for (let i = 0; i < G.settings.hand; i++) for (const p of G.players) p.hand.push(G.deck.pop());
  let idx = G.deck.length - 1; while (G.deck[idx].c === 'w') idx--;
  const top = G.deck.splice(idx, 1)[0];
  G.discard.push(top); G.color = top.c;
  G.dir = 1; G.pending = 0; G.drawnId = null; G.roundWinner = null; G.roundPoints = 0; G.stuck = 0;
  G.cur = G.round % n; G.round++;
  G.phase = 'playing';
  log('Rodada ' + G.round + ' começou. ' + curPlayer().name + ' abre o jogo.');
  // A carta virada no início tem efeito (regra oficial)
  if (top.v === 'skip') { log(curPlayer().name + ' perdeu a vez (carta inicial)'); advance(1); }
  else if (top.v === 'rev') { if (n !== 2) G.dir = -1; advance(1); log('Sentido invertido (carta inicial). ' + curPlayer().name + ' começa.'); }
  else if (top.v === 'd2') {
    if (G.settings.stack) { G.pending = 2; log('Compra acumulada: 2 (carta inicial)'); }
    else { const f = curPlayer(); drawCards(f, 2); log(f.name + ' comprou 2 e perdeu a vez (carta inicial)'); advance(1); }
  }
  scheduleTurn(); broadcast();
}
function toLobby() {
  clearTimers();
  G.phase = 'lobby'; G.deck = []; G.discard = []; G.round = 0; G.roundWinner = null; G.deadline = 0; G.pending = 0; G.drawnId = null;
  // quem caiu durante a partida não fica como "fantasma" no salão (se voltar, entra de novo normalmente)
  for (const p of G.players.filter(x => !x.isBot && !x.connected && x.id !== G.hostId)) {
    const c = conns[p.id]; delete conns[p.id]; if (c) { try { c.close(); } catch (e) { } }
  }
  G.players = G.players.filter(x => x.isBot || x.connected || x.id === G.hostId);
  G.players.forEach(p => { p.hand = []; p.score = 0; p.called = false; });
  log('De volta ao salão.'); broadcast();
}

function refill() {
  if (G.deck.length) return;
  if (G.discard.length > 1) { const top = G.discard.pop(); G.deck = shuffle(G.discard); G.discard = [top]; }
}
function drawOne(p) { refill(); const c = G.deck.pop(); if (c) p.hand.push(c); return c || null; }
function drawCards(p, k) { let n = 0; for (let i = 0; i < k; i++) if (drawOne(p)) n++; return n; }

function ctxFor(p) {
  return { top: topCard(), color: G.color, pending: G.pending, stack: G.settings.stack, jumpIn: G.settings.jumpIn, myTurn: curPlayer() === p, drawnId: G.drawnId };
}
const playableNow = (p, c) => isPlayable(c, Object.assign(ctxFor(p), { drawnId: null }));

function err(p, m) {
  if (p.id === me.id) toast(m);
  else if (conns[p.id] && conns[p.id].open) { try { conns[p.id].send({ t: 'err', m }); } catch (e) { } }
}

function actPlay(p, msg) {
  if (G.phase !== 'playing') return;
  const card = p.hand.find(c => c.id === msg.id);
  if (!card) return err(p, 'Carta inválida.');
  const myTurn = curPlayer() === p;
  if (!isPlayable(card, ctxFor(p))) return err(p, myTurn ? 'Essa carta não pode ser jogada agora.' : 'Não é a sua vez.');
  if (card.c === 'w' && !COLORS.includes(msg.color)) return err(p, 'Escolha uma cor.');
  if (!myTurn) { G.cur = G.players.indexOf(p); G.drawnId = null; log(p.name + ' entrou na jogada!'); }
  playCard(p, card, msg);
}

function playCard(p, card, msg) {
  clearTimers();
  const n = G.players.length;
  p.hand = p.hand.filter(c => c !== card);
  G.discard.push(card);
  G.color = card.c === 'w' ? msg.color : card.c;
  G.drawnId = null;
  log(p.name + ' jogou ' + cardName(card) + (card.c === 'w' ? ' e escolheu ' + CNAME[G.color] : ''));
  const v = card.v;
  if (p.hand.length === 0) {
    // Regra oficial: se a última carta for +2/+4, o próximo jogador ainda compra antes da contagem
    if (v === 'd2' || v === 'd4') {
      const k = G.pending + (v === 'd2' ? 2 : 4); G.pending = 0;
      const t = peek(1); drawCards(t, k); log(t.name + ' comprou ' + k);
    }
    return endRound(p);
  }
  G.stuck = 0;
  const forgot = p.hand.length === 1 && G.settings.callPenalty && !p.called;
  let adv = 1;
  if (v === 'skip') { log(peek(1).name + ' perdeu a vez'); adv = 2; }
  else if (v === 'rev') { G.dir *= -1; log('Sentido invertido'); if (n === 2) adv = 2; }
  else if (v === 'd2' || v === 'd4') {
    const k = v === 'd2' ? 2 : 4;
    if (G.settings.stack) { G.pending += k; log('Compra acumulada: ' + G.pending); }
    else { const t = peek(1); drawCards(t, k); log(t.name + ' comprou ' + k + ' e perdeu a vez'); adv = 2; }
  }
  else if (G.settings.sevenZero && v === '7') {
    const t = G.players.find(x => x.id === msg.target && x !== p) || peek(1);
    [p.hand, t.hand] = [t.hand, p.hand];
    [p.called, t.called] = [t.called, p.called]; // o aviso acompanha a mão
    log(p.name + ' trocou de mão com ' + t.name);
  }
  else if (G.settings.sevenZero && v === '0') {
    const hands = G.players.map(x => x.hand), called = G.players.map(x => x.called);
    G.players.forEach((x, i) => { const j = ((i - G.dir) % n + n) % n; x.hand = hands[j]; x.called = called[j]; });
    log('Todas as mãos giraram');
  }
  // multa de "última carta" depois da troca/giro: quem esqueceu é quem compra
  if (forgot) { p.called = false; drawCards(p, 2); log(p.name + ' esqueceu de avisar a última carta e comprou 2'); }
  advance(adv); afterAction();
}

function actDraw(p) {
  if (G.phase !== 'playing') return;
  if (curPlayer() !== p) return err(p, 'Não é a sua vez.');
  if (G.drawnId != null) return err(p, 'Jogue a carta comprada ou passe a vez.');
  clearTimers();
  if (G.pending > 0) {
    const k = G.pending; G.pending = 0; const got = drawCards(p, k);
    log(p.name + ' comprou ' + got); advance(1); if (noteStuck(got)) return; return afterAction();
  }
  if (G.settings.drawUntil) {
    let got = 0, found = null;
    for (; ;) { const c = drawOne(p); if (!c) break; got++; if (playableNow(p, c)) { found = c; break; } }
    log(p.name + ' comprou ' + got);
    if (found) G.drawnId = found.id; else { advance(1); if (noteStuck(got)) return; }
  } else {
    const c = drawOne(p);
    log(c ? p.name + ' comprou uma carta' : 'Não há mais cartas para comprar. ' + p.name + ' passou');
    if (c && playableNow(p, c)) G.drawnId = c.id; else { advance(1); if (noteStuck(c ? 1 : 0)) return; }
  }
  afterAction();
}
// Baralho e descarte esgotados e uma volta inteira sem ninguém jogar: encerra a rodada
// (vence quem tem menos pontos na mão; empate fica com quem tem menos cartas).
function noteStuck(got) {
  if (got > 0) { G.stuck = 0; return false; }
  G.stuck = (G.stuck || 0) + 1;
  if (G.stuck < G.players.length) return false;
  const w = G.players.slice().sort((a, b) => handValue(a.hand) - handValue(b.hand) || a.hand.length - b.hand.length)[0];
  log('Acabaram as cartas e ninguém consegue jogar. Rodada encerrada.');
  endRound(w); return true;
}
function actPass(p) {
  if (G.phase !== 'playing' || curPlayer() !== p || G.drawnId == null) return;
  clearTimers(); G.drawnId = null; log(p.name + ' passou'); G.stuck = 0; advance(1); afterAction();
}
function actCall(p) {
  if (G.phase !== 'playing') return;
  if (p.hand.length <= 2 && !p.called) { p.called = true; log(p.name + ' avisou: última carta!'); broadcast(); }
}
function normalizeCalled() { G.players.forEach(x => { if (x.hand.length > 2) x.called = false; }); }
function afterAction() { normalizeCalled(); scheduleTurn(); broadcast(); }

function endRound(w) {
  clearTimers(); G.deadline = 0; normalizeCalled();
  const pts = G.players.filter(x => x !== w).reduce((a, x) => a + handValue(x.hand), 0);
  w.score += pts; G.roundWinner = w.id; G.roundPoints = pts;
  const t = G.settings.target;
  G.phase = (t > 0 && w.score < t) ? 'roundover' : 'gameover';
  log(w.name + (G.phase === 'gameover' ? ' venceu a partida!' : ' venceu a rodada (+' + pts + ' pontos)'));
  broadcast();
}

/* ---------- Turnos automaticos: bots, desconectados e tempo limite ---------- */
function scheduleTurn() {
  clearTimers();
  if (G.phase !== 'playing') { G.deadline = 0; return; }
  const p = curPlayer();
  if (isAuto(p)) { G.deadline = 0; botTimer = setTimeout(() => botMove(p), 900 + rnd(700)); }
  else if (G.settings.timer > 0) { G.deadline = Date.now() + G.settings.timer * 1000; turnTimer = setTimeout(() => onTimeout(p), G.settings.timer * 1000); }
  else G.deadline = 0;
}
function onTimeout(p) {
  if (G.phase !== 'playing' || curPlayer() !== p) return;
  log(p.name + ' demorou demais');
  if (G.drawnId == null) actDraw(p);
  if (G.phase === 'playing' && curPlayer() === p && G.drawnId != null) actPass(p);
}
function botMove(p) {
  if (!G || G.phase !== 'playing' || curPlayer() !== p || !isAuto(p)) return;
  if (G.drawnId != null) { return botPlay(p, p.hand.find(x => x.id === G.drawnId)); }
  const opts = p.hand.filter(c => playableNow(p, c));
  if (!opts.length) return actDraw(p);
  const score = c => c.c === 'w' ? (c.v === 'd4' ? 2 : 4) : (/^\d$/.test(c.v) ? +c.v : 15);
  opts.sort((a, b) => score(b) - score(a) + (Math.random() - .5) * 4);
  botPlay(p, opts[0]);
}
function botPlay(p, card) {
  if (!card) return actPass(p);
  if (p.hand.length === 2 && G.settings.callPenalty) p.called = true;
  const rest = p.hand.filter(c => c !== card);
  let color;
  if (card.c === 'w') {
    const cnt = { r: 0, y: 0, g: 0, b: 0 }; rest.forEach(c => { if (c.c !== 'w') cnt[c.c]++; });
    color = COLORS.slice().sort((a, b) => cnt[b] - cnt[a] || Math.random() - .5)[0];
  }
  let target;
  if (G.settings.sevenZero && card.v === '7') {
    const others = G.players.filter(x => x !== p).sort((a, b) => a.hand.length - b.hand.length);
    target = others[0].id;
  }
  playCard(p, card, { color, target });
}

/* ---------- Visao personalizada enviada a cada jogador ---------- */
function viewFor(p) {
  const cp = G.phase === 'playing' ? G.players[G.cur] : null;
  return {
    phase: G.phase, me: p.id, hostId: G.hostId, code: roomCode,
    players: G.players.map(x => ({ id: x.id, name: x.name, count: x.hand.length, score: x.score, called: x.called, bot: x.isBot, away: !x.connected, av: x.av })),
    hand: p.hand,
    top: G.discard.length ? G.discard[G.discard.length - 1] : null,
    color: G.color, dir: G.dir, cur: cp ? cp.id : null, pending: G.pending,
    drawnId: cp && cp === p ? G.drawnId : null,
    deckCount: G.deck.length, settings: G.settings,
    timeLeft: G.deadline ? Math.max(0, G.deadline - Date.now()) : 0,
    winner: G.roundWinner, points: G.roundPoints, round: G.round,
    logs: G.logs.slice(-5)
  };
}
function broadcast() {
  if (!G) return;
  for (const p of G.players) {
    if (p.id === me.id) onState(viewFor(p));
    else if (conns[p.id] && conns[p.id].open) { try { conns[p.id].send({ t: 'state', v: viewFor(p) }); } catch (e) { } }
  }
}

/* ---------- Mensagens recebidas pelo anfitriao ---------- */
function handle(pid, m) {
  if (!G || !m) return;
  const p = G.players.find(x => x.id === pid); if (!p) return;
  const host = pid === G.hostId;
  switch (m.t) {
    case 'settings': if (host && G.phase === 'lobby') { applySettings(m.patch || {}); broadcast(); } break;
    case 'addbot':
      if (host && G.phase === 'lobby' && G.players.length < MAX_PLAYERS) { const b = addPlayer(botName(), 'bot' + Math.random(), true); log(b.name + ' entrou'); broadcast(); }
      break;
    case 'kick': {
      if (!host || G.phase !== 'lobby') break;
      const t = G.players.find(x => x.id === m.id);
      if (t && t !== p) {
        const c = conns[t.id]; if (c) { try { c.send({ t: 'bye', m: 'Você foi removido da sala.' }); } catch (e) { } delete conns[t.id]; setTimeout(() => { try { c.close(); } catch (e) { } }, 300); }
        G.players = G.players.filter(x => x !== t); broadcast();
      }
      break;
    }
    case 'start': if (host && G.phase === 'lobby') { if (G.players.length < 2) return err(p, 'São necessários pelo menos 2 jogadores.'); startGame(); } break;
    case 'next': if (host && G.phase === 'roundover') startRound(); break;
    case 'tolobby': if (host && (G.phase === 'gameover' || G.phase === 'roundover')) toLobby(); break;
    case 'play': actPlay(p, m); break;
    case 'draw': actDraw(p); break;
    case 'pass': actPass(p); break;
    case 'call': actCall(p); break;
    case 'leave': dropPlayer(p); break;
  }
}
function dropPlayer(p) {
  if (!G.players.includes(p)) return;
  if (G.phase !== 'lobby' && !p.connected) return; // já estava fora (ex.: "leave" seguido do fechamento da conexão)
  if (G.phase === 'lobby') { G.players = G.players.filter(x => x !== p); log(p.name + ' saiu'); broadcast(); return; }
  p.connected = false; log(p.name + ' saiu. Um bot assumiu o lugar.');
  if (G.phase === 'playing' && curPlayer() === p) scheduleTurn();
  broadcast();
}
function onClientMsg(conn, m) {
  if (!G || !m) return;
  if (m.t === 'join') return onJoin(conn, m);
  const p = conn._pid && G.players.find(x => x.id === conn._pid);
  if (p) {
    p.seen = Date.now();
    // voltou depois de ser dado como ausente (aba em segundo plano, rede ruim): retoma a vaga
    if (!p.connected && conns[p.id] === conn && m.t !== 'leave') { p.connected = true; log(p.name + ' voltou'); broadcast(); }
  }
  if (m.t === 'hb') return;
  if (conn._pid) handle(conn._pid, m);
}
function heartbeat() {
  const now = Date.now();
  if (isHost && G) {
    for (const p of G.players.slice()) {
      const c = conns[p.id]; if (!c || !c.open) continue;
      try { c.send({ t: 'hb' }); } catch (e) { }
      if (p.connected && now - p.seen > 15000) dropPlayer(p);
    }
  } else if (hostConn && hostConn.open) {
    try { hostConn.send({ t: 'hb' }); } catch (e) { }
    if (lastHost && now - lastHost > 20000) resetToHome('Conexão com a sala perdida.');
  }
}
function onJoin(conn, m) {
  const name = cleanName(m.name) || 'Jogador';
  const token = String(m.token || '').slice(0, 60);
  let p = token ? G.players.find(x => x.token === token) : null;
  if (p) {
    if (conns[p.id] && conns[p.id] !== conn) { const old = conns[p.id]; delete conns[p.id]; try { old.close(); } catch (e) { } }
    conns[p.id] = conn; conn._pid = p.id; p.connected = true; log(p.name + ' voltou');
  } else {
    if (G.phase !== 'lobby') { conn.send({ t: 'err', m: 'A partida já começou.', fatal: true }); setTimeout(() => { try { conn.close(); } catch (e) { } }, 300); return; }
    if (G.players.length >= MAX_PLAYERS) { conn.send({ t: 'err', m: 'Sala cheia.', fatal: true }); setTimeout(() => { try { conn.close(); } catch (e) { } }, 300); return; }
    p = addPlayer(name, token, false); conns[p.id] = conn; conn._pid = p.id; log(p.name + ' entrou');
  }
  conn.send({ t: 'joined', id: p.id });
  broadcast();
}
function onClientClose(conn) {
  const pid = conn._pid; if (!pid || conns[pid] !== conn || !G) return;
  delete conns[pid];
  const p = G.players.find(x => x.id === pid); if (p) dropPlayer(p);
}

/* =====================================================================
   REDE (PeerJS)
   ===================================================================== */
function createRoom() {
  const name = cleanName(ui.name); if (!name) return toast('Digite seu nome.');
  me.name = name; store('qc_name', name); store('jogos-nome', name);
  ui.busy = 'Criando sala...'; render();
  tryHost(0);
}
function tryHost(attempt) {
  if (typeof Peer === 'undefined') return resetToHome('Não foi possível carregar a biblioteca de rede (PeerJS).');
  const code = randomCode();
  const pr = new Peer(PEER_PREFIX + code); peer = pr;
  pr.on('open', () => {
    if (peer !== pr) return;
    roomCode = code; isHost = true; newGame();
    const p = addPlayer(me.name, me.token, false); me.id = p.id; G.hostId = p.id;
    try { history.replaceState(null, '', '#' + code); } catch (e) { }
    broadcast();
  });
  pr.on('connection', conn => {
    conn.on('data', m => onClientMsg(conn, m));
    conn.on('close', () => onClientClose(conn));
    conn.on('error', () => onClientClose(conn));
  });
  pr.on('disconnected', () => { if (peer === pr && !pr.destroyed) { try { pr.reconnect(); } catch (e) { } } });
  pr.on('error', e => {
    if (peer !== pr) return;
    if (e.type === 'unavailable-id' && attempt < 5) { pr.destroy(); tryHost(attempt + 1); }
    else if (!G) resetToHome('Erro ao criar a sala (' + (e.type || 'rede') + ').');
  });
}

function joinRoom() {
  const name = cleanName(ui.name);
  const code = ui.code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (!name) return toast('Digite seu nome.');
  if (code.length < 4) return toast('Digite o código da sala.');
  if (typeof Peer === 'undefined') return resetToHome('Não foi possível carregar a biblioteca de rede (PeerJS).');
  me.name = name; store('qc_name', name); store('jogos-nome', name);
  ui.busy = 'Conectando...'; render();
  const pr = new Peer(); peer = pr; let done = false;
  const fail = m => { if (done) return; done = true; clearTimeout(to); resetToHome(m); };
  const to = setTimeout(() => fail('Tempo esgotado ao conectar. Confira o código.'), 15000);
  pr.on('open', () => {
    if (peer !== pr) return;
    const conn = pr.connect(PEER_PREFIX + code, { reliable: true }); hostConn = conn;
    conn.on('open', () => { clearTimeout(to); done = true; roomCode = code; lastHost = Date.now(); sstore('qc_room', code); conn.send({ t: 'join', name: me.name, token: me.token }); });
    conn.on('data', onHostMsg);
    conn.on('close', () => { if (hostConn === conn) resetToHome('A conexão com a sala foi encerrada.'); });
    conn.on('error', () => fail('Falha na conexão com a sala.'));
  });
  pr.on('error', e => {
    if (peer !== pr) return;
    if (e.type === 'peer-unavailable') fail('Sala não encontrada. Confira o código.');
    else if (!done) fail('Erro de conexão (' + (e.type || 'rede') + ').');
  });
}
function onHostMsg(m) {
  if (!m) return;
  lastHost = Date.now();
  if (m.t === 'hb') return;
  if (m.t === 'joined') me.id = m.id;
  else if (m.t === 'state') onState(m.v);
  else if (m.t === 'err') { toast(m.m); if (m.fatal) resetToHome(m.m); }
  else if (m.t === 'bye') resetToHome(m.m || 'A sala foi encerrada.');
}
function send(m) {
  if (isHost) handle(me.id, m);
  else if (hostConn && hostConn.open) hostConn.send(m);
}
function leaveRoom() {
  if (isHost) { for (const k in conns) { try { conns[k].send({ t: 'bye', m: 'O anfitrião encerrou a sala.' }); } catch (e) { } } }
  else { try { hostConn && hostConn.open && hostConn.send({ t: 'leave' }); } catch (e) { } }
  const pr = peer; setTimeout(() => { try { pr && pr.destroy(); } catch (e) { } }, 300);
  peer = null; resetToHome();
}
function resetToHome(msg) {
  clearTimers();
  const hc = hostConn; hostConn = null;
  try { hc && hc.close(); } catch (e) { }
  for (const k in conns) { try { conns[k].close(); } catch (e) { } }
  conns = {};
  if (peer) { try { peer.destroy(); } catch (e) { } peer = null; }
  G = null; view = null; isHost = false; roomCode = ''; sstore('qc_room', '');
  ui.screen = 'home'; ui.busy = ''; ui.modal = null; ui.deadline = 0;
  try { history.replaceState(null, '', location.pathname); } catch (e) { }
  render(); if (msg) toast(msg);
}

/* ---------- sons (comum/sons.js) ---------- */
const som = (n, o) => { if (typeof Sons !== 'undefined') Sons.tocar(n, o); };
function sonsDoEstado(A, v) {
  if (!A) return;
  if (A.phase === 'lobby' && v.phase === 'lobby') { if (v.players.length !== A.players.length) som(v.players.length > A.players.length ? 'entrou' : 'saiu'); return; }
  if (v.phase === 'playing' && (A.phase !== 'playing' || A.round !== v.round)) { som('embaralhar'); setTimeout(() => som('distribuir', { n: 7 }), 1050); return; }
  if (A.phase === 'playing' && v.phase !== 'playing' && v.phase !== 'lobby') { // fim da rodada ou do jogo
    const won = v.winner && (v.winner === v.me || v.winner.id === v.me);
    setTimeout(() => som(v.phase === 'gameover' ? (won ? 'vitoria' : 'derrota') : (won ? 'ponto' : 'errado')), 350); return;
  }
  if (v.phase !== 'playing') return;
  let t = 0;
  if (v.top && (!A.top || A.top.id !== v.top.id)) { // carta nova na mesa
    const x = v.top.v; som(x === 'skip' ? 'pular' : x === 'rev' ? 'reverso' : x === 'd2' || x === 'd4' ? 'especial' : x === 'wild' ? 'cor' : 'carta');
    if (x === 'd4') setTimeout(() => som('cor'), 180); t = 220;
  }
  // quem comprou cartas (castigo de +2/+4 soa diferente de uma compra normal)
  const A2 = new Map(A.players.map(p => [p.id, p.count])); let drew = 0;
  v.players.forEach(p => { const d = p.count - (A2.get(p.id) || 0); if (d > 0) drew = Math.max(drew, d); });
  if (drew >= 2) setTimeout(() => som('castigo', { n: Math.min(6, drew) }), t); else if (drew === 1) setTimeout(() => som('comprar'), t);
  // alguém gritou "uma!"
  const C = new Map(A.players.map(p => [p.id, p.called])); if (v.players.some(p => p.called && !C.get(p.id))) setTimeout(() => som('uno'), t);
  if (v.cur === v.me && A.cur !== v.me) setTimeout(() => som('vez'), t + 150);
}
let lastTic = 0;
function onState(v) {
  try { sonsDoEstado(view, v); } catch (e) { }
  const prevTop = view && view.top ? view.top.id : null;
  view = v; ui.screen = v.phase === 'lobby' ? 'lobby' : 'game';
  ui.deadline = v.timeLeft > 0 ? Date.now() + v.timeLeft : 0;
  ui.topChanged = !!(v.top && v.top.id !== prevTop);
  ui.busy = '';
  if (ui.modal && ui.modal.type !== 'leave') {
    const c = v.hand.find(x => x.id === ui.modal.id);
    const ctx = { top: v.top, color: v.color, pending: v.pending, stack: v.settings.stack, jumpIn: v.settings.jumpIn, myTurn: v.cur === v.me, drawnId: v.drawnId };
    if (!c || v.phase !== 'playing' || !isPlayable(c, ctx)) { if (c && v.phase === 'playing') toast('A vez passou.'); ui.modal = null; }
  }
  if (ui.modal && ui.modal.type === 'leave' && v.phase === 'lobby') ui.modal = null;
  render();
}

/* =====================================================================
   INTERFACE
   ===================================================================== */
function toast(m) {
  const box = $('#toasts'); if (!box) return;
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = m; box.appendChild(d);
  setTimeout(() => d.remove(), 3200);
}
function currentTheme() { return document.body.classList.contains('theme-real') ? 'real' : 'cartoon'; }
function setTheme(t) {
  document.body.classList.remove('theme-cartoon', 'theme-real'); document.body.classList.add('theme-' + t);
  store('qc_theme', t); render();
}
function themeToggle() {
  const t = currentTheme();
  return `<div class="seg" role="group" aria-label="Estilo visual">
    <button class="seg-b ${t === 'cartoon' ? 'on' : ''}" data-act="theme" data-v="cartoon"><i class="fa-solid fa-paintbrush"></i> Cartoon</button>
    <button class="seg-b ${t === 'real' ? 'on' : ''}" data-act="theme" data-v="real"><i class="fa-solid fa-gem"></i> Realista</button>
  </div>`;
}

/* ---------- Cartas ---------- */
function sym(c) {
  switch (c.v) {
    case 'skip': return '<i class="fa-solid fa-ban"></i>';
    case 'rev': return '<i class="fa-solid fa-arrows-rotate"></i>';
    case 'd2': return '+2';
    case 'd4': return '+4';
    case 'wild': return '<i class="fa-solid fa-wand-magic-sparkles"></i>';
    default: return c.v;
  }
}
function cardHTML(c, extra) {
  const u = (c.v === '6' || c.v === '9') ? ' u' : '';
  return `<div class="card c-${c.c} ${extra || ''}"><span class="corner tl">${sym(c)}</span><div class="oval"><span class="sym${u}">${sym(c)}</span></div><span class="corner br">${sym(c)}</span></div>`;
}
const backHTML = extra => `<div class="card back ${extra || ''}"><div class="oval"></div></div>`;
function sortHand(h) {
  const co = { r: 0, y: 1, g: 2, b: 3, w: 4 };
  const vo = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', 'd2', 'wild', 'd4'];
  return h.slice().sort((a, b) => co[a.c] - co[b.c] || vo.indexOf(a.v) - vo.indexOf(b.v) || a.id - b.id);
}

/* ---------- Telas ---------- */
/* Atualiza o DOM por regiões: só troca o que mudou, para não perder toques,
   hover, foco nem reiniciar animações a cada mensagem de rede. */
function patchDOM(root, html) {
  const probe = document.createElement('template');
  if (!probe || !('content' in probe)) { root.innerHTML = html; return; }
  probe.innerHTML = html;
  const next = probe.content.firstElementChild, cur = root.firstElementChild;
  if (!next || !cur || root.children.length !== 1 || cur.className !== next.className || cur.children.length !== next.children.length || !cur.classList.contains('game')) {
    if (!cur || cur.outerHTML !== next.outerHTML) root.innerHTML = html;
    return;
  }
  const olds = Array.from(cur.children), news = Array.from(next.children); // cópias: HTMLCollection é "viva"
  for (let i = 0; i < news.length; i++) {
    if (olds[i].outerHTML === news[i].outerHTML) continue;
    // preserva a rolagem (mão com muitas cartas, lista de adversários) ao redesenhar a região
    const sc = [olds[i], ...olds[i].querySelectorAll('.hand, .opps')].filter(e => e.scrollLeft || e.scrollTop).map(e => [e.className, e.scrollLeft, e.scrollTop]);
    olds[i].replaceWith(news[i]);
    for (const [cls, l, t] of sc) {
      const e = news[i].className === cls ? news[i] : news[i].querySelector('[class="' + cls + '"]');
      if (e) { e.scrollLeft = l; e.scrollTop = t; }
    }
  }
}
function render() {
  const app = $('#app'); if (!app) return;
  let html;
  if (ui.screen === 'home' || !view) html = homeHTML();
  else if (ui.screen === 'lobby') html = lobbyHTML(view);
  else html = gameHTML(view);
  patchDOM(app, html);
  renderModal();
}

function homeHTML() {
  return `<main class="screen"><section class="panel hero">
    <a href="../index.html" title="Budegames · outros jogos" aria-label="Budegames: outros jogos" style="align-self:center;display:block;width:117px;height:38px;background:url(../img/logo-horizontal.png) center/contain no-repeat"></a>
    <div class="logo">
      <div class="logo-cards">${cardHTML({ id: -1, c: 'r', v: 'skip' })}${cardHTML({ id: -2, c: 'w', v: 'd4' })}${cardHTML({ id: -3, c: 'b', v: '7' })}</div>
      <h1>Quatro Cores</h1>
    </div>
    <p class="sub">Jogo de cartas online para 2 a ${MAX_PLAYERS} jogadores. Sem cadastro: crie uma sala e mande o código para a galera.</p>
    <label class="field"><span>Seu nome</span>
      <input id="name" maxlength="16" value="${esc(ui.name)}" placeholder="Como te chamam?" autocomplete="off"></label>
    <button class="btn primary big" data-act="create" ${ui.busy ? 'disabled' : ''}><i class="fa-solid fa-plus"></i> Criar sala</button>
    <div class="or"><span>ou entre em uma sala</span></div>
    <div class="row">
      <input id="code" class="code-in" value="${esc(ui.code)}" placeholder="CÓDIGO" autocomplete="off" autocapitalize="characters">
      <button class="btn" data-act="join" ${ui.busy ? 'disabled' : ''}><i class="fa-solid fa-right-to-bracket"></i> Entrar</button>
    </div>
    ${ui.busy ? `<p class="busy"><i class="fa-solid fa-spinner fa-spin"></i> ${esc(ui.busy)}</p>` : ''}
    <div class="row between">${themeToggle()}<a class="btn" href="../index.html"><i class="fa-solid fa-house"></i> Outros jogos</a></div>
  </section></main>`;
}

function toggleHTML(key, s, editable) {
  const [t, d] = FLAG_INFO[key];
  return `<label class="tog ${editable ? '' : 'ro'}"><input type="checkbox" data-set="${key}" ${s[key] ? 'checked' : ''} ${editable ? '' : 'disabled'}>
    <span class="knob"></span><span class="tt"><b>${t}</b><small>${d}</small></span></label>`;
}
function selectHTML(key, label, opts, val, editable) {
  return `<label class="field sm"><span>${label}</span><select data-set="${key}" ${editable ? '' : 'disabled'}>
    ${opts.map(([v, t]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
}

function lobbyHTML(v) {
  const isH = v.hostId === v.me, s = v.settings;
  const link = location.href.split('#')[0] + '#' + v.code;
  const modeOpts = Object.entries(PRESETS).map(([k, p]) => [k, p.label]).concat(s.mode === 'custom' ? [['custom', 'Personalizado']] : []);
  const modeDesc = s.mode === 'custom' ? 'Combinação personalizada de regras.' : PRESETS[s.mode].desc;
  const list = v.players.map(p => `<li class="pl ${p.id === v.me ? 'me' : ''}">
      <span class="av" style="background:${AVATARS[p.av]}">${esc(initial(p.name))}</span>
      <span class="nm">${esc(p.name)}</span>
      ${p.id === v.hostId ? '<i class="fa-solid fa-crown" title="Anfitrião"></i>' : ''}
      ${p.bot ? '<i class="fa-solid fa-robot" title="Bot"></i>' : ''}
      ${isH && p.id !== v.me ? `<button class="icon-btn" data-act="kick" data-id="${p.id}" aria-label="Remover jogador"><i class="fa-solid fa-xmark"></i></button>` : ''}
    </li>`).join('');
  return `<main class="screen"><section class="panel lobby">
    <header class="lobby-h">
      <div><small>Código da sala</small><div class="room-code">${esc(v.code)}</div></div>
      <div class="lobby-btns">
        <button class="btn" data-act="copycode"><i class="fa-regular fa-copy"></i> Código</button>
        <button class="btn" data-act="copylink"><i class="fa-solid fa-link"></i> Link</button>
      </div>
    </header>
    <h2><i class="fa-solid fa-users"></i> Jogadores <span class="cnt">${v.players.length}/${MAX_PLAYERS}</span></h2>
    <ul class="plist">${list}</ul>
    ${isH ? `<button class="btn" data-act="addbot" ${v.players.length >= MAX_PLAYERS ? 'disabled' : ''}><i class="fa-solid fa-robot"></i> Adicionar bot</button>` : ''}
    <h2><i class="fa-solid fa-sliders"></i> Regras ${isH ? '' : '<small class="muted">(definidas pelo anfitrião)</small>'}</h2>
    ${selectHTML('mode', 'Modo de jogo', modeOpts, s.mode, isH)}
    <p class="muted mode-desc">${esc(modeDesc)}</p>
    <div class="togs">${['stack', 'sevenZero', 'jumpIn', 'drawUntil', 'callPenalty'].map(k => toggleHTML(k, s, isH)).join('')}</div>
    <div class="grid3">
      ${selectHTML('hand', 'Cartas iniciais', [[5, '5 cartas'], [7, '7 cartas'], [10, '10 cartas']], s.hand, isH)}
      ${selectHTML('timer', 'Tempo por turno', [[0, 'Sem limite'], [15, '15 s'], [30, '30 s'], [60, '60 s']], s.timer, isH)}
      ${selectHTML('target', 'Pontuação', [[0, 'Rodada única'], [100, 'Até 100'], [200, 'Até 200'], [500, 'Até 500']], s.target, isH)}
    </div>
    <div class="lobby-foot">
      ${isH ? `<button class="btn primary big" data-act="start" ${v.players.length < 2 ? 'disabled' : ''}><i class="fa-solid fa-play"></i> Iniciar partida</button>
        ${v.players.length < 2 ? '<p class="muted center">Aguardando pelo menos mais 1 jogador (ou adicione um bot).</p>' : ''}`
      : '<p class="muted center"><i class="fa-solid fa-hourglass-half"></i> Aguardando o anfitrião iniciar a partida...</p>'}
      <div class="row between">${themeToggle()}<button class="btn" data-act="leave"><i class="fa-solid fa-right-from-bracket"></i> Sair</button></div>
    </div>
  </section></main>`;
}

function oppHTML(p, v) {
  const turn = p.id === v.cur;
  return `<div class="opp ${turn ? 'turn' : ''} ${p.away ? 'away' : ''}">
    <span class="av" style="background:${AVATARS[p.av]}">${esc(initial(p.name))}</span>
    <span class="info"><b>${esc(p.name)}</b>
      <small><i class="fa-solid fa-clone"></i> ${p.count}${v.settings.target ? ` &nbsp;<i class="fa-solid fa-trophy"></i> ${p.score}` : ''}</small></span>
    ${p.count === 1 ? '<span class="flag" title="Última carta"><i class="fa-solid fa-bullhorn"></i></span>' : ''}
    ${p.bot ? '<i class="fa-solid fa-robot dim-i" title="Bot"></i>' : ''}
    ${p.away ? '<i class="fa-solid fa-plug-circle-xmark dim-i" title="Desconectado"></i>' : ''}
  </div>`;
}

function gameHTML(v) {
  const meP = v.players.find(p => p.id === v.me);
  const myTurn = v.cur === v.me;
  const s = v.settings;
  const ctx = { top: v.top, color: v.color, pending: v.pending, stack: s.stack, jumpIn: s.jumpIn, myTurn, drawnId: v.drawnId };
  const idx = v.players.findIndex(p => p.id === v.me);
  const others = []; for (let i = 1; i < v.players.length; i++) others.push(v.players[(idx + i) % v.players.length]);
  const curP = v.players.find(p => p.id === v.cur);
  const playing = v.phase === 'playing';

  let status = '';
  if (playing) {
    if (myTurn) status = v.drawnId != null ? 'Jogue a carta comprada ou passe a vez' : v.pending > 0 ? `Sua vez: compre ${v.pending}${s.stack ? ' ou acumule' : ''}` : 'Sua vez';
    else status = 'Vez de ' + (curP ? curP.name : '');
  }
  const canDraw = playing && myTurn && v.drawnId == null;
  const hand = sortHand(v.hand).map(c => {
    const ok = playing && isPlayable(c, ctx);
    const cls = ok ? 'playable' : (playing && myTurn ? 'dim' : '');
    return `<button class="card-btn ${cls}" data-act="play" data-id="${c.id}" aria-label="${esc(cardName(c))}">${cardHTML(c)}</button>`;
  }).join('');
  const secs = ui.deadline ? Math.max(0, Math.ceil((ui.deadline - Date.now()) / 1000)) : 0;
  const showCall = playing && s.callPenalty && v.hand.length <= 2 && v.hand.length > 0;

  return `<div class="game">
    <header class="topbar">
      <div class="tb-l"><b class="brand">Quatro Cores</b><span class="chip"><i class="fa-solid fa-door-open"></i> ${esc(v.code)}</span>
        <span class="chip" title="Modo"><i class="fa-solid fa-dice"></i> ${esc(s.mode === 'custom' ? 'Personalizado' : PRESETS[s.mode].label)}</span></div>
      <div class="tb-r">
        <button class="icon-btn" data-act="mute" aria-label="${typeof Sons !== 'undefined' && Sons.mudo() ? 'Ligar o som' : 'Desligar o som'}"><i class="fa-solid ${typeof Sons !== 'undefined' && Sons.mudo() ? 'fa-volume-xmark' : 'fa-volume-high'}"></i></button>
        ${typeof Sons !== 'undefined' && Sons.setMusica ? `<button class="icon-btn" data-act="musica" aria-label="${Sons.musica() ? 'Desligar a música' : 'Ligar a música'}" title="${Sons.musica() ? 'Música ligada' : 'Música desligada'}" style="${Sons.musica() ? '' : 'opacity:.45;text-decoration:line-through'}"><i class="fa-solid fa-music"></i></button>` : ''}
        <button class="icon-btn" data-act="theme" data-v="${currentTheme() === 'real' ? 'cartoon' : 'real'}" aria-label="Alternar estilo"><i class="fa-solid fa-palette"></i></button>
        <button class="icon-btn" data-act="leave" aria-label="Sair"><i class="fa-solid fa-right-from-bracket"></i></button>
      </div>
    </header>
    <div class="opps">${others.map(p => oppHTML(p, v)).join('')}</div>
    <section class="table">
      <div class="piles">
        <div class="pilebox">
          <button class="pile draw ${canDraw ? 'can' : ''}" data-act="draw" ${canDraw ? '' : 'disabled'} aria-label="Comprar carta">
            ${backHTML()}${v.pending > 0 ? `<span class="badge">+${v.pending}</span>` : ''}</button>
          <small class="plabel">${v.pending > 0 && myTurn ? 'Comprar ' + v.pending : 'Comprar (' + v.deckCount + ')'}</small>
        </div>
        <div class="pilebox">
          <div class="pile discard ring-${v.color}">${v.top ? cardHTML(v.top, ui.topChanged ? 'pop' : '') : ''}</div>
          <small class="plabel"><span class="cdot cd-${v.color}"></span> ${CNAME[v.color]} <i class="fa-solid ${v.dir === 1 ? 'fa-rotate-right' : 'fa-rotate-left'}" title="Sentido"></i></small>
        </div>
      </div>
      <div class="feed" aria-live="polite">${v.logs.slice(-3).map(l => `<div>${esc(l.m)}</div>`).join('')}</div>
    </section>
    <div class="status ${myTurn ? 'mine' : ''}">
      <span>${esc(status)}</span>
      ${secs ? `<span class="timer"><i class="fa-solid fa-clock"></i> <b id="timer">${secs}s</b></span>` : ''}
    </div>
    <section class="hand"><div class="hand-in ${v.hand.length > 9 ? 'tight' : ''}">${hand}</div></section>
    <footer class="actions">
      <span class="me-info"><i class="fa-solid fa-clone"></i> ${v.hand.length}${s.target ? ` &nbsp;<i class="fa-solid fa-trophy"></i> ${meP ? meP.score : 0}` : ''}</span>
      ${playing && myTurn && v.drawnId != null ? '<button class="btn" data-act="pass"><i class="fa-solid fa-forward"></i> Passar</button>' : ''}
      ${canDraw ? `<button class="btn" data-act="draw"><i class="fa-solid fa-hand"></i> Comprar${v.pending > 0 ? ' ' + v.pending : ''}</button>` : ''}
      ${showCall ? (meP && meP.called ? '<button class="btn" disabled><i class="fa-solid fa-check"></i> Avisado</button>' : '<button class="btn warn" data-act="call"><i class="fa-solid fa-bullhorn"></i> Última carta!</button>') : ''}
    </footer>
    ${v.phase === 'roundover' || v.phase === 'gameover' ? endHTML(v) : ''}
  </div>`;
}

function endHTML(v) {
  const w = v.players.find(p => p.id === v.winner);
  const isH = v.hostId === v.me, over = v.phase === 'gameover', t = v.settings.target;
  const rows = v.players.slice().sort((a, b) => t ? (b.score - a.score || a.count - b.count) : (a.count - b.count)).map((p, i) => `
    <li class="${p.id === v.winner ? 'win' : ''}"><span class="pos">${i + 1}</span>
      <span class="av" style="background:${AVATARS[p.av]}">${esc(initial(p.name))}</span><span class="nm">${esc(p.name)}</span>
      <span class="sc">${t ? `<i class="fa-solid fa-trophy"></i> ${p.score}` : `<i class="fa-solid fa-clone"></i> ${p.count}`}</span></li>`).join('');
  return `<div class="overlay"><div class="panel end">
    <div class="trophy"><i class="fa-solid ${over ? 'fa-trophy' : 'fa-flag-checkered'}"></i></div>
    <h2>${esc(w ? w.name : '')} ${over ? 'venceu a partida!' : 'venceu a rodada!'}</h2>
    ${t ? `<p class="muted">+${v.points} pontos nesta rodada. Meta: ${t} pontos.</p>` : '<p class="muted">Placar final (cartas restantes).</p>'}
    <ol class="rank">${rows}</ol>
    ${isH ? `<div class="row between">
        ${over ? '' : '<button class="btn primary" data-act="next"><i class="fa-solid fa-forward"></i> Próxima rodada</button>'}
        <button class="btn ${over ? 'primary' : ''}" data-act="tolobby"><i class="fa-solid fa-house"></i> Voltar ao salão</button></div>`
      : '<p class="muted center"><i class="fa-solid fa-hourglass-half"></i> Aguardando o anfitrião...</p>'}
  </div></div>`;
}

function renderModal() {
  const el = $('#modal'); if (!el) return;
  const m = ui.modal;
  if (!m || !view) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.classList.remove('hidden');
  if (m.type === 'color') {
    el.innerHTML = `<div class="sheet panel"><h3>Escolha uma cor</h3>
      <div class="colors">${COLORS.map(c => `<button class="color-btn cb-${c}" data-act="pickcolor" data-c="${c}"><i class="fa-solid fa-droplet"></i> ${CNAME[c]}</button>`).join('')}</div>
      <button class="btn" data-act="cancel">Cancelar</button></div>`;
  } else if (m.type === 'leave') {
    el.innerHTML = `<div class="sheet panel"><h3>Sair da partida?</h3>
      <p class="muted">${isHost ? 'Você é o anfitrião: a sala será encerrada para todos.' : 'Um bot assume o seu lugar. Você pode voltar com o mesmo código.'}</p>
      <button class="btn primary" data-act="leaveok"><i class="fa-solid fa-right-from-bracket"></i> Sair</button>
      <button class="btn" data-act="cancel">Continuar jogando</button></div>`;
  } else if (m.type === 'target') {
    const list = view.players.filter(p => p.id !== view.me).map(p => `<button class="btn target-btn" data-act="picktarget" data-id="${p.id}">
        <span class="av" style="background:${AVATARS[p.av]}">${esc(initial(p.name))}</span> ${esc(p.name)} <small>(${p.count} cartas)</small></button>`).join('');
    el.innerHTML = `<div class="sheet panel"><h3>Trocar de mão com quem?</h3><div class="targets">${list}</div><button class="btn" data-act="cancel">Cancelar</button></div>`;
  }
}

/* ---------- Interacao ---------- */
function tryPlay(id) {
  if (!view || view.phase !== 'playing') return;
  const card = view.hand.find(c => c.id === id); if (!card) return;
  const myTurn = view.cur === view.me;
  const ok = isPlayable(card, { top: view.top, color: view.color, pending: view.pending, stack: view.settings.stack, jumpIn: view.settings.jumpIn, myTurn, drawnId: view.drawnId });
  if (!ok) return toast(myTurn ? 'Essa carta não pode ser jogada agora.' : 'Ainda não é a sua vez.');
  if (card.c === 'w') ui.modal = { type: 'color', id };
  else if (view.settings.sevenZero && card.v === '7' && view.hand.length > 1) ui.modal = { type: 'target', id };
  else return send({ t: 'play', id });
  renderModal();
}
function copyText(t, okMsg) {
  const done = () => toast(okMsg);
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => toast('Não foi possível copiar.'));
  else { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Não foi possível copiar.'); } a.remove(); }
}

const actions = {
  theme: d => setTheme(d.v),
  mute: () => { if (typeof Sons !== 'undefined') Sons.setMudo(!Sons.mudo()); render(); },
  musica: () => { if (typeof Sons !== 'undefined' && Sons.setMusica) Sons.setMusica(!Sons.musica()); render(); },
  create: () => createRoom(),
  join: () => joinRoom(),
  leave: () => { if (view && (view.phase === 'playing' || view.phase === 'roundover')) { ui.modal = { type: 'leave' }; renderModal(); } else leaveRoom(); },
  leaveok: () => { ui.modal = null; renderModal(); leaveRoom(); },
  copycode: () => copyText(roomCode, 'Código copiado.'),
  copylink: () => copyText(location.href.split('#')[0] + '#' + roomCode, 'Link copiado.'),
  addbot: () => send({ t: 'addbot' }),
  kick: d => send({ t: 'kick', id: d.id }),
  start: () => send({ t: 'start' }),
  next: () => send({ t: 'next' }),
  tolobby: () => send({ t: 'tolobby' }),
  play: d => tryPlay(+d.id),
  draw: () => send({ t: 'draw' }),
  pass: () => send({ t: 'pass' }),
  call: () => send({ t: 'call' }),
  cancel: () => { ui.modal = null; renderModal(); },
  pickcolor: d => { const id = ui.modal && ui.modal.id; ui.modal = null; renderModal(); if (id != null) send({ t: 'play', id, color: d.c }); },
  picktarget: d => { const id = ui.modal && ui.modal.id; ui.modal = null; renderModal(); if (id != null) send({ t: 'play', id, target: d.id }); }
};

function init() {
  me.token = sstore('qc_token') || (() => { const t = Math.random().toString(36).slice(2) + Date.now().toString(36); sstore('qc_token', t); return t; })();
  ui.name = store('qc_name') || store('jogos-nome') || '';
  const th = store('qc_theme'); if (th === 'real' || th === 'cartoon') { document.body.classList.remove('theme-cartoon', 'theme-real'); document.body.classList.add('theme-' + th); }
  const mh = /^#([A-Za-z0-9]{4,6})$/.exec(location.hash || ''); if (mh) ui.code = mh[1].toUpperCase();
  const back = sstore('qc_room'); // recarregou no meio da partida: volta para a mesma vaga
  if (back && ui.name) { ui.code = back; setTimeout(joinRoom, 60); }

  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-act]'); if (!el || el.disabled) return;
    const fn = actions[el.dataset.act]; if (fn) fn(el.dataset, el);
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'name') { ui.name = t.value; }
    else if (t.id === 'code') { t.value = t.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); ui.code = t.value; }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'code') joinRoom(); });
  document.addEventListener('change', e => {
    const t = e.target; const key = t.dataset && t.dataset.set; if (!key) return;
    const val = t.type === 'checkbox' ? t.checked : (key === 'mode' ? t.value : +t.value);
    send({ t: 'settings', patch: { [key]: val } });
  });
  setInterval(heartbeat, 3000);
  setInterval(() => {
    const el = $('#timer'); if (el && ui.deadline) el.textContent = Math.max(0, Math.ceil((ui.deadline - Date.now()) / 1000)) + 's';
    if (view && view.phase === 'playing' && view.cur === view.me && ui.deadline) { const sec = Math.ceil((ui.deadline - Date.now()) / 1000); if (sec > 0 && sec <= 5 && sec !== lastTic) { lastTic = sec; som(sec <= 2 ? 'alerta' : 'tic'); } } // últimos 5 s
  }, 250);
  render();
}
init();
