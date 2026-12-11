/* Sueca · Budegames */
(() => {
  const C = Cartas, ORDER = ['2', '3', '4', '5', '6', 'Q', 'J', 'K', '7', 'A']; // da mais fraca para a mais forte
  const PTS = { A: 11, '7': 10, K: 4, J: 3, Q: 2 };
  const pw = c => ORDER.indexOf(C.rank(c)), pts = c => PTS[C.rank(c)] || 0;
  const team = i => i % 2;
  function sortHand(h, trump) { return h.slice().sort((a, b) => (C.suit(a) === trump) - (C.suit(b) === trump) || C.SUITS.indexOf(C.suit(a)) - C.SUITS.indexOf(C.suit(b)) || pw(a) - pw(b)); }
  function deal(e) {
    const deck = C.shuffle(C.baralho(C.R40));
    e.hands = [0, 1, 2, 3].map(() => deck.splice(0, 10));
    e.trumpCard = e.hands[e.dealer][9]; e.trump = C.suit(e.trumpCard); // a última carta do carteador mostra o trunfo
    e.table = []; e.lead = (e.dealer + 1) % 4; e.turn = e.lead; e.won = [0, 0]; e.tricks = [0, 0]; e.nTrick = 0; e.phase = 'jogo'; e.lastTrick = null; e.result = null; e.seq++; e.trumpShown = true;
  }
  function trickWinner(e) {
    const led = C.suit(e.table[0].c);
    let best = e.table[0];
    for (const x of e.table.slice(1)) {
      const bt = C.suit(best.c) === e.trump, xt = C.suit(x.c) === e.trump;
      if (xt && !bt) best = x; else if (xt === bt && C.suit(x.c) === C.suit(best.c) && pw(x.c) > pw(best.c)) best = x;
      else if (!xt && !bt && C.suit(x.c) === led && C.suit(best.c) !== led) best = x;
    }
    return best.i;
  }
  const legal = (e, i) => { const h = e.hands[i]; if (!e.table.length) return h.slice(); const s = C.suit(e.table[0].c), f = h.filter(c => C.suit(c) === s); return f.length ? f : h.slice(); };
  Mesa.iniciar({
    id: 'sueca', somInicio: 'embaralhar', titulo: 'Sueca', prefixo: 'sueca-budegames-',
    descricao: 'O clássico das duplas: 10 cartas para cada, trunfo virado e 120 pontos em jogo. Faça mais de 60 com o parceiro para ganhar. Para 4 jogadores.',
    cores: ['#e0574b', '#3d8bff', '#e0574b', '#3d8bff'], lugares: { min: 4, max: 4, validos: [4] },
    nomesLugar: k => k % 2 ? 'dupla azul' : 'dupla vermelha',
    robos: ['Seu Lúcio', 'Dona Zefa', 'Tio Nonato', 'Vó Cida'],
    config: [{ k: 'meta', label: 'A partida vai até', opcoes: [[4, '4 jogos (uma bandeira)'], [2, '2 jogos'], [8, '8 jogos']], padrao: 4 }],
    regras: `<li>Baralho sem 8, 9 e 10, com 10 cartas para cada um. Os parceiros se sentam frente a frente.</li><li>A última carta de quem deu é mostrada: o naipe dela é o <b>trunfo</b>.</li><li>É obrigatório <b>seguir o naipe</b> de quem abriu a vaza. Sem ele, pode jogar qualquer carta, inclusive trunfo.</li><li>Leva a vaza o trunfo mais alto ou, sem trunfo, a maior carta do naipe pedido. Ordem: Ás, 7, Rei, Valete, Dama, 6, 5, 4, 3, 2.</li><li>Pontos das cartas: <b>Ás 11, 7 (bisca) 10, Rei 4, Valete 3, Dama 2</b>, total de 120. A dupla com mais de 60 ganha <b>1 jogo</b>, com 91 ou mais ganha <b>2</b>, e fazendo todas as vazas ganha <b>4</b> (bandeira). 60 a 60 empata.</li>`,
    capa: `<div class="scap">${['Ac', '7c', 'Kc'].map((c, k) => C.html(c, { cls: 'lg', attrs: `style="--k:${k}"` })).join('')}<span class="strunfo">TRUNFO ♥︎</span></div>`,
    roboDelay: 800,
    novo(cfg, n, prev) {
      const e = { n: 4, meta: +cfg.meta || 4, jogos: [0, 0], dealer: prev ? (prev.dealer0 + 1) % 4 : 3, over: false, seq: 0, round: 1 };
      e.dealer0 = e.dealer; deal(e); return e;
    },
    vez: e => e.over || e.phase !== 'jogo' ? [] : [e.turn],
    tick: e => e.over ? 0 : e.phase === 'mostra' ? 1300 : e.phase === 'fimmao' ? 4000 : 0,
    passo(e) {
      if (e.phase === 'mostra') {
        e.table = [];
        if (e.nTrick === 10) {
          const [a, b] = e.won; let g = [0, 0];
          if (a === b) g = [0, 0]; else { const w = a > b ? 0 : 1, p = Math.max(a, b); g[w] = e.tricks[w] === 10 ? 4 : p >= 91 ? 2 : 1; }
          e.jogos = [e.jogos[0] + g[0], e.jogos[1] + g[1]]; e.result = { won: e.won.slice(), g, tricks: e.tricks.slice() };
          if (Math.max(...e.jogos) >= e.meta && e.jogos[0] !== e.jogos[1]) e.over = true;
          e.phase = 'fimmao'; return;
        }
        e.lead = e.nextLead; e.turn = e.lead; e.phase = 'jogo'; return;
      }
      if (e.phase === 'fimmao') { e.dealer = (e.dealer + 1) % 4; e.round++; deal(e); }
    },
    agir(e, i, m) {
      if (e.over) return 'A partida acabou.';
      if (e.phase !== 'jogo') return 'Aguarde.';
      if (i !== e.turn) return 'Não é a sua vez.';
      if (!m || m.a !== 'jogar') return 'Jogue uma carta.';
      const c = String(m.c || ''), h = e.hands[i]; if (!h.includes(c)) return 'Carta inválida.';
      if (!legal(e, i).includes(c)) return `Você tem ${C.SNAME[C.suit(e.table[0].c)]}: precisa seguir o naipe.`;
      h.splice(h.indexOf(c), 1); e.table.push({ i, c }); e.seq++; if (i === e.dealer && c === e.trumpCard) e.trumpShown = false;
      if (e.table.length < 4) { e.turn = (i + 1) % 4; return; }
      const w = trickWinner(e), p = e.table.reduce((a, x) => a + pts(x.c), 0);
      e.won[team(w)] += p; e.tricks[team(w)]++; e.nTrick++; e.lastTrick = { cards: e.table.slice(), w, p }; e.nextLead = w; e.phase = 'mostra';
    },
    visao(e, i) {
      return { trump: e.trump, trumpCard: e.trumpShown ? e.trumpCard : null, dealer: e.dealer, table: e.table, turn: e.turn, lead: e.lead, won: e.won, tricks: e.tricks, nTrick: e.nTrick, jogos: e.jogos, meta: e.meta, phase: e.phase, lastTrick: e.lastTrick, result: e.result, over: e.over, seq: e.seq, counts: e.hands.map(h => h.length),
        hand: i >= 0 ? sortHand(e.hands[i], e.trump) : null, legal: i >= 0 && e.turn === i && e.phase === 'jogo' ? legal(e, i) : [] };
    },
    segredo: (e, j) => e.hands[j].length > 1 ? JSON.stringify(sortHand(e.hands[j], e.trump)) : null,
    fim(e) { if (!e.over) return null; const t = e.jogos[0] > e.jogos[1] ? 0 : 1; return { vencedores: [t, t + 2], texto: `{n${t}} e {n${t + 2}} fecharam ${e.jogos[t]} jogos a ${e.jogos[1 - t]}!` }; },
    robo(e, i, lvl) {
      const L = legal(e, i).sort((a, b) => pw(a) - pw(b)); const tr = e.trump;
      if (lvl === 'facil' && Math.random() < .4) return { a: 'jogar', c: L[Math.floor(Math.random() * L.length)] };
      const cheap = arr => arr.slice().sort((a, b) => pts(a) - pts(b) || pw(a) - pw(b))[0];
      if (!e.table.length) { // abrindo: Ás de naipe que não é trunfo; senão carta baixa
        const aces = L.filter(c => C.rank(c) === 'A' && C.suit(c) !== tr); if (aces.length) return { a: 'jogar', c: aces[0] };
        const non = L.filter(c => C.suit(c) !== tr); return { a: 'jogar', c: cheap(non.length ? non : L) };
      }
      const cur = (() => { const save = e.table; return trickWinner(e); })();
      const tablePts = e.table.reduce((a, x) => a + pts(x.c), 0);
      if (team(cur) === team(i)) { // o parceiro está levando: carrega pontos se estiver seguro
        const last = e.table.length === 3, partnerTrump = e.table.find(x => x.i === cur && C.suit(x.c) === tr);
        if ((last || partnerTrump || lvl === 'dificil' && pw(e.table.find(x => x.i === cur).c) >= ORDER.indexOf('7')) && L.some(c => pts(c))) return { a: 'jogar', c: L.filter(c => C.suit(c) !== tr || last).sort((a, b) => pts(b) - pts(a))[0] || cheap(L) };
        return { a: 'jogar', c: cheap(L) };
      }
      // tenta ganhar com a menor carta que ganha (se valer a pena)
      const wins = L.filter(c => { e.table.push({ i, c }); const w = trickWinner(e); e.table.pop(); return w === i; }).sort((a, b) => pw(a) - pw(b) || pts(a) - pts(b));
      if (wins.length && (tablePts > 0 || C.suit(wins[0]) !== tr || lvl !== 'dificil' || e.table.length === 3)) return { a: 'jogar', c: wins.find(c => C.suit(c) !== tr) || wins[0] };
      return { a: 'jogar', c: cheap(L) };
    },
    status(v, i, ns) {
      if (v.phase === 'fimmao') { const r = v.result; return r.g[0] === r.g[1] ? 'Mão empatada em 60 a 60' : `${(r.g[0] ? 0 : 1) === (i >= 0 ? i % 2 : 0) && i >= 0 ? 'Sua dupla' : 'A dupla ' + (r.g[0] ? 'vermelha' : 'azul')} fez ${Math.max(...r.won)} pontos: +${Math.max(...r.g)} jogo${Math.max(...r.g) > 1 ? 's' : ''}`; }
      if (v.phase === 'mostra') return `${v.lastTrick.w === i ? 'Você levou' : ns[v.lastTrick.w] + ' levou'} a vaza (+${v.lastTrick.p})`;
      return v.turn === i ? (v.table.length && !v.hand.some(c => C.suit(c) === C.suit(v.table[0].c)) ? 'Sem o naipe: jogue qualquer carta' : 'Sua vez') : `Vez de ${ns[v.turn]}`;
    },
    desenhar(el, v, ctx) {
      const me = ctx.gi < 0 ? 0 : ctx.gi, myT = me % 2, my = ctx.meuTurno;
      const rel = k => (k - me + 4) % 4, spot = k => ['s', 'e', 'n', 'w'][rel(k)];
      const trick = v.phase === 'mostra' && v.lastTrick ? v.lastTrick.cards : v.table;
      const tname = t => ctx.gi >= 0 ? (t === myT ? 'Nós' : 'Eles') : ['Vermelhos', 'Azuis'][t];
      let seats = '';
      for (let k = 0; k < 4; k++) { if (k === me && ctx.gi >= 0) continue; seats += `<div class="tseat ${spot(k)} ${v.turn === k && v.phase === 'jogo' ? 'turn' : ''}"><div class="tname" style="--tc:${ctx.cores[k]}">${ctx.esc(ctx.nomes[k])}${v.dealer === k ? ' <span class="mute">(deu)</span>' : ''}</div><div class="thand">${Array.from({ length: Math.min(v.counts[k], 10) }, () => C.html('?', { cls: 'xs' })).join('')}</div></div>`; }
      const played = trick.map(x => `<div class="tplay ${spot(x.i)}">${C.html(x.c, { cls: (v.phase === 'mostra' && v.lastTrick.w === x.i ? 'hl ' : '') + 'cdeal' })}</div>`).join('');
      const hand = ctx.gi >= 0 && v.hand ? `<div class="chand wide">${v.hand.map(c => C.html(c, { cls: 'lg ' + (my ? (v.legal.includes(c) ? 'can' : 'dim') : '') + (C.suit(c) === v.trump ? ' trumpc' : ''), attrs: `data-c="${c}" role="button"` })).join('')}</div>` : '';
      const res = v.phase === 'fimmao' && v.result ? `<div class="sres"><div><b>${tname(0)}</b> ${v.result.won[0]} pts</div><div><b>${tname(1)}</b> ${v.result.won[1]} pts</div></div>` : '';
      el.innerHTML = `<div class="sueca">
        <div class="tscore"><div class="tt ${myT === 0 && ctx.gi >= 0 ? 'mine' : ''}" style="--tc:${ctx.cores[0]}"><b>${tname(0)}</b><span class="tnum">${v.jogos[0]}</span><span class="spts">${v.won[0]} pts nesta mão</span></div>
          <div class="tmid"><span class="tval">Trunfo <span class="${v.trump === 'c' || v.trump === 'o' ? 'red' : ''}">${C.SYM[v.trump]}</span></span><span class="mute" style="font-size:12px">até ${v.meta} jogos · vaza ${Math.min(v.nTrick + (v.phase === 'jogo' ? 1 : 0), 10)}/10</span></div>
          <div class="tt ${myT === 1 && ctx.gi >= 0 ? 'mine' : ''}" style="--tc:${ctx.cores[1]}"><b>${tname(1)}</b><span class="tnum">${v.jogos[1]}</span><span class="spts">${v.won[1]} pts nesta mão</span></div></div>
        <div class="cfelt sfelt">${seats}${v.trumpCard ? `<div class="strump">${C.html(v.trumpCard, { cls: 'sm' })}<small>trunfo (de ${ctx.esc(ctx.nomes[v.dealer])})</small></div>` : ''}<div class="tcenter">${res || played}</div></div>
        ${hand}</div>`;
      el.querySelectorAll('.chand .bc').forEach(b => b.onclick = () => { if (!my) return ctx.toast('Aguarde a sua vez.'); if (!v.legal.includes(b.dataset.c)) return ctx.toast('Você precisa seguir o naipe da mesa.'); ctx.enviar({ a: 'jogar', c: b.dataset.c }); });
      const A = ctx.anterior; Cartas.sons(ctx, A, v, { mesa: 'table' });
      if (A && (A.seq !== v.seq || A.phase !== v.phase)) {
        if (!A.trumpCard && v.trumpCard) setTimeout(() => ctx.som('virar'), 700); // vira o trunfo
        if (v.phase === 'fimmao' && A.phase !== 'fimmao' && v.result) { const t = ctx.gi >= 0 ? ctx.gi % 2 : 0, g = v.result.g; setTimeout(() => ctx.som(g[0] === g[1] ? 'empate' : g[t] ? 'ponto' : 'errado'), 300); }
      }
    }
  });
})();
