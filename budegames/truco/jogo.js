/* Truco paulista e mineiro · Budegames */
(() => {
  const RANKS = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3']; // da mais fraca para a mais forte (fora as manilhas)
  const SUITS = ['o', 'e', 'c', 'p']; // ouros < espadas < copas < paus (ordem das manilhas)
  const SYM = { o: '♦︎', e: '♠︎', c: '♥︎', p: '♣︎' }, SNAME = { o: 'ouros', e: 'espadas', c: 'copas', p: 'paus' };
  const MINEIRO_MAN = { '4p': 3, '7c': 2, 'Ae': 1, '7o': 0 }; // zap, copas, espadilha, pica-fumo
  const VAL = { paulista: [1, 3, 6, 9, 12], mineiro: [2, 4, 6, 10, 12] };
  const CALL = { 3: 'TRUCO', 4: 'TRUCO', 6: 'SEIS', 9: 'NOVE', 10: 'DEZ', 12: 'DOZE' };
  const LIMIT = { paulista: 11, mineiro: 10 };
  const RANKNAME = { A: 'Ás', K: 'Rei', J: 'Valete', Q: 'Dama' };
  const cardName = c => (RANKNAME[c[0]] || c[0]) + ' de ' + SNAME[c[1]];
  function power(e, c) {
    if (c === 'X') return -1; // carta coberta
    if (e.modo === 'mineiro') { if (c in MINEIRO_MAN) return 100 + MINEIRO_MAN[c]; return RANKS.indexOf(c[0]); }
    if (c[0] === e.manilha) return 100 + SUITS.indexOf(c[1]);
    return RANKS.indexOf(c[0]);
  }
  const team = i => i % 2;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function newHand(e) {
    const deck = shuffle(RANKS.flatMap(r => SUITS.map(s => r + s)));
    e.hands = Array.from({ length: e.n }, () => deck.splice(0, 3));
    e.vira = e.modo === 'paulista' ? deck.pop() : null;
    e.manilha = e.vira ? RANKS[(RANKS.indexOf(e.vira[0]) + 1) % RANKS.length] : null;
    e.table = []; e.res = []; e.vaza = 0; e.played = []; e.pending = null; e.lastRaiseTeam = -1;
    e.lead = (e.dealer + 1) % e.n; e.turn = e.lead; e.handNo++;
    e.value = VAL[e.modo][0]; e.special = null; e.phase = 'play'; e.handWin = null; e.evt = { t: 'nova', i: e.lead, dealer: e.dealer };
    const L = LIMIT[e.modo], at = [0, 1].filter(t => e.score[t] === L);
    if (at.length === 2) { e.special = 'ferro'; } // mão de ferro: todo mundo joga sem ver as próprias cartas
    else if (at.length === 1) { e.special = 'onze'; e.specialTeam = at[0]; e.phase = 'decide'; for (let k = 0; k < e.n; k++) { const i = (e.lead + k) % e.n; if (team(i) === at[0]) { e.decider = i; break; } } }
  }
  function handWinner(e) {
    const r = e.res;
    const w = t => r.filter(x => x === t).length;
    if (w(0) >= 2) return 0; if (w(1) >= 2) return 1;
    if (r.length >= 2) {
      if (r[0] === 'E' && r[1] !== 'E') return r[1];
      if (r[0] !== 'E' && r[1] === 'E') return r[0];
    }
    if (r.length === 3) {
      if (r[2] === 'E') return r[0] !== 'E' ? r[0] : r[1] !== 'E' ? r[1] : 'E';
      return r[2];
    }
    return null;
  }
  function award(e, t, pts, why) {
    e.score[t] = Math.min(12, e.score[t] + pts); e.handWin = { t, pts, why }; e.phase = 'fimmao'; e.pending = null;
    e.evt = { t: 'fimmao', team: t, pts, why };
  }
  function resolveVaza(e) {
    let best = -2, bi = [], cards = e.table;
    for (const x of cards) { const p = power(e, x.c); if (p > best) { best = p; bi = [x.i]; } else if (p === best) bi.push(x.i); }
    const teams = new Set(bi.map(team));
    const r = teams.size > 1 || best < 0 ? 'E' : team(bi[0]);
    e.res.push(r); e.lastVaza = { cards: cards.slice(), r, by: r === 'E' ? null : bi[0] };
    e.evt = { t: 'vaza', r, i: r === 'E' ? null : bi[0], n: e.res.length };
    const hw = handWinner(e);
    if (hw !== null || e.res.length === 3) {
      if (hw === 'E' || hw === null) { e.handWin = { t: null, pts: 0, why: 'empate' }; e.phase = 'fimmao'; e.evt = { t: 'fimmao', team: null, pts: 0, why: 'empate' }; }
      else award(e, hw, e.value, 'vazas');
      return;
    }
    e.phase = 'mostra'; e.nextLead = r === 'E' ? e.lead : bi[0];
  }
  const nextValue = e => { const v = VAL[e.modo], k = v.indexOf(e.value); return k >= 0 && k < v.length - 1 ? v[k + 1] : null; };
  function canRaise(e, i) { return e.phase === 'play' && !e.pending && !e.special && nextValue(e) && e.lastRaiseTeam !== team(i) && e.turn === i; }

  /* ---------- robô ---------- */
  function strength(e, hand) { // 0..1 aproximado
    const ps = hand.map(c => power(e, c)).sort((a, b) => b - a);
    let s = 0; ps.forEach((p, k) => { const v = p >= 100 ? 1 + (p - 100) * .1 : p / 12; s += v * [1, .7, .45][k]; });
    return Math.min(1, s / 1.9);
  }
  function bestOnTable(e) { let b = -2, who = -1; for (const x of e.table) { const p = power(e, x.c); if (p > b) { b = p; who = x.i; } } return { b, who }; }
  function roboPlay(e, i, lvl) {
    const h = e.hands[i], ps = h.map(c => power(e, c));
    const order = h.map((c, k) => k).sort((a, b) => ps[a] - ps[b]); // da mais fraca para a mais forte
    if (lvl === 'facil' && Math.random() < .35) return { a: 'jogar', c: order[Math.floor(Math.random() * order.length)] };
    if (!e.table.length) { // abrindo a vaza
      const top = order[order.length - 1];
      if (e.vaza === 0) return { a: 'jogar', c: ps[top] >= 100 && order.length > 1 ? order[order.length - 2] : top }; // guarda a manilha
      return { a: 'jogar', c: order[order.length - 1] };
    }
    const { b, who } = bestOnTable(e);
    if (who >= 0 && team(who) === team(i) && b >= 8) { const k = order[0]; return e.vaza > 0 && lvl !== 'facil' ? { a: 'jogar', c: k, coberta: true } : { a: 'jogar', c: k }; }
    const beat = order.find(k => ps[k] > b);
    if (beat !== undefined) return { a: 'jogar', c: beat };
    const tie = order.find(k => ps[k] === b); if (tie !== undefined && e.vaza === 0 && lvl === 'dificil') return { a: 'jogar', c: tie };
    return e.vaza > 0 && lvl !== 'facil' ? { a: 'jogar', c: order[0], coberta: true } : { a: 'jogar', c: order[0] };
  }
  function teamStrength(e, i) {
    let s = strength(e, e.hands[i]);
    const won = e.res.filter(r => r === team(i)).length, lost = e.res.filter(r => r !== 'E' && r !== team(i)).length;
    s += won * .22 - lost * .25;
    const { b, who } = bestOnTable(e); if (who >= 0) s += team(who) === team(i) ? .1 : -.08;
    return s;
  }

  const DEF = {
    id: 'truco', somInicio: 'embaralhar', titulo: 'Truco', prefixo: 'truco-budegames-',
    descricao: 'Truco paulista (com vira) ou mineiro (manilhas fixas), em duplas ou 1 contra 1. Peça truco, blefe e leve a dupla aos 12 tentos.',
    cores: ['#e0574b', '#3d8bff', '#e0574b', '#3d8bff'], lugares: { min: 2, max: 4, validos: [2, 4] },
    nomesLugar: (k, n) => n === 4 ? (k % 2 ? 'dupla azul' : 'dupla vermelha') : '',
    robos: ['Seu Lúcio', 'Dona Zefa', 'Tio Nonato', 'Vó Cida'],
    roboDelay: 900,
    config: [
      { k: 'modo', label: 'Modalidade', opcoes: [['paulista', 'Truco paulista (com vira)'], ['mineiro', 'Truco mineiro (manilhas fixas)']], padrao: 'paulista' }
    ],
    regras: `<li><b>Cartas:</b> baralho sem 8, 9, 10 e coringas. Da mais forte para a mais fraca: 3, 2, Ás, Rei, Valete, Dama, 7, 6, 5, 4.</li>
      <li><b>Manilhas</b> ganham de todas. No <b>paulista</b>, vira-se uma carta (a vira) e a manilha é a carta seguinte; entre as manilhas, paus (zap) &gt; copas &gt; espadas &gt; ouros. No <b>mineiro</b> são fixas: 4 de paus (zap), 7 de copas, Ás de espadas (espadilha) e 7 de ouros.</li>
      <li>Cada mão tem até 3 vazas: leva a mão quem ganhar 2. Se a primeira empatar, a segunda decide; se a primeira tiver dono e a segunda empatar, ganha quem fez a primeira.</li>
      <li><b>Truco:</b> na sua vez, peça truco. O outro lado aceita, corre (você leva o valor atual) ou aumenta. Paulista: a mão vale 1 e sobe para 3, 6, 9 e 12. Mineiro: vale 2 e sobe para 4, 6, 10 e 12.</li>
      <li>Da segunda vaza em diante dá para jogar uma carta <b>coberta</b> (virada para baixo): ela não ganha de nada.</li>
      <li><b>Mão de onze</b> (paulista, ou <b>mão de dez</b> no mineiro): a dupla que chegou lá vê as cartas do parceiro e decide se joga (vale 3 no paulista, 4 no mineiro) ou corre. Não se pede truco. Se as duas duplas estiverem na mesma situação, é <b>mão de ferro</b>: todos jogam sem ver as próprias cartas.</li>
      <li>Vence quem fizer <b>12 tentos</b> primeiro.</li>`,
    capa: `<div class="tcap"><span class="tcard r" style="--rot:-16deg">3<small>♥︎</small></span><span class="tcard" style="--rot:-4deg">4<small>♣︎</small></span><span class="tcard r" style="--rot:9deg">7<small>♦︎</small></span><span class="tcall">TRUCO!</span></div>`,
    novo(cfg, n, prev) {
      const e = { n, modo: cfg.modo === 'mineiro' ? 'mineiro' : 'paulista', score: [0, 0], dealer: prev ? (prev.dealer0 + 1) % n : n - 1, handNo: 0, hands: [], table: [], res: [], log: [] };
      e.dealer0 = e.dealer;
      newHand(e); return e;
    },
    vez(e) {
      if (e.score[0] >= 12 || e.score[1] >= 12) return [];
      if (e.phase === 'mostra' || e.phase === 'fimmao') return [];
      if (e.pending) return [e.pending.resp];
      if (e.phase === 'decide') return [e.decider];
      return [e.turn];
    },
    tick: e => (e.score[0] >= 12 || e.score[1] >= 12) ? 0 : e.phase === 'mostra' ? (e.n === 4 ? 2600 : 2100) : e.phase === 'fimmao' ? 3000 : 0,
    passo(e) {
      if (e.phase === 'mostra') { e.table = []; e.vaza++; e.lead = e.nextLead; e.turn = e.lead; e.phase = 'play'; e.evt = { t: 'vez', i: e.turn }; return; }
      if (e.phase === 'fimmao') { e.dealer = (e.dealer + 1) % e.n; newHand(e); }
    },
    agir(e, i, m) {
      if (e.score[0] >= 12 || e.score[1] >= 12) return 'A partida acabou.';
      if (!m || typeof m !== 'object') return 'Jogada inválida.';
      if (e.phase === 'mostra' || e.phase === 'fimmao') return 'Aguarde.';
      if (e.pending) {
        const P = e.pending; if (i !== P.resp) return 'Aguarde a resposta do pedido.';
        if (m.a === 'aceitar') { e.value = P.to; e.lastRaiseTeam = team(P.by); e.pending = null; e.evt = { t: 'aceitou', i, v: e.value }; return; }
        if (m.a === 'correr') { award(e, team(P.by), e.value, 'correu'); e.evt.i = i; return; }
        if (m.a === 'aumentar') { const nv = (() => { const v = VAL[e.modo], k = v.indexOf(P.to); return k >= 0 && k < v.length - 1 ? v[k + 1] : null; })(); if (!nv) return 'Não dá para aumentar mais.';
          e.value = P.to; e.lastRaiseTeam = team(P.by); e.pending = { by: i, to: nv, resp: P.by }; e.evt = { t: 'pediu', i, v: nv }; return; }
        return 'Responda: aceitar, correr ou aumentar.';
      }
      if (e.phase === 'decide') {
        if (i !== e.decider) return 'Aguarde a decisão da mão de ' + LIMIT[e.modo] + '.';
        const t = team(i), base = e.modo === 'paulista' ? 3 : 4;
        if (m.a === 'jogar11') { e.value = base; e.phase = 'play'; e.evt = { t: 'jogar11', i }; return; }
        if (m.a === 'correr11') { award(e, 1 - t, VAL[e.modo][0], 'correu11'); e.evt.i = i; return; }
        return 'Decida: jogar ou correr.';
      }
      if (i !== e.turn) return 'Não é a sua vez.';
      if (m.a === 'truco') { if (!canRaise(e, i)) return 'Agora não dá para pedir aumento.'; const to = nextValue(e); e.pending = { by: i, to, resp: (i + 1) % e.n }; e.evt = { t: 'pediu', i, v: to }; return; }
      if (m.a === 'jogar') {
        const k = m.c | 0, h = e.hands[i]; if (m.c === undefined || k < 0 || k >= h.length) return 'Carta inválida.';
        const cov = !!m.coberta; if (cov && e.vaza === 0) return 'Só dá para jogar coberta da segunda vaza em diante.';
        const c = h.splice(k, 1)[0]; e.table.push({ i, c: cov ? 'X' : c, real: c }); (e.played = e.played || []).push(c);
        e.evt = { t: 'jogou', i, c: cov ? 'X' : c };
        if (e.table.length === e.n) resolveVaza(e); else e.turn = (e.turn + 1) % e.n;
        return;
      }
      return 'Jogada inválida.';
    },
    visao(e, i) {
      const ferro = e.special === 'ferro' && e.phase !== 'fimmao';
      const v = { n: e.n, modo: e.modo, score: e.score, value: e.value, vira: e.vira, manilha: e.manilha, phase: e.phase, turn: e.turn, lead: e.lead, dealer: e.dealer, vaza: e.vaza, res: e.res,
        table: e.table.map(x => ({ i: x.i, c: x.c })), counts: e.hands.map(h => h.length), pending: e.pending, special: e.special, specialTeam: e.specialTeam, decider: e.decider, handWin: e.handWin, evt: e.evt, handNo: e.handNo, lastRaiseTeam: e.lastRaiseTeam,
        canRaise: i >= 0 && canRaise(e, i), next: nextValue(e), lastVaza: e.lastVaza ? { r: e.lastVaza.r, by: e.lastVaza.by } : null };
      if (i >= 0) v.hand = ferro ? e.hands[i].map(() => 'X') : e.hands[i];
      if (i >= 0 && e.n === 4 && e.special === 'onze' && e.phase === 'decide' && team(i) === e.specialTeam) v.partner = e.hands[(i + 2) % 4];
      if (e.phase === 'fimmao') v.reveal = e.hands; // no fim da mão as cartas que sobraram aparecem
      return v;
    },
    segredo: (e, j) => e.phase === 'fimmao' || (e.special === 'onze' && e.phase === 'decide') || !e.hands[j] || !e.hands[j].length ? null : JSON.stringify(e.hands[j]),
    fim: e => e.score[0] >= 12 || e.score[1] >= 12 ? (() => { const t = e.score[0] >= 12 ? 0 : 1; const w = [...Array(e.n).keys()].filter(i => team(i) === t); return { vencedores: w, texto: `${w.map(i => `{n${i}}`).join(' e ')} ${w.length > 1 ? 'fizeram' : 'fez'} 12 tentos: ${e.score[t]} a ${e.score[1 - t]}!` }; })() : null,
    robo(e, i, lvl) {
      const bluff = { facil: .02, medio: .07, dificil: .1 }[lvl] ?? .07;
      if (e.pending) {
        const s = teamStrength(e, i) + (Math.random() - .5) * (lvl === 'facil' ? .5 : .15);
        const need = .48 + (e.pending.to / 12) * .22;
        const nv = (() => { const v = VAL[e.modo], k = v.indexOf(e.pending.to); return k >= 0 && k < v.length - 1 ? v[k + 1] : null; })();
        if (s > need + .3 && nv && lvl !== 'facil') return { a: 'aumentar' };
        if (s > need || Math.random() < bluff) return { a: 'aceitar' };
        return { a: 'correr' };
      }
      if (e.phase === 'decide') { const hs = strength(e, e.hands[i]) + (e.n === 4 ? strength(e, e.hands[(i + 2) % 4]) * .6 : 0); return { a: hs > (e.n === 4 ? .75 : .5) ? 'jogar11' : 'correr11' }; }
      if (canRaise(e, i)) {
        const s = teamStrength(e, i);
        if ((s > .72 && Math.random() < .75) || Math.random() < bluff * (e.vaza ? 1.4 : .6)) return { a: 'truco' };
      }
      if (e.special === 'ferro') return { a: 'jogar', c: Math.floor(Math.random() * e.hands[i].length) };
      return roboPlay(e, i, lvl);
    },
    status(v, i, ns) {
      const nm = k => k === i ? 'Você' : ns[k];
      if (v.pending) return v.pending.resp === i ? `${ns[v.pending.by]} pediu ${CALL[v.pending.to]}! Aceita, corre ou aumenta?` : `${nm(v.pending.by)} pediu ${CALL[v.pending.to]}. Aguardando ${nm(v.pending.resp) === 'Você' ? 'você' : ns[v.pending.resp]}...`;
      if (v.phase === 'decide') return v.decider === i ? `Mão de ${v.modo === 'paulista' ? 'onze' : 'dez'}: jogar ou correr?` : `Mão de ${v.modo === 'paulista' ? 'onze' : 'dez'}: ${ns[v.decider]} está decidindo`;
      if (v.phase === 'mostra') return v.lastVaza && v.lastVaza.r === 'E' ? 'Vaza empatada!' : `${nm(v.lastVaza.by)} ${v.lastVaza.by === i ? 'fez' : 'fez'} a vaza`;
      if (v.phase === 'fimmao') { const h = v.handWin; if (!h || h.t === null) return 'Mão empatada: ninguém marca'; const myT = i >= 0 ? i % 2 : -1; return `${myT === h.t ? (v.n === 4 ? 'Sua dupla' : 'Você') : (v.n === 4 ? 'A outra dupla' : ns[h.t])} ${h.why === 'correu' || h.why === 'correu11' ? 'levou (o outro lado correu)' : 'levou a mão'}: +${h.pts}`; }
      return v.turn === i ? (v.special === 'ferro' ? 'Mão de ferro: jogue sem ver as cartas' : 'Sua vez de jogar') : `Vez de ${ns[v.turn]}`;
    },
    extraChip: (v, i) => v.dealer === i ? ' <span class="chip" style="padding:0 6px;font-size:11px" title="Quem deu as cartas">dá</span>' : '',
    desenhar(el, v, ctx) {
      const me = ctx.gi < 0 ? 0 : ctx.gi, n = v.n, myT = me % 2, esc = ctx.esc;
      const card = (c, extra, attrs) => c === 'X' ? `<span class="tcard back ${extra || ''}" ${attrs || ''}></span>` : `<span class="tcard ${c[1] === 'c' || c[1] === 'o' ? 'r' : ''} ${(v.modo === 'mineiro' ? c in MINEIRO_MAN : c[0] === v.manilha) ? 'man' : ''} ${extra || ''}" ${attrs || ''} title="${cardName(c)}">${c[0]}<small>${SYM[c[1]]}</small><b>${SYM[c[1]]}</b></span>`;
      const rel = k => (k - me + n) % n; // 0 = eu (embaixo)
      const spot = k => n === 2 ? ['s', 'n'][rel(k)] : ['s', 'e', 'n', 'w'][rel(k)];
      const pts = t => v.score[t];
      const teamName = t => n === 4 ? (t === myT && ctx.gi >= 0 ? 'Nós' : ctx.gi >= 0 ? 'Eles' : ['Vermelhos', 'Azuis'][t]) : (ctx.gi >= 0 ? (t === myT ? 'Você' : ctx.nomes[1 - me]) : ctx.nomes[t]);
      const tentos = s => Array.from({ length: 12 }, (_, k) => `<i class="${k < s ? 'on' : ''}"></i>`).join('');
      const resDots = [0, 1, 2].map(k => { const r = v.res[k]; return `<i class="${r === undefined ? '' : r === 'E' ? 'e' : r === myT ? 'w' : 'l'}" title="${r === undefined ? '' : r === 'E' ? 'empate' : r === myT ? 'ganhou' : 'perdeu'}"></i>`; }).join('');
      let seats = '';
      for (let k = 0; k < n; k++) {
        if (k === me && ctx.gi >= 0) continue;
        const sp = spot(k), cnt = v.counts[k], rv = v.reveal && v.reveal[k];
        seats += `<div class="tseat ${sp} ${v.turn === k && v.phase === 'play' && !v.pending ? 'turn' : ''} ${v.pending && v.pending.resp === k ? 'turn' : ''}"><div class="tname" style="--tc:${ctx.cores[k]}">${esc(ctx.nomes[k])}${v.dealer === k ? ' <span class="mute">(dá)</span>' : ''}</div><div class="thand">${rv ? rv.map(c => card(c, 'sm')).join('') : Array.from({ length: cnt }, () => card('X', 'sm')).join('')}</div></div>`;
      }
      const played = v.table.map(x => `<div class="tplay ${spot(x.i)}">${card(x.c, v.lastVaza && v.phase === 'mostra' && v.lastVaza.by === x.i ? 'win' : '')}</div>`).join('');
      const callTxt = v.evt && v.evt.t === 'pediu' ? `<div class="tbubble ${spot(v.evt.i)}">${CALL[v.evt.v]}!</div>` : v.evt && v.evt.t === 'aceitou' ? `<div class="tbubble ${spot(v.evt.i)} ok">Desce!</div>` : v.evt && v.evt.t === 'fimmao' && (v.evt.why === 'correu' || v.evt.why === 'correu11') && v.evt.i !== undefined ? `<div class="tbubble ${spot(v.evt.i)} no">Corri!</div>` : '';
      let center = `<div class="tcenter">${v.vira ? `<div class="tvira"><span class="tdeck"></span>${card(v.vira, 'vira')}<small>vira · manilha ${RANKNAME[v.manilha] || v.manilha}</small></div>` : `<div class="tvira"><span class="tdeck"></span><small>manilhas fixas</small></div>`}${played}</div>`;
      // minha mão
      const myHand = ctx.gi >= 0 ? v.hand || [] : [];
      const canPlay = ctx.meuTurno && v.phase === 'play' && !v.pending;
      const st = Mesa.def()._st || (Mesa.def()._st = { cov: false });
      if (!canPlay || v.vaza === 0) st.cov = false;
      let mine = '';
      if (ctx.gi >= 0) mine = `<div class="tseat s me ${canPlay ? 'turn' : ''}"><div class="thand mine ${canPlay ? 'can' : ''} ${st.cov ? 'cov' : ''}">${myHand.map((c, k) => card(c, '', `data-k="${k}" role="button" tabindex="${canPlay ? 0 : -1}"`)).join('')}</div></div>`;
      let acts = '';
      if (ctx.gi >= 0 && v.pending && v.pending.resp === ctx.gi) {
        const nv = (() => { const val = VAL[v.modo], k = val.indexOf(v.pending.to); return k >= 0 && k < val.length - 1 ? val[k + 1] : null; })();
        acts = `<button class="btn gold" data-ta="aceitar"><i class="fa-solid fa-check"></i> Aceitar (vale ${v.pending.to})</button>${nv ? `<button class="btn tbig" data-ta="aumentar">${CALL[nv]}!</button>` : ''}<button class="btn red" data-ta="correr"><i class="fa-solid fa-person-running"></i> Correr</button>`;
      } else if (ctx.gi >= 0 && v.phase === 'decide' && v.decider === ctx.gi) {
        acts = `${v.partner ? `<div class="tpartner"><span class="mute">Cartas do parceiro:</span> ${v.partner.map(c => card(c, 'sm')).join('')}</div>` : ''}<button class="btn gold" data-ta="jogar11"><i class="fa-solid fa-play"></i> Jogar (vale ${v.modo === 'paulista' ? 3 : 4})</button><button class="btn red" data-ta="correr11"><i class="fa-solid fa-person-running"></i> Correr</button>`;
      } else if (canPlay) {
        if (v.canRaise) acts += `<button class="btn tbig" data-ta="truco">${CALL[v.next]}!</button>`;
        if (v.vaza > 0 && v.special !== 'ferro') acts += `<button class="btn ${st.cov ? 'gold' : ''}" data-cov><i class="fa-solid fa-eye-slash"></i> ${st.cov ? 'Jogando coberta' : 'Jogar coberta'}</button>`;
      }
      el.innerHTML = `<div class="truco n${n}">
        <div class="tscore"><div class="tt ${myT === 0 || ctx.gi < 0 ? 'mine' : ''}" style="--tc:${ctx.cores[0]}"><b>${esc(teamName(0))}</b><span class="tnum">${pts(0)}</span><span class="tpips">${tentos(pts(0))}</span></div>
          <div class="tmid"><span class="tval">Vale ${v.value}</span><span class="tres">${resDots}</span><span class="mute" style="font-size:12px">${v.modo === 'paulista' ? 'Paulista' : 'Mineiro'}${v.special === 'onze' ? (v.modo === 'paulista' ? ' · mão de onze' : ' · mão de dez') : v.special === 'ferro' ? ' · mão de ferro' : ''}</span></div>
          <div class="tt ${myT === 1 && ctx.gi >= 0 ? 'mine' : ''}" style="--tc:${ctx.cores[1]}"><b>${esc(teamName(1))}</b><span class="tnum">${pts(1)}</span><span class="tpips">${tentos(pts(1))}</span></div></div>
        <div class="tfelt">${seats}${center}${callTxt}${mine}</div>
        <div class="tacts">${acts}</div></div>`;
      // no celular: 1º toque escolhe a carta (ela sobe), 2º toque joga. Com mouse, um clique já joga.
      const toque = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches, hk = JSON.stringify(v.hand || []) + v.vaza;
      if (st.pickKey !== hk) { st.pickKey = hk; st.pick = -1; }
      const marca = () => el.querySelectorAll('.thand.mine .tcard').forEach(c => c.classList.toggle('pick', +c.dataset.k === st.pick));
      el.querySelectorAll('.thand.mine .tcard').forEach(c => c.onclick = () => { if (!canPlay) return ctx.toast(v.pending ? 'Aguarde a resposta do pedido.' : 'Aguarde a sua vez.');
        const k = +c.dataset.k; if (toque && st.pick !== k) { st.pick = k; marca(); ctx.som('clique'); ctx.toast('Toque de novo na carta para jogar.'); return; }
        st.pick = -1; ctx.enviar({ a: 'jogar', c: k, coberta: st.cov || undefined }); st.cov = false; });
      marca();
      el.querySelectorAll('.thand.mine .tcard').forEach(c => c.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); c.click(); } });
      el.querySelectorAll('[data-ta]').forEach(b => b.onclick = () => { ctx.enviar({ a: b.dataset.ta }); });
      const cv = el.querySelector('[data-cov]'); if (cv) cv.onclick = () => { st.cov = !st.cov; Mesa.def().desenhar(el, v, ctx); };
      const A = ctx.anterior;
      if (A && v.evt && JSON.stringify(A.evt) !== JSON.stringify(v.evt)) {
        const E = v.evt, S = { jogou: E.c === 'X' ? 'virar' : 'carta', vaza: 'vaza', pediu: 'grito', aceitou: 'aceitar', jogar11: 'aceitar', nova: 'distribuir' }[E.t];
        if (S) ctx.som(S, S === 'distribuir' ? { n: 6 } : undefined);
        else if (E.t === 'fimmao') ctx.som(/correu/.test(E.why || '') ? 'correr' : !v.handWin || v.handWin.t === null ? 'empate' : v.handWin.t === myT ? 'ponto' : 'errado');
      }
    }
  };
  /* robô difícil: simula muitas distribuições possíveis das cartas escondidas e estima a chance de ganhar a mão */
  const ALL = RANKS.flatMap(r => SUITS.map(x => r + x));
  function winProb(e, i, first, N) {
    const seen = new Set([...e.hands[i], ...(e.played || []), ...(e.vira ? [e.vira] : [])]);
    const unseen = ALL.filter(c => !seen.has(c)); let wins = 0, tot = 0;
    for (let s = 0; s < N; s++) {
      const pool = shuffle(unseen.slice());
      const sim = { n: e.n, modo: e.modo, manilha: e.manilha, vira: e.vira, score: [0, 0], value: 1, hands: e.hands.map((h, j) => j === i ? h.slice() : pool.splice(0, h.length)),
        table: e.table.map(x => Object.assign({}, x)), res: e.res.slice(), vaza: e.vaza, lead: e.lead, turn: e.turn, phase: 'play', pending: null, special: null, lastRaiseTeam: -1, played: [], dealer: e.dealer };
      if (first) { const err = DEF.agir(sim, i, first); if (err) return 0; }
      let guard = 0;
      while (sim.phase !== 'fimmao' && guard++ < 30) {
        if (sim.phase === 'mostra') { DEF.passo(sim); continue; }
        const j = sim.turn; DEF.agir(sim, j, roboPlay(sim, j, 'medio'));
      }
      tot++; if (sim.handWin && sim.handWin.t === team(i)) wins++; else if (sim.handWin && sim.handWin.t === null) wins += .5;
    }
    return tot ? wins / tot : .5;
  }
  const baseRobo = DEF.robo;
  DEF.robo = function (e, i, lvl) {
    if (lvl !== 'dificil' || e.special === 'ferro') return baseRobo(e, i, lvl);
    const N = typeof __TESTE__ !== 'undefined' ? 24 : 70;
    if (e.pending) {
      const p = winProb(e, i, null, N), to = e.pending.to, cur = e.value;
      const nv = (() => { const v = VAL[e.modo], k = v.indexOf(to); return k >= 0 && k < v.length - 1 ? v[k + 1] : null; })();
      if (p > .8 && nv) return { a: 'aumentar' };
      if (p > (to - cur) / (2 * to) + .06 || Math.random() < .03) return { a: 'aceitar' };
      return { a: 'correr' };
    }
    if (e.phase === 'decide') return { a: winProb(e, i, null, N) > .42 ? 'jogar11' : 'correr11' };
    const h = e.hands[i];
    const cands = []; h.forEach((c, k) => { cands.push({ a: 'jogar', c: k }); });
    if (e.vaza > 0) { const low = h.map((c, k) => k).sort((a, b) => power(e, h[a]) - power(e, h[b]))[0]; cands.push({ a: 'jogar', c: low, coberta: true }); }
    let best = null, bp = -1;
    for (const m of cands) { const p = winProb(e, i, m, Math.ceil(N * .7)) - (m.coberta ? 0 : power(e, h[m.c]) * .0008); if (p > bp) { bp = p; best = m; } }
    if (canRaise(e, i)) { const p = winProb(e, i, null, N); if (p > .7 || (p > .35 && Math.random() < .06)) return { a: 'truco' }; }
    return best;
  };
  Mesa.iniciar(DEF);
})();
