/* Campo Minado em Duelo · Budegames */
(() => {
  const SIZES = { pequeno: [10, 10, 14], medio: [16, 16, 40], grande: [20, 20, 70] };
  const nb = (W, H, k) => { const x = k % W, y = Math.floor(k / W), o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X >= 0 && X < W && Y >= 0 && Y < H) o.push(Y * W + X); } return o; };
  function flood(e, p, k) { // abre k (e vizinhos se for zero) no tabuleiro do jogador p
    const st = [k], o = e.open[p];
    while (st.length) { const c = st.pop(); if (o[c] || e.flag[p][c]) continue; o[c] = 1; e.opened[p]++; if (e.num[c] === 0) for (const d of nb(e.W, e.H, c)) if (!o[d] && !e.mine[d]) st.push(d); }
  }
  function boom(e, p, k) {
    e.hit[p] = (e.hit[p] || 0) + 1; e.lastBoom = { p, k, t: e.clock };
    if (e.rule === 'perde') { e.out[p] = true; e.boomAt[p] = k; }
    else { e.frozen[p] = e.clock + (typeof __TESTE__ !== 'undefined' ? 0 : 5000); e.open[p][k] = 1; e.boomAt[p] = k; }
  }
  function checkEnd(e) {
    const safe = e.W * e.H - e.M;
    for (let p = 0; p < e.n; p++) if (e.opened[p] >= safe && e.win === null) { e.win = p; return; }
    const alive = [...Array(e.n).keys()].filter(p => !e.out[p]);
    if (alive.length === 1 && e.n > 1) e.win = alive[0];
    if (!alive.length) e.drawAll = true;
  }
  /* ---------- robô: dedução simples + chute com menor risco ---------- */
  function solve(e, p) {
    const W = e.W, H = e.H, o = e.open[p], mine = new Set(), safe = new Set();
    let changed = true, guard = 0;
    while (changed && guard++ < 8) {
      changed = false;
      for (let k = 0; k < W * H; k++) {
        if (!o[k] || e.mine[k]) continue; const n = e.num[k]; if (!n) continue;
        const ns = nb(W, H, k), boomed = ns.filter(d => o[d] && e.mine[d]).length; // minas já explodidas contam como conhecidas
        const hid = ns.filter(d => !o[d] && !safe.has(d)), km = hid.filter(d => mine.has(d) || e.flag[p][d]).length + boomed;
        const unk = hid.filter(d => !mine.has(d) && !e.flag[p][d]);
        if (!unk.length) continue;
        if (km === n) { unk.forEach(d => safe.add(d)); changed = true; }
        else if (km + unk.length === n) { unk.forEach(d => mine.add(d)); changed = true; }
      }
    }
    return { mine, safe };
  }
  const clockOf = e => e.clock;
  Mesa.iniciar({
    id: 'minado', titulo: 'Campo Minado em Duelo', prefixo: 'minado-budegames-',
    descricao: 'Todo mundo no mesmo campo minado, cada um no seu tabuleiro, ao mesmo tempo. Ganha quem limpar primeiro sem explodir. De 2 a 4 jogadores.',
    cores: ['#e0574b', '#3d8bff', '#2fa84f', '#f2c230'], lugares: { min: 2, max: 4 },
    config: [
      { k: 'tam', label: 'Tamanho do campo', opcoes: [['pequeno', 'Pequeno (10×10, 14 minas)'], ['medio', 'Médio (16×16, 40 minas)'], ['grande', 'Grande (20×20, 70 minas)']], padrao: 'medio' },
      { k: 'regra', label: 'Quem pisa numa mina', opcoes: [['trava', 'Fica 5 segundos travado'], ['perde', 'Está fora da partida']], padrao: 'trava' }
    ],
    regras: '<li>Todos recebem <b>o mesmo campo</b>, com a mesma área do meio já aberta. Cada um joga no seu tabuleiro, ao mesmo tempo.</li><li>Toque numa casa para abrir. O número mostra quantas minas existem nas 8 casas em volta.</li><li>Marque as minas com a <b>bandeira</b>: clique com o botão direito, segure o dedo na casa ou ligue o "Modo bandeira".</li><li>Tocar num número que já tem todas as bandeiras em volta abre os vizinhos de uma vez.</li><li>Pisou numa mina: fica 5 segundos travado (ou sai da partida, se combinado). Vence quem abrir todas as casas sem mina primeiro.</li>',
    capa: `<div class="mcap">${'0112..1..111x2..1x21..12x211..1110001'.split('').map(c => `<i class="${c === '.' ? 'h' : c === 'x' ? 'f' : 'o n' + c}">${/[1-3]/.test(c) ? c : c === 'x' ? '<i class="fa-solid fa-flag"></i>' : ''}</i>`).join('')}</div>`,
    roboDelay: lv => lv === 'facil' ? 1300 : lv === 'dificil' ? 380 : 750,
    novo(cfg, n, prev) {
      const [W, H, M] = SIZES[cfg.tam] || SIZES.medio;
      const cx = Math.floor(W / 2), cy = Math.floor(H / 2), keep = new Set(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) keep.add((cy + dy) * W + cx + dx);
      const mine = new Array(W * H).fill(0); let placed = 0;
      while (placed < M) { const k = Math.floor(Math.random() * W * H); if (mine[k] || keep.has(k)) continue; mine[k] = 1; placed++; }
      const num = mine.map((m, k) => m ? -1 : nb(W, H, k).filter(d => mine[d]).length);
      const e = { n, W, H, M, mine, num, rule: cfg.regra === 'perde' ? 'perde' : 'trava', open: Array.from({ length: n }, () => new Array(W * H).fill(0)), flag: Array.from({ length: n }, () => new Array(W * H).fill(0)), opened: new Array(n).fill(0), out: new Array(n).fill(false), frozen: new Array(n).fill(0), hit: new Array(n).fill(0), boomAt: new Array(n).fill(-1), win: null, drawAll: false, clock: 0, t0: Date.now(), lastBoom: null, start: cy * W + cx };
      for (let p = 0; p < n; p++) flood(e, p, cy * W + cx);
      return e;
    },
    vez: e => e.win !== null || e.drawAll ? [] : [...Array(e.n).keys()].filter(p => !e.out[p]),
    agir(e, i, m) {
      const now = Date.now() - e.t0;
      if (e.win !== null || e.drawAll) return 'A partida acabou.';
      if (e.out[i]) return 'Você explodiu e está fora desta partida.';
      if (!m || typeof m !== 'object' || m.k === undefined || (m.a !== 'marca' && m.a !== 'abrir')) return 'Jogada inválida.';
      const k = m.k | 0; if (k < 0 || k >= e.W * e.H) return 'Casa inválida.';
      if (e.frozen[i] > now) return 'Você está travado por causa da mina!';
      if (m.a === 'marca') { if (e.open[i][k]) return 'Essa casa já está aberta.'; e.clock = now; e.flag[i][k] = e.flag[i][k] ? 0 : 1; return; }
      if (e.flag[i][k]) return 'Tire a bandeira antes de abrir.';
      if (e.open[i][k]) { // abrir em volta de um número que já tem todas as minas marcadas
        const ns = nb(e.W, e.H, k);
        if (e.num[k] <= 0 || ns.filter(d => e.flag[i][d] || (e.open[i][d] && e.mine[d])).length !== e.num[k] || ns.every(d => e.open[i][d] || e.flag[i][d])) return 'Essa casa já está aberta.';
        e.clock = now;
        for (const d of ns) { if (e.open[i][d] || e.flag[i][d]) continue; if (e.mine[d]) { boom(e, i, d); if (e.out[i]) break; } else flood(e, i, d); }
        return checkEnd(e);
      }
      e.clock = now;
      if (e.mine[k]) { boom(e, i, k); return checkEnd(e); }
      flood(e, i, k); return checkEnd(e);
    },
    visao(e, i) {
      const over = e.win !== null || e.drawAll, safe = e.W * e.H - e.M;
      const v = { W: e.W, H: e.H, M: e.M, n: e.n, rule: e.rule, win: e.win, drawAll: e.drawAll, t0: e.t0, clock: Date.now() - e.t0, start: e.start, prog: e.opened.map(o => Math.floor(o * 100 / safe)), out: e.out, hit: e.hit, frozen: e.frozen.map(f => Math.max(0, f - (Date.now() - e.t0))), lastBoom: e.lastBoom }; // (as casas abertas dos outros não vão para a tela: o campo é o mesmo para todos e isso entregaria onde não tem mina)
      if (i >= 0) v.cells = e.open[i].map((o, k) => o ? (e.mine[k] ? 9 : e.num[k]) : e.flag[i][k] ? -2 : over && e.mine[k] ? 10 : -1);
      else v.cells = e.open[0].map((o, k) => o ? (e.mine[k] ? 9 : e.num[k]) : over && e.mine[k] ? 10 : -1);
      v.flags = i >= 0 ? e.flag[i].reduce((a, x) => a + x, 0) : 0;
      return v;
    },
    segredo: e => e.win === null && !e.drawAll ? JSON.stringify(e.mine.map((m, k) => m ? k : -1).filter(k => k >= 0)) : null,
    fim: e => e.win !== null ? { vencedores: [e.win], texto: e.opened[e.win] >= e.W * e.H - e.M ? `{n${e.win}} limpou o campo em ${Math.round((Date.now() - e.t0) / 1000)} segundos!` : `{n${e.win}} foi o único que não explodiu!` } : e.drawAll ? { empate: true, texto: 'Todo mundo explodiu!' } : null,
    robo(e, i, lvl) {
      // (o robô não mexe no estado)
      const o = e.open[i];
      if (e.frozen[i] > Date.now() - e.t0 && typeof __TESTE__ === 'undefined') return null;

      const { mine, safe } = solve(e, i);
      const safeL = [...safe].filter(k => !o[k] && !e.flag[i][k]);
      if (safeL.length && !(lvl === 'facil' && Math.random() < .2)) return { a: 'abrir', k: safeL[Math.floor(Math.random() * safeL.length)] };
      if (lvl === 'dificil') { const mf = [...mine].find(k => !e.flag[i][k] && !o[k]); if (mf !== undefined && Math.random() < .3) return { a: 'marca', k: mf }; }
      // chute: casa escondida longe de números altos
      const hidden = []; for (let k = 0; k < e.W * e.H; k++) if (!o[k] && !e.flag[i][k] && !mine.has(k)) hidden.push(k);
      if (!hidden.length) { const fl = e.flag[i].findIndex((f, k) => f && !e.mine[k]); return fl >= 0 ? { a: 'marca', k: fl } : null; }
      if (lvl === 'facil') return { a: 'abrir', k: hidden[Math.floor(Math.random() * hidden.length)] };
      const risk = k => { let r = 0, c = 0; for (const d of nb(e.W, e.H, k)) if (o[d] && e.num[d] > 0) { const h = nb(e.W, e.H, d).filter(x => !o[x]).length; r += e.num[d] / Math.max(1, h); c++; } return c ? r / c : (e.M - mine.size) / Math.max(1, hidden.length) + .02; };
      hidden.sort((a, b) => risk(a) - risk(b)); return { a: 'abrir', k: hidden[Math.floor(Math.random() * Math.min(3, hidden.length))] };
    },
    status(v, i, ns) {
      if (i < 0) return 'Corrida pelo campo minado!';
      if (v.out[i]) return 'Você explodiu! Assista os outros terminarem.';
      if (v.frozen[i] > 0) return `BUM! Travado por ${Math.ceil(v.frozen[i] / 1000)} s`;
      return `Abra todas as casas sem mina · ${v.prog[i]}% feito`;
    },
    extraChip: (v, i) => ` <span class="mute" style="font-size:12px">${v.out[i] ? '<i class="fa-solid fa-burst"></i> fora' : v.prog[i] + '%'}</span>`,
    desenhar(el, v, ctx) {
      const me = ctx.gi;
      const can = me >= 0 && ctx.meuTurno && !v.out[me] && v.win === null;
      const frozen = me >= 0 && v.frozen[me] > 0;
      const cellCls = c => c === -1 ? 'mc h' : c === -2 ? 'mc h f' : c === 9 ? 'mc o boom' : c === 10 ? 'mc h mine' : 'mc o n' + c;
      const cellIn = c => c === -2 ? '<i class="fa-solid fa-flag"></i>' : c === 9 || c === 10 ? '<i class="fa-solid fa-bomb"></i>' : c > 0 ? String(c) : '';
      let R = el._m;
      // monta o tabuleiro uma vez só; depois só atualiza as casas que mudaram (assim nenhum toque se perde)
      if (!R || !el.contains(R.root) || R.W !== v.W || R.H !== v.H || R.gi !== me) {
        el.innerHTML = `<div class="minado"><div class="mtop"><span class="chip"><i class="fa-solid fa-bomb"></i> <span class="mleft"></span></span><span class="chip"><i class="fa-solid fa-stopwatch"></i> <span class="mclock">0</span>s</span>${me >= 0 ? '<button class="btn sm" id="mFlag"></button>' : ''}</div>
          <div class="mwrap"><div class="mgrid" style="--w:${v.W};--h:${v.H}">${v.cells.map((c, k) => `<button class="${cellCls(c)}" data-k="${k}" tabindex="-1">${cellIn(c)}</button>`).join('')}</div><div class="mfrz" hidden></div></div><div class="mopps"></div></div>`;
        R = el._m = { root: el.querySelector('.minado'), W: v.W, H: v.H, gi: me, prev: v.cells.slice(), flagMode: false, v, ctx };
        const grid = R.root.querySelector('.mgrid'), btns = grid.children;
        R.btns = btns;
        const fb = R.root.querySelector('#mFlag');
        const setFb = () => { if (fb) { fb.className = 'btn sm' + (R.flagMode ? ' gold' : ''); fb.innerHTML = `<i class="fa-solid fa-flag"></i> Modo bandeira ${R.flagMode ? 'ligado' : 'desligado'}`; } };
        if (fb) fb.onclick = () => { R.flagMode = !R.flagMode; setFb(); R.ctx.som('clique'); }; setFb();
        const act = (k, flag) => {
          const V = R.v, C = R.ctx, mine = C.gi;
          if (!(mine >= 0 && C.meuTurno && !V.out[mine] && V.win === null)) return C.toast(mine >= 0 && V.out[mine] ? 'Você está fora desta partida.' : 'Aguarde.');
          if (R.frozenUntil && Date.now() < R.frozenUntil) return C.toast('Travado por causa da mina!');
          const c = V.cells[k];
          if (flag) { if (c >= 0 && c < 9) return; return C.enviar({ a: 'marca', k }); }
          if (c === -2 || c === 0) return; C.enviar({ a: 'abrir', k });
        };
        let press = null;
        grid.addEventListener('contextmenu', ev => { ev.preventDefault(); const t = ev.target.closest('.mc'); if (t) act(+t.dataset.k, true); });
        grid.addEventListener('pointerdown', ev => { const t = ev.target.closest('.mc'); if (!t || ev.button === 2) return; press = { k: +t.dataset.k, t: setTimeout(() => { if (press) { act(press.k, true); press.done = true; } }, 420) }; });
        grid.addEventListener('pointerup', ev => { if (!press) return; clearTimeout(press.t); const p = press; press = null; if (p.done || ev.button === 2) return; act(p.k, R.flagMode); });
        grid.addEventListener('pointercancel', () => { if (press) { clearTimeout(press.t); press = null; } });
        clearInterval(R.clk); R.clk = setInterval(() => { if (!el.contains(R.root)) return clearInterval(R.clk); const c = R.root.querySelector('.mclock'); if (R.v.win === null && !R.v.drawAll) c.textContent = Math.floor((Date.now() - R.t0) / 1000); }, 500);
      } else {
        for (let k = 0; k < v.cells.length; k++) if (v.cells[k] !== R.prev[k]) { const b = R.btns[k]; b.className = cellCls(v.cells[k]); b.innerHTML = cellIn(v.cells[k]); }
        R.prev = v.cells.slice();
      }
      R.v = v; R.ctx = ctx; R.t0 = Date.now() - v.clock;
      R.root.querySelector('.mleft').textContent = v.M - v.flags;
      R.root.querySelector('.mclock').textContent = Math.floor(v.clock / 1000);
      const grid = R.root.querySelector('.mgrid'), fz = R.root.querySelector('.mfrz');
      if (frozen) { R.frozenUntil = Date.now() + v.frozen[me]; grid.classList.add('frozen'); fz.hidden = false; fz.innerHTML = `<i class="fa-solid fa-burst"></i> BUM! Travado por ${Math.ceil(v.frozen[me] / 1000)} s`;
        clearTimeout(R.fzT); R.fzT = setTimeout(() => { grid.classList.remove('frozen'); fz.hidden = true; }, v.frozen[me]); }
      else if (!R.frozenUntil || Date.now() >= R.frozenUntil) { grid.classList.remove('frozen'); fz.hidden = true; }
      const opps = [...Array(v.n).keys()].filter(p => p !== me);
      R.root.querySelector('.mopps').innerHTML = opps.map(p => `<div class="mopp ${v.out[p] ? 'out' : ''}"><b style="color:${ctx.cores[p]}">${ctx.esc(ctx.nomes[p])}</b><div class="mbar"><i style="width:${v.prog[p]}%;background:${ctx.cores[p]}"></i></div><span class="mute">${v.out[p] ? 'explodiu' : v.prog[p] + '%'}${v.hit[p] ? ` · ${v.hit[p]} <i class="fa-solid fa-burst"></i>` : ''}</span></div>`).join('');
      const A = ctx.anterior;
      if (A && v.lastBoom && JSON.stringify(A.lastBoom) !== JSON.stringify(v.lastBoom)) ctx.som('explosao', { vol: v.lastBoom.p === me ? 1 : .45 }); // mina de outro: explosão mais longe
      else if (A && A.cells && me >= 0) { // casas que eu abri e bandeiras
        let ab = 0, fl = 0; for (let k = 0; k < v.cells.length; k++) { const a = A.cells[k], b = v.cells[k]; if (a < 0 && b >= 0 && b < 9) ab++; if ((a === -2) !== (b === -2)) fl++; }
        if (ab >= 6) ctx.som('cascata'); else if (ab) ctx.som('abrir'); else if (fl) ctx.som('bandeira');
      }
      if (A && me >= 0 && !A.out[me] && v.out[me]) setTimeout(() => ctx.som('ko'), 300);
    }
  });
})();
