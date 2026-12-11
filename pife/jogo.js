/* Cacheta e Pife · Budegames */
(() => {
  const C = Cartas, ORD = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const rv = c => ORD.indexOf(C.rank(c)) + 1; // A = 1 ... K = 13 (A também vale 14 nas sequências)
  function isMeld(cs, difSuits) {
    if (cs.length < 3) return false;
    const r = new Set(cs.map(C.rank)), s = cs.map(C.suit);
    if (r.size === 1) return !difSuits || new Set(s).size === cs.length;
    if (new Set(s).size !== 1) return false;
    for (const hi of [false, true]) { const vs = cs.map(c => rv(c) === 1 && hi ? 14 : rv(c)).sort((a, b) => a - b); if (vs.every((x, k) => !k || x === vs[k - 1] + 1)) return true; }
    return false;
  }
  // todas as combinações de jogos possíveis que contêm a carta de índice 0 da lista
  function meldsWithFirst(cs, difSuits) {
    const out = [], c0 = cs[0], rest = cs.slice(1).map((c, k) => k + 1);
    const same = rest.filter(k => C.rank(cs[k]) === C.rank(c0));
    const pick = (arr, n, start, cur, f) => { if (cur.length === n) return f(cur); for (let k = start; k < arr.length; k++) pick(arr, n, k + 1, cur.concat(arr[k]), f); };
    for (let n = 2; n <= Math.min(same.length, 3); n++) pick(same, n, 0, [], ks => { const m = [0, ...ks]; if (isMeld(m.map(k => cs[k]), difSuits)) out.push(m); });
    for (const hi of [false, true]) { // sequências do mesmo naipe começando ou passando pela carta 0
      const v0 = rv(c0) === 1 && hi ? 14 : rv(c0), su = C.suit(c0);
      const byV = new Map(); rest.forEach(k => { if (C.suit(cs[k]) !== su) return; const v = rv(cs[k]) === 1 && hi ? 14 : rv(cs[k]); if (!byV.has(v)) byV.set(v, k); });
      for (let lo = v0 - 12; lo <= v0; lo++) for (let up = Math.max(v0, lo + 2); up <= lo + 12; up++) {
        if (lo < 1 || up > 14 || up - lo < 2) continue; const m = [0]; let ok = true;
        for (let v = lo; v <= up; v++) { if (v === v0) continue; if (!byV.has(v)) { ok = false; break; } m.push(byV.get(v)); }
        if (ok) out.push(m);
      }
    }
    return out;
  }
  // maior quantidade de cartas que dá para encaixar em jogos (sem repetir carta); devolve também os grupos
  function best(cs, difSuits, memo = new Map()) {
    if (cs.length < 3) return { n: 0, groups: [] };
    const key = cs.slice().sort().join(','); if (memo.has(key)) return memo.get(key);
    let res = best(cs.slice(1), difSuits, memo);
    for (const m of meldsWithFirst(cs, difSuits)) {
      const rest = cs.filter((_, k) => !m.includes(k)), sub = best(rest, difSuits, memo);
      if (sub.n + m.length > res.n) res = { n: sub.n + m.length, groups: [m.map(k => cs[k]), ...sub.groups] };
      if (res.n === cs.length) break;
    }
    memo.set(key, res); return res;
  }
  const complete = (cs, d) => best(cs, d).n === cs.length;
  function score(cs, d) { // qualidade da mão para o robô
    const b = best(cs, d), used = new Set(b.groups.flat()), loose = cs.filter(c => { if (!used.has(c)) return true; used.delete(c); return false; });
    let near = 0; for (let x = 0; x < loose.length; x++) for (let y = x + 1; y < loose.length; y++) { const a = loose[x], c = loose[y]; if (C.rank(a) === C.rank(c) && (!d || C.suit(a) !== C.suit(c))) near += 1; else if (C.suit(a) === C.suit(c) && Math.abs(rv(a) - rv(c)) <= 2 && rv(a) !== rv(c)) near += .8; }
    return b.n * 3 + near;
  }
  function deal(e) {
    const deck = C.shuffle(C.baralho(C.R52, 2)), k = e.size;
    e.tl = []; e.tlI = null; e.hands = Array.from({ length: e.n }, () => deck.splice(0, k));
    e.lixo = [deck.pop()]; e.monte = deck; e.turn = (e.dealer + 1) % e.n; e.phase = 'compra'; e.drawn = null; e.roundWin = null; e.reveal = null; e.seq++;
  }
  Mesa.iniciar({
    id: 'pife', somInicio: 'embaralhar', titulo: 'Cacheta e Pife', prefixo: 'pife-budegames-',
    descricao: 'Compre, descarte e arrume a mão em trincas e sequências. Quem bater primeiro com a mão inteira formada leva a rodada. De 2 a 6 jogadores.',
    cores: ['#e0574b', '#3d8bff', '#2fa84f', '#f2c230', '#a45be0', '#f59a3a'], lugares: { min: 2, max: 6 },
    config: [
      { k: 'modo', label: 'Modalidade', opcoes: [['pife', 'Pife (9 cartas)'], ['cacheta', 'Cacheta (10 cartas)']], padrao: 'pife' },
      { k: 'trinca', label: 'Trincas', opcoes: [['naipes', 'Com naipes diferentes'], ['livre', 'Qualquer naipe']], padrao: 'naipes' },
      { k: 'meta', label: 'Vence quem ganhar', opcoes: [[1, '1 rodada'], [3, '3 rodadas'], [5, '5 rodadas']], padrao: 3 }
    ],
    regras: '<li>Na sua vez, <b>compre</b> uma carta (do monte ou a de cima do lixo) e depois <b>descarte</b> uma no lixo.</li><li>Jogos valem: <b>trinca</b> (3 ou 4 cartas do mesmo valor, de naipes diferentes) e <b>sequência</b> (3 ou mais cartas seguidas do mesmo naipe; o Ás pode ser antes do 2 ou depois do Rei).</li><li><b>Bater:</b> quando a mão inteira (menos a carta que você descarta) estiver formada em jogos, toque em <b>Bater</b>. Pife: 9 cartas; Cacheta: 10 cartas.</li><li>Joga-se com 2 baralhos. As cartas que já formam jogo ficam marcadas em verde na sua mão, para ajudar.</li>',
    capa: `<div class="pcapc">${['7c', '8c', '9c', 'Kp', 'Ke', 'Ko'].map((c, k) => C.html(c, { cls: 'lg', attrs: `style="--k:${k}"` })).join('')}</div>`,
    roboDelay: 800,
    novo(cfg, n, prev) {
      const e = { n, size: cfg.modo === 'cacheta' ? 10 : 9, modo: cfg.modo === 'cacheta' ? 'cacheta' : 'pife', dif: cfg.trinca !== 'livre', meta: +cfg.meta || 3, wins: new Array(n).fill(0), dealer: prev ? (prev.dealer + 1) % n : n - 1, round: 1, over: false, seq: 0, last: null };
      deal(e); return e;
    },
    vez: e => e.over || e.phase === 'fimrodada' ? [] : [e.turn],
    tick: e => !e.over && e.phase === 'fimrodada' ? 4200 : 0,
    passo(e) { e.dealer = (e.dealer + 1) % e.n; e.round++; deal(e); },
    agir(e, i, m) {
      if (e.over) return 'A partida acabou.';
      if (e.phase === 'fimrodada') return 'Aguarde a próxima rodada.';
      if (i !== e.turn) return 'Não é a sua vez.';
      if (!m || typeof m !== 'object') return 'Jogada inválida.';
      const h = e.hands[i];
      if (e.phase === 'compra') {
        if (m.a === 'monte') {
          if (!e.monte.length) { const top = e.lixo.pop(); e.monte = C.shuffle(e.lixo); e.lixo = [top]; }
          if (!e.monte.length) return 'Acabaram as cartas.';
          const c = e.monte.pop(); h.push(c); e.drawn = { c, from: 'monte' }; e.tl = ['comprou do monte']; e.tlI = i; e.phase = 'descarte'; e.seq++; return;
        }
        if (m.a === 'lixo') { if (!e.lixo.length) return 'O lixo está vazio.'; const c = e.lixo.pop(); h.push(c); e.drawn = { c, from: 'lixo' }; e.tl = ['pegou ' + C.curto(c) + ' do lixo']; e.tlI = i; e.phase = 'descarte'; e.seq++; return; }
        return 'Compre uma carta do monte ou do lixo.';
      }
      if (m.a === 'descartar' || m.a === 'bater') {
        const c = String(m.c || ''); if (!h.includes(c)) return 'Escolha a carta para descartar.';
        if (m.a === 'descartar' && e.drawn && e.drawn.from === 'lixo' && c === e.drawn.c && h.filter(x => x === c).length === 1) return 'Não dá para devolver ao lixo a carta que você acabou de pegar dele.';
        const rest = h.slice(); rest.splice(rest.indexOf(c), 1);
        if (m.a === 'bater') {
          if (!complete(rest, e.dif)) return 'Ainda não dá para bater: a mão não está toda formada em jogos.';
          e.hands[i] = rest; e.lixo.push(c); e.wins[i]++; e.roundWin = i; e.reveal = best(rest, e.dif).groups; e.last = { i, c, bateu: true }; (e.tl = e.tl || []).push('bateu descartando ' + C.curto(c)); e.seq++;
          if (e.wins[i] >= e.meta) e.over = true; else e.phase = 'fimrodada';
          return;
        }
        e.hands[i] = rest; e.lixo.push(c); e.last = { i, c }; (e.tl = e.tl || []).push('descartou ' + C.curto(c)); e.drawn = null; e.phase = 'compra'; e.turn = (i + 1) % e.n; e.seq++;
        return;
      }
      return 'Agora descarte uma carta (ou bata).';
    },
    visao(e, i) {
      const v = { tl: e.tl || [], tlI: e.tlI, n: e.n, modo: e.modo, size: e.size, dif: e.dif, meta: e.meta, wins: e.wins, counts: e.hands.map(h => h.length), lixoTop: e.lixo[e.lixo.length - 1] || null, lixoN: e.lixo.length, monte: e.monte.length, turn: e.turn, phase: e.phase, round: e.round, roundWin: e.roundWin, last: e.last, seq: e.seq, over: e.over, reveal: e.reveal };
      if (i >= 0) { v.hand = e.hands[i]; v.drawn = e.turn === i ? e.drawn : null; }
      return v;
    },
    segredo: (e, j) => e.phase !== 'fimrodada' && !e.over && e.hands[j].length > 2 ? JSON.stringify(e.hands[j].slice().sort()) : null,
    fim: e => e.over ? { vencedores: [e.roundWin], texto: `{n${e.roundWin}} bateu ${e.wins[e.roundWin]} ${e.wins[e.roundWin] > 1 ? 'vezes' : 'vez'} e ganhou a partida!` } : null,
    robo(e, i, lvl) {
      const h = e.hands[i], d = e.dif;
      if (e.phase === 'compra') {
        const top = e.lixo[e.lixo.length - 1];
        if (top && lvl !== 'facil') { const withTop = Math.max(...h.map((_, k) => score(h.filter((__, j) => j !== k).concat(top), d))); if (withTop > score(h, d) + (lvl === 'dificil' ? 1.5 : 2.5)) return { a: 'lixo' }; }
        return { a: 'monte' };
      }
      for (const c of new Set(h)) { const r = h.slice(); r.splice(r.indexOf(c), 1); if (complete(r, d)) return { a: 'bater', c }; }
      if (lvl === 'facil' && Math.random() < .35) { const opts = h.filter(c => !(e.drawn && e.drawn.from === 'lixo' && c === e.drawn.c)); return { a: 'descartar', c: opts[Math.floor(Math.random() * opts.length)] }; }
      let bc = null, bv = -1e9;
      for (const c of new Set(h)) { if (e.drawn && e.drawn.from === 'lixo' && c === e.drawn.c && h.filter(x => x === c).length === 1) continue; const r = h.slice(); r.splice(r.indexOf(c), 1); const v = score(r, d) + (C.rank(c) === 'K' || C.rank(c) === 'A' ? .1 : 0); if (v > bv) { bv = v; bc = c; } }
      return { a: 'descartar', c: bc };
    },
    ultima: (v, ns, gi) => v.tl && v.tl.length && v.tlI !== undefined && v.tlI !== null ? `${v.tlI === gi ? 'Você' : ns[v.tlI]} ${C.lista(v.tl)}.` : '',
    status(v, i, ns) {
      if (v.phase === 'fimrodada') return `${v.roundWin === i ? 'Você bateu' : ns[v.roundWin] + ' bateu'}! Próxima rodada já vem...`;
      if (v.turn !== i) return `Vez de ${ns[v.turn]}`;
      return v.phase === 'compra' ? 'Sua vez: compre do monte ou do lixo' : 'Toque numa carta para descartar (ou bata)';
    },
    extraChip: (v, i) => ` <span class="mute" style="font-size:12px">${'★'.repeat(v.wins[i])}${'☆'.repeat(Math.max(0, v.meta - v.wins[i]))}</span>`,
    desenhar(el, v, ctx) {
      const me = ctx.gi, st = el._st || (el._st = { sel: null, sort: 'naipe', seq: -1 });
      if (st.seq !== v.seq) { st.seq = v.seq; if (!v.hand || !v.hand.includes(st.sel) || v.phase !== 'descarte') st.sel = null; }
      const my = ctx.meuTurno;
      const ORDs = { naipe: (a, b) => C.SUITS.indexOf(C.suit(a)) - C.SUITS.indexOf(C.suit(b)) || rv(a) - rv(b), valor: (a, b) => rv(a) - rv(b) || C.SUITS.indexOf(C.suit(a)) - C.SUITS.indexOf(C.suit(b)) };
      let hand = '', grp = new Set();
      if (v.hand) {
        const b = best(v.hand, v.dif); const pool = v.hand.slice(); b.groups.flat().forEach(c => { const k = pool.indexOf(c); if (k >= 0) { pool.splice(k, 1); grp.add(c + '#' + (v.hand.filter(x => x === c).length > 1 ? [...grp].filter(g => g.startsWith(c + '#')).length : 0)); } });
        const sorted = v.hand.slice().sort(ORDs[st.sort]); const seen = {};
        hand = sorted.map(c => { const n = seen[c] = (seen[c] || 0); seen[c]++; const g = grp.has(c + '#' + n); return C.html(c, { cls: `lg ${g ? 'hl' : ''} ${my && v.phase === 'descarte' ? 'can' : ''} ${st.sel === c ? 'sel' : ''} ${v.drawn && v.drawn.c === c && n === 0 ? 'novo' : ''}`, attrs: `data-c="${c}" role="button"` }); }).join('');
      }
      const canBater = my && v.phase === 'descarte' && st.sel && (() => { const r = v.hand.slice(); r.splice(r.indexOf(st.sel), 1); return complete(r, v.dif); })();
      const anyBater = my && v.phase === 'descarte' && v.hand && [...new Set(v.hand)].some(c => { const r = v.hand.slice(); r.splice(r.indexOf(c), 1); return complete(r, v.dif); });
      const others = [...Array(v.n).keys()].filter(k => k !== me).map(k => `<div class="pseat ${v.turn === k ? 'turn' : ''}"><b style="--tc:${ctx.cores[k]}">${ctx.esc(ctx.nomes[k])}</b><div class="bfan">${Array.from({ length: Math.min(v.counts[k], 11) }, () => C.html('?', { cls: 'xs' })).join('')}</div></div>`).join('');
      const reveal = v.reveal && (v.phase === 'fimrodada' || v.over) ? `<div class="preveal"><b>${ctx.esc(ctx.nomes[v.roundWin])} bateu com:</b><div>${v.reveal.map(g => `<span class="pgrp">${g.map(c => C.html(c, { cls: 'sm' })).join('')}</span>`).join('')}</div></div>` : '';
      el.innerHTML = `<div class="pife"><div class="bseats">${others}</div>
        <div class="cfelt ptable">${reveal || `<div class="ppiles"><button class="ppile ${my && v.phase === 'compra' ? 'can' : ''}" id="pMonte" aria-label="Comprar do monte">${v.monte ? C.html('?', { cls: 'lg' }) : '<span class="pempty">vazio</span>'}<small>Monte (${v.monte})</small></button>
          <button class="ppile ${my && v.phase === 'compra' && v.lixoTop ? 'can' : ''}" id="pLixo" aria-label="Pegar do lixo">${v.lixoTop ? C.html(v.lixoTop, { cls: 'lg' + (v.last && !v.last.bateu ? ' cdeal' : '') }) : '<span class="pempty">vazio</span>'}<small>Lixo</small></button></div>`}</div>
        ${v.hand ? `<div class="chand ${v.hand.length > 10 ? '' : 'wide'}">${hand}</div>` : ''}
        <div class="macts">${v.hand ? `<button class="btn sm" id="pSort"><i class="fa-solid fa-arrow-down-wide-short"></i> Ordenar por ${st.sort === 'naipe' ? 'valor' : 'naipe'}</button>` : ''}${my && v.phase === 'descarte' ? `<button class="btn" id="pDesc" ${st.sel ? '' : 'disabled'}><i class="fa-solid fa-arrow-turn-down"></i> Descartar</button><button class="btn ${anyBater ? 'gold' : ''}" id="pBater" ${anyBater ? '' : 'disabled'}><i class="fa-solid fa-hand-fist"></i> Bater</button>` : ''}</div></div>`;
      const pick = c => { st.sel = st.sel === c ? null : c; Mesa.def().desenhar(el, v, ctx); };
      el.querySelectorAll('.chand .bc').forEach(b => b.onclick = () => { if (!(my && v.phase === 'descarte')) return ctx.toast(my ? 'Primeiro compre uma carta.' : 'Aguarde a sua vez.'); pick(b.dataset.c); });
      el.querySelectorAll('.chand .bc').forEach(b => b.ondblclick = () => { if (my && v.phase === 'descarte') { ctx.enviar({ a: 'descartar', c: b.dataset.c }); } });
      const mo = el.querySelector('#pMonte'), li = el.querySelector('#pLixo');
      if (mo) mo.onclick = () => { if (!(my && v.phase === 'compra')) return ctx.toast(my ? 'Agora descarte uma carta.' : 'Aguarde a sua vez.'); ctx.enviar({ a: 'monte' }); };
      if (li) li.onclick = () => { if (!(my && v.phase === 'compra')) return ctx.toast(my ? 'Agora descarte uma carta.' : 'Aguarde a sua vez.'); ctx.enviar({ a: 'lixo' }); };
      const so = el.querySelector('#pSort'); if (so) so.onclick = () => { st.sort = st.sort === 'naipe' ? 'valor' : 'naipe'; Mesa.def().desenhar(el, v, ctx); };
      const de = el.querySelector('#pDesc'); if (de) de.onclick = () => { if (!st.sel) return; ctx.enviar({ a: 'descartar', c: st.sel }); };
      const ba = el.querySelector('#pBater'); if (ba) ba.onclick = () => { // usa a carta escolhida se ela bate; senão o jogo acha a que sobra
        const ok = c => { const r = v.hand.slice(); r.splice(r.indexOf(c), 1); return complete(r, v.dif); };
        const c = st.sel && ok(st.sel) ? st.sel : [...new Set(v.hand)].find(ok); if (c) ctx.enviar({ a: 'bater', c }); };
      const A = ctx.anterior; Cartas.sons(ctx, A, v, { monte: 'monte' });
      if (A && A.seq !== v.seq) { if (v.lixoN > A.lixoN) ctx.som(v.last && v.last.bateu ? 'bater' : 'carta'); else if (v.lixoN < A.lixoN && v.phase !== 'compra') ctx.som('virar'); } // descarte, batida ou pegou do lixo
    }
  });
})();
