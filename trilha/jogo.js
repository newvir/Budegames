/* Trilha (moinho) · Budegames */
(() => {
  // 24 casas: anel r (0 = de fora) e posição p (0..7, começando no canto de cima à esquerda, sentido horário)
  const RING = [[0, 0], [3, 0], [6, 0], [6, 3], [6, 6], [3, 6], [0, 6], [0, 3]]; // (x, y) no anel de fora, escala 0..6
  const XY = []; for (let r = 0; r < 3; r++) for (let p = 0; p < 8; p++) { const [x, y] = RING[p]; XY.push([r + (x / 6) * (6 - 2 * r), r + (y / 6) * (6 - 2 * r)]); }
  const ADJ = Array.from({ length: 24 }, () => []);
  for (let r = 0; r < 3; r++) for (let p = 0; p < 8; p++) { const a = r * 8 + p; ADJ[a].push(r * 8 + (p + 1) % 8, r * 8 + (p + 7) % 8); if (p % 2 === 1) { if (r > 0) ADJ[a].push((r - 1) * 8 + p); if (r < 2) ADJ[a].push((r + 1) * 8 + p); } }
  const MILLS = []; for (let r = 0; r < 3; r++) for (const s of [0, 2, 4, 6]) MILLS.push([r * 8 + s, r * 8 + s + 1, r * 8 + (s + 2) % 8]);
  for (const p of [1, 3, 5, 7]) MILLS.push([p, 8 + p, 16 + p]);
  const inMill = (b, k) => MILLS.some(m => m.includes(k) && m.every(x => b[x] === b[k]));
  const makesMill = (b, k, who) => MILLS.some(m => m.includes(k) && m.every(x => x === k || b[x] === who));
  const count = (b, who) => b.filter(x => x === who).length;
  function removable(b, who) { // peças do adversário de who que podem ser tiradas
    const opp = 1 - who, all = []; for (let k = 0; k < 24; k++) if (b[k] === opp) all.push(k);
    const free = all.filter(k => !inMill(b, k)); return free.length ? free : all;
  }
  function moves(e, who) { // lista de { de, para } (de = -1 na colocação)
    const b = e.b, out = [];
    if (e.toPlace[who] > 0) { for (let k = 0; k < 24; k++) if (b[k] < 0) out.push({ de: -1, para: k }); return out; }
    const fly = e.voar && count(b, who) === 3;
    for (let k = 0; k < 24; k++) if (b[k] === who) { const tos = fly ? b.map((x, j) => x < 0 ? j : -1).filter(j => j >= 0) : ADJ[k].filter(j => b[j] < 0); for (const t of tos) out.push({ de: k, para: t }); }
    return out;
  }
  const alive = (e, who) => count(e.b, who) + e.toPlace[who];
  function after(e, who) { // depois de um lance completo de who
    const opp = 1 - who;
    if (alive(e, opp) < 3) { e.win = who; e.why = 'ficou com menos de 3 peças'; return; }
    e.turn = opp;
    if (!moves(e, opp).length) { e.win = who; e.why = 'ficou sem lance'; return; }
    if (e.toPlace[0] === 0 && e.toPlace[1] === 0) {
      const key = e.turn + ':' + e.b.join(''); e.reps[key] = (e.reps[key] || 0) + 1;
      if (e.reps[key] >= 3) { e.draw = 'A mesma posição se repetiu 3 vezes'; return; }
      if (e.quiet >= 50) { e.draw = '50 lances sem ninguém tirar peça'; return; }
    }
  }
  /* ---------- robô ---------- */
  function evalB(b, toPlace, who, voar) {
    const opp = 1 - who; let s = (count(b, who) + toPlace[who] - count(b, opp) - toPlace[opp]) * 100;
    for (const m of MILLS) { const mine = m.filter(x => b[x] === who).length, his = m.filter(x => b[x] === opp).length, emp = 3 - mine - his; if (mine === 2 && emp === 1) s += 14; if (his === 2 && emp === 1) s -= 16; if (mine === 3) s += 8; if (his === 3) s -= 8; }
    if (!toPlace[0] && !toPlace[1]) { let mob = 0; for (let k = 0; k < 24; k++) if (b[k] >= 0) mob += ADJ[k].filter(j => b[j] < 0).length * (b[k] === who ? 1 : -1); s += mob * 3; }
    return s;
  }
  function apply(e, mv) { // devolve estado leve novo
    const b = e.b.slice(), tp = e.toPlace.slice(), who = e.turn;
    if (mv.de < 0) tp[who]--; else b[mv.de] = -1; b[mv.para] = who;
    if (mv.tira !== undefined) b[mv.tira] = -1;
    return { b, toPlace: tp, turn: 1 - who, voar: e.voar };
  }
  function expand(e) { const who = e.turn, out = []; for (const mv of moves(e, who)) { const b2 = e.b.slice(); if (mv.de >= 0) b2[mv.de] = -1; b2[mv.para] = who; if (makesMill(e.b.map((x, i) => i === mv.de ? -1 : x), mv.para, who)) for (const t of removable(b2, who)) out.push(Object.assign({ tira: t }, mv)); else out.push(mv); } return out; }
  function search(st, depth, a, beta, ctx) {
    if ((++ctx.n & 511) === 0 && Date.now() > ctx.end) ctx.stop = true;
    const who = st.turn;
    if (count(st.b, who) + st.toPlace[who] < 3) return -9999 - depth;
    const ms = expand(st); if (!ms.length) return -9999 - depth;
    if (depth <= 0 || ctx.stop) return evalB(st.b, st.toPlace, who, st.voar);
    let best = -Infinity;
    for (const mv of ms) { const v = -search(apply(st, mv), depth - 1, -beta, -a, ctx); if (v > best) best = v; if (v > a) a = v; if (a >= beta) break; }
    return best;
  }
  function bestMove(e, lvl) {
    const L = { facil: [1, 100, 60], medio: [3, 250, 10], dificil: [6, 400, 0] }[lvl] || [3, 250, 10];
    const st = { b: e.b, toPlace: e.toPlace, turn: e.turn, voar: e.voar }, ms = expand(st);
    const ctx = { n: 0, end: Date.now() + L[1] * (typeof __TESTE__ !== 'undefined' ? .03 : 1), stop: false };
    let best = ms[0];
    for (let d = 1; d <= L[0]; d++) {
      let bv = -Infinity, bm = ms[0];
      for (const mv of ms) { const v = -search(apply(st, mv), d - 1, -Infinity, Infinity, ctx) + (Math.random() - .5) * L[2]; if (ctx.stop) break; if (v > bv) { bv = v; bm = mv; } }
      if (ctx.stop) break; best = bm;
    }
    return best;
  }
  Mesa.iniciar({
    id: 'trilha', titulo: 'Trilha', prefixo: 'trilha-budegames-',
    descricao: 'O clássico da praça: coloque suas 9 peças, forme trilhas de três e tire as peças do adversário. Contra um amigo ou contra o robô.',
    cores: ['#f4f0e4', '#2b2b2b'], lugares: { min: 2, max: 2 },
    nomesLugar: k => k === 0 ? 'peças claras' : 'peças escuras',
    config: [
      { k: 'voar', label: 'Com 3 peças', opcoes: [['sim', 'Pode voar para qualquer casa'], ['nao', 'Continua andando normal']], padrao: 'sim' },
      { k: 'inicio', label: 'Quem começa', opcoes: [['alterna', 'Alterna a cada partida'], ['p1', 'Sempre o jogador 1']], padrao: 'alterna' }
    ],
    regras: '<li><b>1ª fase:</b> cada um coloca uma peça por vez numa casa vazia, até colocar as 9.</li><li><b>2ª fase:</b> cada um move uma peça para uma casa vizinha livre, seguindo as linhas.</li><li>Formou uma <b>trilha</b> (3 peças suas em linha)? Tire uma peça do adversário que não esteja numa trilha (se todas estiverem, pode tirar qualquer uma).</li><li>Com só 3 peças, você pode <b>voar</b> para qualquer casa livre (se combinado).</li><li>Perde quem ficar com menos de 3 peças ou sem lance. Empata depois de 50 lances sem ninguém tirar peça ou se a mesma posição se repetir 3 vezes.</li>',
    capa: `<svg viewBox="-0.6 -0.6 7.2 7.2" style="width:70%;filter:drop-shadow(0 8px 14px rgba(0,0,0,.45))"><rect x="-.6" y="-.6" width="7.2" height="7.2" rx=".4" fill="#d9b27a"/><g fill="none" stroke="#3b2210" stroke-width=".09"><rect x="0" y="0" width="6" height="6"/><rect x="1" y="1" width="4" height="4"/><rect x="2" y="2" width="2" height="2"/><path d="M3 0V2M3 4V6M0 3H2M4 3H6"/></g>${[[0, 0, 0], [3, 0, 0], [6, 0, 0], [1, 1, 1], [5, 3, 1], [6, 6, 1], [2, 4, 0], [4, 4, 1]].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r=".38" fill="${c ? '#2b2b2b' : '#f4f0e4'}" stroke="rgba(0,0,0,.5)" stroke-width=".05"/>`).join('')}</svg>`,
    novo(cfg, n, prev) {
      const first = prev && cfg.inicio === 'alterna' ? 1 - prev.first : 0;
      return { b: new Array(24).fill(-1), toPlace: [9, 9], first, turn: first, mustRemove: false, voar: cfg.voar !== 'nao', win: null, draw: null, why: '', quiet: 0, reps: {}, last: null, seq: 0 };
    },
    vez: e => e.win !== null || e.draw ? [] : [e.turn],
    agir(e, i, m) {
      if (e.win !== null || e.draw) return 'A partida acabou.';
      if (i !== e.turn) return 'Não é a sua vez.';
      if (!m || typeof m !== 'object') return 'Jogada inválida.';
      if (e.mustRemove) {
        if (m.a !== 'tirar') return 'Você fez trilha: escolha uma peça do adversário para tirar.';
        const k = m.k | 0; if (m.k === undefined || !removable(e.b, i).includes(k)) return 'Essa peça não pode ser tirada (está numa trilha).';
        e.b[k] = -1; e.mustRemove = false; e.quiet = 0; e.last = Object.assign({}, e.last, { tira: k }); e.seq++; e.reps = {};
        return after(e, i);
      }
      const ms = moves(e, i);
      let mv = null;
      if (m.a === 'por' && e.toPlace[i] > 0) mv = ms.find(x => x.para === (m.k | 0) && m.k !== undefined);
      else if (m.a === 'mover' && e.toPlace[i] === 0) mv = ms.find(x => x.de === (m.de | 0) && x.para === (m.para | 0) && m.de !== undefined && m.para !== undefined);
      if (!mv) return e.toPlace[i] > 0 ? 'Coloque uma peça numa casa vazia.' : 'Esse movimento não vale.';
      if (mv.de >= 0) e.b[mv.de] = -1; else e.toPlace[i]--;
      e.b[mv.para] = i; e.last = { i, de: mv.de, para: mv.para }; e.seq++;
      if (e.toPlace[0] === 0 && e.toPlace[1] === 0 && mv.de >= 0) e.quiet++;
      if (inMill(e.b, mv.para)) { e.mustRemove = true; e.last.trilha = true; return; }
      after(e, i);
    },
    visao: e => ({ b: e.b, toPlace: e.toPlace, turn: e.turn, mustRemove: e.mustRemove, voar: e.voar, win: e.win, draw: e.draw, last: e.last, seq: e.seq, quiet: e.quiet, removable: e.mustRemove ? removable(e.b, e.turn) : [], moves: e.win === null && !e.draw && !e.mustRemove ? moves(e, e.turn) : [] }),
    fim: e => e.win !== null ? { vencedores: [e.win], texto: `{n${e.win}} venceu: o adversário ${e.why}.` } : e.draw ? { empate: true, texto: e.draw + '.' } : null,
    robo(e, i, lvl) {
      if (e.mustRemove) { const rs = removable(e.b, i); let best = rs[0], bv = -1e9; for (const k of rs) { const b2 = e.b.slice(); b2[k] = -1; const v = evalB(b2, e.toPlace, i, e.voar) + (lvl === 'facil' ? Math.random() * 80 : 0); if (v > bv) { bv = v; best = k; } } return { a: 'tirar', k: best }; }
      const mv = bestMove(e, lvl);
      return mv.de < 0 ? { a: 'por', k: mv.para } : { a: 'mover', de: mv.de, para: mv.para };
    },
    ultima(v, ns, gi) { const L = v.last; if (!L) return ''; const q = L.i === gi ? 'Você' : ns[L.i];
      return `${q} ${L.de >= 0 ? 'moveu uma peça' : 'colocou uma peça'}` + (L.trilha ? ', fez trilha' : '') + (L.tira !== undefined ? ' e tirou uma peça' : '') + '.'; },
    status(v, i, ns) {
      const t = v.turn, me = t === i;
      if (v.mustRemove) return me ? 'Trilha! Toque numa peça do adversário para tirar' : `${ns[t]} fez trilha e vai tirar uma peça`;
      if (v.toPlace[t] > 0) return me ? `Coloque uma peça (faltam ${v.toPlace[t]})` : `Vez de ${ns[t]} colocar`;
      const fly = v.voar && v.b.filter(x => x === t).length === 3;
      return me ? (fly ? 'Você pode voar: toque numa peça e depois em qualquer casa livre' : 'Toque numa peça sua e depois na casa vizinha') : `Vez de ${ns[t]}`;
    },
    extraChip: (v, i) => ` <span class="mute" style="font-size:12px">${v.b.filter(x => x === i).length} na mesa${v.toPlace[i] ? ' · ' + v.toPlace[i] + ' na mão' : ''}</span>`,
    desenhar(el, v, ctx) {
      const me = ctx.gi, my = ctx.meuTurno, st = el._st || (el._st = { sel: -1, seq: -1 });
      if (st.seq !== v.seq) { st.sel = -1; st.seq = v.seq; }
      const placing = my && !v.mustRemove && v.toPlace[me] > 0;
      const movFrom = new Set(my && !v.mustRemove && v.toPlace[me] === 0 ? v.moves.map(m => m.de) : []);
      const dests = new Set(st.sel >= 0 ? v.moves.filter(m => m.de === st.sel).map(m => m.para) : []);
      const remv = new Set(my && v.mustRemove ? v.removable : []);
      const S = 100, P = k => XY[k].map(c => c * S + 50);
      let svg = `<svg class="trboard" viewBox="0 0 700 700" aria-label="Tabuleiro da trilha"><rect x="8" y="8" width="684" height="684" rx="26" class="wood"/>`;
      svg += '<g class="lines">'; for (let r = 0; r < 3; r++) { const a = r * S + 50, w = (6 - 2 * r) * S; svg += `<rect x="${a}" y="${a}" width="${w}" height="${w}"/>`; } svg += '<path d="M350 50V250M350 450V650M50 350H250M450 350H650"/></g>';
      const millSet = new Set(); for (const mm of MILLS) if (mm.every(x => v.b[x] >= 0 && v.b[x] === v.b[mm[0]])) mm.forEach(x => millSet.add(x));
      for (let k = 0; k < 24; k++) {
        const [x, y] = P(k), p = v.b[k];
        const cls = ['pt']; if (placing && p < 0) cls.push('can'); if (dests.has(k)) cls.push('dst'); if (v.last && (v.last.para === k || v.last.de === k)) cls.push('last');
        svg += `<g class="${cls.join(' ')}" data-k="${k}"><circle cx="${x}" cy="${y}" r="36" class="hit"/><circle cx="${x}" cy="${y}" r="11" class="dot"/></g>`;
        if (p >= 0) {
          const pc = ['pc', p ? 'b' : 'w']; if (movFrom.has(k)) pc.push('can'); if (st.sel === k) pc.push('sel'); if (remv.has(k)) pc.push('rem'); if (millSet.has(k)) pc.push('mill');
          if (v.last && v.last.para === k && ctx.anterior && ctx.anterior.seq !== v.seq) pc.push('new');
          svg += `<g class="${pc.join(' ')}" data-k="${k}"><circle cx="${x}" cy="${y + 5}" r="30" class="sh"/><circle cx="${x}" cy="${y}" r="30" class="disc"/><circle cx="${x}" cy="${y}" r="19" class="ring"/></g>`;
        }
      }
      if (v.last && v.last.tira !== undefined) { const [x, y] = P(v.last.tira); svg += `<g class="gone"><path d="M${x - 16} ${y - 16}L${x + 16} ${y + 16}M${x + 16} ${y - 16}L${x - 16} ${y + 16}"/></g>`; }
      svg += '</svg>';
      const stack = who => `<div class="trstack"><b>${ctx.esc(ctx.nomes[who])}</b><div>${Array.from({ length: v.toPlace[who] }, () => `<i class="${who ? 'b' : 'w'}"></i>`).join('')}</div></div>`;
      el.innerHTML = `<div class="trilha">${stack(me === 1 ? 0 : 1)}${svg}${stack(me === 1 ? 1 : 0)}</div>`;
      el.querySelectorAll('[data-k]').forEach(g => g.addEventListener('click', ev => {
        ev.stopPropagation(); const k = +g.dataset.k;
        if (!ctx.meuTurno) return ctx.toast('Aguarde a sua vez.');
        if (v.mustRemove) { if (v.b[k] === 1 - me) { if (!remv.has(k)) return ctx.toast('Essa peça está numa trilha: escolha outra.'); return ctx.enviar({ a: 'tirar', k }); } return ctx.toast('Toque numa peça do adversário.'); }
        if (v.toPlace[me] > 0) { if (v.b[k] >= 0) return; return ctx.enviar({ a: 'por', k }); }
        if (v.b[k] === me) { if (!movFrom.has(k)) return ctx.toast('Essa peça está presa.'); st.sel = st.sel === k ? -1 : k; ctx.som('clique'); return Mesa.def().desenhar(el, v, ctx); }
        if (st.sel >= 0 && dests.has(k)) { const de = st.sel; st.sel = -1; return ctx.enviar({ a: 'mover', de, para: k }); }
        if (st.sel >= 0) ctx.toast('Essa casa não é vizinha.');
      }, { once: true }));
      const A = ctx.anterior; if (A && A.seq !== v.seq && v.last) {
        if (v.last.tira !== undefined && (!A.last || A.last.tira === undefined || A.last.tira !== v.last.tira)) ctx.som('captura');
        else { if (v.last.de !== undefined && v.last.de >= 0) ctx.som('arrastar'); setTimeout(() => ctx.som('pedra'), v.last.de >= 0 ? 110 : 0); if (v.mustRemove && !A.mustRemove) setTimeout(() => ctx.som('moinho'), 250); }
      }
    }
  });
})();
