/* Fodinha (vira-vira) · Budegames */
(() => {
  const C = Cartas, RANKS = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'], SUITS_LO = ['o', 'e', 'c', 'p']; // manilhas: ouros < espadas < copas < paus (zap)
  function power(e, c) { const r = C.rank(c); if (r === e.manilha) return 100 + SUITS_LO.indexOf(C.suit(c)); return RANKS.indexOf(r); }
  const alive = e => [...Array(e.n).keys()].filter(i => e.lives[i] > 0);
  const nextAlive = (e, i) => { for (let k = 1; k <= e.n; k++) { const j = (i + k) % e.n; if (e.lives[j] > 0) return j; } return i; };
  function maxCards(e) { return Math.min(e.maxK, Math.floor(39 / alive(e).length)); }
  function deal(e) {
    const deck = C.shuffle(C.baralho(C.R40)), al = alive(e);
    e.hands = Array.from({ length: e.n }, (_, i) => e.lives[i] > 0 ? deck.splice(0, e.k) : []);
    e.vira = deck.pop(); e.manilha = RANKS[(RANKS.indexOf(C.rank(e.vira)) + 1) % RANKS.length];
    e.bids = new Array(e.n).fill(null); e.made = new Array(e.n).fill(0); e.table = []; e.trickN = 0;
    e.phase = 'palpite'; e.turn = nextAlive(e, e.dealer); e.lead = e.turn; e.seq++; e.lastTrick = null; e.result = null;
  }
  function bidOrder(e) { const o = []; let i = nextAlive(e, e.dealer); for (let k = 0; k < alive(e).length; k++) { o.push(i); i = nextAlive(e, i); } return o; }
  function forbidden(e, i) { // o último a dar palpite não pode fechar a conta (soma = número de cartas)
    const o = bidOrder(e); if (o[o.length - 1] !== i) return -1;
    const sum = o.slice(0, -1).reduce((a, j) => a + e.bids[j], 0); const f = e.k - sum; return f >= 0 && f <= e.k ? f : -1;
  }
  function resolveTrick(e) {
    const ps = e.table.map(x => ({ i: x.i, p: power(e, x.c) }));
    const cnt = {}; ps.forEach(x => { if (x.p < 100) cnt[x.p] = (cnt[x.p] || 0) + 1; });
    const valid = ps.filter(x => x.p >= 100 || cnt[x.p] === 1).sort((a, b) => b.p - a.p); // cartas iguais se anulam
    const w = valid.length ? valid[0].i : null;
    if (w !== null) e.made[w]++;
    e.lastTrick = { cards: e.table.slice(), w, n: ++e.trickN };
    e.phase = 'mostra'; e.nextLead = w !== null ? w : e.lead;
  }
  function endRound(e) {
    const loss = e.bids.map((b, i) => e.lives[i] > 0 ? Math.abs(b - e.made[i]) : 0);
    e.result = { bids: e.bids.slice(), made: e.made.slice(), loss };
    const before = e.lives.slice();
    e.lives = e.lives.map((l, i) => Math.max(0, l - loss[i]));
    const al = alive(e);
    if (al.length <= 1) {
      e.over = true;
      if (al.length) e.winners = al;
      else { const was = before.map((l, i) => l > 0 ? i : -1).filter(i => i >= 0), left = i => before[i] - loss[i], mx = Math.max(...was.map(left)); e.winners = was.filter(i => left(i) === mx); } // todos zeraram: fica quem perdeu menos
    }
    e.phase = 'fimrodada';
  }
  /* robô: estima quantas vazas cada carta ganha */
  function winChance(e, i, c) {
    const p = power(e, c); if (p >= 100) return .55 + (p - 100) * .15;
    const unseen = C.baralho(C.R40).filter(x => !e.hands[i].includes(x) && x !== e.vira);
    const beat = unseen.filter(x => power(e, x) > p).length / unseen.length;
    const others = alive(e).length - 1; return Math.pow(1 - beat, others * (e.k > 1 ? .9 : 1));
  }
  Mesa.iniciar({
    id: 'fodinha', somInicio: 'embaralhar', titulo: 'Fodinha', prefixo: 'fodinha-budegames-',
    descricao: 'Cada um diz quantas vazas vai fazer e paga em vidas o quanto errar. Na rodada de 1 carta, você vê a carta de todo mundo, menos a sua! De 2 a 8 jogadores.',
    cores: ['#e0574b', '#3d8bff', '#2fa84f', '#f2c230', '#a45be0', '#f59a3a', '#00acc1', '#d81b60'], lugares: { min: 2, max: 8 },
    robos: ['Seu Lúcio', 'Dona Zefa', 'Tio Nonato', 'Vó Cida', 'Seu Juca', 'Dona Rosa', 'Chico Bento', 'Seu Abílio'],
    config: [
      { k: 'vidas', label: 'Vidas', opcoes: [[3, '3 vidas'], [5, '5 vidas'], [7, '7 vidas']], padrao: 5 },
      { k: 'max', label: 'Máximo de cartas', opcoes: [[5, 'Até 5 cartas'], [7, 'Até 7 cartas'], [3, 'Até 3 cartas (rapidinho)']], padrao: 5 }
    ],
    regras: `<li>Baralho sem 8, 9, 10. Vira-se uma carta: a <b>manilha</b> é a seguinte (como no truco paulista), e entre as manilhas paus &gt; copas &gt; espadas &gt; ouros. Depois vem 3, 2, Ás, Rei, Valete, Dama, 7, 6, 5, 4.</li>
      <li>Cada rodada tem um número de cartas: começa com 1, sobe até o máximo e depois desce.</li>
      <li>Antes de jogar, cada um diz <b>quantas vazas vai fazer</b>. O último a falar não pode fechar a conta (a soma dos palpites não pode dar o número de cartas).</li>
      <li>Cartas iguais (que não sejam manilha) se anulam. Leva a vaza a maior carta que sobrar.</li>
      <li>No fim da rodada, cada um perde uma vida para cada vaza de diferença entre o que falou e o que fez. Sem vidas, está fora.</li>
      <li><b>Rodada de 1 carta:</b> você vê a carta de todo mundo, menos a sua!</li><li>Vence quem sobrar por último.</li>`,
    capa: `<div class="fcap">${C.html('Ap', { cls: 'lg' })}<span class="fface"><i class="fa-solid fa-face-grin-squint"></i></span>${C.html('?', { cls: 'lg' })}<span class="fhearts">❤︎ ❤︎ ❤︎</span></div>`,
    roboDelay: 800,
    novo(cfg, n, prev) {
      const e = { n, lives: new Array(n).fill(+cfg.vidas || 5), maxK: +cfg.max || 5, k: 1, dir: 1, dealer: prev ? (prev.dealer0 + 1) % n : n - 1, over: false, winners: null, seq: 0 };
      e.dealer0 = e.dealer; deal(e); return e;
    },
    vez: e => e.over || e.phase === 'mostra' || e.phase === 'fimrodada' ? [] : [e.turn],
    tick: e => e.over ? 0 : e.phase === 'mostra' ? 1500 : e.phase === 'fimrodada' ? 3800 : 0,
    passo(e) {
      if (e.phase === 'mostra') {
        e.table = [];
        if (e.trickN >= e.k) return endRound(e);
        e.lead = e.nextLead; if (e.lives[e.lead] <= 0) e.lead = nextAlive(e, e.lead); e.turn = e.lead; e.phase = 'jogo'; return;
      }
      if (e.phase === 'fimrodada') {
        const mx = maxCards(e); if (e.k + e.dir > mx || e.k + e.dir < 1) e.dir = -e.dir; e.k = Math.max(1, Math.min(mx, e.k + e.dir));
        e.dealer = nextAlive(e, e.dealer); deal(e);
      }
    },
    agir(e, i, m) {
      if (e.over) return 'A partida acabou.';
      if (i !== e.turn) return 'Não é a sua vez.';
      if (!m || typeof m !== 'object') return 'Jogada inválida.';
      if (e.phase === 'palpite') {
        if (m.a !== 'palpite') return 'Diga quantas vazas vai fazer.';
        const b = m.b | 0; if (m.b === undefined || b < 0 || b > e.k) return `Palpite de 0 a ${e.k}.`;
        if (b === forbidden(e, i)) return `Você é o último: não pode dizer ${b} (a soma fecharia ${e.k}).`;
        e.bids[i] = b; e.seq++;
        const o = bidOrder(e), k = o.indexOf(i);
        if (k === o.length - 1) { e.phase = 'jogo'; e.turn = e.lead; } else e.turn = o[k + 1];
        return;
      }
      if (e.phase === 'jogo') {
        if (m.a !== 'jogar') return 'Jogue uma carta.';
        const h = e.hands[i]; let c = String(m.c || ''); if (c === '__cega' && e.k === 1 && h.length === 1) c = h[0]; // rodada às cegas
        if (!h.includes(c)) return 'Carta inválida.';
        h.splice(h.indexOf(c), 1); e.table.push({ i, c }); e.seq++;
        if (e.table.length === alive(e).length) resolveTrick(e); else e.turn = nextAlive(e, i);
        return;
      }
      return 'Aguarde.';
    },
    visao(e, i) {
      const blind = e.k === 1 && (e.phase === 'palpite' || e.phase === 'jogo');
      const v = { n: e.n, k: e.k, lives: e.lives, vira: e.vira, manilha: e.manilha, bids: e.bids, made: e.made, table: e.table, turn: e.turn, phase: e.phase, dealer: e.dealer, lastTrick: e.lastTrick, result: e.result, over: e.over, seq: e.seq, counts: e.hands.map(h => h.length), blind, forb: i >= 0 ? forbidden(e, i) : -1 };
      if (i >= 0) v.hand = blind ? e.hands[i].map(() => '?') : e.hands[i];
      if (blind) v.others = e.hands.map((h, j) => j === i ? null : h); // na rodada de 1 carta: vê a dos outros
      return v;
    },
    segredo: (e, j) => e.k > 1 && e.hands[j].length > 1 && e.phase !== 'fimrodada' ? JSON.stringify(e.hands[j]) : null,
    fim: e => e.over ? (e.winners.length === 1 ? { vencedores: e.winners, texto: `{n${e.winners[0]}} sobreviveu e venceu a fodinha!` } : { empate: true, texto: 'Todo mundo perdeu as últimas vidas juntos: empate!' }) : null,
    robo(e, i, lvl) {
      const h = e.hands[i];
      if (e.phase === 'palpite') {
        let exp;
        if (e.k === 1) { // não vê a própria carta: olha a dos outros
          const seen = alive(e).filter(j => j !== i).map(j => e.hands[j][0]); const top = Math.max(...seen.map(c => power(e, c)));
          const unseen = C.baralho(C.R40).filter(x => !seen.includes(x) && x !== e.vira); exp = unseen.filter(x => power(e, x) > top).length / unseen.length;
        } else exp = h.reduce((a, c) => a + winChance(e, i, c), 0);
        let b = Math.max(0, Math.min(e.k, Math.round(exp + (lvl === 'facil' ? (Math.random() - .5) * 2 : 0))));
        const f = forbidden(e, i); if (b === f) b = exp > b ? Math.min(e.k, b + 1) : Math.max(0, b - 1); if (b === f) b = b === 0 ? 1 : b - 1;
        return { a: 'palpite', b };
      }
      if (lvl === 'facil' && Math.random() < .4) return { a: 'jogar', c: h[Math.floor(Math.random() * h.length)] };
      const need = e.bids[i] - e.made[i];
      const tbl = e.table.map(x => power(e, x.c)); const top = tbl.length ? Math.max(...tbl) : -1;
      const sorted = h.slice().sort((a, b) => power(e, a) - power(e, b));
      if (need > 0) { const win = sorted.find(c => power(e, c) > top && !tbl.includes(power(e, c))); return { a: 'jogar', c: e.table.length ? (win || sorted[0]) : sorted[sorted.length - 1] }; }
      const lose = sorted.filter(c => power(e, c) < top || (tbl.includes(power(e, c)) && power(e, c) < 100));
      return { a: 'jogar', c: lose.length ? lose[lose.length - 1] : sorted[0] };
    },
    status(v, i, ns) {
      if (v.phase === 'fimrodada') return 'Fim da rodada: contando as vidas...';
      if (v.phase === 'mostra') return v.lastTrick.w === null ? 'As cartas se anularam: ninguém leva!' : `${v.lastTrick.w === i ? 'Você levou' : ns[v.lastTrick.w] + ' levou'} a vaza`;
      if (v.phase === 'palpite') return v.turn === i ? `Quantas vazas você faz? (rodada de ${v.k} carta${v.k > 1 ? 's' : ''})` : `${ns[v.turn]} está dando o palpite`;
      return v.turn === i ? 'Sua vez de jogar' : `Vez de ${ns[v.turn]}`;
    },
    extraChip: (v, i) => ` <span class="flives">${v.lives[i] > 0 ? '❤︎'.repeat(Math.min(v.lives[i], 7)) : '<i class="fa-solid fa-skull"></i>'}</span>${v.bids[i] !== null && v.phase !== 'fimrodada' ? ` <span class="chip" style="padding:0 7px;font-size:11px">${v.made[i]}/${v.bids[i]}</span>` : ''}`,
    desenhar(el, v, ctx) {
      const me = ctx.gi, my = ctx.meuTurno;
      const trick = v.phase === 'mostra' && v.lastTrick ? v.lastTrick.cards : v.table;
      const seats = [...Array(v.n).keys()].filter(k => k !== me).map(k => {
        const dead = v.lives[k] <= 0, oc = v.others && v.others[k];
        return `<div class="fseat ${v.turn === k && (v.phase === 'jogo' || v.phase === 'palpite') ? 'turn' : ''} ${dead ? 'dead' : ''}"><b style="--tc:${ctx.cores[k]}">${ctx.esc(ctx.nomes[k])}${v.dealer === k ? ' <small class="mute">(dá)</small>' : ''}</b>
          <div class="bfan">${dead ? '<i class="fa-solid fa-skull"></i>' : oc && oc.length ? oc.map(c => C.html(c, { cls: 'sm' })).join('') : Array.from({ length: v.counts[k] }, () => C.html('?', { cls: 'xs' })).join('')}</div>
          <span class="fbid">${v.bids[k] === null ? (dead ? '' : '…') : `fez ${v.made[k]} de ${v.bids[k]}`}</span></div>`;
      }).join('');
      let actions = '';
      if (my && v.phase === 'palpite') actions = `<div class="fbids"><span>Vou fazer:</span>${Array.from({ length: v.k + 1 }, (_, b) => `<button class="btn ${b === v.forb ? '' : 'gold'}" data-b="${b}" ${b === v.forb ? 'disabled title="O último não pode fechar a conta"' : ''}>${b}</button>`).join('')}</div>`;
      const res = v.phase === 'fimrodada' && v.result ? `<div class="fres">${[...Array(v.n).keys()].filter(k => v.result.bids[k] !== null).map(k => `<div class="${v.result.loss[k] ? 'lose' : 'ok'}"><b>${ctx.esc(ctx.nomes[k])}</b> falou ${v.result.bids[k]}, fez ${v.result.made[k]} ${v.result.loss[k] ? `<span>−${v.result.loss[k]} ❤︎</span>` : '<span>✓</span>'}</div>`).join('')}</div>` : '';
      el.innerHTML = `<div class="fodinha"><div class="bseats">${seats}</div>
        <div class="cfelt ftable"><div class="fvira">${C.html(v.vira, { cls: 'sm' })}<small>vira · manilha ${v.manilha}</small></div><div class="fround">Rodada de ${v.k} carta${v.k > 1 ? 's' : ''}</div>
          ${res || `<div class="btrick">${trick.map(x => `<div class="bplay ${v.phase === 'mostra' && v.lastTrick.w === x.i ? 'win' : ''}">${C.html(x.c, { cls: 'cdeal' })}<small>${ctx.esc(ctx.nomes[x.i])}</small></div>`).join('') || `<span class="mute">${v.phase === 'palpite' ? 'Palpites...' : 'Mesa vazia'}</span>`}</div>`}</div>
        ${me >= 0 && v.hand ? `<div class="fme">${v.blind ? '<span class="chip"><i class="fa-solid fa-eye-slash"></i> Sua carta está virada: olhe a dos outros!</span>' : ''}<div class="chand wide">${v.hand.slice().sort((a, b) => a === '?' || b === '?' ? 0 : power(v, a) - power(v, b)).map((c, k) => c === '?' ? C.html('?', { cls: 'lg ' + (my && v.phase === 'jogo' ? 'can' : ''), attrs: `data-k="${k}"` }) : C.html(c, { cls: 'lg ' + (my && v.phase === 'jogo' ? 'can' : ''), attrs: `data-c="${c}"` })).join('')}</div>${v.bids[me] !== null ? `<span class="chip">Você: fez ${v.made[me]} de ${v.bids[me]}</span>` : ''}</div>` : ''}
        <div class="macts">${actions}</div></div>`;
      el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => ctx.enviar({ a: 'palpite', b: +b.dataset.b }));
      // uma carta só na mão (rodada de 1 carta ou última vaza): joga sozinha
      clearTimeout(el._auto); if (my && v.phase === 'jogo' && v.hand && v.hand.length === 1) el._auto = setTimeout(() => { if (el._v === v) ctx.enviar({ a: 'jogar', c: v.hand[0] === '?' ? '__cega' : v.hand[0] }); }, 900);
      el._v = v;
      el.querySelectorAll('.chand .bc').forEach(b => b.onclick = () => { if (!(my && v.phase === 'jogo')) return ctx.toast(v.phase === 'palpite' ? 'Primeiro os palpites.' : 'Aguarde a sua vez.'); ctx.enviar({ a: 'jogar', c: b.dataset.c || (v.blind ? '__cega' : '') }); });
      const A = ctx.anterior; Cartas.sons(ctx, A, v, { mesa: 'table' });
      if (A && (A.seq !== v.seq || A.phase !== v.phase)) {
        if (v.bids.filter(b => b !== null && b !== undefined).length > A.bids.filter(b => b !== null && b !== undefined).length) ctx.som('pedra'); // palpite
        if (v.phase === 'fimrodada' && A.phase !== 'fimrodada' && me >= 0) setTimeout(() => ctx.som(v.lives[me] < A.lives[me] ? 'errado' : 'certo'), 250);
        if (me >= 0 && A.lives[me] > 0 && v.lives[me] <= 0) setTimeout(() => ctx.som('ko'), 700);
      }
    }
  });
})();
