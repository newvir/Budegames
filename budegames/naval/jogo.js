/* Batalha Naval · Budegames */
(() => {
  const N = 10, LETRAS = 'ABCDEFGHIJ';
  const FROTA = [{ len: 5, nome: 'Porta-aviões' }, { len: 4, nome: 'Encouraçado' }, { len: 3, nome: 'Cruzador' }, { len: 3, nome: 'Submarino' }, { len: 2, nome: 'Destróier' }];
  const nm = k => LETRAS[k % N] + (Math.floor(k / N) + 1);
  const cellsOf = (k, len, vert) => { const r = Math.floor(k / N), c = k % N, out = []; for (let i = 0; i < len; i++) { const rr = r + (vert ? i : 0), cc = c + (vert ? 0 : i); if (rr >= N || cc >= N) return null; out.push(rr * N + cc); } return out; };
  const around = k => { const r = Math.floor(k / N), c = k % N, o = []; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < N && cc >= 0 && cc < N) o.push(rr * N + cc); } return o; };
  function validFleet(ships, encostar) {
    if (!Array.isArray(ships) || ships.length !== FROTA.length) return 'Posicione todos os navios.';
    if (!ships.every(s => s && Array.isArray(s.cells) && s.cells.every(x => Number.isInteger(x)))) return 'Posicione todos os navios.';
    const want = FROTA.map(f => f.len).sort().join(), got = ships.map(s => s && s.cells && s.cells.length).sort().join();
    if (want !== got) return 'A frota está diferente da combinada.';
    const occ = new Map();
    for (let si = 0; si < ships.length; si++) {
      const cs = ships[si].cells.map(x => x | 0);
      if (cs.some(x => x < 0 || x >= N * N)) return 'Navio fora do mar.';
      const rows = new Set(cs.map(x => Math.floor(x / N))), cols = new Set(cs.map(x => x % N)), sorted = cs.slice().sort((a, b) => a - b);
      const line = (rows.size === 1 && sorted.every((x, i) => !i || x === sorted[i - 1] + 1)) || (cols.size === 1 && sorted.every((x, i) => !i || x === sorted[i - 1] + N));
      if (!line) return 'Cada navio precisa estar em linha reta, sem buracos.';
      for (const x of cs) { if (occ.has(x)) return 'Dois navios no mesmo lugar.'; occ.set(x, si); }
    }
    if (!encostar) for (const [x, si] of occ) for (const y of around(x)) if (occ.has(y) && occ.get(y) !== si) return 'Os navios não podem encostar um no outro (nem na diagonal).';
    return null;
  }
  function randomFleet(encostar) {
    for (let tries = 0; tries < 500; tries++) {
      const ships = [], occ = new Set(), block = new Set(); let ok = true;
      for (const f of FROTA) {
        let placed = false;
        for (let t = 0; t < 300 && !placed; t++) {
          const cs = cellsOf(Math.floor(Math.random() * N * N), f.len, Math.random() < .5);
          if (!cs || cs.some(x => occ.has(x) || (!encostar && block.has(x)))) continue;
          cs.forEach(x => { occ.add(x); around(x).forEach(y => block.add(y)); }); ships.push({ len: f.len, cells: cs }); placed = true;
        }
        if (!placed) { ok = false; break; }
      }
      if (ok) return ships;
    }
    return null;
  }
  /* ---------- robô atirador ---------- */
  function pickShot(shots, remaining, lvl, encostar) {
    const free = []; for (let k = 0; k < N * N; k++) if (!shots[k]) free.push(k);
    const hits = []; for (let k = 0; k < N * N; k++) if (shots[k] === 2) hits.push(k);
    if (lvl === 'facil' && Math.random() < .5) return free[Math.floor(Math.random() * free.length)];
    if (hits.length) { // caça o navio atingido
      const cand = new Map();
      for (const h of hits) {
        const r = Math.floor(h / N), c = h % N;
        for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const rr = r + dr, cc = c + dc; if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue; const k = rr * N + cc; if (shots[k]) continue;
          let w = 1; const opp = (r - dr) * N + (c - dc); if (r - dr >= 0 && r - dr < N && c - dc >= 0 && c - dc < N && shots[opp] === 2) w += 5; // continua a linha
          cand.set(k, (cand.get(k) || 0) + w);
        }
      }
      if (cand.size) { const best = Math.max(...cand.values()); const opts = [...cand].filter(([, w]) => w === best).map(([k]) => k); return opts[Math.floor(Math.random() * opts.length)]; }
    }
    if (lvl === 'dificil') { // densidade de probabilidade: onde os navios restantes ainda cabem
      const dens = new Array(N * N).fill(0); const blocked = k => shots[k] === 1 || shots[k] === 3 || (!encostar && around(k).some(y => shots[y] === 3));
      for (const len of remaining) for (let k = 0; k < N * N; k++) for (const v of [false, true]) { const cs = cellsOf(k, len, v); if (!cs || cs.some(blocked)) continue; cs.forEach(x => { if (!shots[x]) dens[x]++; }); }
      let best = -1, opts = []; for (const k of free) { if (dens[k] > best) { best = dens[k]; opts = [k]; } else if (dens[k] === best) opts.push(k); }
      return opts[Math.floor(Math.random() * opts.length)];
    }
    const par = free.filter(k => (Math.floor(k / N) + k % N) % 2 === 0 && !(!encostar && around(k).some(y => shots[y] === 3)));
    const pool = par.length ? par : free; return pool[Math.floor(Math.random() * pool.length)];
  }
  const remainingLens = (fleet) => fleet.filter(s => s.hits < s.cells.length).map(s => s.cells.length);

  Mesa.iniciar({
    id: 'naval', titulo: 'Batalha Naval', prefixo: 'naval-budegames-',
    descricao: 'Esconda sua frota no mar e afunde a do adversário antes que ele afunde a sua. Para 2 jogadores, contra um amigo ou contra o robô.',
    cores: ['#e0574b', '#3d8bff'], lugares: { min: 2, max: 2 },
    config: [
      { k: 'extra', label: 'Quem acerta', opcoes: [['nao', 'Passa a vez mesmo assim'], ['sim', 'Atira de novo']], padrao: 'nao' },
      { k: 'encostar', label: 'Navios encostados', opcoes: [['nao', 'Não podem encostar'], ['sim', 'Podem encostar']], padrao: 'nao' },
      { k: 'inicio', label: 'Quem atira primeiro', opcoes: [['alterna', 'Alterna a cada partida'], ['sorteio', 'Sorteio']], padrao: 'alterna' }
    ],
    regras: `<li>Cada um posiciona a frota no seu mar: <b>${FROTA.map(f => f.nome.toLowerCase() + ' (' + f.len + ')').join(', ')}</b>. Toque no navio da lista, depois na casa; use <b>Girar</b> para deixar em pé. Ou toque em <b>Aleatório</b>.</li><li>Depois, cada um atira por vez tocando numa casa do mar do adversário: <i class="fa-solid fa-droplet" style="color:#7cc7ff"></i> é água, <i class="fa-solid fa-fire" style="color:#ff7a45"></i> é acerto.</li><li>Quando todas as partes de um navio são atingidas, ele <b>afunda</b> e aparece no mapa.</li><li>Vence quem afundar a frota inteira do outro primeiro.</li>`,
    capa: `<svg viewBox="0 0 300 260" style="width:82%"><defs><linearGradient id="nvM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f6fb2"/><stop offset="1" stop-color="#0d3a6b"/></linearGradient></defs><rect width="300" height="260" rx="16" fill="url(#nvM)"/>${Array.from({ length: 11 }, (_, i) => `<path d="M${15 + i * 27} 10v240M15 ${10 + i * 22}h270" stroke="rgba(255,255,255,.12)"/>`).join('')}<g fill="#b9c3cc" stroke="#5d6a75" stroke-width="3"><rect x="45" y="58" width="130" height="18" rx="9"/><rect x="205" y="102" width="18" height="100" rx="9"/><rect x="72" y="168" width="78" height="18" rx="9"/></g><g fill="#ff7a45"><circle cx="92" cy="67" r="10"/><circle cx="214" cy="140" r="10"/></g><g fill="#7cc7ff"><circle cx="40" cy="125" r="6"/><circle cx="148" cy="120" r="6"/><circle cx="250" cy="60" r="6"/><circle cx="260" cy="220" r="6"/></g></svg>`,
    novo(cfg, n, prev) {
      const first = !prev ? 0 : cfg.inicio === 'sorteio' ? Math.floor(Math.random() * 2) : 1 - prev.first;
      return { phase: 'setup', fleets: [null, null], ready: [false, false], shots: [new Array(N * N).fill(0), new Array(N * N).fill(0)], first, turn: first, win: null, last: null, extra: cfg.extra === 'sim', encostar: cfg.encostar === 'sim', nshots: 0 };
    },
    vez: e => e.win !== null ? [] : e.phase === 'setup' ? [0, 1].filter(i => !e.ready[i]) : [e.turn],
    agir(e, i, m) {
      if (e.win !== null) return 'A partida acabou.';
      if (!m || typeof m !== 'object') return 'Jogada inválida.';
      if (e.phase === 'setup') {
        if (m.a === 'editar') { if (e.ready[i] && !e.ready[1 - i]) { e.ready[i] = false; return; } return 'Agora não dá para mudar a frota.'; }
        if (m.a !== 'frota') return 'Posicione a frota primeiro.';
        if (e.ready[i]) return 'Sua frota já está pronta.';
        const err = validFleet(m.ships, e.encostar); if (err) return err;
        e.fleets[i] = m.ships.map((s, k) => ({ id: k, len: s.cells.length, nome: FROTA.find(f => f.len === s.cells.length).nome, cells: s.cells.map(x => x | 0), hits: 0 }));
        // nomes únicos para os dois navios de 3
        const tres = e.fleets[i].filter(s => s.len === 3); if (tres.length === 2) { tres[0].nome = 'Cruzador'; tres[1].nome = 'Submarino'; }
        e.ready[i] = true;
        if (e.ready[0] && e.ready[1]) { e.phase = 'battle'; e.turn = e.first; }
        return;
      }
      if (m.a !== 'tiro') return 'Toque numa casa do mar do adversário.';
      if (i !== e.turn) return 'Não é a sua vez.';
      const k = m.k | 0, sh = e.shots[1 - i]; if (k < 0 || k >= N * N || m.k === undefined) return 'Casa inválida.'; if (sh[k]) return 'Você já atirou aí.';
      const ship = e.fleets[1 - i].find(s => s.cells.includes(k)); e.nshots++;
      if (!ship) { sh[k] = 1; e.last = { by: i, k, res: 'agua' }; e.turn = 1 - i; return; }
      sh[k] = 2; ship.hits++;
      if (ship.hits === ship.len) { ship.cells.forEach(x => sh[x] = 3); e.last = { by: i, k, res: 'afundou', nome: ship.nome }; if (e.fleets[1 - i].every(s => s.hits === s.len)) { e.win = i; return; } }
      else e.last = { by: i, k, res: 'fogo' };
      if (!e.extra) e.turn = 1 - i;
    },
    visao(e, i) {
      const pub = j => ({ shots: e.shots[j], sunk: e.fleets[j] ? e.fleets[j].filter(s => s.hits === s.len).map(s => ({ nome: s.nome, cells: s.cells })) : [], left: e.fleets[j] ? e.fleets[j].filter(s => s.hits < s.len).map(s => s.len) : FROTA.map(f => f.len) });
      const v = { phase: e.phase, ready: e.ready, turn: e.turn, win: e.win, last: e.last, extra: e.extra, encostar: e.encostar, boards: [pub(0), pub(1)], nshots: e.nshots };
      if (i >= 0 && e.fleets[i]) v.mine = e.fleets[i].map(s => ({ nome: s.nome, cells: s.cells, hits: s.hits }));
      return v;
    },
    // segredo = a frota inteira do jogador j (só ele pode ver; a visão dos outros traz apenas os navios afundados)
    segredo: (e, j) => e.fleets[j] && e.fleets[j].some(s => s.hits < s.len) ? JSON.stringify(e.fleets[j].map(s => ({ nome: s.nome, cells: s.cells, hits: s.hits }))) : null,
    fim: e => { if (e.win === null) return null; const n = e.shots[1 - e.win].filter(x => x).length; return { vencedores: [e.win], texto: `{n${e.win}} afundou a frota inteira com ${n} tiros!` }; },
    robo(e, i, lvl) {
      if (e.phase === 'setup') return { a: 'frota', ships: randomFleet(e.encostar) };
      return { a: 'tiro', k: pickShot(e.shots[1 - i], remainingLens(e.fleets[1 - i]), lvl, e.encostar) };
    },
    status(v, i, ns) {
      if (v.phase === 'setup') return i < 0 ? 'Os almirantes estão posicionando as frotas' : v.ready[i] ? (v.ready[1 - i] ? '' : `Aguardando ${ns[1 - i]} posicionar a frota`) : 'Posicione a sua frota';
      return v.turn === i ? 'Sua vez: atire no mar do adversário' : i < 0 ? `Vez de ${ns[v.turn]} atirar` : `${ns[v.turn]} está mirando...`;
    },
    desenhar(el, v, ctx) {
      const me = ctx.gi, st = desenhar.st || (desenhar.st = { ships: null, sel: 0, vert: false, key: '' });
      const key = (ctx.fim ? 'f' : '') + v.phase + me + (v.mine ? 1 : 0);
      if (st.key !== key) { st.key = key; if (v.phase === 'setup' && !(v.mine)) { st.ships = FROTA.map(f => ({ len: f.len, nome: f.nome, cells: null })); st.sel = 0; } }
      const board = (content, cls, label) => `<div class="nvb ${cls}"><div class="nvl">${label}</div><div class="nvg"><span></span>${LETRAS.split('').map(l => `<span class="ax">${l}</span>`).join('')}${Array.from({ length: N }, (_, r) => `<span class="ax">${r + 1}</span>` + Array.from({ length: N }, (_, c) => content(r * N + c)).join('')).join('')}</div></div>`;
      const shipSeg = (ship, k, extra) => { const i = ship.cells.indexOf(k), L = ship.cells.length, vert = L > 1 && ship.cells[1] - ship.cells[0] === N; return `<i class="seg ${vert ? 'v' : 'h'} ${i === 0 ? 'a' : ''} ${i === L - 1 ? 'z' : ''} ${extra || ''}"></i>`; };
      const mark = s => s === 1 ? '<i class="fa-solid fa-droplet agua"></i>' : s === 2 ? '<i class="fa-solid fa-fire fogo"></i>' : s === 3 ? '<i class="fa-solid fa-fire fogo"></i>' : '';
      if (v.phase === 'setup' && me >= 0 && !v.ready[me]) {
        // ----- posicionamento -----
        const all = st.ships.filter(s => s.cells), occ = new Map(); all.forEach(s => s.cells.forEach(x => occ.set(x, s)));
        const html = board(k => { const s = occ.get(k); return `<button class="nc set" data-k="${k}" aria-label="${nm(k)}">${s ? shipSeg(s, k, st.ships.indexOf(s) === st.sel ? 'sel' : '') : ''}</button>`; }, 'mine big', '<i class="fa-solid fa-anchor"></i> Seu mar');
        el.innerHTML = `<div class="nvset">${html}<div class="card nvpal"><h3>Sua frota</h3><div class="nvships">${st.ships.map((s, k) => `<button class="btn sm ${k === st.sel ? 'gold' : ''}" data-ship="${k}">${s.cells ? '<i class="fa-solid fa-check"></i>' : ''} ${s.nome} <span class="dots">${'■'.repeat(s.len)}</span></button>`).join('')}</div>
          <div class="nvrow"><button class="btn sm" data-rot><i class="fa-solid fa-rotate"></i> Girar (${st.vert ? 'em pé' : 'deitado'})</button><button class="btn sm" data-rand><i class="fa-solid fa-shuffle"></i> Aleatório</button><button class="btn sm" data-clear><i class="fa-solid fa-eraser"></i> Limpar</button></div>
          <button class="btn gold" data-ready ${st.ships.every(s => s.cells) ? '' : 'disabled'}><i class="fa-solid fa-flag"></i> Frota pronta</button>
          <p class="mute" style="margin:0;font-size:14px">${v.encostar ? 'Os navios podem encostar.' : 'Os navios não podem encostar, nem na diagonal.'} Toque num navio já posicionado para tirá-lo do mar.</p></div></div>`;
        el.querySelectorAll('[data-ship]').forEach(b => b.onclick = () => { st.sel = +b.dataset.ship; ctx.som('pedra'); desenhar(el, v, ctx); });
        el.querySelector('[data-rot]').onclick = () => { st.vert = !st.vert; desenhar(el, v, ctx); };
        el.querySelector('[data-rand]').onclick = () => { const f = randomFleet(v.encostar); const used = new Set(); st.ships.forEach(s => { const j = f.findIndex((x, q) => !used.has(q) && x.len === s.len); used.add(j); s.cells = f[j].cells; }); ctx.som('agua'); desenhar(el, v, ctx); };
        el.querySelector('[data-clear]').onclick = () => { st.ships.forEach(s => s.cells = null); st.sel = 0; desenhar(el, v, ctx); };
        el.querySelector('[data-ready]').onclick = () => { const err = validFleet(st.ships.map(s => ({ cells: s.cells || [] })), v.encostar); if (err) return ctx.toast(err); ctx.enviar({ a: 'frota', ships: st.ships.map(s => ({ cells: s.cells })) }); };
        el.querySelectorAll('.nc.set').forEach(b => b.onclick = () => {
          const k = +b.dataset.k, hit = st.ships.findIndex(s => s.cells && s.cells.includes(k));
          if (hit >= 0) { st.ships[hit].cells = null; st.sel = hit; return desenhar(el, v, ctx); }
          const s = st.ships[st.sel]; let cs = cellsOf(k, s.len, st.vert);
          if (!cs) { const r = Math.floor(k / N), c = k % N; cs = cellsOf(st.vert ? Math.min(r, N - s.len) * N + c : r * N + Math.min(c, N - s.len), s.len, st.vert); }
          const others = st.ships.filter(o => o !== s && o.cells), occ2 = new Set(others.flatMap(o => o.cells));
          if (cs.some(x => occ2.has(x))) return ctx.toast('Já tem navio aí.');
          if (!v.encostar && cs.some(x => around(x).some(y => occ2.has(y)))) return ctx.toast('Os navios não podem encostar.');
          s.cells = cs; ctx.som('pedra');
          const nxt = st.ships.findIndex(o => !o.cells); if (nxt >= 0) st.sel = nxt;
          desenhar(el, v, ctx);
        });
        return;
      }
      // ----- batalha (ou esperando) -----
      const opp = me >= 0 ? 1 - me : 1, mine = me >= 0 ? me : 0, last = v.last;
      const enemy = v.boards[opp], myB = v.boards[mine];
      const can = ctx.meuTurno && v.phase === 'battle';
      const sunkOf = (b, k) => b.sunk.find(s => s.cells.includes(k));
      const isLast = (by, k) => last && last.by === by && last.k === k;
      const fresh = last && (!ctx.anterior || !ctx.anterior.last || ctx.anterior.nshots !== v.nshots);
      const enemyHTML = board(k => { const s = enemy.shots[k], sk = sunkOf(enemy, k); return `<button class="nc ${!s && can ? 'can' : ''} ${isLast(me >= 0 ? me : 0, k) ? 'last' : ''} ${s === 3 ? 'sunk' : ''}" data-k="${k}" aria-label="${nm(k)}" ${s || !can ? 'tabindex="-1"' : ''}>${sk ? shipSeg(sk, k, 'dead') : ''}${mark(s)}</button>`; }, 'enemy big', me >= 0 ? '<i class="fa-solid fa-crosshairs"></i> Mar do adversário' : `<i class="fa-solid fa-water"></i> Mar de ${ctx.esc(ctx.nomes[1])}`);
      const myHTML = board(k => { const s = myB.shots[k], ship = v.mine && v.mine.find(x => x.cells.includes(k)), sk = sunkOf(myB, k); return `<div class="nc ${isLast(opp, k) ? 'last' : ''} ${s === 3 ? 'sunk' : ''}">${ship ? shipSeg(ship, k, s >= 2 ? 'dead' : '') : sk ? shipSeg(sk, k, 'dead') : ''}${mark(s)}</div>`; }, 'mine', me >= 0 ? '<i class="fa-solid fa-anchor"></i> Seu mar' : `<i class="fa-solid fa-water"></i> Mar de ${ctx.esc(ctx.nomes[0])}`);
      const fleetList = (b, who) => `<div class="nvleft"><b>${who}</b> ${FROTA.map(f => f.len).sort((a, x) => x - a).map(len => '').join('')}${(() => { const left = b.left.slice(); return FROTA.map(f => { const i = left.indexOf(f.len); const alive = i >= 0; if (alive) left.splice(i, 1); return `<span class="fl ${alive ? '' : 'gone'}" title="${f.nome}">${'<i></i>'.repeat(f.len)}</span>`; }).join(''); })()}</div>`;
      let banner = '';
      if (last && v.phase === 'battle') { const who = last.by === me ? 'Você' : ctx.esc(ctx.nomes[last.by]); banner = `<div class="nvmsg ${last.res}">${last.res === 'agua' ? `<i class="fa-solid fa-droplet"></i> ${who} acertou a água em ${nm(last.k)}` : last.res === 'fogo' ? `<i class="fa-solid fa-fire"></i> ${who} acertou um navio em ${nm(last.k)}!` : `<i class="fa-solid fa-skull"></i> ${who} afundou o ${last.nome.toLowerCase()}!`}</div>`; }
      const waiting = v.phase === 'setup' ? `<div class="nvwait card"><i class="fa-solid fa-hourglass-half"></i> Frota pronta! Aguardando o adversário.${me >= 0 && v.ready[me] && !v.ready[1 - me] ? ' <button class="btn sm" data-edit><i class="fa-solid fa-pen"></i> Mudar minha frota</button>' : ''}</div>` : '';
      el.innerHTML = `${waiting}${banner}<div class="nvbat ${v.phase === 'battle' && me >= 0 && v.turn !== me ? 'defesa' : ''}">${v.phase === 'battle' || me < 0 ? enemyHTML : ''}${me >= 0 || v.phase === 'battle' ? myHTML : ''}</div>${v.phase === 'battle' ? `<div class="nvfleets">${fleetList(enemy, me >= 0 ? 'Frota inimiga' : ctx.esc(ctx.nomes[1]))}${fleetList(myB, me >= 0 ? 'Sua frota' : ctx.esc(ctx.nomes[0]))}</div>` : ''}`;
      if (me >= 0 && v.phase === 'setup' && !v.mine) el.querySelector('.nvbat').innerHTML = '';
      el.querySelectorAll('.enemy .nc').forEach(b => b.onclick = () => { if (!can) return ctx.toast(v.phase === 'battle' ? 'Aguarde a sua vez.' : 'Aguarde a batalha começar.'); const k = +b.dataset.k; if (enemy.shots[k]) return ctx.toast('Você já atirou aí.'); ctx.enviar({ a: 'tiro', k }); });
      const ed = el.querySelector('[data-edit]'); if (ed) ed.onclick = () => { st.ships = v.mine.map(s => ({ len: s.cells.length, nome: s.nome, cells: s.cells })); st.key = 'edit'; ctx.enviar({ a: 'editar' }); };
      if (ctx.anterior && ctx.anterior.phase === 'setup' && v.phase === 'battle') ctx.som('grito'); // começou a batalha
      if (fresh) { ctx.som('tiro'); setTimeout(() => ctx.som(last.res === 'agua' ? 'agua' : last.res === 'afundou' ? 'afundou' : 'explosao'), 380); }
    }
  });
  function desenhar(el, v, ctx) { Mesa.def().desenhar(el, v, ctx); }
})();
