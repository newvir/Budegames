/* Lig 4 (quatro em linha) · Budegames */
(() => {
  const C = 7, R = 6;
  const at = (b, c, r) => b[c * R + r]; // r = 0 é a linha de baixo
  function drop(b, c) { for (let r = 0; r < R; r++) if (b[c * R + r] < 0) return r; return -1; }
  function line4(b, c, r) {
    const p = at(b, c, r); if (p < 0) return null;
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const cells = [[c, r]];
      for (const s of [1, -1]) { let x = c + dc * s, y = r + dr * s; while (x >= 0 && x < C && y >= 0 && y < R && at(b, x, y) === p) { cells.push([x, y]); x += dc * s; y += dr * s; } }
      if (cells.length >= 4) return cells;
    }
    return null;
  }
  /* robô: negamax com poda alfa-beta, ordem pelo centro, avaliação por janelas de 4 */
  const ORDER = [3, 2, 4, 1, 5, 0, 6];
  function score(b, me) {
    let s = 0; const op = 1 - me;
    for (let r = 0; r < R; r++) if (at(b, 3, r) === me) s += 3; else if (at(b, 3, r) === op) s -= 3;
    const win = cells => { let m = 0, o = 0; for (const [c, r] of cells) { const v = at(b, c, r); if (v === me) m++; else if (v === op) o++; } if (m && o) return 0; if (m === 3) return 5; if (m === 2) return 2; if (o === 3) return -6; if (o === 2) return -2; return 0; };
    for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const cs = [0, 1, 2, 3].map(k => [c + dc * k, r + dr * k]); if (cs.every(([x, y]) => x >= 0 && x < C && y >= 0 && y < R)) s += win(cs);
    }
    return s;
  }
  function negamax(b, p, depth, a, beta, ctx) {
    if ((++ctx.n & 2047) === 0 && Date.now() > ctx.end) ctx.stop = true;
    let any = false;
    for (const c of ORDER) { const r = drop(b, c); if (r < 0) continue; any = true; b[c * R + r] = p; const w = line4(b, c, r); b[c * R + r] = -1; if (w) return 100000 + depth; }
    if (!any) return 0;
    if (depth === 0 || ctx.stop) return score(b, p);
    let best = -Infinity;
    for (const c of ORDER) {
      const r = drop(b, c); if (r < 0) continue;
      b[c * R + r] = p; const v = -negamax(b, 1 - p, depth - 1, -beta, -a, ctx); b[c * R + r] = -1;
      if (v > best) best = v; if (v > a) a = v; if (a >= beta) break;
    }
    return best;
  }
  function bestCol(b, p, lvl) {
    const L = { facil: [2, 120, 30], medio: [5, 400, 4], dificil: [9, 900, 0] }[lvl] || [5, 400, 4];
    const cols = ORDER.filter(c => drop(b, c) >= 0);
    for (const c of cols) { const r = drop(b, c); b[c * R + r] = p; const w = line4(b, c, r); b[c * R + r] = -1; if (w) return c; } // ganha já
    if (lvl !== 'facil' || Math.random() < .6) for (const c of cols) { const r = drop(b, c); b[c * R + r] = 1 - p; const w = line4(b, c, r); b[c * R + r] = -1; if (w) return c; } // bloqueia
    const ctx = { n: 0, end: Date.now() + L[1] * (typeof __TESTE__ !== 'undefined' ? .04 : 1), stop: false };
    let best = cols[0];
    for (let d = 1; d <= L[0]; d++) {
      let bv = -Infinity, bc = cols[0];
      for (const c of cols) { const r = drop(b, c); b[c * R + r] = p; const v = -negamax(b, 1 - p, d - 1, -Infinity, Infinity, ctx) + (Math.random() - .5) * L[2]; b[c * R + r] = -1; if (ctx.stop) break; if (v > bv) { bv = v; bc = c; } }
      if (ctx.stop) break; best = bc;
    }
    return best;
  }
  Mesa.iniciar({
    id: 'lig4', titulo: 'Lig 4', prefixo: 'lig4-budegames-',
    descricao: 'Solte as fichas nas colunas e alinhe quatro antes do adversário. Partidas rápidas, contra um amigo ou contra o robô.',
    cores: ['#e0453a', '#f2c230'], lugares: { min: 2, max: 2 },
    nomesLugar: k => k === 0 ? 'fichas vermelhas' : 'fichas amarelas',
    config: [{ k: 'inicio', label: 'Quem começa', opcoes: [['alterna', 'Alterna a cada partida'], ['perdedor', 'Quem perdeu a última'], ['p1', 'Sempre o jogador 1']], padrao: 'alterna' }],
    regras: '<li>Na sua vez, solte uma ficha numa coluna: ela cai até a casa livre mais baixa.</li><li>Vence quem alinhar <b>4 fichas da sua cor</b> na horizontal, vertical ou diagonal.</li><li>Se o tabuleiro encher sem ninguém alinhar 4, é empate.</li><li>No celular, toque em qualquer lugar da coluna.</li>',
    capa: `<div class="l4cap">${Array.from({ length: 42 }, (_, k) => { const c = k % 7, r = 5 - Math.floor(k / 7); const v = [[0, 0, 0], [1, 0, 1], [0, 1, 0], [1, 0, 1, 0, 1, 0], [0, 1, 0, 0], [1, 1, 0, 1, 0], [0]][c][r]; return `<i class="${v === undefined ? '' : v ? 'y' : 'r'}"></i>`; }).join('')}</div>`,
    novo(cfg, n, prev) {
      let first = 0;
      if (prev) { if (cfg.inicio === 'alterna') first = 1 - prev.first; else if (cfg.inicio === 'perdedor') first = prev.win ? 1 - prev.win.i : 1 - prev.first; }
      return { b: new Array(C * R).fill(-1), first, turn: first, win: null, draw: false, last: null, moves: 0 };
    },
    vez: e => e.win || e.draw ? [] : [e.turn],
    agir(e, i, m) {
      if (e.win || e.draw) return 'A partida acabou.';
      if (i !== e.turn) return 'Não é a sua vez.';
      const c = m.c | 0; if (c < 0 || c >= C) return 'Coluna inválida.';
      const r = drop(e.b, c); if (r < 0) return 'Essa coluna está cheia.';
      e.b[c * R + r] = i; e.last = [c, r]; e.moves++;
      const w = line4(e.b, c, r); if (w) e.win = { i, cells: w };
      else if (e.moves === C * R) e.draw = true;
      else e.turn = 1 - i;
    },
    visao: e => ({ b: e.b, turn: e.turn, win: e.win, draw: e.draw, last: e.last, moves: e.moves }),
    fim: e => e.win ? { vencedores: [e.win.i], texto: `{n${e.win.i}} alinhou quatro!` } : e.draw ? { empate: true, texto: 'O tabuleiro encheu e ninguém alinhou quatro.' } : null,
    robo: (e, i, lvl) => ({ c: bestCol(e.b.slice(), i, lvl) }),
    status: (v, i, ns) => { const cor = i >= 0 ? (i === 0 ? 'vermelhas' : 'amarelas') : ''; return v.turn === i ? `Sua vez: escolha uma coluna (suas fichas são ${cor})` + (typeof matchMedia === 'function' && matchMedia('(hover: none)').matches ? ' · toque 2 vezes para soltar' : '') : `Vez de ${ns[v.turn]}` + (cor ? ` · você joga com as ${cor}` : ''); },
    desenhar(el, v, ctx) {
      const can = ctx.meuTurno, cls = ['r', 'y'];
      const winSet = new Set((v.win ? v.win.cells : []).map(([c, r]) => c + ',' + r));
      const isNew = v.last && (!ctx.anterior || !ctx.anterior.last || ctx.anterior.moves !== v.moves);
      let h = `<div class="l4wrap"><div class="l4 ${can ? 'can' : ''}" style="--me:var(--${cls[Math.max(0, ctx.gi)]})">`;
      for (let c = 0; c < C; c++) {
        h += `<button class="col" data-c="${c}" aria-label="coluna ${c + 1}" ${drop(v.b, c) < 0 || !can ? 'tabindex="-1"' : ''}>`;
        for (let r = R - 1; r >= 0; r--) {
          const p = at(v.b, c, r), nw = isNew && v.last[0] === c && v.last[1] === r;
          h += `<span class="hole">${p >= 0 ? `<i class="disc ${cls[p]} ${winSet.has(c + ',' + r) ? 'win' : ''} ${nw ? 'fall' : ''}" style="--fall:${R - r}"></i>` : ''}</span>`;
        }
        h += `<span class="prev"><i class="disc ${cls[Math.max(0, ctx.gi)]}"></i></span></button>`;
      }
      el.innerHTML = h + '</div></div>';
      // no celular (sem mouse) o 1º toque mostra a ficha em cima da coluna e o 2º solta
      const toque = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
      if (el._l4m !== v.moves) { el._l4m = v.moves; el._l4sel = -1; }
      const marca = () => el.querySelectorAll('.col').forEach(b => b.classList.toggle('sel', +b.dataset.c === el._l4sel));
      el.querySelectorAll('.col').forEach(b => b.onclick = () => { if (!ctx.meuTurno) return ctx.toast('Aguarde a sua vez.'); const c = +b.dataset.c; if (drop(v.b, c) < 0) return ctx.toast('Essa coluna está cheia.');
        if (toque && el._l4sel !== c) { el._l4sel = c; marca(); ctx.som('clique'); return; } ctx.enviar({ c }); });
      marca();
      if (isNew) ctx.som('ficha', { queda: .12 + (R - v.last[1]) * .05 }); // o toque coincide com a ficha chegando no fundo
    }
  });
})();
