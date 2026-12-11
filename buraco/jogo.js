/* Buraco · Budegames */
(() => {
  const C = Cartas;
  const VAL = { A: 1, J: 11, Q: 12, K: 13 }, val = c => VAL[C.rank(c)] || +C.rank(c);
  const PTS = c => C.isJoker(c) ? 20 : C.rank(c) === 'A' ? 15 : C.rank(c) === '2' ? 10 : val(c) >= 8 ? 10 : 5;
  const isWildCand = c => C.isJoker(c) || C.rank(c) === '2';
  const team = (e, i) => e.n === 2 ? i : i % 2;
  /* ---------- sequência do mesmo naipe (com no máximo um curinga: coringa ou 2) ---------- */
  function seq(cards) {
    if (!Array.isArray(cards) || cards.length < 3) return null;
    if (cards.filter(C.isJoker).length > 1) return null;
    const opts = [-1, ...cards.map((c, k) => isWildCand(c) ? k : -1).filter(k => k >= 0)];
    let best = null;
    for (const w of opts) {
      const nat = cards.filter((_, k) => k !== w); if (nat.some(C.isJoker)) continue;
      const su = C.suit(nat[0]); if (nat.some(c => C.suit(c) !== su)) continue;
      const aces = nat.filter(c => C.rank(c) === 'A').length; if (aces > 2) continue;
      for (const hi of aces === 2 ? [2] : [0, 1]) {
        let vs = nat.map(c => C.rank(c) === 'A' ? (hi === 1 ? 14 : 1) : val(c));
        if (hi === 2) { let first = true; vs = nat.map(c => C.rank(c) === 'A' ? (first ? (first = false, 1) : 14) : val(c)); }
        vs.sort((a, b) => a - b); if (vs.some((v, k) => k && v === vs[k - 1])) continue;
        const span = vs[vs.length - 1] - vs[0] + 1, gaps = span - vs.length, wild = w >= 0 ? 1 : 0;
        if (gaps > wild) continue;
        if (wild && gaps === 0 && vs[0] === 1 && vs[vs.length - 1] === 14) continue;
        const r = { ok: true, clean: w < 0, suit: su, lo: vs[0], hi: vs[vs.length - 1], wild: w >= 0 ? cards[w] : null, n: cards.length };
        if (!best || (r.clean && !best.clean)) best = r;
      }
    }
    return best;
  }
  function ordered(cards) { // em ordem para mostrar (curinga no buraco que ele tapa, ou na ponta)
    const s = seq(cards); if (!s) return cards;
    const nat = cards.slice(); if (!s.clean) nat.splice(nat.indexOf(s.wild), 1);
    const aces = nat.filter(c => C.rank(c) === 'A'), byV = new Map();
    for (const c of nat) { let v = val(c); if (C.rank(c) === 'A') v = aces.length === 2 ? (byV.has(1) ? 14 : 1) : (s.lo === 1 ? 1 : 14); byV.set(v, c); }
    const out = []; for (let v = s.lo; v <= s.hi; v++) out.push(byV.has(v) ? byV.get(v) : s.wild);
    if (!s.clean && !out.includes(s.wild)) { if (s.hi < 14) out.push(s.wild); else out.unshift(s.wild); }
    return out;
  }
  const canastra = m => m.length >= 7 ? (seq(m) && seq(m).clean ? 'limpa' : 'suja') : null;
  const take = (hand, cs) => { const h = hand.slice(); for (const c of cs) { const k = h.indexOf(c); if (k < 0) return null; h.splice(k, 1); } return h; };
  function canBater(e, t, melds) { const ms = melds || e.melds[t]; return ms.some(m => e.bater === 'qualquer' ? canastra(m) : canastra(m) === 'limpa'); }
  const mortoAvail = (e, t) => !e.tookMorto[t] && e.mortos.length > 0;
  function deal(e) {
    const deck = C.shuffle(C.baralho(C.R52, 2, 4));
    e.hands = Array.from({ length: e.n }, () => deck.splice(0, 11));
    e.mortos = [deck.splice(0, 11), deck.splice(0, 11)]; e.lixo = [deck.pop()]; e.monte = deck;
    e.melds = [[], []]; e.tl = []; e.tlI = null; e.tookMorto = [false, false]; e.stall = 0; e.turn = (e.dealer + 1) % e.n; e.phase = 'compra'; e.bateu = null; e.result = null; e.seq++; e.last = null;
  }
  function endRound(e, who) {
    const res = [0, 1].map(t => {
      const inMelds = e.melds[t].reduce((a, m) => a + m.reduce((b, c) => b + PTS(c), 0), 0);
      const bonus = e.melds[t].reduce((a, m) => a + (canastra(m) === 'limpa' ? 200 : canastra(m) === 'suja' ? 100 : 0), 0);
      const inHand = [...Array(e.n).keys()].filter(i => team(e, i) === t).reduce((a, i) => a + e.hands[i].reduce((b, c) => b + PTS(c), 0), 0);
      const bat = who !== null && team(e, who) === t ? 100 : 0, morto = e.tookMorto[t] ? 0 : -100;
      return { inMelds, bonus, inHand, bat, morto, total: inMelds + bonus - inHand + bat + morto };
    });
    e.result = res; e.scores = e.scores.map((s, t) => s + res[t].total); e.bateu = who;
    const mx = Math.max(...e.scores);
    e.phase = mx >= e.meta && e.scores[0] !== e.scores[1] ? 'over' : 'fimrodada';
  }
  function emptied(e, i, viaDiscard) { // a mão de i acabou
    const t = team(e, i);
    if (mortoAvail(e, t)) { e.hands[i] = e.mortos.pop(); e.tookMorto[t] = true; e.last = Object.assign({}, e.last || {}, { morto: i }); (e.tl = e.tl || []).push('pegou o morto'); if (viaDiscard) nextTurn(e); return; }
    endRound(e, i);
  }
  function nextTurn(e) { e.turn = (e.turn + 1) % e.n; e.phase = 'compra'; if (e.stall >= 40) endRound(e, null); } // 40 vezes seguidas sem comprar do monte: rodada encerrada
  /* ---------- robô ---------- */
  function runs(hand) { // sequências naturais de 3+ na mão
    const out = [];
    for (const su of C.SUITS) {
      const cs = hand.filter(c => !C.isJoker(c) && C.suit(c) === su);
      for (const hi of [false, true]) {
        const byV = new Map(); cs.forEach(c => { const v = C.rank(c) === 'A' ? (hi ? 14 : 1) : val(c); if (!byV.has(v)) byV.set(v, c); });
        let cur = [];
        for (let v = 1; v <= 15; v++) { if (byV.has(v)) cur.push(byV.get(v)); else { if (cur.length >= 3) out.push(cur); cur = []; } }
      }
    }
    return out.sort((a, b) => b.length - a.length);
  }
  function legalMeldEffect(e, i, newHand, newMelds) {
    const t = team(e, i);
    if (newHand.length === 0) return mortoAvail(e, t) || canBater(e, t, newMelds);
    if (newHand.length === 1 && !mortoAvail(e, t) && !canBater(e, t, newMelds)) return false;
    return true;
  }
  Mesa.iniciar({
    id: 'buraco', somInicio: 'embaralhar', titulo: 'Buraco', prefixo: 'buraco-budegames-',
    descricao: 'Sequências, canastras e o morto: o buraco de família, em duplas ou 1 contra 1. Baixe os jogos, faça canastra limpa e bata primeiro.',
    cores: ['#e0574b', '#3d8bff', '#e0574b', '#3d8bff'], lugares: { min: 2, max: 4, validos: [2, 4] },
    nomesLugar: (k, n) => n === 4 ? (k % 2 ? 'dupla azul' : 'dupla vermelha') : '',
    robos: ['Seu Lúcio', 'Dona Zefa', 'Tio Nonato', 'Vó Cida'],
    roboDelay: 750,
    config: [
      { k: 'meta', label: 'A partida vai até', opcoes: [[1500, '1.500 pontos'], [2000, '2.000 pontos'], [3000, '3.000 pontos'], [600, '600 pontos (rapidinho)']], padrao: 1500 },
      { k: 'bater', label: 'Para bater precisa de', opcoes: [['limpa', 'Uma canastra limpa'], ['qualquer', 'Qualquer canastra']], padrao: 'limpa' }
    ],
    regras: `<li>Dois baralhos com 4 coringas, 11 cartas para cada um e 2 <b>mortos</b> de 11 cartas.</li>
      <li>Na sua vez: <b>compre</b> uma carta do monte ou pegue <b>o lixo inteiro</b>. Depois baixe jogos ou junte cartas nos jogos da sua dupla, e <b>descarte</b> uma carta para passar a vez.</li>
      <li>Jogo é uma <b>sequência</b> de 3 ou mais cartas do mesmo naipe (o Ás vai antes do 2 ou depois do Rei). Coringas e 2 servem de curinga, com no máximo um curinga por jogo.</li>
      <li>Com 7 cartas ou mais, o jogo vira <b>canastra</b>: limpa (sem curinga) vale +200, suja +100.</li>
      <li>Quando sua mão acaba pela primeira vez, sua dupla pega o <b>morto</b> e continua. Para <b>bater</b> (acabar a rodada, +100) é preciso ter pegado o morto e ter uma canastra limpa.</li>
      <li>Pontos das cartas: coringa 20, Ás 15, 2 a 10 pontos, do 8 ao Rei 10, do 3 ao 7 5. As cartas baixadas somam, e as que ficaram na mão descontam. Quem não pegou o morto perde 100.</li>
      <li><b>Como jogar na tela:</b> toque nas cartas da mão para selecionar. "Baixar jogo" cria uma sequência nova; tocar num jogo da sua dupla junta as cartas selecionadas nele; "Descartar" usa uma carta selecionada.</li>`,
    capa: `<div class="bucap">${['5o', '6o', '7o', '8o', 'X1', '10o', 'Jo'].map((c, k) => C.html(c, { cls: 'lg', attrs: `style="--k:${k}"` })).join('')}<span class="bucall">CANASTRA!</span></div>`,
    novo(cfg, n, prev) {
      const e = { n, meta: +cfg.meta || 1500, bater: cfg.bater === 'qualquer' ? 'qualquer' : 'limpa', scores: [0, 0], dealer: prev ? (prev.dealer0 + 1) % n : n - 1, round: 1, seq: 0 };
      e.dealer0 = e.dealer; deal(e); return e;
    },
    vez: e => e.phase === 'over' || e.phase === 'fimrodada' ? [] : [e.turn],
    tick: e => e.phase === 'fimrodada' ? 12000 : 0, // tempo para ler a tabela de pontos
    passo(e) { e.dealer = (e.dealer + 1) % e.n; e.round++; deal(e); },
    agir(e, i, m) {
      if (e.phase === 'over') return 'A partida acabou.';
      if (e.phase === 'fimrodada') return 'Aguarde a próxima rodada.';
      if (i !== e.turn) return 'Não é a sua vez.';
      if (!m || typeof m !== 'object') return 'Jogada inválida.';
      const t = team(e, i), h = e.hands[i];
      if (e.phase === 'compra') {
        if (m.a === 'monte') { if (!e.monte.length) { endRound(e, null); return; } e.stall = 0; h.push(e.monte.pop()); e.phase = 'jogo'; e.last = { i, a: 'monte' }; e.tl = ['comprou do monte']; e.tlI = i; e.seq++; return; }
        if (m.a === 'lixo') { if (!e.lixo.length) return 'O lixo está vazio.'; e.stall = (e.stall || 0) + 1; e.last = { i, a: 'lixo', n: e.lixo.length, top: e.lixo[e.lixo.length - 1] }; e.tl = [`pegou o lixo (${e.lixo.length} carta${e.lixo.length > 1 ? 's' : ''})`]; e.tlI = i; h.push(...e.lixo); e.lixo = []; e.phase = 'jogo'; e.seq++; return; }
        return 'Primeiro compre do monte ou pegue o lixo.';
      }
      if (m.a === 'baixar') {
        const cs = Array.isArray(m.cs) ? m.cs.map(String) : []; const nh = take(h, cs); if (!nh || !cs.length) return 'Selecione cartas da sua mão.';
        if (!seq(cs)) return 'Isso não forma uma sequência válida (3 ou mais do mesmo naipe, no máximo um curinga).';
        const nm = e.melds[t].concat([ordered(cs)]);
        if (!legalMeldEffect(e, i, nh, nm)) return nh.length ? 'Você ficaria sem poder descartar a última carta (ainda não pode bater).' : 'Você ainda não pode bater: falta canastra limpa ou o morto.';
        e.hands[i] = nh; e.melds[t] = nm; e.last = { i, a: 'baixou', cs }; (e.tl = e.tl || []).push('baixou ' + ordered(cs).map(C.curto).join(' ')); e.seq++;
        if (!nh.length) emptied(e, i, false);
        return;
      }
      if (m.a === 'juntar') {
        const j = m.j | 0, ms = e.melds[t]; if (m.j === undefined || !ms[j]) return 'Escolha um jogo da sua dupla.';
        const cs = Array.isArray(m.cs) ? m.cs.map(String) : []; const nh = take(h, cs); if (!nh || !cs.length) return 'Selecione cartas da sua mão.';
        const all = ms[j].concat(cs); if (!seq(all)) return 'Essas cartas não encaixam nesse jogo.';
        const nm = ms.slice(); nm[j] = ordered(all);
        if (!legalMeldEffect(e, i, nh, nm)) return nh.length ? 'Você ficaria sem poder descartar a última carta (ainda não pode bater).' : 'Você ainda não pode bater: falta canastra limpa ou o morto.';
        e.hands[i] = nh; e.melds[t] = nm; e.last = { i, a: 'juntou', cs, j }; (e.tl = e.tl || []).push('juntou ' + cs.map(C.curto).join(' ') + ' num jogo'); e.seq++;
        if (!nh.length) emptied(e, i, false);
        return;
      }
      if (m.a === 'descartar') {
        const c = String(m.c || ''); if (!h.includes(c)) return 'Escolha uma carta para descartar.';
        if (h.length === 1 && !mortoAvail(e, t) && !canBater(e, t)) return 'Você ainda não pode bater: falta canastra limpa ou o morto.';
        h.splice(h.indexOf(c), 1); e.lixo.push(c); e.last = { i, a: 'descartou', c }; (e.tl = e.tl || []).push('descartou ' + C.curto(c)); e.seq++;
        if (!h.length) { if (mortoAvail(e, t)) emptied(e, i, true); else endRound(e, i); return; }
        nextTurn(e); return;
      }
      return 'Jogada inválida.';
    },
    visao(e, i) {
      return { n: e.n, scores: e.scores, meta: e.meta, bater: e.bater, melds: e.melds.map(ms => ms.map(m => ({ cs: m, can: canastra(m) }))), lixo: e.lixo, monte: e.monte.length, mortos: e.mortos.length, tookMorto: e.tookMorto, counts: e.hands.map(h => h.length), turn: e.turn, phase: e.phase, dealer: e.dealer, round: e.round, result: e.result, bateu: e.bateu, last: e.last, seq: e.seq, tl: e.tl || [], tlI: e.tlI,
        hand: i >= 0 ? e.hands[i] : null, myTeam: i >= 0 ? team(e, i) : 0, canBater: i >= 0 ? canBater(e, team(e, i)) : false };
    },
    segredo: (e, j) => e.hands[j].length > 5 && e.phase !== 'fimrodada' && e.phase !== 'over' ? JSON.stringify(e.hands[j].slice().sort()) : null,
    fim(e) { if (e.phase !== 'over') return null; const t = e.scores[0] > e.scores[1] ? 0 : 1; const w = [...Array(e.n).keys()].filter(i => team(e, i) === t); return { vencedores: w, texto: `${w.map(i => `{n${i}}`).join(' e ')} ${w.length > 1 ? 'fecharam' : 'fechou'} com ${e.scores[t]} a ${e.scores[1 - t]} pontos!` }; },
    robo(e, i, lvl) {
      const t = team(e, i), h = e.hands[i], ms = e.melds[t];
      if (e.phase === 'compra') {
        if (e.lixo.length && lvl !== 'facil') {
          const top = e.lixo[e.lixo.length - 1];
          const nh = h.concat(e.lixo);
          const fits = ms.some((m, j) => { if (!seq(m.concat(top))) return false; const h2 = take(nh, [top]), nm = ms.slice(); nm[j] = m.concat(top); return legalMeldEffect(e, i, h2, nm); })
            || runs(nh).some(r => r.includes(top) && legalMeldEffect(e, i, take(nh, r), ms.concat([r])));
          if (fits) return { a: 'lixo' };
        }
        return { a: 'monte' };
      }
      // 0) se pegou o lixo, usa a carta de cima primeiro
      if (e.last && e.last.i === i && e.last.a === 'lixo' && e.last.top) { const top = e.last.top; for (let j = 0; j < ms.length; j++) if (h.includes(top) && seq(ms[j].concat(top))) { const nh = take(h, [top]), nm = ms.slice(); nm[j] = ms[j].concat(top); if (legalMeldEffect(e, i, nh, nm)) return { a: 'juntar', j, cs: [top] }; } }
      // 1) juntar cartas nos jogos da dupla
      for (let j = 0; j < ms.length; j++) for (const c of h) {
        if (isWildCand(c) && ms[j].length !== 6) continue; // curinga só para fechar canastra
        if (seq(ms[j].concat(c))) { const nh = take(h, [c]), nm = ms.slice(); nm[j] = ms[j].concat(c); if (legalMeldEffect(e, i, nh, nm)) return { a: 'juntar', j, cs: [c] }; }
      }
      // 2) baixar sequências naturais
      if (!(lvl === 'facil' && Math.random() < .3)) for (const r of runs(h)) { const nh = take(h, r); if (nh && legalMeldEffect(e, i, nh, ms.concat([r]))) return { a: 'baixar', cs: r }; }
      // 3) descartar a carta menos útil (nunca curinga, se der)
      const opp = e.melds[1 - t];
      const useless = c => { if (isWildCand(c)) return -100; let s = 0; for (const d of h) if (d !== c && !C.isJoker(d) && C.suit(d) === C.suit(c) && Math.abs(val(d) - val(c)) <= 2) s -= 3; if (lvl === 'dificil' && opp.some(m => seq(m.concat(c)))) s -= 8; return s + PTS(c) * .05; };
      const sorted = h.slice().sort((a, b) => useless(b) - useless(a));
      return { a: 'descartar', c: lvl === 'facil' && Math.random() < .3 ? h[Math.floor(Math.random() * h.length)] : sorted[0] };
    },
    ultima: (v, ns, gi) => v.tl && v.tl.length && v.tlI !== undefined && v.tlI !== null ? `${v.tlI === gi ? 'Você' : ns[v.tlI]} ${C.lista(v.tl)}.` : '',
    status(v, i, ns) {
      if (v.phase === 'fimrodada' || v.phase === 'over') return v.bateu !== null ? `${v.bateu === i ? 'Você bateu' : ns[v.bateu] + ' bateu'}! Contando os pontos...` : 'O monte acabou: contando os pontos...';
      if (v.turn !== i) return `Vez de ${ns[v.turn]}`;
      return v.phase === 'compra' ? 'Sua vez: compre do monte ou pegue o lixo' : 'Baixe ou junte jogos e depois descarte uma carta';
    },
    extraChip: (v, i) => ` <span class="mute" style="font-size:12px">${v.counts[i]} cartas</span>`,
    desenhar(el, v, ctx) {
      const me = ctx.gi, my = ctx.meuTurno, st = el._st || (el._st = { sel: [], sort: 'naipe', seq: -1 });
      if (st.seq !== v.seq) { st.seq = v.seq; if (v.hand) { const pool = v.hand.slice(); st.sel = st.sel.filter(c => { const k = pool.indexOf(c); if (k < 0) return false; pool.splice(k, 1); return true; }); } }
      const myT = v.myTeam, tname = t => v.n === 4 ? (ctx.gi >= 0 ? (t === myT ? 'Nós' : 'Eles') : ['Vermelhos', 'Azuis'][t]) : (ctx.gi >= 0 ? (t === myT ? 'Você' : ctx.nomes[1 - me]) : ctx.nomes[t]);
      const meldsHTML = t => v.melds[t].length ? v.melds[t].map((m, j) => `<button class="bumeld ${t === myT && my && v.phase === 'jogo' && st.sel.length ? 'can' : ''} ${m.can ? 'can-' + m.can : ''}" data-t="${t}" data-j="${j}" aria-label="jogo ${j + 1}">${m.cs.map(c => C.html(c, { cls: 'xs2' })).join('')}${m.can ? `<span class="bubadge">${m.can === 'limpa' ? 'Limpa' : 'Suja'}</span>` : ''}</button>`).join('') : '<span class="mute">Nenhum jogo baixado</span>';
      const ORD = { naipe: (a, b) => (C.isJoker(a) - C.isJoker(b)) || C.SUITS.indexOf(C.suit(a)) - C.SUITS.indexOf(C.suit(b)) || val(a) - val(b), valor: (a, b) => (C.isJoker(a) - C.isJoker(b)) || val(a) - val(b) || C.SUITS.indexOf(C.suit(a)) - C.SUITS.indexOf(C.suit(b)) };
      let hand = '';
      if (v.hand) { const selPool = st.sel.slice(); hand = v.hand.slice().sort(ORD[st.sort]).map(c => { const k = selPool.indexOf(c), on = k >= 0; if (on) selPool.splice(k, 1); return C.html(c, { cls: 'lg ' + (my && v.phase === 'jogo' ? 'can ' : '') + (on ? 'sel' : ''), attrs: `data-c="${c}" role="button"` }); }).join(''); }
      const res = (v.phase === 'fimrodada' || v.phase === 'over') && v.result ? `<div class="bures"><table><tr><th></th><th>${ctx.esc(tname(0))}</th><th>${ctx.esc(tname(1))}</th></tr>${[['Cartas baixadas', 'inMelds'], ['Canastras', 'bonus'], ['Batida', 'bat'], ['Morto', 'morto'], ['Na mão', 'inHand', -1], ['Total da rodada', 'total']].map(([l, k, s]) => `<tr><td>${l}</td>${[0, 1].map(t => `<td>${(s || 1) * v.result[t][k] > 0 ? '+' : ''}${(s || 1) * v.result[t][k]}</td>`).join('')}</tr>`).join('')}</table></div>` : '';
      el.innerHTML = `<div class="buraco">
        <div class="buscore">${[0, 1].map(t => `<div class="tt ${t === myT && ctx.gi >= 0 ? 'mine' : ''}" style="--tc:${ctx.cores[t]}"><b>${ctx.esc(tname(t))}</b><span class="tnum">${v.scores[t]}</span><span class="mute" style="font-size:12px">${v.tookMorto[t] ? 'pegou o morto' : 'sem morto'}</span></div>`).join('<div class="tmid"><span class="tval">até ' + v.meta + '</span><span class="mute" style="font-size:12px">rodada ' + v.round + '</span></div>')}</div>
        <div class="cfelt butable">
          <div class="burow"><b>${ctx.esc(v.n === 4 ? (ctx.gi >= 0 ? 'Jogos deles' : 'Jogos dos azuis') : 'Jogos de ' + tname(1 - myT))}</b><div class="bumelds">${meldsHTML(1 - myT)}</div></div>
          ${res || `<div class="bucenter"><button class="bupile ${my && v.phase === 'compra' ? 'can' : ''}" id="buMonte">${v.monte ? C.html('?', { cls: 'lg' }) : '<span class="pempty">vazio</span>'}<small>Monte (${v.monte})</small></button>
            <div class="bumortos">${Array.from({ length: v.mortos }, () => C.html('?', { cls: 'sm' })).join('')}<small>${v.mortos} morto${v.mortos === 1 ? '' : 's'}</small></div>
            <button class="bupile ${my && v.phase === 'compra' && v.lixo.length ? 'can' : ''}" id="buLixo"><span class="bulixo">${v.lixo.length ? v.lixo.slice(-8).map((c, k, a) => C.html(c, { cls: k === a.length - 1 ? 'lg' : 'sm' })).join('') : '<span class="pempty">vazio</span>'}</span><small>Lixo (${v.lixo.length})</small></button></div>`}
          <div class="burow"><b>${ctx.esc(v.n === 4 ? (ctx.gi >= 0 ? 'Nossos jogos' : 'Jogos dos vermelhos') : 'Jogos de ' + tname(myT))}</b><div class="bumelds">${meldsHTML(myT)}</div></div>
        </div>
        ${v.hand ? `<div class="chand">${hand}</div>` : ''}
        <div class="macts">${v.hand ? `<button class="btn sm" id="buSort"><i class="fa-solid fa-arrow-down-wide-short"></i> Ordenar por ${st.sort === 'naipe' ? 'valor' : 'naipe'}</button>` : ''}${my && v.phase === 'jogo' ? `<button class="btn gold" id="buBaixar" ${st.sel.length >= 3 ? '' : 'disabled'}><i class="fa-solid fa-layer-group"></i> Baixar jogo (${st.sel.length})</button><button class="btn" id="buDesc" ${st.sel.length === 1 ? '' : 'disabled'}><i class="fa-solid fa-arrow-turn-down"></i> Descartar</button>${st.sel.length ? '<button class="btn sm" id="buLimpa">Limpar seleção</button>' : ''}` : ''}</div>
        ${my && v.phase === 'jogo' && st.sel.length ? '<p class="mute" style="margin:0;text-align:center">Toque num jogo da sua dupla para juntar as cartas selecionadas.</p>' : ''}</div>`;
      const re = () => Mesa.def().desenhar(el, v, ctx);
      el.querySelectorAll('.chand .bc').forEach(b => b.onclick = () => { if (!(my && v.phase === 'jogo')) return ctx.toast(my ? 'Primeiro compre do monte ou pegue o lixo.' : 'Aguarde a sua vez.'); const c = b.dataset.c; if (b.classList.contains('sel')) st.sel.splice(st.sel.indexOf(c), 1); else st.sel.push(c); re(); });
      const mo = el.querySelector('#buMonte'); if (mo) mo.onclick = () => { if (!(my && v.phase === 'compra')) return ctx.toast(my ? 'Você já comprou.' : 'Aguarde a sua vez.'); ctx.enviar({ a: 'monte' }); };
      const li = el.querySelector('#buLixo'); if (li) li.onclick = () => { if (!(my && v.phase === 'compra')) return ctx.toast(my ? 'Você já comprou.' : 'Aguarde a sua vez.'); if (!v.lixo.length) return; ctx.enviar({ a: 'lixo' }); };
      const so = el.querySelector('#buSort'); if (so) so.onclick = () => { st.sort = st.sort === 'naipe' ? 'valor' : 'naipe'; re(); };
      const ba = el.querySelector('#buBaixar'); if (ba) ba.onclick = () => { ctx.enviar({ a: 'baixar', cs: st.sel.slice() }); };
      const de = el.querySelector('#buDesc'); if (de) de.onclick = () => { ctx.enviar({ a: 'descartar', c: st.sel[0] }); };
      const lp = el.querySelector('#buLimpa'); if (lp) lp.onclick = () => { st.sel = []; re(); };
      el.querySelectorAll('.bumeld').forEach(b => b.onclick = () => { if (+b.dataset.t !== myT || !(my && v.phase === 'jogo')) return; if (!st.sel.length) return ctx.toast('Selecione cartas da mão para juntar nesse jogo.'); ctx.enviar({ a: 'juntar', j: +b.dataset.j, cs: st.sel.slice() }); });
      const A = ctx.anterior; if (A && A.seq !== v.seq) {
        const L = v.last, canas = x => x.melds.reduce((a, ms) => a + ms.filter(m => m.can).length, 0);
        if (v.round !== A.round) ctx.som('distribuir', { n: 8 });
        else if (L) {
          if (L.a === 'monte') ctx.som('comprar');
          else if (L.a === 'lixo') { ctx.som('vaza'); setTimeout(() => ctx.som('virar'), 150); }
          else if (L.a === 'baixou' || L.a === 'juntou') { const n = Math.min(6, (L.cs || []).length); for (let q = 0; q < n; q++) setTimeout(() => ctx.som('carta'), q * 70); }
          else if (L.a === 'descartou') ctx.som('carta');
          if (L.morto !== undefined && (!A.last || A.last.morto === undefined)) setTimeout(() => ctx.som('especial'), 250); // pegou o morto
          if (canas(v) > canas(A)) setTimeout(() => ctx.som('coroa'), 350); // fechou canastra
        }
        if ((v.phase === 'fimrodada' || v.phase === 'over') && A.phase !== v.phase && v.bateu !== null) ctx.som('bater');
      }
    }
  });
})();
