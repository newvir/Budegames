/* Ludo · Budegames */
(() => {
  // percurso de 52 casas (linha, coluna), começando na saída do vermelho e indo no sentido horário
  const TRACK = [];
  const seg = (r0, c0, dr, dc, n) => { for (let i = 0; i < n; i++) TRACK.push([r0 + dr * i, c0 + dc * i]); };
  seg(6, 1, 0, 1, 5); seg(5, 6, -1, 0, 6); seg(0, 7, 0, 1, 1); seg(0, 8, 0, 1, 1); seg(1, 8, 1, 0, 5); seg(6, 9, 0, 1, 6); seg(7, 14, 0, 0, 1); seg(8, 14, 0, 1, 1);
  seg(8, 13, 0, -1, 5); seg(9, 8, 1, 0, 6); seg(14, 7, 0, 0, 1); seg(14, 6, 0, 0, 1); seg(13, 6, -1, 0, 5); seg(8, 5, 0, -1, 6); seg(7, 0, 0, 0, 1); seg(6, 0, 0, 0, 1);
  const START = [0, 13, 26, 39], SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
  const HOMECOL = [[[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]];
  const BASE = [[0, 0], [0, 9], [9, 9], [9, 0]];
  const FIN = [[7, 6.25], [6.25, 7], [7, 7.75], [7.75, 7]]; // centro (linha, coluna) do triângulo de chegada de cada cor
  const COLORS = ['#e0453a', '#2fa84f', '#f2c230', '#2f6fe0'], CNAME = ['vermelho', 'verde', 'amarelo', 'azul'];
  const GOAL = 56;
  const absOf = (col, prog) => (START[col] + prog) % 52;
  function colorOf(e, i) { return e.colors[i]; }
  function landing(e, i, k) { const pr = e.p[i][k], d = e.dice; return pr < 0 ? 0 : pr + d; }
  function victims(e, i, prog) {
    if (prog > 50) return [];
    const sq = absOf(colorOf(e, i), prog); if (SAFE.has(sq)) return [];
    const out = [];
    e.p.forEach((ps, j) => { if (j === i) return; ps.forEach((pr, k) => { if (pr >= 0 && pr <= 50 && absOf(colorOf(e, j), pr) === sq) out.push([j, k]); }); });
    return out;
  }
  function danger(e, i, prog) { // quantos adversários podem chegar nessa casa com 1 a 6
    if (prog > 50 || prog < 0) return 0; const sq = absOf(colorOf(e, i), prog); if (SAFE.has(sq)) return 0;
    let n = 0; e.p.forEach((ps, j) => { if (j === i) return; ps.forEach(pr => { if (pr < 0 || pr > 50) return; const a = absOf(colorOf(e, j), pr), dist = (sq - a + 52) % 52; if (dist >= 1 && dist <= 6 && pr + dist <= 50) n++; }); });
    return n;
  }
  // valor do tabuleiro para o jogador i: progresso das peças, descontando o risco de ser capturado e o avanço dos outros
  function evalState(e, i) {
    let v = 0;
    e.p.forEach((ps, j) => {
      let sj = 0;
      ps.forEach(pr => {
        if (pr < 0) return;
        let val = 10 + pr + (pr > 50 ? 12 : 0) + (pr === GOAL ? 20 : 0);
        const th = danger(e, j, pr); if (th) val -= (1 - Math.pow(5 / 6, th)) * (10 + pr) * 1.15;
        sj += val;
      });
      v += j === i ? sj : -sj * (e.n === 2 ? .9 : .45);
    });
    return v;
  }
  function nextTurn(e) { e.turn = (e.turn + 1) % e.n; e.sixes = 0; e.dice = null; e.phase = 'roll'; }
  Mesa.iniciar({
    id: 'ludo', titulo: 'Ludo', prefixo: 'ludo-budegames-',
    descricao: 'Role o dado, tire suas quatro peças da casa e leve todas até o centro. Cuidado: quem cair na sua casa te manda de volta. De 2 a 4 jogadores.',
    cores: COLORS, lugares: { min: 2, max: 4 },
    nomesLugar: k => 'peças ' + ['vermelhas', 'verdes', 'amarelas', 'azuis'][k],
    config: [
      { k: 'saida', label: 'Para sair da casa', opcoes: [['6', 'Precisa tirar 6'], ['16', 'Pode tirar 1 ou 6']], padrao: '6' },
      { k: 'tres6', label: 'Três 6 seguidos', opcoes: [['perde', 'Perde a vez'], ['joga', 'Joga normalmente']], padrao: 'perde' }
    ],
    regras: '<li>Na sua vez, toque em <b>Rolar dado</b>. Para tirar uma peça da casa é preciso tirar <b>6</b> (ou 1, se combinado).</li><li>Depois toque na peça que quer andar: as que podem jogar ficam pulsando.</li><li>Tirou 6, capturou uma peça ou levou uma peça até o fim: <b>joga de novo</b>. Três 6 seguidos fazem perder a vez.</li><li>Parar na mesma casa de uma peça adversária a manda de volta para a casa dela, menos nas <b>casas seguras</b> (com estrela e as saídas).</li><li>Para chegar ao centro, é preciso o número exato. Vence quem levar as 4 peças primeiro.</li>',
    capa: `<svg viewBox="0 0 15 15" style="width:74%;filter:drop-shadow(0 10px 18px rgba(0,0,0,.45))"><rect width="15" height="15" rx=".6" fill="#f7f3ea"/>${BASE.map(([r, c], i) => `<rect x="${c}" y="${r}" width="6" height="6" rx=".4" fill="${COLORS[i]}"/><rect x="${c + 1}" y="${r + 1}" width="4" height="4" rx=".3" fill="#fff"/>${[[2.2, 2.2], [3.8, 2.2], [2.2, 3.8], [3.8, 3.8]].map(([x, y]) => `<circle cx="${c + x}" cy="${r + y}" r=".55" fill="${COLORS[i]}" stroke="rgba(0,0,0,.35)" stroke-width=".08"/>`).join('')}`).join('')}<path d="M6 6L7.5 7.5L6 9Z" fill="${COLORS[0]}"/><path d="M6 6L7.5 7.5L9 6Z" fill="${COLORS[1]}"/><path d="M9 6L7.5 7.5L9 9Z" fill="${COLORS[2]}"/><path d="M6 9L7.5 7.5L9 9Z" fill="${COLORS[3]}"/></svg>`,
    novo(cfg, n, prev) {
      const first = prev ? (prev.first + 1) % n : 0;
      return { n, colors: Array.from({ length: n }, (_, i) => i) /* cor = cadeira (igual ao chip e à sala) */, p: Array.from({ length: n }, () => [-1, -1, -1, -1]), turn: first, first, dice: null, phase: 'roll', sixes: 0, win: null, last: null, wait: 0, saida16: cfg.saida === '16', tres6: cfg.tres6 !== 'joga', msg: '', seq: 0 };
    },
    vez: e => e.win !== null || e.wait ? [] : [e.turn],
    tick: e => e.wait ? 1100 : 0,
    passo(e) { e.wait = 0; nextTurn(e); },
    agir(e, i, m) {
      if (e.win !== null) return 'A partida acabou.';
      if (e.wait) return 'Aguarde.';
      if (i !== e.turn) return 'Não é a sua vez.';
      if (!m || typeof m !== 'object') return 'Jogada inválida.';
      if (m.a === 'rolar') {
        if (e.phase !== 'roll') return 'Escolha uma peça para andar.';
        const d = 1 + Math.floor(Math.random() * 6); e.dice = d; e.seq++;
        if (d === 6) e.sixes++;
        if (d === 6 && e.sixes >= 3 && e.tres6) { e.msg = 'tres6'; e.wait = 1; e.last = null; return; }
        const L = legalFor(e, i);
        if (!L.length) { e.msg = 'semjogada'; e.wait = 1; if (d === 6) { e.wait = 0; e.phase = 'roll'; e.msg = 'denovo'; } return; }
        e.phase = 'move'; e.msg = ''; return;
      }
      if (m.a === 'mover') {
        if (e.phase !== 'move') return 'Role o dado primeiro.';
        const k = m.p | 0; if (!legalFor(e, i).includes(k) || m.p === undefined) return 'Essa peça não pode andar com esse número.';
        const from = e.p[i][k], to = from < 0 ? 0 : from + e.dice;
        e.p[i][k] = to;
        const vic = victims(e, i, to); vic.forEach(([j, q]) => { e.p[j][q] = -1; });
        e.last = { i, k, from, to, cap: vic.length, seq: e.seq };
        if (e.p[i].every(pr => pr === GOAL)) { e.win = i; return; }
        const six = e.dice === 6, again = six || vic.length > 0 || to === GOAL;
        e.msg = vic.length ? 'captura' : to === GOAL ? 'chegou' : '';
        if (again) { e.phase = 'roll'; e.dice = null; if (!six) e.sixes = 0; }
        else nextTurn(e);
        return;
      }
      return 'Jogada inválida.';
    },
    visao: e => ({ n: e.n, colors: e.colors, p: e.p, turn: e.turn, dice: e.dice, phase: e.phase, win: e.win, last: e.last, wait: e.wait, msg: e.msg, seq: e.seq, legal: e.phase === 'move' ? legalFor(e, e.turn) : [] }),
    fim: e => e.win !== null ? { vencedores: [e.win], texto: `{n${e.win}} levou as quatro peças ${['vermelhas', 'verdes', 'amarelas', 'azuis'][e.colors[e.win]]} até o centro!` } : null,
    robo(e, i, lvl) {
      if (e.phase === 'roll') return { a: 'rolar' };
      const L = legalFor(e, i); if (!L.length) return null;
      if (lvl === 'facil' && Math.random() < .5) return { a: 'mover', p: L[Math.floor(Math.random() * L.length)] };
      if (lvl === 'dificil') { // avalia o tabuleiro depois de cada lance possível
        let best = -1e9, bp = L[0];
        for (const k of L) {
          const from = e.p[i][k], to = from < 0 ? 0 : from + e.dice;
          const sim = { p: e.p.map(x => x.slice()), colors: e.colors, n: e.n }; sim.p[i][k] = to;
          const vic = victims(sim, i, to); vic.forEach(([j, q]) => { sim.p[j][q] = -1; });
          const again = e.dice === 6 || vic.length || to === GOAL;
          const v = evalState(sim, i) + (again ? 6 : 0);
          if (v > best) { best = v; bp = k; }
        }
        return { a: 'mover', p: bp };
      }
      let best = -1e9, bp = L[0];
      for (const k of L) {
        const from = e.p[i][k], to = from < 0 ? 0 : from + e.dice;
        let s = victims(e, i, to).length * 100;
        if (to === GOAL) s += 80; else if (to > 50 && from <= 50) s += 45;
        if (from < 0) s += 60;
        if (to <= 50 && SAFE.has(absOf(colorOf(e, i), to))) s += 20;
        s += danger(e, i, from) * 30 - danger(e, i, to) * (lvl === 'dificil' ? 45 : 30);
        s += to * .6 + (lvl === 'medio' ? Math.random() * 20 : 0);
        if (s > best) { best = s; bp = k; }
      }
      return { a: 'mover', p: bp };
    },
    ultima(v, ns, gi) { const L = v.last; if (!L) return ''; const q = L.i === gi ? 'Você' : ns[L.i];
      return L.from < 0 ? `${q} tirou uma peça da casinha.` : `${q} andou ${L.to - L.from} casa${L.to - L.from > 1 ? 's' : ''}` + (L.cap ? ` e comeu ${L.cap > 1 ? L.cap + ' peças' : 'uma peça'}!` : L.to === GOAL ? ' e chegou no centro!' : '.'); },
    status(v, i, ns) {
      const t = v.turn, me = t === i, who = me ? 'Você' : ns[t];
      if (v.wait && v.msg === 'tres6') return `${who} tirou três 6 seguidos e perdeu a vez`;
      if (v.wait) return `${who} tirou ${v.dice} e não tem jogada`;
      if (v.phase === 'roll') return me ? (v.msg === 'denovo' ? 'Tirou 6 sem jogada: role de novo' : v.msg === 'captura' ? 'Capturou! Role de novo' : v.msg === 'chegou' ? 'Peça no centro! Role de novo' : 'Sua vez: role o dado') : `Vez de ${ns[t]}`;
      return me ? `Tirou ${v.dice}: toque na peça que vai andar` : `${ns[t]} tirou ${v.dice}`;
    },
    extraChip: (v, i) => ` <span class="mute" style="font-size:12px">${v.p[i].filter(x => x === GOAL).length}/4 <i class="fa-solid fa-flag-checkered"></i></span>`,
    desenhar(el, v, ctx) {
      const me = ctx.gi;
      let root = el.querySelector('.ludo');
      if (!root || root.dataset.n !== String(v.n)) {
        let s = `<div class="ludo" data-n="${v.n}"><svg class="lboard" viewBox="0 0 15 15" aria-label="Tabuleiro de Ludo"><rect width="15" height="15" rx=".35" fill="#fbf8f1"/>`;
        BASE.forEach(([r, c], col) => { s += `<rect x="${c}" y="${r}" width="6" height="6" fill="${COLORS[col]}"/><rect x="${c + .9}" y="${r + .9}" width="4.2" height="4.2" rx=".35" fill="#fff" stroke="rgba(0,0,0,.15)" stroke-width=".05"/>${[[2.2, 2.2], [3.8, 2.2], [2.2, 3.8], [3.8, 3.8]].map(([x, y]) => `<circle cx="${c + x}" cy="${r + y}" r=".62" fill="${COLORS[col]}" opacity=".3"/>`).join('')}`; });
        TRACK.forEach(([r, c], k) => { const startCol = START.indexOf(k); s += `<rect x="${c}" y="${r}" width="1" height="1" fill="${startCol >= 0 ? COLORS[startCol] : '#fff'}" stroke="#c9c2b3" stroke-width=".04"/>`; if (SAFE.has(k) && startCol < 0) s += `<text x="${c + .5}" y="${r + .72}" font-size=".62" text-anchor="middle" fill="#b9ad93">★</text>`; if (startCol >= 0) s += `<text x="${c + .5}" y="${r + .72}" font-size=".6" text-anchor="middle" fill="#fff" opacity=".9">★</text>`; });
        HOMECOL.forEach((cells, col) => cells.forEach(([r, c]) => { s += `<rect x="${c}" y="${r}" width="1" height="1" fill="${COLORS[col]}" stroke="rgba(0,0,0,.15)" stroke-width=".04"/>`; }));
        s += `<path d="M6 6L7.5 7.5L6 9Z" fill="${COLORS[0]}"/><path d="M6 6L7.5 7.5L9 6Z" fill="${COLORS[1]}"/><path d="M9 6L7.5 7.5L9 9Z" fill="${COLORS[2]}"/><path d="M6 9L7.5 7.5L9 9Z" fill="${COLORS[3]}"/>`;
        s += `<g class="toks"></g></svg><div class="ldice"><button class="dice" id="lDice" aria-label="Rolar dado"></button><div class="dlabel" id="lDiceLbl"></div></div></div>`;
        el.innerHTML = s; root = el.querySelector('.ludo');
        root.querySelector('#lDice').onclick = () => { const V = root._v, c = root._ctx; if (!c.meuTurno || V.phase !== 'roll') return c.toast(V.phase === 'move' && c.meuTurno ? 'Agora toque numa peça para andar.' : 'Aguarde a sua vez.'); root.querySelector('#lDice').classList.add('rolling'); c.enviar({ a: 'rolar' }); };
      }
      root._v = v; root._ctx = ctx;
      // posições das peças
      const pos = [];
      v.p.forEach((ps, i) => ps.forEach((pr, k) => {
        const col = v.colors[i]; let x, y;
        if (pr < 0) { const [r, c] = BASE[col], o = [[2.2, 2.2], [3.8, 2.2], [2.2, 3.8], [3.8, 3.8]][k]; x = c + o[0]; y = r + o[1]; }
        else if (pr === GOAL) { const [r, c] = FIN[col]; x = c + (k % 2 ? .3 : -.3) * (col % 2 ? 1 : 0) + .5 - .5; y = r + (k % 2 ? .3 : -.3) * (col % 2 ? 0 : 1); x += .0; }
        else if (pr > 50) { const [r, c] = HOMECOL[col][pr - 51]; x = c + .5; y = r + .5; }
        else { const [r, c] = TRACK[absOf(col, pr)]; x = c + .5; y = r + .5; }
        if (pr === GOAL) { const [r, c] = FIN[col]; x = c + .5 + (col % 2 ? (k - 1.5) * .28 : 0); y = r + .5 + (col % 2 ? 0 : (k - 1.5) * .28); }
        pos.push({ i, k, x, y, pr });
      }));
      const groups = {}; pos.forEach(p => { if (p.pr < 0 || p.pr === GOAL) return; const key = p.x + ',' + p.y; (groups[key] = groups[key] || []).push(p); });
      Object.values(groups).forEach(g => { if (g.length > 1) g.forEach((p, j) => { p.x += (j - (g.length - 1) / 2) * .22; p.y += (j % 2 ? .12 : -.12); p.small = true; }); });
      const legalSet = new Set(v.phase === 'move' && ctx.meuTurno ? v.legal : []);
      const toks = root.querySelector('.toks');
      for (const p of pos) {
        const id = `t${p.i}-${p.k}`; let g = toks.querySelector('#' + id);
        if (!g) { toks.insertAdjacentHTML('beforeend', `<g id="${id}" class="tok" data-i="${p.i}" data-k="${p.k}"><circle class="halo" r=".55"/><ellipse cx="0" cy=".28" rx=".36" ry=".14" fill="rgba(0,0,0,.3)"/><path d="M-.3 .25 Q-.28 -.05 -.12 -.12 A.2 .2 0 1 1 .12 -.12 Q.28 -.05 .3 .25 Z" fill="${COLORS[v.colors[p.i]]}" stroke="rgba(0,0,0,.55)" stroke-width=".06"/><circle cx="-.06" cy="-.3" r=".06" fill="#fff" opacity=".7"/></g>`); g = toks.querySelector('#' + id); g.addEventListener('click', () => { const V = root._v, c = root._ctx; const i = +g.dataset.i, k = +g.dataset.k; if (!c.meuTurno || i !== c.gi) return; if (V.phase !== 'move') return c.toast('Role o dado primeiro.'); if (!V.legal.includes(k)) return c.toast('Essa peça não pode andar com esse número.'); c.som('clack'); c.enviar({ a: 'mover', p: k }); }); }
        g.style.transform = `translate(${p.x}px,${p.y}px) scale(${p.small ? .78 : 1})`;
        g.classList.toggle('can', p.i === me && legalSet.has(p.k));
      }
      // a peça anda casa por casa (em vez de atravessar o tabuleiro em linha reta)
      const LL = v.last;
      if (ctx.anterior && LL && LL.from >= 0 && LL.to > LL.from && LL.to - LL.from <= 13 && (!ctx.anterior.last || ctx.anterior.last.seq !== LL.seq || ctx.anterior.last.k !== LL.k)) {
        const g = toks.querySelector(`#t${LL.i}-${LL.k}`), col = v.colors[LL.i], fin = g && g.style.transform;
        const xy = pr => { if (pr === GOAL) { const [r, c] = FIN[col]; return [c + .5, r + .5]; } if (pr > 50) { const [r, c] = HOMECOL[col][pr - 51]; return [c + .5, r + .5]; } const [r, c] = TRACK[absOf(col, pr)]; return [c + .5, r + .5]; };
        if (g) { clearTimeout(g._walk); g.style.transition = 'transform .085s linear'; let pr = LL.from; const [x0, y0] = xy(pr); g.style.transform = `translate(${x0}px,${y0}px)`;
          const step = () => { pr++; if (pr >= LL.to) { g.style.transition = ''; g.style.transform = fin; return; } const [x, y] = xy(pr); g.style.transform = `translate(${x}px,${y}px) translateY(-.15px)`; g._walk = setTimeout(step, 95); };
          g._walk = setTimeout(step, 95); }
      }
      // dado
      const dice = root.querySelector('#lDice'), lbl = root.querySelector('#lDiceLbl');
      const pips = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[v.dice] || [];
      dice.innerHTML = Array.from({ length: 9 }, (_, q) => `<i class="${pips.includes(q) ? 'on' : ''}"></i>`).join('');
      dice.style.setProperty('--dc', COLORS[v.colors[v.turn]]);
      const fresh = ctx.anterior && ctx.anterior.seq !== v.seq;
      dice.classList.toggle('rolling', false); if (fresh) { dice.classList.remove('thrown'); void dice.offsetWidth; dice.classList.add('thrown'); ctx.som('dado'); }
      dice.classList.toggle('can', ctx.meuTurno && v.phase === 'roll');
      lbl.textContent = ctx.meuTurno && v.phase === 'roll' ? 'Toque para rolar' : v.dice ? `Saiu ${v.dice}` : '';
      // sem escolha de verdade: o dado rola sozinho depois de um instante, e a peça anda sozinha quando só há um lance
      clearTimeout(root._auto);
      if (ctx.meuTurno && v.phase === 'move' && v.legal.length && me >= 0) { const alvo = new Set(v.legal.map(k => v.p[me][k]));
        if (alvo.size === 1) root._auto = setTimeout(() => { if (root._v === v) ctx.enviar({ a: 'mover', p: v.legal[0] }); }, 700); }
      else if (ctx.meuTurno && v.phase === 'roll') root._auto = setTimeout(() => { if (root._v === v) { dice.classList.add('rolling'); ctx.enviar({ a: 'rolar' }); } }, 1600);
      if (ctx.anterior && v.last && (!ctx.anterior.last || ctx.anterior.last.seq !== v.last.seq || ctx.anterior.last.k !== v.last.k)) {
        // um "toc" por casa andada, e no fim: comeu alguém ou chegou em casa
        const L = v.last, n = L.from < 0 ? 1 : Math.max(1, Math.min(6, L.to - L.from)), base = 700 + (v.colors[L.i] || 0) * 60;
        for (let q = 0; q < n; q++) setTimeout(() => ctx.som('passo', { f: base + q * 45 }), q * 95);
        if (L.cap) setTimeout(() => ctx.som('comer'), n * 95); else if (L.to === GOAL) setTimeout(() => ctx.som('casa'), n * 95);
      }
    }
  });
  function legalFor(e, i) {
    const d = e.dice; if (!d) return [];
    const out = [];
    e.p[i].forEach((pr, k) => { if (pr < 0) { if (d === 6 || (e.saida16 && d === 1)) out.push(k); } else if (pr < GOAL && pr + d <= GOAL) out.push(k); });
    return out;
  }
})();
