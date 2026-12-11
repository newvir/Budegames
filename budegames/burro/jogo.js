/* Burro · Budegames */
(() => {
  const C = Cartas, ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const pw = c => ORDER.indexOf(C.rank(c));
  const active = e => [...Array(e.n).keys()].filter(i => !e.outAt.includes(i));
  const nextActive = (e, i) => { for (let k = 1; k <= e.n; k++) { const j = (i + k) % e.n; if (!e.outAt.includes(j) && !(e.pendingOut || []).includes(j)) return j; } return -1; };
  function sortHand(h) { return h.slice().sort((a, b) => C.SUITS.indexOf(C.suit(a)) - C.SUITS.indexOf(C.suit(b)) || pw(a) - pw(b)); }
  function startTrick(e, lead) { e.trick = []; e.lead = lead; e.turn = lead; e.suit = null; e.phase = 'play'; }
  function canFollow(e, i) { return e.hands[i].some(c => C.suit(c) === e.suit); }
  function finishTrick(e) {
    const led = e.trick.filter(x => x.c && C.suit(x.c) === e.suit); // quem passou não conta
    const w = led.sort((a, b) => pw(b.c) - pw(a.c))[0];
    e.lastTrick = { cards: e.trick.slice(), w: w.i }; e.tricks++;
    // quem ficou sem cartas sai (na ordem em que jogaram a última)
    for (const x of e.trick) if (!e.hands[x.i].length && !e.outAt.includes(x.i)) e.outAt.push(x.i);
    const left = active(e);
    if (left.length <= 1) { e.burro = left[0] ?? null; e.over = true; e.phase = 'fim'; return; }
    e.phase = 'mostra'; e.nextLead = e.outAt.includes(w.i) ? nextActive(e, w.i) : w.i;
  }
  Mesa.iniciar({
    id: 'burro', somInicio: 'embaralhar', titulo: 'Burro', prefixo: 'burro-budegames-',
    descricao: 'Jogue a carta do naipe da mesa; quem não tiver compra do monte até achar. Quem ficar sem cartas primeiro sai, e o último com cartas na mão é o burro! De 2 a 6 jogadores.',
    cores: ['#e0574b', '#3d8bff', '#2fa84f', '#f2c230', '#a45be0', '#f59a3a'], lugares: { min: 2, max: 6 },
    config: [{ k: 'mao', label: 'Cartas na mão', opcoes: [[5, '5 cartas'], [7, '7 cartas'], [3, '3 cartas (rapidinho)']], padrao: 5 }],
    regras: '<li>Quem começa joga qualquer carta. Os outros precisam jogar uma carta do <b>mesmo naipe</b>.</li><li>Não tem o naipe? <b>Compre do monte</b> até achar uma carta desse naipe (e jogue ela). Se o monte acabar, você passa.</li><li>A carta mais alta do naipe pedido leva a vaza e começa a próxima (A é a mais alta, 2 a mais baixa).</li><li>Quem ficar sem cartas sai da roda. O último que sobrar com cartas é o <b>burro</b>.</li>',
    capa: `<div class="bcap">${['Ke', 'Ap', '7c', '2o'].map((c, k) => C.html(c, { cls: 'lg', attrs: `style="--rot:${-15 + k * 10}deg"` })).join('')}<span class="bcall">BURRO!</span></div>`,
    roboDelay: 700,
    novo(cfg, n, prev) {
      const deck = C.shuffle(C.baralho(C.R52)); const k = +cfg.mao || 5;
      const e = { n, hands: Array.from({ length: n }, () => deck.splice(0, k)), deck, outAt: [], over: false, burro: null, tricks: 0, start: prev ? (prev.start + 1) % n : 0, drew: new Array(n).fill(0), seq: 0 };
      startTrick(e, e.start); return e;
    },
    vez: e => e.over || e.phase !== 'play' ? [] : [e.turn],
    tick: e => !e.over && e.phase === 'mostra' ? 1500 : 0,
    passo(e) { startTrick(e, e.nextLead); },
    agir(e, i, m) {
      if (e.over) return 'A partida acabou.';
      if (e.phase !== 'play') return 'Aguarde.';
      if (i !== e.turn) return 'Não é a sua vez.';
      if (!m || typeof m !== 'object') return 'Jogada inválida.';
      const h = e.hands[i];
      if (m.a === 'comprar') {
        if (!e.suit) return 'Você começa a vaza: jogue qualquer carta.';
        if (canFollow(e, i)) return 'Você tem carta do naipe: jogue ela.';
        if (!e.deck.length) { e.trick.push({ i, c: null }); e.seq++; return afterPlay(e, i); }
        // compra até achar o naipe e já joga essa carta (sem tocar uma vez para cada compra)
        let n = 0; while (e.deck.length) { const c = e.deck.pop(); n++; e.drew[i]++; if (C.suit(c) === e.suit) { e.lastDraw = { i, n, seq: e.seq + 1 }; e.trick.push({ i, c }); e.seq++; return afterPlay(e, i); } h.push(c); }
        e.lastDraw = { i, n, seq: e.seq + 1 }; e.trick.push({ i, c: null }); e.seq++; return afterPlay(e, i); // o monte acabou: passa
      }
      if (m.a === 'jogar') {
        const c = String(m.c || ''); if (!h.includes(c)) return 'Carta inválida.';
        if (e.suit && C.suit(c) !== e.suit && canFollow(e, i)) return 'Jogue uma carta do naipe da mesa (' + C.SNAME[e.suit] + ').';
        if (e.suit && C.suit(c) !== e.suit) return 'Você não tem o naipe: compre do monte.';
        h.splice(h.indexOf(c), 1); if (!e.suit) e.suit = C.suit(c); e.trick.push({ i, c }); e.seq++;
        return afterPlay(e, i);
      }
      return 'Jogada inválida.';
    },
    visao(e, i) {
      return { n: e.n, counts: e.hands.map(h => h.length), hand: i >= 0 ? sortHand(e.hands[i]) : null, deck: e.deck.length, trick: e.trick, suit: e.suit, turn: e.turn, lead: e.lead, phase: e.phase, outAt: e.outAt, over: e.over, burro: e.burro, lastTrick: e.lastTrick, seq: e.seq, lastDraw: e.lastDraw };
    },
    segredo: (e, j) => e.hands[j].length >= 2 ? JSON.stringify(sortHand(e.hands[j])) : null,
    fim(e) {
      if (!e.over) return null;
      const w = e.outAt[0];
      return { vencedores: [w], texto: `{n${w}} saiu primeiro!${e.burro !== null ? ` {n${e.burro}} ficou de burro.` : ''}` };
    },
    robo(e, i, lvl) {
      const h = e.hands[i];
      if (!e.suit) { // abrindo: naipe em que tenho mais cartas, carta mais baixa (ou alta para ganhar a vaza)
        const by = {}; h.forEach(c => (by[C.suit(c)] = by[C.suit(c)] || []).push(c));
        const s = Object.keys(by).sort((a, b) => lvl === 'facil' ? Math.random() - .5 : by[b].length - by[a].length)[0];
        const cs = by[s].sort((a, b) => pw(a) - pw(b));
        return { a: 'jogar', c: lvl === 'dificil' && cs.length >= 3 ? cs[cs.length - 1] : cs[0] };
      }
      const f = h.filter(c => C.suit(c) === e.suit).sort((a, b) => pw(a) - pw(b));
      if (!f.length) return { a: 'comprar' };
      if (lvl === 'facil') return { a: 'jogar', c: f[Math.floor(Math.random() * f.length)] };
      // ganhar a vaza dá a vez de escolher o naipe: vale a pena se ainda tenho cartas
      const best = Math.max(...e.trick.filter(x => x.c && C.suit(x.c) === e.suit).map(x => pw(x.c)));
      const win = f.find(c => pw(c) > best);
      return { a: 'jogar', c: win && h.length > 2 ? win : f[0] };
    },
    ultima: (v, ns, gi) => v.lastDraw && v.lastDraw.n ? `${v.lastDraw.i === gi ? 'Você comprou' : ns[v.lastDraw.i] + ' comprou'} ${v.lastDraw.n} carta${v.lastDraw.n > 1 ? 's' : ''} do monte.` : '',
    status(v, i, ns) {
      if (v.phase === 'mostra' && v.lastTrick) return `${v.lastTrick.w === i ? 'Você levou' : ns[v.lastTrick.w] + ' levou'} a vaza`;
      if (i >= 0 && v.outAt.includes(i)) return 'Você já saiu! Assista quem vai ser o burro.';
      const me = v.turn === i;
      if (!v.suit) return me ? 'Você começa: jogue qualquer carta' : `${ns[v.turn]} começa a vaza`;
      if (me) return v.hand.some(c => C.suit(c) === v.suit) ? `Jogue uma carta de ${C.SNAME[v.suit]}` : (v.deck ? `Sem ${C.SNAME[v.suit]}: compre do monte` : 'Sem o naipe e sem monte: passe');
      return `Vez de ${ns[v.turn]}`;
    },
    extraChip: (v, i) => ` <span class="mute" style="font-size:12px">${v.outAt.includes(i) ? `<i class="fa-solid fa-flag-checkered"></i> ${v.outAt.indexOf(i) + 1}º` : v.counts[i] + ' cartas'}</span>`,
    desenhar(el, v, ctx) {
      const me = ctx.gi, can = ctx.meuTurno && v.phase === 'play';
      const trick = v.phase === 'mostra' && v.lastTrick ? v.lastTrick.cards : v.trick;
      const winner = v.phase === 'mostra' && v.lastTrick ? v.lastTrick.w : -1;
      const seats = [...Array(v.n).keys()].filter(k => k !== me).map(k => `<div class="bseat ${v.turn === k && v.phase === 'play' ? 'turn' : ''} ${v.outAt.includes(k) ? 'out' : ''}"><b style="--tc:${ctx.cores[k]}">${ctx.esc(ctx.nomes[k])}</b><div class="bfan">${v.outAt.includes(k) ? '<span class="chip"><i class="fa-solid fa-flag-checkered"></i> saiu</span>' : Array.from({ length: Math.min(v.counts[k], 12) }, () => C.html('?', { cls: 'xs' })).join('')}${v.counts[k] > 12 ? `<span class="mute">+${v.counts[k] - 12}</span>` : ''}</div></div>`).join('');
      const follow = me >= 0 && v.hand && v.suit ? v.hand.some(c => C.suit(c) === v.suit) : false;
      const hand = me >= 0 && v.hand ? `<div class="chand ${v.hand.length > 10 ? '' : 'wide'}">${v.hand.map(c => { const ok = can && (!v.suit || C.suit(c) === v.suit); return C.html(c, { cls: (ok ? 'can' : can ? 'dim' : '') + ' lg', attrs: `data-c="${c}" role="button"` }); }).join('')}</div>` : '';
      el.innerHTML = `<div class="burro"><div class="bseats">${seats}</div>
        <div class="cfelt btable"><div class="bdeck">${v.deck ? C.html('?', { cls: 'sm' }) : ''}<span>${v.deck} no monte</span></div>${v.suit ? `<div class="bsuit ${v.suit === 'c' || v.suit === 'o' ? 'r' : ''}">${C.SYM[v.suit]}<small>${C.SNAME[v.suit]}</small></div>` : ''}
          <div class="btrick">${trick.map(x => `<div class="bplay ${x.i === winner ? 'win' : ''}">${x.c ? C.html(x.c, { cls: 'cdeal' }) : '<span class="bpass">passou</span>'}<small>${ctx.esc(ctx.nomes[x.i])}</small></div>`).join('') || '<span class="mute">Mesa vazia</span>'}</div></div>
        ${hand}<div class="macts">${can && v.suit && !follow ? `<button class="btn gold" id="bDraw"><i class="fa-solid fa-hand-holding"></i> ${v.deck ? 'Comprar até achar ' + C.SNAME[v.suit] : 'Passar a vez'}</button>` : ''}</div></div>`;
      el.querySelectorAll('.chand .bc').forEach(b => b.onclick = () => { if (!can) return ctx.toast('Aguarde a sua vez.'); if (b.classList.contains('dim')) return ctx.toast(`Jogue uma carta de ${C.SNAME[v.suit]}.`); ctx.enviar({ a: 'jogar', c: b.dataset.c }); });
      const d = el.querySelector('#bDraw'); if (d) d.onclick = () => { ctx.enviar({ a: 'comprar' }); };
      const A = ctx.anterior; Cartas.sons(ctx, A, v, { mesa: 'trick', monte: 'deck' });
      if (A && A.outAt && v.outAt.length > A.outAt.length) setTimeout(() => ctx.som(v.outAt.includes(me) && !A.outAt.includes(me) ? 'casa' : 'ponto'), 300); // alguém se livrou das cartas
    }
  });
  function afterPlay(e, i) { const nx = nextActiveInTrick(e, i); if (nx < 0) return finishTrick(e); e.turn = nx; } // todos os que ainda estão na roda jogaram?
  function nextActiveInTrick(e, i) { for (let k = 1; k < e.n; k++) { const j = (i + k) % e.n; if (e.outAt.includes(j)) continue; if (e.trick.some(x => x.i === j)) continue; return j; } return -1; }
})();
