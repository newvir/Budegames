/* Musashi e os 16 Policiais (十六むさし, Juroku Musashi) · Budegames
   Tabuleiro de 33 pontos: grade 5×5 com diagonais + a "casinha" triangular à direita.
   Os policiais (16) jogam primeiro e tentam cercar o Musashi. O Musashi captura quando
   entra no meio de dois policiais alinhados (os dois saem). */
(() => {
  /* ================= TABULEIRO ================= */
  const PTS = [];      // [r, c]
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) PTS.push([r, c]);
  [[1, 5], [2, 5], [3, 5], [0, 6], [1, 6], [2, 6], [3, 6], [4, 6]].forEach(p => PTS.push(p));
  const ID = {}; PTS.forEach(([r, c], k) => ID[r + ',' + c] = k);
  const L = a => a.map(([r, c]) => ID[r + ',' + c]);
  const LINHAS = [];
  for (const r of [0, 1, 3, 4]) LINHAS.push(L([0, 1, 2, 3, 4].map(c => [r, c])));
  LINHAS.push(L([0, 1, 2, 3, 4, 5, 6].map(c => [2, c])));                 // linha do meio atravessa a casinha
  for (let c = 0; c < 5; c++) LINHAS.push(L([0, 1, 2, 3, 4].map(r => [r, c])));
  LINHAS.push(L([[1, 5], [2, 5], [3, 5]]), L([0, 1, 2, 3, 4].map(r => [r, 6])));
  LINHAS.push(L([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4]]), L([[4, 0], [3, 1], [2, 2], [1, 3], [0, 4]]), L([[2, 0], [1, 1], [0, 2]]), L([[2, 0], [3, 1], [4, 2]]),
    L([[0, 2], [1, 3], [2, 4], [3, 5], [4, 6]]), L([[4, 2], [3, 3], [2, 4], [1, 5], [0, 6]]),
    L([[1, 5], [2, 6]]), L([[3, 5], [2, 6]]), L([[1, 5], [1, 6]]), L([[3, 5], [3, 6]]));
  const N = PTS.length, ADJ = PTS.map(() => []), PARES = PTS.map(() => []);
  for (const ln of LINHAS) for (let k = 0; k < ln.length; k++) {
    if (k + 1 < ln.length) { ADJ[ln[k]].push(ln[k + 1]); ADJ[ln[k + 1]].push(ln[k]); }
    if (k > 0 && k + 1 < ln.length) PARES[ln[k]].push([ln[k - 1], ln[k + 1]]);
  }
  const CENTRO = ID['2,2'], BORDA = PTS.map((p, k) => k).filter(k => k < 25 && (PTS[k][0] % 4 === 0 || PTS[k][1] % 4 === 0));
  const XY = k => [70 + PTS[k][0] * 100, 60 + PTS[k][1] * 100]; // tabuleiro em pé, com a casinha embaixo (cabe melhor no celular)

  /* ================= REGRAS ================= */
  // b[k]: 0 vazio, -1 Musashi, 1..16 policial (cada um com seu número, para animar)
  const posM = b => b.indexOf(-1);
  const conta = b => { let n = 0; for (let k = 0; k < N; k++) if (b[k] > 0) n++; return n; };
  const capturas = (b, p) => { const out = []; for (const [a, c] of PARES[p]) if (b[a] > 0 && b[c] > 0) out.push(a, c); return out; };
  function lancesM(b) { const m = posM(b), out = []; for (const t of ADJ[m]) if (!b[t]) out.push({ de: m, para: t, cap: capturas(b, t) }); return out; }
  function lancesP(b) { const out = []; for (let k = 0; k < N; k++) if (b[k] > 0) for (const t of ADJ[k]) if (!b[t]) out.push({ de: k, para: t }); return out; }
  function aplica(b, mv) { const nb = b.slice(); nb[mv.para] = nb[mv.de]; nb[mv.de] = 0; if (mv.cap) for (const k of mv.cap) nb[k] = 0; return nb; }

  /* ================= ROBÔS ================= */
  const DIST = PTS.map((_, a) => { const d = new Array(N).fill(99); d[a] = 0; const f = [a]; while (f.length) { const p = f.shift(); for (const t of ADJ[p]) if (d[t] > d[p] + 1) { d[t] = d[p] + 1; f.push(t); } } return d; });
  const W_ = { P: { pc: 50, mob: 20, area: 35, dist: 5 }, M: { pc: 60, mob: 20, area: 12, dist: 0 } }; // pesos de quem pensa: polícia (P) e Musashi (M)
  if (typeof window !== 'undefined') window.__musW = W_;
  // avaliação do ponto de vista dos policiais (positivo = bom para a polícia)
  function aval(b, limite, W) {
    const n = conta(b); if (n <= limite) return -100000;
    const ms = lancesM(b); if (!ms.length) return 100000;
    let amea = 0; for (const mv of ms) if (mv.cap.length > amea) amea = mv.cap.length;
    const m = posM(b), [r, c] = PTS[m];
    // espaço livre que o Musashi alcança andando (quanto menor, mais perto do cerco)
    const vis = new Uint8Array(N), fila = [m]; vis[m] = 1; let area = 0;
    while (fila.length) { const p = fila.pop(); for (const t of ADJ[p]) if (!vis[t] && !b[t]) { vis[t] = 1; area++; fila.push(t); } }
    // na casinha ou encostado na borda ele tem menos saída
    const canto = c >= 5 ? 25 : (r === 0 || r === 4 || c === 0) ? 10 : 0;
    let dist = 0; for (let k = 0; k < N; k++) if (b[k] > 0) dist += DIST[m][k]; // policiais juntinhos em volta dele
    return n * W.pc - ms.length * W.mob - amea * 40 - area * W.area + canto - dist / n * W.dist;
  }
  function busca(b, lado, prof, a, z, ctx) {
    if ((++ctx.nos & 1023) === 0 && Date.now() > ctx.fim) ctx.parar = true;
    const lim = ctx.limite, n = conta(b);
    if (n <= lim) return lado === 0 ? -100000 - prof : 100000 + prof;
    const ms = lado === 0 ? lancesP(b) : lancesM(b);
    if (!ms.length) return lado === 1 ? -100000 - prof : 100000 + prof; // Musashi sem saída perde; polícia sem lance perde
    if (prof <= 0 || ctx.parar) { const v = aval(b, lim, ctx.W); return lado === 0 ? v : -v; }
    const key = chave(b, lado);
    // repetir posição dá a vitória ao Musashi: a polícia é obrigada a fazer progresso
    if (ctx.rep && (ctx.path.has(key) || (ctx.hist[key] || 0) >= ctx.rep - 1)) return lado === 0 ? -100000 : 100000;
    const tt = ctx.tt.get(key);
    if (tt && tt.p >= prof) return tt.v;
    ctx.path.add(key);
    if (lado === 1) ms.sort((x, y) => y.cap.length - x.cap.length);
    else if (tt && tt.m) { const i = ms.findIndex(x => x.de === tt.m.de && x.para === tt.m.para); if (i > 0) ms.unshift(ms.splice(i, 1)[0]); }
    let best = -Infinity, bm = null;
    for (const mv of ms) {
      const v = -busca(aplica(b, mv), 1 - lado, prof - 1, -z, -a, ctx);
      if (v > best) { best = v; bm = mv; } if (v > a) a = v; if (a >= z || ctx.parar) break;
    }
    ctx.path.delete(key);
    if (!ctx.parar) ctx.tt.set(key, { p: prof, v: best, m: bm });
    return best;
  }
  const NIVEL = { facil: { prof: 1, ms: 30, ruido: 90 }, medio: { prof: 3, ms: 120, ruido: 25 }, dificil: { prof: 6, ms: 350, ruido: 4 }, impossivel: { prof: 14, ms: 900, ruido: 0 } };
  function robo(e, i, lvl) {
    const lado = e.turn, ms = lado === 0 ? lancesP(e.b) : lancesM(e.b); if (!ms.length) return null;
    const N_ = NIVEL[lvl] || NIVEL.medio;
    if (lvl === 'facil') { // joga quase ao acaso, mas o Musashi não perde uma captura óbvia e a polícia evita entregar peças às vezes
      if (lado === 1) { const c = ms.filter(m => m.cap.length); if (c.length && Math.random() < .8) return pack(c[Math.floor(Math.random() * c.length)]); }
      else if (Math.random() < .5) { const seg = ms.filter(m => !lancesM(aplica(e.b, m)).some(x => x.cap.length)); if (seg.length) return pack(seg[Math.floor(Math.random() * seg.length)]); }
      return pack(ms[Math.floor(Math.random() * ms.length)]);
    }
    const t0 = typeof __TESTE__ !== 'undefined' ? .05 : 1;
    const ctx = { nos: 0, fim: Date.now() + N_.ms * t0, parar: false, tt: new Map(), limite: e.limite, rep: lvl === 'medio' ? 0 : e.repete, hist: e.vistos, path: new Set([chave(e.b, e.turn)]), W: lado === 0 ? W_.P : W_.M };
    let melhor = ms[0], vals = null;
    for (let d = 1; d <= N_.prof; d++) {
      const res = []; let a = -Infinity;
      for (const mv of ms) { const v = -busca(aplica(e.b, mv), 1 - lado, d - 1, -Infinity, -a + 1, ctx) + (Math.random() - .5) * N_.ruido; if (ctx.parar) break; res.push([v, mv]); if (v > a) a = v; }
      if (ctx.parar && d > 1) break;
      if (res.length === ms.length) { vals = res; res.sort((x, y) => y[0] - x[0]); melhor = res[0][1]; if (res[0][0] > 90000) break; }
    }
    // evitar repetir posição quando estiver ganhando (para a polícia, repetir dá a vitória ao Musashi)
    if (lado === 0 && vals) { const ok = vals.filter(([v, mv]) => !e.vistos[chave(aplica(e.b, mv), 1)]); if (ok.length && e.vistos[chave(aplica(e.b, melhor), 1)]) melhor = ok.sort((x, y) => y[0] - x[0])[0][1]; }
    return pack(melhor);
  }
  const pack = mv => ({ de: mv.de, para: mv.para });
  const chave = (b, lado) => b.map(x => x > 0 ? 1 : x < 0 ? 2 : 0).join('') + lado;

  /* ================= MESA ================= */
  Mesa.iniciar({
    id: 'musashi', titulo: 'Musashi e os 16 Policiais', prefixo: 'musashi-budegames-', somInicio: 'inicio',
    descricao: 'O clássico japonês Juroku Musashi: um espadachim contra dezesseis policiais. Cerque o Musashi ou fure o cerco capturando aos pares.',
    cores: ['#2b62c9', '#e9a23b'], lugares: { min: 2, max: 2 },
    nomesLugar: k => k === 0 ? 'os 16 policiais (começam)' : 'Musashi (o espadachim)',
    robos: ['Delegado Zé', 'Cabo Neném', 'Sargento Tião', 'Mestre Bode'],
    roboNiveis: [['facil', 'Robô fácil'], ['medio', 'Robô médio'], ['dificil', 'Robô difícil'], ['impossivel', 'Robô impossível']],
    roboDelay: lvl => lvl === 'facil' ? 500 : 650,
    config: [
      { k: 'limite', label: 'Musashi vence quando sobrarem', opcoes: [[6, '6 policiais ou menos (clássico)'], [8, '8 policiais ou menos (mais fácil para o Musashi)'], [4, '4 policiais ou menos (mais difícil para o Musashi)']], padrao: 6 },
      { k: 'repete', label: 'Repetição de posição', opcoes: [[3, 'Na 3ª vez que a posição se repete, o Musashi vence'], [0, 'Pode repetir à vontade']], padrao: 3 }
    ],
    regras: `<li>Um jogador é o <b>Musashi</b> (o mascote espadachim, sozinho no centro); o outro comanda os <b>16 policiais</b> em volta. Os policiais começam.</li>
      <li>Na vez, mova uma peça sua por uma linha até um ponto vizinho vazio.</li>
      <li>O Musashi <b>captura</b> quando para <b>no meio de dois policiais</b> alinhados na mesma linha: os dois saem. Dá para pegar até 3 pares de uma vez.</li>
      <li>Os policiais nunca capturam: eles vencem quando o Musashi não tem para onde ir.</li>
      <li>O Musashi vence se sobrarem poucos policiais (o número fica nas opções da sala), se os policiais ficarem sem lance, ou se a mesma posição se repetir 3 vezes.</li>
      <li>A casinha triangular à direita é uma armadilha: lá dentro é fácil prender o Musashi.</li>
      <li>Os robôs têm 4 níveis, inclusive o <b>impossível</b>. Para ver robô contra robô, levante da cadeira e coloque um robô em cada lado.</li>`,
    capa: `<svg viewBox="0 0 260 170" style="width:84%;filter:drop-shadow(0 8px 14px rgba(0,0,0,.4))"><rect x="2" y="2" width="256" height="166" rx="14" fill="#e9d3a6"/><g stroke="#7a5532" stroke-width="2.5" fill="none"><path d="M20 20h120v120H20zM20 50h120M20 80h120M20 110h120M50 20v120M80 20v120M110 20v120M20 20l120 120M140 20L20 140M20 80l60-60 60 60-60 60z"/><path d="M140 80l50-45v90zM190 35v90M190 80h50M240 20v120M140 80h100M190 35l50 45-50 45"/></g>${[[20, 20], [50, 20], [80, 20], [110, 20], [140, 20], [20, 50], [20, 80], [20, 110], [20, 140], [50, 140], [80, 140], [110, 140], [140, 140], [140, 50], [140, 110]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#2b62c9" stroke="#fff" stroke-width="2.5"/>`).join('')}<circle cx="80" cy="80" r="15" fill="#e9a23b" stroke="#7a1f1f" stroke-width="4"/><text x="80" y="86" text-anchor="middle" font-size="16">😎</text></svg>`,
    novo(cfg, n, prev) {
      const b = new Array(N).fill(0); b[CENTRO] = -1; BORDA.forEach((k, j) => b[k] = j + 1);
      const e = { t0: Date.now(), tfim: 0, pilha: [], b, turn: 0, limite: +cfg.limite || 6, repete: cfg.repete === undefined ? 3 : +cfg.repete, win: null, why: '', last: null, seq: 0, plies: 0, vistos: {}, capt: 0 };
      e.vistos[chave(b, 0)] = 1; return e;
    },
    vez: e => e.win !== null ? [] : [e.turn],
    agir(e, i, m, info) {
      if (m && m.a === 'desfazer') { // só jogando sozinho contra robôs: volta até antes do seu último lance
        if (!info || !info.soRobos) return 'Desfazer só vale jogando contra robôs.';
        let k = e.pilha.length - 1; while (k >= 0 && JSON.parse(e.pilha[k]).turn !== i) k--;
        if (k < 0) return 'Não há lance seu para desfazer.';
        Object.assign(e, JSON.parse(e.pilha[k])); e.pilha.length = k; e.win = null; e.why = ''; e.tfim = 0; e.seq++; e.desfeito = (e.desfeito || 0) + 1; return;
      }
      if (e.win !== null) return 'A partida acabou.';
      if (i !== e.turn) return 'Não é a sua vez.';
      if (!m || typeof m !== 'object') return 'Jogada inválida.';
      const de = m.de, para = m.para;
      if (!Number.isInteger(de) || !Number.isInteger(para) || de < 0 || para < 0 || de >= N || para >= N) return 'Jogada inválida.';
      if (i === 0 ? !(e.b[de] > 0) : e.b[de] !== -1) return i === 0 ? 'Escolha um policial.' : 'Mova o Musashi.';
      if (!ADJ[de].includes(para)) return 'Só dá para andar até um ponto vizinho, seguindo as linhas.';
      if (e.b[para]) return 'Esse ponto está ocupado.';
      const cap = i === 1 ? capturas(e.b, para) : [];
      e.pilha.push(JSON.stringify({ b: e.b, turn: e.turn, last: e.last, capt: e.capt, plies: e.plies, vistos: e.vistos })); if (e.pilha.length > 300) e.pilha.shift();
      e.b = aplica(e.b, { de, para, cap }); e.last = { i, de, para, cap }; e.capt += cap.length / 2; e.plies++; e.seq++;
      e.turn = 1 - e.turn;
      const n = conta(e.b);
      if (n <= e.limite) { e.tfim = Date.now(); e.win = 1; e.why = `sobraram só ${n} policiais`; return; }
      if (e.turn === 1 && !lancesM(e.b).length) { e.tfim = Date.now(); e.win = 0; e.why = 'o Musashi ficou cercado'; return; }
      if (e.turn === 0 && !lancesP(e.b).length) { e.tfim = Date.now(); e.win = 1; e.why = 'os policiais ficaram sem lance'; return; }
      const k = chave(e.b, e.turn); e.vistos[k] = (e.vistos[k] || 0) + 1;
      if (e.repete && e.vistos[k] >= e.repete) { e.tfim = Date.now(); e.win = 1; e.why = 'a mesma posição se repetiu ' + e.repete + ' vezes'; return; }
      if (e.plies >= 400) { e.tfim = Date.now(); e.win = 1; e.why = 'o cerco demorou demais'; }
    },
    visao: e => ({ t: (e.tfim || Date.now()) - e.t0, parado: !!e.tfim, desfeito: e.desfeito || 0, podeDesfazer: e.pilha.length > 0, b: e.b, turn: e.turn, win: e.win, why: e.why, last: e.last, seq: e.seq, limite: e.limite, n: conta(e.b), capt: e.capt, plies: e.plies }),
    fim: e => e.win === null ? null : { vencedores: [e.win], texto: e.win === 0 ? `{n0} cercou o Musashi! (${e.why})` : `{n1} venceu com o Musashi: ${e.why}.` },
    robo,
    status(v, i, ns) {
      if (v.win !== null) return v.win === 0 ? 'O Musashi foi cercado!' : 'O Musashi escapou!';
      const quem = v.turn === 0 ? 'os policiais' : 'o Musashi';
      if (v.turn === i) return i === 0 ? 'Sua vez: mova um policial (não deixe dois alinhados com o Musashi no meio)' : 'Sua vez: mova o Musashi (pare no meio de dois policiais para capturar)';
      return `Vez de ${ns[v.turn]} (${quem})`;
    },
    ultima(v, ns, gi) { const L = v.last; if (!L) return ''; const q = L.i === gi ? 'Você' : ns[L.i]; return L.i === 1 ? `${q} moveu o Musashi${L.cap.length ? ` e capturou ${L.cap.length} policiais!` : '.'}` : `${q} moveu um policial.`; },
    extraChip: (v, i) => i === 0 ? ` <span class="mute" style="font-size:12px">${v.n} policiais</span>` : ` <span class="mute" style="font-size:12px">${v.capt * 2} capturas</span>`,
    desenhar
  });

  /* ================= TELA ================= */
  function desenhar(el, v, ctx) {
    const me = ctx.gi, my = ctx.meuTurno, st = el._st || (el._st = { sel: -1 });
    if (st.seq !== v.seq) { st.seq = v.seq; st.sel = -1; }
    if (!el._root || !el.contains(el._root)) {
      let s = `<div class="mus"><svg viewBox="0 0 540 740" class="mtab"><defs><clipPath id="mclip"><circle r="27"/></clipPath>
        <clipPath id="mfclip"><rect x="6" y="6" width="528" height="728" rx="22"/></clipPath>
        <radialGradient id="mpol" cx="35%" cy="30%"><stop offset="0" stop-color="#6d9bff"/><stop offset=".7" stop-color="#2b62c9"/><stop offset="1" stop-color="#173b85"/></radialGradient></defs>
        <g clip-path="url(#mfclip)"><image href="ondas.webp" x="6" y="6" width="528" height="728" preserveAspectRatio="xMidYMid slice"/><rect x="6" y="6" width="528" height="728" fill="rgba(240,248,252,.58)"/></g><rect x="6" y="6" width="528" height="728" rx="22" class="mfundo"/>`;
      s += '<g class="mlin">' + LINHAS.map(ln => `<polyline points="${ln.map(k => XY(k).join(',')).join(' ')}"/>`).join('') + '</g>';
      s += '<g class="mpts">' + PTS.map((p, k) => `<circle cx="${XY(k)[0]}" cy="${XY(k)[1]}" r="7" data-p="${k}"/>`).join('') + '</g>';
      s += '<g class="malvos"></g><g class="mpecas"></g><g class="mfx"></g><g class="mtoque">' + PTS.map((p, k) => `<circle cx="${XY(k)[0]}" cy="${XY(k)[1]}" r="40" data-k="${k}"/>`).join('') + '</g></svg>';
      s += `<div class="mhud"><div><small>Lances</small><b class="mlances">0</b></div><div><small>Tempo</small><b class="mtempo">0:00</b></div><div><small>Policiais</small><b class="mnp"></b></div><div><small>Musashi vence com</small><b><span class="mlim"></span> ou menos</b></div><button class="btn sm" data-desfazer hidden><i class="fa-solid fa-rotate-left"></i> Desfazer</button></div>
        <div class="mbanner" hidden><span></span></div></div>`;
      el.innerHTML = s; el._root = el.firstChild;
      el._root.querySelector('.mtoque').addEventListener('click', ev => { const t = ev.target.closest('[data-k]'); if (t) el._toque && el._toque(+t.dataset.k); });
      // passar o mouse num ponto: mostra o alvo maior (como no jogo original)
      el._root.querySelector('.mtoque').addEventListener('pointerover', ev => { const t = ev.target.closest('[data-k]'); el._root.querySelectorAll('.alvo.hov').forEach(a => a.classList.remove('hov')); if (t) { const a = el._root.querySelector(`.alvo[data-a="${t.dataset.k}"]`); if (a) a.classList.add('hov'); } });
      el._root.querySelector('[data-desfazer]').onclick = () => el._desfazer && el._desfazer();
      // relógio da partida
      el._tick = setInterval(() => { if (!el._root.isConnected) return clearInterval(el._tick); const V = el._v; if (!V) return; const t = V.parado ? V.t : V.t + (performance.now() - el._vt); const sg = Math.floor(t / 1000); el._root.querySelector('.mtempo').textContent = Math.floor(sg / 60) + ':' + String(sg % 60).padStart(2, '0'); }, 500);
    }
    const R = el._root, b = v.b, mPos = b.indexOf(-1);
    R.querySelector('.mnp').textContent = v.n; R.querySelector('.mlim').textContent = v.limite; R.querySelector('.mlances').textContent = v.plies;
    el._v = v; el._vt = performance.now();
    const bd = R.querySelector('[data-desfazer]'); bd.hidden = !(ctx.soRobos && v.podeDesfazer); el._desfazer = () => { ctx.som('reverso'); ctx.enviar({ a: 'desfazer' }); };
    R.classList.toggle('vezM', v.turn === 1 && v.win === null); R.classList.toggle('vezP', v.turn === 0 && v.win === null);
    // peças (cada uma mantém o seu elemento para deslizar de um ponto ao outro)
    const G = R.querySelector('.mpecas'), vivas = new Set();
    const ameacados = new Set(); if (me === 0 || me < 0) for (const mv of lancesM(b)) mv.cap.forEach(k => ameacados.add(k)); // dica: quem o Musashi pode pegar
    b.forEach((x, k) => {
      if (!x) return; const id = x < 0 ? 'pm' : 'pp' + x; vivas.add(id);
      let g = G.querySelector('#' + id);
      if (!g) { G.insertAdjacentHTML('beforeend', x < 0 ? `<g id="pm" class="peca musashi"><circle r="33" class="aura"/><circle r="30" fill="#7a1f1f"/><image href="mascote.png" x="-27" y="-27" width="54" height="54" clip-path="url(#mclip)"/><circle r="28" fill="none" stroke="#e9a23b" stroke-width="4"/></g>`
        : `<g id="${id}" class="peca policial"><circle r="26" class="aura"/><circle r="23" fill="url(#mpol)" stroke="#fff" stroke-width="3"/><path d="M-13 -2 Q0 -16 13 -2 L11 3 L-11 3Z" fill="#0f1f3d"/><rect x="-14" y="2" width="28" height="5" rx="2" fill="#0f1f3d"/><path d="M0 -10 l2.4 4.8 5.2.6-3.9 3.5 1.1 5.1L0 1.4l-4.8 2.6 1.1-5.1-3.9-3.5 5.2-.6z" transform="translate(0 -1) scale(.55)" fill="#ffd24a"/><path d="M-6 10 q6 5 12 0" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/></g>`); g = G.querySelector('#' + id); }
      const [px, py] = XY(k); g.setAttribute('transform', `translate(${px} ${py})`); g.style.transform = `translate(${px}px,${py}px)`;
      g.classList.toggle('sel', st.sel === k); g.classList.toggle('pode', my && ((me === 0 && x > 0 && ADJ[k].some(t => !b[t])) || (me === 1 && x < 0)));
      g.classList.toggle('perigo', x > 0 && ameacados.has(k) && v.turn === 1);
    });
    G.querySelectorAll('.peca').forEach(g => { if (!vivas.has(g.id)) { g.style.setProperty('--t', g.style.transform); g.classList.add('sai'); setTimeout(() => g.remove(), 900); } });
    // destinos possíveis
    let origem = me === 1 ? mPos : st.sel; const alvos = R.querySelector('.malvos');
    alvos.innerHTML = my && origem >= 0 ? ADJ[origem].filter(t => !b[t]).map(t => { const [x, y] = XY(t), cap = me === 1 ? capturas(b, t).length : 0; return `<g class="alvo ${cap ? 'cap' : ''}" data-a="${t}" transform="translate(${x} ${y})"><circle r="36" class="halo"/><circle r="9" class="pt"/>${cap ? '<path d="M-16 14 L16 -14" class="corte"/><text y="34" class="capn">×' + cap + '</text>' : ''}</g>`; }).join('') : '';
    if (v.last) { const [x, y] = XY(v.last.de); alvos.insertAdjacentHTML('afterbegin', `<circle cx="${x}" cy="${y}" r="11" class="rastro"/>`); }
    el._toque = k => {
      if (!my) return ctx.toast(v.win !== null ? 'A partida acabou.' : 'Aguarde a sua vez.');
      if (me === 1) { if (ADJ[mPos].includes(k) && !b[k]) { ctx.enviar({ de: mPos, para: k }); } else if (k !== mPos) ctx.toast('Toque num ponto vizinho vazio (os círculos).'); return; }
      if (b[k] > 0) { st.sel = st.sel === k ? -1 : k; ctx.som('clique'); return Mesa.def().desenhar(el, v, ctx); }
      if (st.sel >= 0 && ADJ[st.sel].includes(k) && !b[k]) { ctx.enviar({ de: st.sel, para: k }); st.sel = -1; return; }
      ctx.toast('Escolha um policial e depois um ponto vizinho vazio.');
    };
    // sons e efeitos
    const A = ctx.anterior;
    if (A && A.seq !== v.seq && v.last && A.plies < v.plies) {
      setTimeout(() => ctx.som('pedra'), 200);
      if (v.last.cap.length) { setTimeout(() => ctx.som('captura'), 320); setTimeout(() => ctx.som('comer'), 420); efeitoCorte(R, v.last); }
    }
    if (A && A.desfeito !== v.desfeito) ctx.toast('Lance desfeito.');
    const ban = R.querySelector('.mbanner');
    if (v.win !== null && (!A || A.win === null)) { ban.hidden = false; ban.className = 'mbanner ' + (v.win === 0 ? 'cerco' : 'fuga'); ban.querySelector('span').textContent = v.win === 0 ? 'CERCADO!' : 'ESCAPOU!'; if (v.win === 0) { const g = R.querySelector('#pm'); if (g) g.classList.add('preso'); } }
    else if (v.win === null) { ban.hidden = true; const g = R.querySelector('#pm'); if (g) g.classList.remove('preso'); }
  }
  function efeitoCorte(R, L) {
    const fx = R.querySelector('.mfx'), [mx, my] = XY(L.para); let h = '';
    for (let q = 0; q < L.cap.length; q += 2) { // um golpe atravessando cada par
      const [ax, ay] = XY(L.cap[q]), [bx, by] = XY(L.cap[q + 1]);
      h += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" class="golpe" style="animation-delay:${.25 + q * .06}s"/>`;
      for (const [x, y] of [[ax, ay], [bx, by]]) for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + Math.random() * .5, d = 30 + Math.random() * 35; h += `<circle cx="${x}" cy="${y}" r="${2 + Math.random() * 3}" class="faisca" style="--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d).toFixed(0)}px;animation-delay:${.32 + q * .06}s"/>`; }
    }
    h += `<circle cx="${mx}" cy="${my}" r="30" class="onda" style="animation-delay:.28s"/>`;
    fx.insertAdjacentHTML('beforeend', h); setTimeout(() => { fx.innerHTML = ''; }, 1500);
    R.classList.remove('treme'); void R.offsetWidth; R.classList.add('treme');
  }
  if (typeof window !== 'undefined') window.__musashi = { PTS, ADJ, PARES, LINHAS, lancesM, lancesP, capturas, aplica, robo };
})();
