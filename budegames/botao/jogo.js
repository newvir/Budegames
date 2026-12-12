/* Futebol de Botão · Budegames
   Física por passos fixos, só com + - * / e raiz quadrada: o anfitrião e os outros jogadores
   simulam o mesmo chute e chegam exatamente nas mesmas posições. */
(() => {
  /* ================= MUNDO ================= */
  const W = 1000, H = 600, GT = 215, GB = 385, GD = 60;   // campo, boca do gol (y), fundo do gol
  const RD = 32, RB = 15, MB = .45, RP = 6;              // raio do botão, da bola, massa da bola, raio da trave
  const DT = 1 / 240, MAXS = 240 * 11, VMAX = 2300;
  const STOP = 5;
  // cada arena tem o seu atrito: no gelo tudo desliza, na areia a bola morre rápido
  const FIS = {
    grama: { kd: .9915, kb: .9922, fr: 42, pa: .7 }, quadra: { kd: .9926, kb: .9932, fr: 34, pa: .72 }, salao: { kd: .9922, kb: .9928, fr: 38, pa: .74 },
    varzea: { kd: .9895, kb: .9898, fr: 62, pa: .62 }, praia: { kd: .9862, kb: .9868, fr: 85, pa: .55 }, gelo: { kd: .9973, kb: .9976, fr: 9, pa: .86, rc: 150 }, oval: { kd: .9915, kb: .9922, fr: 42, pa: .72, rc: 170 }, rinque: { kd: .9966, kb: .997, fr: 12, pa: .9, rc: 205 },
    noite: { kd: .9915, kb: .9922, fr: 42, pa: .7 }
  };
  const POSTS = [[0, GT], [0, GB], [W, GT], [W, GB]];
  // formações (as mesmas do Soccer Stars, com o gol à esquerda e o meio-campo em x = 500)
  const FORMS = {
    'teia': { n: 'Teia 2-1-2', p: [[106, 222], [106, 378], [280, 300], [417, 115], [417, 485]] },
    'balanca': { n: 'Balança 2-1-2', p: [[121, 395], [121, 495], [258, 297], [394, 112], [394, 213]] },
    'onda': { n: 'Onda 2-3-0', p: [[144, 190], [144, 390], [300, 75], [300, 295], [300, 510]] },
    'cavaleiro': { n: 'Cavaleiro solitário 4-0-1', p: [[87, 189], [125, 258], [125, 342], [87, 411], [455, 300]] },
    'batedor': { n: 'Batedor 4-0-1', p: [[110, 90], [118, 225], [118, 345], [160, 460], [380, 470]] },
    'escalao': { n: 'Escalão 4-1-0', p: [[84, 314], [145, 437], [164, 196], [225, 314], [302, 196]] },
    'parede': { n: 'Parede dupla 2-0-3', p: [[84, 230], [84, 353], [397, 90], [397, 297], [397, 493]] },
    'aco': { n: 'Paredes de aço 2-0-3', p: [[85, 258], [85, 336], [400, 174], [400, 297], [400, 420]] },
    'divisao': { n: 'Divisão 2-0-3', p: [[84, 235], [145, 291], [371, 353], [371, 449], [371, 538]] },
    'garfo': { n: 'Garfo 1-2-2', p: [[64, 297], [220, 213], [220, 381], [371, 213], [371, 381]] },
    'mariposa': { n: 'Mariposa 0-5-0', p: [[320, 90], [258, 196], [300, 300], [258, 404], [320, 510]] },
    'vanguarda': { n: 'Vanguarda 2-3-0', p: [[140, 75], [258, 235], [258, 365], [330, 300], [140, 525]] },
    'tartaruga': { n: 'Tartaruga 5-0-0', p: [[80, 150], [120, 222], [138, 300], [120, 378], [80, 450]] }
  };
  const TIMES = [
    { n: 'Vermelhos', a: '#d63a2f', b: '#fff3e8', s: 'estrela' }, { n: 'Azuis', a: '#2766d1', b: '#eaf2ff', s: 'estrela' },
    { n: 'Raio', a: '#f2c230', b: '#1d2a6b', s: 'raio' }, { n: 'Realeza', a: '#7b3fc4', b: '#f7d35a', s: 'coroa' },
    { n: 'Fogo', a: '#ef6a1f', b: '#ffe08a', s: 'chama' }, { n: 'Doce', a: '#ff6fa8', b: '#ffffff', s: 'coracao' },
    { n: 'Esmeralda', a: '#169c62', b: '#e9ffe9', s: 'losango' }, { n: 'Muralha', a: '#4a5566', b: '#e2e8f0', s: 'escudo' },
    { n: 'Maré', a: '#14a3c7', b: '#e6fbff', s: 'onda' }, { n: 'Caveira', a: '#1d1d22', b: '#f5f5f5', s: 'caveira' },
    { n: 'Budegames', a: '#e9b84a', b: '#f5a742', s: 'mascote' }, { n: 'Bodega', a: '#6b3e1f', b: '#f5a742', s: 'mascote' },
    { n: 'Lua Cheia', a: '#1e2a5a', b: '#f7e9a0', s: 'lua' }, { n: 'Boleiros', a: '#111111', b: '#ffffff', s: 'bola' },
    { n: 'Alvo', a: '#c62828', b: '#ffffff', s: 'alvo' }, { n: 'Trevo', a: '#0f7a3d', b: '#f4f1d0', s: 'trevo' }
  ];
  // monte o seu botão: cores e símbolos que dá para escolher
  const PALETA = ['#d63a2f', '#ef6a1f', '#f2c230', '#e9b84a', '#169c62', '#0f7a3d', '#14a3c7', '#2766d1', '#1e2a5a', '#7b3fc4', '#ff6fa8', '#6b3e1f', '#4a5566', '#1d1d22', '#ffffff', '#f5a742'];
  const SIMBOLOS = ['mascote', 'estrela', 'raio', 'coroa', 'chama', 'coracao', 'losango', 'escudo', 'onda', 'caveira', 'lua', 'bola', 'alvo', 'trevo'];
  const getT = x => x && typeof x === 'object' ? x : TIMES[x] || TIMES[0];
  const MASC = typeof Image !== 'undefined' ? new Image() : null;
  if (MASC) { MASC.onload = () => { if (typeof window !== 'undefined' && window.__fb) { window.__fb.dirty = true; window.__fb.key = null; } }; MASC.src = 'mascote.png'; }
  const team = k => k === 0 ? -1 : k <= 5 ? 0 : 1;          // 0 = bola, 1..5 time 0, 6..10 time 1
  function kickoff(forms) {
    const pos = [[W / 2, H / 2]];
    for (const t of [0, 1]) for (const [x, y] of FORMS[forms[t]].p) pos.push(t === 0 ? [x, y] : [W - x, H - y]);
    return pos;
  }

  /* ================= FÍSICA ================= */
  function simular(pos, shot, rec, arena) {
    const F = FIS[arena] || FIS.grama, KD = F.kd, KB = F.kb, FR = F.fr, PA = F.pa, RC = F.rc || 0;
    const B = pos.map((p, k) => ({ x: p[0], y: p[1], vx: 0, vy: 0, r: k ? RD : RB, im: k ? 1 : 1 / MB, k }));
    B[shot.k].vx = shot.vx; B[shot.k].vy = shot.vy;
    const ev = [], fr = rec ? [] : null; let gol = -1, tail = 0, step = 0;
    const N = B.length;
    for (; step < MAXS; step++) {
      for (let i = 0; i < N; i++) { const b = B[i]; b.x += b.vx * DT; b.y += b.vy * DT; }
      // paredes e gols
      for (let i = 0; i < N; i++) {
        const b = B[i], r = b.r, band = i === 0 && b.y > GT && b.y < GB; // só a bola entra no gol: para os botões a boca do gol é parede
        if (!band) {
          if (b.x < r) { b.x = r; if (b.vx < 0) { if (rec && b.vx < -120) ev.push([step, 'tabela', -b.vx]); b.vx = -b.vx * PA; } }
          else if (b.x > W - r) { b.x = W - r; if (b.vx > 0) { if (rec && b.vx > 120) ev.push([step, 'tabela', b.vx]); b.vx = -b.vx * PA; } }
        } else {
          if (b.x < -GD + r) { b.x = -GD + r; if (b.vx < 0) { if (rec && b.vx < -120) ev.push([step, 'rede', -b.vx]); b.vx = -b.vx * .3; } }
          else if (b.x > W + GD - r) { b.x = W + GD - r; if (b.vx > 0) { if (rec && b.vx > 120) ev.push([step, 'rede', b.vx]); b.vx = -b.vx * .3; } }
        }
        if (b.x < 0 || b.x > W) { // dentro do gol: as laterais da rede
          if (b.y < GT + r) { b.y = GT + r; if (b.vy < 0) b.vy = -b.vy * .3; }
          else if (b.y > GB - r) { b.y = GB - r; if (b.vy > 0) b.vy = -b.vy * .3; }
        }
        if (b.y < r) { b.y = r; if (b.vy < 0) { if (rec && b.vy < -120) ev.push([step, 'tabela', -b.vy]); b.vy = -b.vy * PA; } }
        else if (b.y > H - r) { b.y = H - r; if (b.vy > 0) { if (rec && b.vy > 120) ev.push([step, 'tabela', b.vy]); b.vy = -b.vy * PA; } }
        for (let q = 0; q < 4; q++) { // traves
          const px = POSTS[q][0], py = POSTS[q][1], dx = b.x - px, dy = b.y - py, d2 = dx * dx + dy * dy, rr = r + RP;
          if (d2 < rr * rr && d2 > 1e-9) {
            const d = Math.sqrt(d2), nx = dx / d, ny = dy / d; b.x = px + nx * rr; b.y = py + ny * rr;
            const vn = b.vx * nx + b.vy * ny; if (vn < 0) { if (rec && vn < -100) ev.push([step, i === 0 ? 'trave' : 'tabela', -vn]); b.vx -= 1.6 * vn * nx; b.vy -= 1.6 * vn * ny; }
          }
        }
      }
      // choques entre botões e bola
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = B[i], b = B[j], dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 < 1e-9) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = rr - d, sm = a.im + b.im;
        a.x -= nx * ov * a.im / sm; a.y -= ny * ov * a.im / sm; b.x += nx * ov * b.im / sm; b.y += ny * ov * b.im / sm;
        const vr = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vr < 0) {
          const e = i === 0 ? .92 : .88, jn = -(1 + e) * vr / sm;
          a.vx -= jn * a.im * nx; a.vy -= jn * a.im * ny; b.vx += jn * b.im * nx; b.vy += jn * b.im * ny;
          if (rec && -vr > 60) ev.push([step, i === 0 ? 'chute' : 'botao', -vr]);
        }
      }
      // cantos arredondados (gelo, oval, rinque): a parede curva rebate na direção do centro do arco
      if (RC) for (let i = 0; i < N; i++) {
        const b = B[i], cx = b.x < RC ? RC : b.x > W - RC ? W - RC : -1, cy = b.y < RC ? RC : b.y > H - RC ? H - RC : -1;
        if (cx < 0 || cy < 0) continue;
        const dx = b.x - cx, dy = b.y - cy, d2 = dx * dx + dy * dy, lim = RC - b.r;
        if (d2 > lim * lim) { const d = Math.sqrt(d2), nx = dx / d, ny = dy / d; b.x = cx + nx * lim; b.y = cy + ny * lim;
          const vn = b.vx * nx + b.vy * ny; if (vn > 0) { if (rec && vn > 120) ev.push([step, 'tabela', vn]); b.vx -= (1 + PA) * vn * nx; b.vy -= (1 + PA) * vn * ny; } }
      }
      // botões nunca ficam dentro do gol (as correções de choque podiam empurrar alguns pixels)
      for (let i = 1; i < N; i++) { const b = B[i]; if (b.x < b.r) { b.x = b.r; if (b.vx < 0) b.vx = -b.vx * PA; } else if (b.x > W - b.r) { b.x = W - b.r; if (b.vx > 0) b.vx = -b.vx * PA; } }
      // atrito
      let moving = false;
      for (let i = 0; i < N; i++) {
        const b = B[i], s2 = b.vx * b.vx + b.vy * b.vy;
        if (s2 < STOP * STOP) { b.vx = 0; b.vy = 0; continue; }
        const sp = Math.sqrt(s2), f = (sp - FR * DT) / sp * (i === 0 ? KB : KD);
        b.vx *= f; b.vy *= f; moving = true;
      }
      if (gol < 0) { const b = B[0]; if (b.x < -RB && b.y > GT && b.y < GB) gol = 1; else if (b.x > W + RB && b.y > GT && b.y < GB) gol = 0; if (gol >= 0 && rec) ev.push([step, 'gol', gol]); }
      if (rec && step % 4 === 0) { const f = new Float32Array(N * 2); for (let i = 0; i < N; i++) { f[i * 2] = B[i].x; f[i * 2 + 1] = B[i].y; } fr.push(f); }
      if (gol >= 0 && ++tail > 100) break;
      if (!moving) break;
    }
    if (rec) { const f = new Float32Array(N * 2); for (let i = 0; i < N; i++) { f[i * 2] = B[i].x; f[i * 2 + 1] = B[i].y; } fr.push(f); }
    return { pos: B.map(b => [b.x, b.y]), gol, steps: step + 1, ev, fr };
  }

  /* ================= ROBÔ ================= */
  function avaliar(e, t, res) {
    if (res.gol === t) return 100000; if (res.gol === 1 - t) return -100000;
    const p = res.pos, bx = p[0][0], by = p[0][1], prog = t === 0 ? bx : W - bx, ownX = t === 0 ? 0 : W;
    let s = prog * .6 - Math.abs(by - H / 2) * (prog > 700 ? .25 : .05);
    // bola perto do gol adversário e no meio vale muito; perto do meu gol é perigo
    if (prog > 820 && by > GT - 40 && by < GB + 40) s += 160;
    if (prog < 220) s -= 220 - prog;
    // quantos dos meus botões estão entre a bola e o meu gol (barreira)
    for (let k = 1; k <= 10; k++) {
      if (team(k) !== t) continue; const x = p[k][0], y = p[k][1];
      const between = t === 0 ? x < bx : x > bx; if (between && Math.abs(y - (by + (H / 2 - by) * .4)) < 120) s += 18;
      if (Math.abs(x - ownX) < 110 && y > GT - 30 && y < GB + 30) s += 25; // alguém guardando o gol
    }
    return s;
  }
  function candidatos(e, t, lvl) {
    const P = e.pos, bx = P[0][0], by = P[0][1], gx = t === 0 ? W + 25 : -25, out = [];
    const alvos = lvl === 'facil' ? [H / 2] : [GT + 28, H / 2, GB - 28];
    const powers = lvl === 'facil' ? [.75, 1] : [.6, .85, 1];
    for (let k = t === 0 ? 1 : 6, end = k + 5; k < end; k++) {
      const x = P[k][0], y = P[k][1];
      for (const ty of alvos) {
        let ux = gx - bx, uy = ty - by; const ul = Math.sqrt(ux * ux + uy * uy); ux /= ul; uy /= ul;
        const ghx = bx - ux * (RD + RB) * .98, ghy = by - uy * (RD + RB) * .98;
        let dx = ghx - x, dy = ghy - y; const dl = Math.sqrt(dx * dx + dy * dy); if (dl < 1) continue; dx /= dl; dy /= dl;
        if (dx * ux + dy * uy < .25) continue; // ângulo de corte impossível
        for (const pw of powers) out.push({ k, dx, dy, pw });
      }
      // empurrar a bola direto (sem mirar no gol), útil para afastar do meu gol
      let dx = bx - x, dy = by - y; const dl = Math.sqrt(dx * dx + dy * dy);
      if (dl > 1) for (const pw of [.7, 1]) out.push({ k, dx: dx / dl, dy: dy / dl, pw });
    }
    if (lvl !== 'facil') { // voltar para defender: botão mais próximo vai para a frente do gol
      const ox = t === 0 ? 70 : W - 70;
      for (let k = t === 0 ? 1 : 6, end = k + 5; k < end; k++) { let dx = ox - P[k][0], dy = H / 2 - P[k][1]; const dl = Math.sqrt(dx * dx + dy * dy); if (dl > 120) out.push({ k, dx: dx / dl, dy: dy / dl, pw: Math.min(1, dl / 1150), def: 1 }); }
    }
    return out;
  }
  const girar = (c, ang) => { const co = Math.cos(ang), si = Math.sin(ang); return { k: c.k, dx: c.dx * co - c.dy * si, dy: c.dx * si + c.dy * co, pw: c.pw }; };
  const toShot = c => ({ a: 'chute', k: c.k, vx: c.dx * c.pw * VMAX, vy: c.dy * c.pw * VMAX });
  function robo(e, i, lvl) {
    const t = i, cs = candidatos(e, t, lvl); if (!cs.length) return toShot({ k: t === 0 ? 3 : 8, dx: t === 0 ? 1 : -1, dy: 0, pw: .5 });
    const noise = { facil: .11, medio: .035, dificil: .012 }[lvl] || .035;
    const scored = cs.map(c => ({ c, s: avaliar(e, t, simular(e.pos, toShot(c), false, e.campo)) })).sort((a, b) => b.s - a.s);
    let pick = scored[0].c;
    if (lvl === 'facil') pick = scored[Math.floor(Math.random() * Math.max(1, Math.ceil(scored.length * .45)))].c;
    else if (lvl === 'dificil') { // olha a resposta do adversário nos 4 melhores lances
      let best = -1e9;
      for (const { c, s } of scored.slice(0, 4)) {
        const r = simular(e.pos, toShot(c), false, e.campo); if (r.gol === t) { pick = c; break; }
        const e2 = { pos: r.pos }; let worst = 0;
        for (const c2 of candidatos(e2, 1 - t, 'facil')) { const r2 = simular(r.pos, toShot(c2), false, e.campo); if (r2.gol === 1 - t) { worst = 1; break; } }
        const v = s - worst * 50000; if (v > best) { best = v; pick = c; }
      }
    }
    return toShot(girar(pick, (Math.random() * 2 - 1) * noise));
  }

  /* ================= DESENHO ================= */
  const CAMPOS = {
    grama: { n: 'Gramado', a: '#2e8f3c', b: '#287f35', l: 'rgba(255,255,255,.75)', out: '#1f3d25' },
    quadra: { n: 'Quadra azul', a: '#2f9fb3', b: '#2a91a3', l: 'rgba(255,255,255,.8)', out: '#16363f' },
    salao: { n: 'Salão (taco)', a: '#c98d4f', b: '#bd8247', l: 'rgba(255,255,255,.85)', out: '#3a2414' },
    varzea: { n: 'Várzea (terra)', a: '#b48550', b: '#a97a47', l: 'rgba(255,246,228,.8)', out: '#3d2a18' },
    praia: { n: 'Praia (areia)', a: '#e8cf94', b: '#e2c787', l: 'rgba(30,110,170,.85)', out: '#2c8fb8' },
    oval: { n: 'Estádio oval (cantos redondos)', a: '#2f9a44', b: '#2a8a3c', l: 'rgba(255,255,255,.8)', out: '#18331f' },
    rinque: { n: 'Rinque de gelo (bem redondo)', a: '#eaf7fc', b: '#e0f2f9', l: 'rgba(200,40,50,.75)', out: '#0f2236' },
    gelo: { n: 'Gelo (desliza!)', a: '#e9f6fb', b: '#dff1f8', l: 'rgba(200,40,50,.75)', out: '#1d3a52' },
    noite: { n: 'Neon (noite)', a: '#141a3a', b: '#111633', l: '#3ff2ff', out: '#07091a' }
  };
  function simbolo(c, s, r, cor) {
    c.save(); c.fillStyle = cor; c.strokeStyle = cor; c.beginPath();
    const P = pts => { pts.forEach(([x, y], k) => k ? c.lineTo(x * r, y * r) : c.moveTo(x * r, y * r)); c.closePath(); c.fill(); };
    if (s === 'estrela') { const pts = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? .42 : 1; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); } P(pts); }
    else if (s === 'raio') P([[.18, -1], [-.58, .14], [-.06, .14], [-.22, 1], [.58, -.2], [.06, -.2]]);
    else if (s === 'coroa') { P([[-.85, .55], [-.85, -.45], [-.42, .02], [0, -.7], [.42, .02], [.85, -.45], [.85, .55]]); }
    else if (s === 'losango') P([[0, -.95], [.68, 0], [0, .95], [-.68, 0]]);
    else if (s === 'escudo') { c.moveTo(-.75 * r, -.8 * r); c.lineTo(.75 * r, -.8 * r); c.lineTo(.75 * r, .05 * r); c.quadraticCurveTo(.7 * r, .7 * r, 0, r); c.quadraticCurveTo(-.7 * r, .7 * r, -.75 * r, .05 * r); c.closePath(); c.fill(); }
    else if (s === 'coracao') { c.moveTo(0, .9 * r); c.bezierCurveTo(-1.2 * r, .05 * r, -.6 * r, -1 * r, 0, -.35 * r); c.bezierCurveTo(.6 * r, -1 * r, 1.2 * r, .05 * r, 0, .9 * r); c.fill(); }
    else if (s === 'chama') { c.moveTo(0, -r); c.bezierCurveTo(.9 * r, -.2 * r, .75 * r, .95 * r, 0, r); c.bezierCurveTo(-.75 * r, .95 * r, -.8 * r, .05 * r, -.2 * r, -.25 * r); c.bezierCurveTo(-.15 * r, .2 * r, .1 * r, .1 * r, 0, -r); c.fill(); }
    else if (s === 'onda') { c.lineWidth = r * .26; c.lineCap = 'round'; for (const y of [-.45, .05, .55]) { c.beginPath(); c.moveTo(-.85 * r, y * r); c.bezierCurveTo(-.4 * r, (y - .35) * r, -.1 * r, (y + .35) * r, .3 * r, y * r); c.quadraticCurveTo(.6 * r, (y - .25) * r, .85 * r, y * r); c.stroke(); } }
    else if (s === 'lua') { c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(r * .45, -r * .2, r * .85, 0, Math.PI * 2); c.fill(); c.globalCompositeOperation = 'source-over'; }
    else if (s === 'bola') { c.lineWidth = r * .14; c.arc(0, 0, r * .9, 0, Math.PI * 2); c.stroke(); const pts = []; for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; pts.push([Math.cos(a) * .38, Math.sin(a) * .38]); } c.beginPath(); P(pts); for (const [x, y] of pts) { c.beginPath(); c.moveTo(x * r, y * r); c.lineTo(x * r * 2.3, y * r * 2.3); c.stroke(); } }
    else if (s === 'alvo') { c.lineWidth = r * .2; for (const rr of [.9, .5]) { c.beginPath(); c.arc(0, 0, r * rr, 0, Math.PI * 2); c.stroke(); } c.beginPath(); c.arc(0, 0, r * .18, 0, Math.PI * 2); c.fill(); }
    else if (s === 'trevo') { for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.arc(Math.cos(a) * r * .38, Math.sin(a) * r * .38, r * .4, 0, Math.PI * 2); c.fill(); } c.fillRect(-r * .06, 0, r * .12, r); }
    else if (s === 'caveira') { c.arc(0, -.12 * r, .78 * r, 0, Math.PI * 2); c.fill(); c.fillRect(-.42 * r, .4 * r, .84 * r, .5 * r); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(-.3 * r, -.12 * r, .2 * r, 0, Math.PI * 2); c.arc(.3 * r, -.12 * r, .2 * r, 0, Math.PI * 2); c.fill(); c.globalCompositeOperation = 'source-over'; }
    c.restore();
  }
  function botaoDraw(c, x, y, r, T, o) {
    o = o || {};
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,.32)'; c.beginPath(); c.ellipse(r * .14, r * .2, r * 1.02, r * .96, 0, 0, Math.PI * 2); c.fill();
    if (o.brilho) { c.strokeStyle = o.brilho; c.lineWidth = r * .22; c.globalAlpha = o.alfa == null ? 1 : o.alfa; c.beginPath(); c.arc(0, 0, r * 1.2, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1; }
    const g = c.createRadialGradient(-r * .35, -r * .4, r * .1, 0, 0, r); g.addColorStop(0, shade(T.a, 40)); g.addColorStop(.7, T.a); g.addColorStop(1, shade(T.a, -45));
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
    c.fillStyle = T.b; c.beginPath(); c.arc(0, 0, r * .72, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = r * .06; c.stroke();
    if (T.s === 'mascote') { // o mascote do site no meio do botão
      if (MASC && MASC.complete && MASC.naturalWidth) { c.save(); c.beginPath(); c.arc(0, 0, r * .7, 0, Math.PI * 2); c.clip(); c.drawImage(MASC, -r * .7, -r * .7, r * 1.4, r * 1.4); c.restore(); }
      else simbolo(c, 'estrela', r * .48, T.a);
    } else simbolo(c, T.s, r * .48, T.a === T.b ? shade(T.a, -60) : T.a);
    const h = c.createRadialGradient(-r * .4, -r * .45, 0, -r * .4, -r * .45, r * .9); h.addColorStop(0, 'rgba(255,255,255,.55)'); h.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = h; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  function shade(hex, amt) { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, v + amt)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
  function bolaDraw(c, x, y, ang) {
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(4, 5, RB, RB * .9, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fbfbfb'; c.beginPath(); c.arc(0, 0, RB, 0, Math.PI * 2); c.fill();
    c.save(); c.beginPath(); c.arc(0, 0, RB, 0, Math.PI * 2); c.clip(); c.rotate(ang); c.fillStyle = '#1b1b1b';
    const pent = (px, py, rr) => { c.beginPath(); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; k ? c.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr) : c.moveTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr); } c.closePath(); c.fill(); };
    pent(0, 0, RB * .38); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5 + Math.PI / 5; pent(Math.cos(a) * RB * 1.02, Math.sin(a) * RB * 1.02, RB * .34); }
    c.restore();
    const h = c.createRadialGradient(-5, -6, 0, -5, -6, RB * 1.3); h.addColorStop(0, 'rgba(255,255,255,.7)'); h.addColorStop(.5, 'rgba(255,255,255,0)'); h.addColorStop(1, 'rgba(0,0,0,.25)');
    c.fillStyle = h; c.beginPath(); c.arc(0, 0, RB, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  const TORCIDA = typeof Image !== 'undefined' ? new Image() : null;
  if (TORCIDA) { TORCIDA.onload = () => { if (typeof window !== 'undefined' && window.__fb) window.__fb.key = null; }; TORCIDA.src = 'torcida.webp'; }
  function campoDraw(c, cp) {
    const C = CAMPOS[cp] || CAMPOS.grama; let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; // textura sempre igual
    c.fillStyle = C.out; c.fillRect(-GD - 60, -60, W + 2 * GD + 120, H + 120);
    if (TORCIDA && TORCIDA.complete && TORCIDA.naturalWidth && cp !== 'praia') { // torcida em volta do campo
      const x0 = -GD - 60, y0 = -60, w = W + 2 * GD + 120, h = H + 120, iw = TORCIDA.naturalWidth, ih = TORCIDA.naturalHeight * .62, sc = Math.max(w / iw, h / ih);
      c.save(); c.globalAlpha = .9; c.drawImage(TORCIDA, 0, 0, iw, ih, x0 + (w - iw * sc) / 2, y0 + (h - ih * sc) / 2, iw * sc, ih * sc); c.globalAlpha = 1;
      c.fillStyle = cp === 'noite' ? 'rgba(5,6,25,.6)' : 'rgba(0,0,0,.28)'; c.fillRect(x0, y0, w, h); c.restore();
    }
    if (cp === 'praia') { c.fillStyle = 'rgba(255,255,255,.25)'; for (let k = 0; k < 40; k++) { c.beginPath(); c.ellipse(-GD - 60 + rnd() * (W + 2 * GD + 120), rnd() < .5 ? -40 + rnd() * 30 : H + 10 + rnd() * 30, 30 + rnd() * 40, 3, 0, 0, Math.PI * 2); c.fill(); } }
    for (const [x, y] of PLACAS) { c.fillStyle = cp === 'noite' ? '#ff3fd2' : '#e9b84a'; c.fillRect(x - 150, y - 13, 300, 26); }
    // piso (nas arenas redondas, recortado com os cantos curvos)
    const RCd = (FIS[cp] || {}).rc || 0, forma = () => { c.beginPath(); if (RCd) { c.moveTo(RCd, 0); c.arcTo(W, 0, W, H, RCd); c.arcTo(W, H, 0, H, RCd); c.arcTo(0, H, 0, 0, RCd); c.arcTo(0, 0, W, 0, RCd); c.closePath(); } else c.rect(0, 0, W, H); };
    if (RCd) { c.save(); c.lineWidth = 26; c.strokeStyle = cp === 'oval' ? '#1f5f2c' : '#f4f8fb'; forma(); c.stroke(); c.lineWidth = 6; c.strokeStyle = cp === 'oval' ? '#e9b84a' : '#f2c230'; c.beginPath(); c.save(); c.translate(0, 0); forma(); c.restore(); c.stroke(); c.restore(); } // muretas
    c.save(); forma(); c.clip();
    if (cp === 'salao') { // tábuas de madeira
      for (let y = 0; y < H; y += 30) for (let x = -(y / 30 % 2) * 60; x < W; x += 120) { c.fillStyle = (Math.floor(x / 120 + y / 30) % 3) ? C.a : C.b; c.fillRect(Math.max(0, x), y, Math.min(120, W - Math.max(0, x)), 30); c.strokeStyle = 'rgba(80,40,10,.25)'; c.lineWidth = 1.5; c.strokeRect(Math.max(0, x), y, Math.min(120, W - Math.max(0, x)), 30); }
    } else if (cp === 'gelo' || cp === 'rinque') {
      const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#f4fbfe'); g.addColorStop(.5, '#dcf0f8'); g.addColorStop(1, '#eef8fc'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.strokeStyle = 'rgba(120,170,200,.35)'; c.lineWidth = 1.2; for (let k = 0; k < 70; k++) { const x = rnd() * W, y = rnd() * H, a = rnd() * 6.28, l = 20 + rnd() * 70; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * .5 + 8, y + Math.sin(a) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } // riscos de patins
      c.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 6; k++) { c.beginPath(); c.ellipse(rnd() * W, rnd() * H, 90, 12, -.5, 0, Math.PI * 2); c.fill(); } // brilho
    } else if (cp === 'praia' || cp === 'varzea') {
      c.fillStyle = C.a; c.fillRect(0, 0, W, H);
      for (let k = 0; k < 900; k++) { c.fillStyle = rnd() < .5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.12)'; c.beginPath(); c.arc(rnd() * W, rnd() * H, 1 + rnd() * 2.5, 0, Math.PI * 2); c.fill(); }
      if (cp === 'varzea') for (let k = 0; k < 9; k++) { c.fillStyle = 'rgba(70,120,40,.35)'; c.beginPath(); c.ellipse(rnd() * W, rnd() < .5 ? rnd() * 60 : H - rnd() * 60, 30 + rnd() * 40, 12 + rnd() * 10, rnd(), 0, Math.PI * 2); c.fill(); } // tufos de mato
    } else for (let k = 0; k < 10; k++) { c.fillStyle = k % 2 ? C.a : C.b; c.fillRect(k * W / 10, 0, W / 10, H); }
    c.restore();
    // linhas
    c.save();
    if (cp === 'noite') { c.shadowColor = C.l; c.shadowBlur = 14; }
    c.strokeStyle = C.l; c.fillStyle = C.l; c.lineWidth = cp === 'praia' ? 6 : 4;
    if (RCd) { c.save(); c.translate(W / 2, H / 2); c.scale((W - 8) / W, (H - 8) / H); c.translate(-W / 2, -H / 2); forma(); c.restore(); c.stroke(); } else c.strokeRect(2, 2, W - 4, H - 4);
    if (cp === 'gelo' || cp === 'rinque') { c.strokeStyle = 'rgba(40,90,200,.6)'; for (const x of [W / 3, W * 2 / 3]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } c.strokeStyle = C.l; } // linhas azuis do hóquei
    c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.stroke();
    c.beginPath(); c.arc(W / 2, H / 2, 90, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(W / 2, H / 2, 6, 0, Math.PI * 2); c.fill();
    for (const s of [0, 1]) {
      const x0 = s ? W : 0, d = s ? -1 : 1;
      if (cp === 'noite') c.strokeStyle = s ? '#ff3fd2' : '#3ff2ff', c.shadowColor = c.strokeStyle;
      c.strokeRect(Math.min(x0, x0 + d * 150), 140, 150, 320); c.strokeRect(Math.min(x0, x0 + d * 55), 230, 55, 140);
      c.beginPath(); c.arc(x0 + d * 110, H / 2, 6, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x0 + d * 110, H / 2, 85, s ? Math.PI - .93 : -.93, s ? Math.PI + .93 : .93); c.stroke();
    }
    c.restore();
    for (const s of [0, 1]) { // gols com rede
      const x0 = s ? W : 0, gx = s ? W : -GD;
      c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(gx, GT, GD, GB - GT);
      c.save(); c.beginPath(); c.rect(gx, GT, GD, GB - GT); c.clip(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.5;
      for (let k = -200; k < 260; k += 12) { c.beginPath(); c.moveTo(gx + k, GT); c.lineTo(gx + k + 200, GB); c.stroke(); c.beginPath(); c.moveTo(gx + k + 200, GT); c.lineTo(gx + k, GB); c.stroke(); }
      c.restore();
      c.strokeStyle = cp === 'gelo' || cp === 'rinque' ? '#d23a3a' : '#f4f4f4'; c.lineWidth = 6; c.beginPath(); c.moveTo(x0, GT); c.lineTo(s ? W + GD : -GD, GT); c.lineTo(s ? W + GD : -GD, GB); c.lineTo(x0, GB); c.stroke();
      c.fillStyle = cp === 'gelo' || cp === 'rinque' ? '#d23a3a' : '#ffffff'; for (const y of [GT, GB]) { c.beginPath(); c.arc(x0, y, RP + 1, 0, Math.PI * 2); c.fill(); }
    }
  }

  const PLACAS = [[250, -22], [750, -22], [250, H + 22], [750, H + 22]];
  const emblemaURL = (() => { const cache = {}; return t => { const T = getT(t), key = JSON.stringify(T); if (cache[key]) return cache[key]; if (typeof document === 'undefined') return ''; const cv = document.createElement('canvas'); cv.width = cv.height = 96; const c = cv.getContext('2d'); botaoDraw(c, 46, 46, 40, T); const u = cv.toDataURL(); if (T.s !== 'mascote' || (MASC && MASC.complete && MASC.naturalWidth)) cache[key] = u; return u; }; })();

  /* ================= REGRAS ================= */
  function reiniciar(e, quem) { e.atKick = true; e.pos = kickoff(e.forms); e.turn = quem; e.phase = 'mira'; e.deadline = Date.now() + e.limite * 1000; }
  Mesa.iniciar({
    id: 'botao', titulo: 'Futebol de Botão', prefixo: 'botao-budegames-', somInicio: 'apito', fimEspera: 2800, semCaber: true,
    descricao: 'Mire, puxe e solte: cinco botões de cada lado, uma bola e muita tabela. Quem fizer os gols primeiro leva.',
    cores: ['#d63a2f', '#2766d1'], lugares: { min: 2, max: 2 },
    robos: ['Craque Zé', 'Dona Neném', 'Tião Canela'],
    roboDelay: lvl => lvl === 'facil' ? 900 : 1200,
    config: [
      { k: 'meta', label: 'Vence quem fizer', opcoes: [[2, '2 gols'], [3, '3 gols'], [5, '5 gols'], [1, '1 gol (morte súbita)']], padrao: 2 },
      { k: 'limite', label: 'Tempo para chutar', opcoes: [[15, '15 segundos'], [25, '25 segundos'], [8, '8 segundos (rápido)'], [0, 'Sem limite']], padrao: 15 },
      { k: 'campo', label: 'Arena', opcoes: Object.keys(CAMPOS).map(k => [k, CAMPOS[k].n]).concat([['sorteio', 'Sortear a arena']]), padrao: 'grama' }
    ],
    regras: `<li>Cada time tem 5 botões. Na sua vez, <b>toque num botão seu, puxe para trás e solte</b>: ele sai na direção contrária, como um estilingue. Quanto mais puxar, mais forte.</li>
      <li>A vez passa a cada chute. Use os botões para empurrar a bola, tabelar nas paredes e fechar o seu gol.</li>
      <li>Gol vale quando a bola entra inteira. Depois do gol, os times voltam para a formação e quem sofreu dá a saída.</li>
      <li>Se o tempo acabar antes do chute, você perde a vez.</li>
      <li>Botões não entram no gol: só a bola.</li>
      <li>Cada arena joga diferente: no <b>gelo</b> tudo desliza e quica mais, na <b>areia</b> a bola para rápido, na terra o atrito é maior.</li>
      <li>Em <b>Time e botões</b> você escolhe um time pronto (tem até o do mascote do Budegames) ou monta o seu: cores, símbolo e nome. A <b>formação</b> (as 13 do Soccer Stars) muda na hora antes do primeiro chute da saída; depois, vale na próxima saída.</li>`,
    capa: `<div class="fbcap"><span class="fbf"></span><span class="fbd r" style="--x:22%;--y:30%"></span><span class="fbd r" style="--x:22%;--y:70%"></span><span class="fbd r" style="--x:40%;--y:50%"></span><span class="fbd b" style="--x:62%;--y:32%"></span><span class="fbd b" style="--x:66%;--y:68%"></span><span class="fbd b" style="--x:80%;--y:50%"></span><span class="fbball"></span></div>`,
    novo(cfg, n, prev) {
      const e = { meta: +cfg.meta || 2, limite: cfg.limite === undefined ? 15 : +cfg.limite, campo: cfg.campo === 'sorteio' ? Object.keys(CAMPOS)[Math.floor(Math.random() * Object.keys(CAMPOS).length)] : CAMPOS[cfg.campo] ? cfg.campo : 'grama', score: [0, 0], seq: 0, shots: 0,
        teams: prev ? prev.teams.slice() : [0, 1], forms: prev ? prev.forms.slice() : ['teia', 'teia'], shot: null, from: null, last: null, gol: null, golSeq: 0 };
      reiniciar(e, prev ? 1 - prev.kick0 : 0); e.kick0 = e.turn; return e;
    },
    vez: e => e.phase === 'mira' ? [e.turn] : [],
    tick(e) {
      if (e.phase === 'rola') return e.animMs + 350;
      if (e.phase === 'gol') return 2600;
      if (e.phase === 'mira' && e.limite > 0) return Math.max(1, e.deadline - Date.now());
      return 0;
    },
    passo(e) {
      if (e.phase === 'rola') {
        if (e.pend !== null && e.pend !== undefined) { e.score[e.pend] += 1; e.gol = { t: e.pend, seq: ++e.golSeq }; e.conc = 1 - e.pend; e.pend = null; e.phase = e.score[e.gol.t] >= e.meta || e.shots >= 400 ? 'over' : 'gol'; }
        else if (e.shots >= 400) e.phase = 'over';
        else { e.turn = 1 - e.turn; e.phase = 'mira'; e.deadline = Date.now() + e.limite * 1000; }
      } else if (e.phase === 'gol') { reiniciar(e, e.conc); e.kickSeq = (e.kickSeq || 0) + 1; }
      else if (e.phase === 'mira') { e.turn = 1 - e.turn; e.deadline = Date.now() + e.limite * 1000; e.timeout = (e.timeout || 0) + 1; }
      e.seq++;
    },
    agir(e, i, m) {
      if (e.phase === 'over') return 'A partida acabou.';
      if (!m || typeof m !== 'object') return 'Jogada inválida.';
      if (m.a === 'time') { const t = m.t | 0; if (!(t >= 0 && t < TIMES.length) || m.t !== t) return 'Time inválido.'; if (e.teams[1 - i] === t) return 'Esse time já está do outro lado.'; e.teams[i] = t; e.seq++; return; }
      if (m.a === 'meu') { // botão personalizado
        const a = String(m.c1 || ''), b = String(m.c2 || ''), sy = String(m.s || ''), nm = String(m.n || 'Meu time').replace(/[<>&"']/g, '').trim().slice(0, 16) || 'Meu time';
        if (!PALETA.includes(a) || !PALETA.includes(b) || !SIMBOLOS.includes(sy)) return 'Escolha cores e símbolo da lista.';
        e.teams[i] = { n: nm, a, b, s: sy }; e.seq++; return;
      }
      if (m.a === 'form') { if (!FORMS[m.f]) return 'Formação inválida.'; e.forms[i] = m.f; if (e.atKick && e.phase === 'mira') { const k0 = kickoff(e.forms); for (let k = 1; k <= 10; k++) if (team(k) === i) e.pos[k] = k0[k]; } e.seq++; return; } // antes do primeiro chute da saída, já muda em campo
      if (m.a !== 'chute') return 'Jogada inválida.';
      if (e.phase !== 'mira') return 'Espere a bola parar.';
      if (i !== e.turn) return 'Não é a sua vez.';
      const k = m.k, vx = +m.vx, vy = +m.vy;
      if (!Number.isInteger(k) || team(k) !== i) return 'Escolha um botão do seu time.';
      if (!isFinite(vx) || !isFinite(vy)) return 'Chute inválido.';
      const sp2 = vx * vx + vy * vy; if (sp2 > VMAX * VMAX * 1.0001) return 'Forte demais.'; if (sp2 < 25 * 25) return 'Puxe um pouco mais.';
      const shot = { k, vx, vy }, r = simular(e.pos, shot, false, e.campo);
      e.atKick = false; e.from = e.pos; e.pos = r.pos; e.shot = shot; e.shotSeq = (e.shotSeq || 0) + 1; e.shooter = i; e.animMs = Math.round(r.steps * DT * 1000);
      e.pend = r.gol >= 0 ? r.gol : null; e.phase = 'rola'; e.shots++; e.seq++;
    },
    visao(e) {
      return { pos: e.pos, from: e.from, shot: e.shot, shotSeq: e.shotSeq || 0, shooter: e.shooter, score: e.score, turn: e.turn, phase: e.phase, meta: e.meta, limite: e.limite, campo: e.campo,
        atKick: !!e.atKick, left: e.phase === 'mira' && e.limite > 0 ? Math.max(0, e.deadline - Date.now()) : 0, teams: e.teams, forms: e.forms, gol: e.gol, seq: e.seq, kickSeq: e.kickSeq || 0, timeout: e.timeout || 0 };
    },
    fim(e) { if (e.phase !== 'over') return null; if (e.score[0] === e.score[1]) return { vencedores: [], empate: true, texto: `Empate em ${e.score[0]} a ${e.score[1]}.` }; const w = e.score[0] > e.score[1] ? 0 : 1; return { vencedores: [w], texto: `{n${w}} venceu por ${e.score[w]} a ${e.score[1 - w]}!` }; },
    robo,
    status(v, i, ns) {
      if (v.phase === 'over') return 'Fim de jogo';
      if (v.phase === 'gol') return `GOOOL de ${ns[v.gol.t]}!`;
      if (v.phase === 'rola') return 'A bola está rolando...';
      return v.turn === i ? 'Sua vez: puxe um botão seu e solte' : `Vez de ${ns[v.turn]}`;
    },
    extraChip: (v, i) => ` <b style="font-family:'Barlow Condensed';font-size:18px;margin-left:4px">${v.score[i]}</b>`,
    desenhar(el, v, ctx) { desenhar(el, v, ctx); }
  });

  /* ================= TELA ================= */
  const X0 = -GD - 30, X1 = W + GD + 30, Y0 = -36, Y1 = H + 36, WX = X1 - X0, WY = Y1 - Y0;
  function desenhar(el, v, ctx) {
    let S = el._fb;
    if (!S || !el.contains(S.root)) S = el._fb = montar(el, ctx);
    S.v = v; S.ctx = ctx;
    const me = ctx.gi, myT = me >= 0 ? me : 0;
    S.flip = myT === 1;
    // placar
    const nm = t => ctx.esc(ctx.nomes[t] || '');
    S.top.innerHTML = [0, 1].map(t => `<div class="fbside s${t} ${v.turn === t && v.phase === 'mira' ? 'on' : ''}"><img src="${emblemaURL(v.teams[t])}" alt=""><div><b>${nm(t)}</b><small>${getT(v.teams[t]).n}</small></div><span class="fbsc">${v.score[t]}</span></div>`).join(`<div class="fbmid"><span>até ${v.meta} gol${v.meta > 1 ? 's' : ''}</span><i class="fbtime"><i></i></i></div>`);
    S.bar.innerHTML = (me >= 0 ? `<button class="btn sm" data-fb="time"><i class="fa-solid fa-shirt"></i> Time e botões</button><button class="fbfb" data-fb="form" title="Trocar formação">${svgForm(FORMS[v.forms[me]] || FORMS.teia)}<span>${(FORMS[v.forms[me]] || FORMS.teia).n}</span></button>` : '') + `<button class="btn sm" data-fb="vol"><i class="fa-solid fa-sliders"></i> Volume</button><span class="mute fbdica">${v.phase === 'mira' ? (v.turn === me ? 'Toque num botão seu, puxe para trás e solte.' : 'Esperando o chute...') : v.phase === 'rola' ? 'Bola rolando...' : ''}${v.campo === 'gelo' || v.campo === 'rinque' ? ' · gelo: tudo desliza!' : v.campo === 'praia' ? ' · areia: a bola para rápido' : ''}</span>`;
    const fb2 = S.bar.querySelector('[data-fb=form]'); if (fb2) fb2.onclick = () => { abrirTimes(S); setTimeout(() => { const f = S.picker.querySelector('.fbforms'); if (f) f.scrollIntoView({ block: 'center' }); }, 30); };
    const vb = S.bar.querySelector('[data-fb=vol]'); if (vb) vb.onclick = () => abrirVolume(S);
    const tb = S.bar.querySelector('[data-fb=time]'); if (tb) tb.onclick = () => abrirTimes(S);
    // temporizador
    if (S.lastTurnKey !== v.seq + ':' + v.turn) { S.lastTurnKey = v.seq + ':' + v.turn; S.turnEnd = v.left ? performance.now() + v.left : 0; S.turnTotal = v.limite * 1000; }
    // nova jogada para animar
    const A = ctx.anterior;
    if (v.shot && v.shotSeq !== S.animSeq && v.from) {
      S.animSeq = v.shotSeq;
      if (A && A.shotSeq !== v.shotSeq) { const r = simular(v.from, v.shot, true, v.campo); S.anim = { fr: r.fr, ev: r.ev, t0: performance.now(), done: 0, seq: v.shotSeq }; S.golAt = 0; S.uh = false; ctx.som('botao', { vol: .4 + Math.min(1, Math.sqrt(v.shot.vx * v.shot.vx + v.shot.vy * v.shot.vy) / VMAX) * .6 }); }
    }
    if (A && v.gol && (!A.gol || A.gol.seq !== v.gol.seq) && !S.anim && S.golShown !== v.shotSeq) { S.golT = v.gol.t; S.golShown = v.shotSeq; mostraGol(S); } // (se a animação não mostrou)
    if (A && A.kickSeq !== v.kickSeq) ctx.som('apito');
    if (A && A.timeout !== v.timeout && A.turn === me) ctx.toast('Acabou o tempo: perdeu a vez.');
    if (S.picker && !S.picker.hidden) preencherTimes(S);
    S.dirty = true;
  }
  function montar(el, ctx) {
    el.innerHTML = `<div class="fb"><div class="fbtop"></div><div class="fbwrap"><canvas></canvas><div class="fbgol" hidden><span>GOL!</span><small></small></div></div><div class="fbbar"></div>
      <div class="fbpick" hidden><div class="fbpcard"><h3>Times prontos</h3><div class="fbteams"></div><h3>Monte o seu botão</h3><div class="fbmeu"></div><h3>Formação <small class="mute">(antes do 1º chute muda na hora; depois, na próxima saída)</small></h3><div class="fbforms"></div><button class="btn gold" data-fb="ok">Pronto</button></div></div>
      <div class="fbpick fbvolp" hidden><div class="fbpcard"><h3><i class="fa-solid fa-sliders"></i> Volume</h3><div class="fbvol"></div><button class="btn gold" data-fb="okv">Pronto</button></div></div></div>`;
    const S = { root: el.firstChild, cv: el.querySelector('canvas'), top: el.querySelector('.fbtop'), bar: el.querySelector('.fbbar'), golEl: el.querySelector('.fbgol'), picker: el.querySelector('.fbpick:not(.fbvolp)'), wrap: el.querySelector('.fbwrap'), dirty: true, drag: null };
    S.c = S.cv.getContext('2d'); S.bg = document.createElement('canvas');
    S.picker.querySelector('[data-fb=ok]').onclick = () => S.picker.hidden = true;
    S.volEl = el.querySelector('.fbvolp'); S.volEl.querySelector('[data-fb=okv]').onclick = () => S.volEl.hidden = true; S.volEl.onclick = ev => { if (ev.target === S.volEl) S.volEl.hidden = true; };
    S.picker.onclick = ev => { if (ev.target === S.picker) S.picker.hidden = true; };
    // mira com o dedo / mouse
    const toWorld = ev => { const r = S.cv.getBoundingClientRect(), p = S.inv.transformPoint(new DOMPoint((ev.clientX - r.left) * S.dpr, (ev.clientY - r.top) * S.dpr)); return [p.x, p.y]; };
    S.toScreen = (x, y) => { const r = S.cv.getBoundingClientRect(), p = S.m.transformPoint(new DOMPoint(x, y)); return [r.left + p.x / S.dpr, r.top + p.y / S.dpr]; };
    const podeChutar = () => { const v = S.v; return v && v.phase === 'mira' && v.turn === S.ctx.gi && !S.anim; };
    S.cv.addEventListener('pointerdown', ev => {
      if (!S.m) return; const [x, y] = toWorld(ev), v = S.v;
      if (!podeChutar()) { if (v && v.phase === 'mira' && v.turn !== S.ctx.gi && S.ctx.gi >= 0) S.ctx.toast('Aguarde a sua vez.'); return; }
      let best = -1, bd = 1e9; for (let k = 1; k <= 10; k++) { if (team(k) !== S.ctx.gi) continue; const dx = v.pos[k][0] - x, dy = v.pos[k][1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = k; } }
      if (best < 0 || bd > (RD * 2.1) * (RD * 2.1)) return;
      S.drag = { k: best, x, y, id: ev.pointerId }; S.cv.setPointerCapture(ev.pointerId); S.dirty = true; ev.preventDefault();
    });
    S.cv.addEventListener('pointermove', ev => { if (!S.drag || ev.pointerId !== S.drag.id) return; const [x, y] = toWorld(ev); S.drag.x = x; S.drag.y = y; S.dirty = true; });
    const solta = ev => {
      if (!S.drag || ev.pointerId !== S.drag.id) return; const d = S.drag; S.drag = null; S.dirty = true;
      const a = mira(S, d); if (!a || a.pw < .06 || !podeChutar()) return;
      S.ctx.enviar({ a: 'chute', k: d.k, vx: a.dx * a.pw * VMAX, vy: a.dy * a.pw * VMAX });
    };
    S.cv.addEventListener('pointerup', solta); S.cv.addEventListener('pointercancel', ev => { if (S.drag && ev.pointerId === S.drag.id) { S.drag = null; S.dirty = true; } });
    S.cv.style.touchAction = 'none';
    const loop = () => { if (!S.root.isConnected) return; frame(S); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    window.__fb = S; // usado pelos testes automáticos
    return S;
  }
  function mira(S, d) {
    const v = S.v, bx = v.pos[d.k][0], by = v.pos[d.k][1]; let dx = bx - d.x, dy = by - d.y; const dl = Math.sqrt(dx * dx + dy * dy);
    if (dl < 1) return null; const pw = Math.max(0, Math.min(1, (dl - RD * .5) / (RD * 4.6))); return { dx: dx / dl, dy: dy / dl, pw };
  }
  const svgForm = F => `<svg viewBox="0 0 60 40"><rect x="1" y="1" width="58" height="38" rx="3"/>${F.p.map(([x, y]) => `<circle cx="${(x / (W / 2) * 56 + 2).toFixed(1)}" cy="${(y / H * 36 + 2).toFixed(1)}" r="3.4"/>`).join('')}</svg>`;
  // volume dos efeitos e da música (vale para o site inteiro e fica salvo)
  function abrirVolume(S) {
    const P = S.volEl; P.hidden = false; const SN = typeof Sons !== 'undefined' ? Sons : null; if (!SN) return;
    const ef = Math.round(SN.volume() * 100), mu = SN.volumeMusica ? Math.round(SN.volumeMusica() * 100) : 0;
    P.querySelector('.fbvol').innerHTML = `<label><span><i class="fa-solid fa-volume-high"></i> Efeitos <b>${ef}%</b></span><input type="range" min="0" max="100" value="${ef}" data-v="ef"></label>` +
      (SN.volumeMusica ? `<label><span><i class="fa-solid fa-music"></i> Música <b>${mu}%</b></span><input type="range" min="0" max="100" value="${mu}" data-v="mu"></label>` : '') +
      `<label class="fbchk"><input type="checkbox" data-v="mudo" ${SN.mudo() ? '' : 'checked'}> Som ligado</label>` + (SN.setMusica ? `<label class="fbchk"><input type="checkbox" data-v="mus" ${SN.musica() ? 'checked' : ''}> Música ligada</label>` : '');
    P.querySelectorAll('input').forEach(inp => inp.oninput = () => {
      const k = inp.dataset.v;
      if (k === 'ef') { SN.volume(inp.value / 100); inp.previousElementSibling.querySelector('b').textContent = inp.value + '%'; clearTimeout(P._t); P._t = setTimeout(() => SN.tocar('chute'), 120); }
      else if (k === 'mu') { SN.volumeMusica(inp.value / 100); inp.previousElementSibling.querySelector('b').textContent = inp.value + '%'; }
      else if (k === 'mudo') SN.setMudo(!inp.checked); else if (k === 'mus') SN.setMusica(inp.checked);
    });
  }
  function abrirTimes(S) { S.picker.hidden = false; preencherTimes(S); }
  function preencherTimes(S) {
    const v = S.v, me = S.ctx.gi; if (me < 0) return;
    const P = S.picker, st = S.meu || (S.meu = (() => { const T = getT(v.teams[me]); return { c1: PALETA.includes(T.a) ? T.a : PALETA[0], c2: PALETA.includes(T.b) ? T.b : '#ffffff', s: T.s, n: typeof v.teams[me] === 'object' ? T.n : 'Meu time' }; })());
    const mine = v.teams[me], other = v.teams[1 - me];
    P.querySelector('.fbteams').innerHTML = TIMES.map((T, t) => `<button class="fbteam ${mine === t ? 'on' : ''}" data-t="${t}" ${other === t ? 'disabled title="Time do adversário"' : ''}><img src="${emblemaURL(t)}" alt=""><span>${T.n}</span></button>`).join('');
    const prev = { n: st.n, a: st.c1, b: st.c2, s: st.s };
    P.querySelector('.fbmeu').innerHTML = `<div class="fbmeuprev"><img src="${emblemaURL(prev)}" alt=""><input type="text" maxlength="16" value="${S.ctx.esc(st.n)}" aria-label="Nome do time" id="fbNome"></div>
      <div><small>Cor de fora</small><div class="fbcores">${PALETA.map(c => `<button class="fbcor ${st.c1 === c ? 'on' : ''}" data-c1="${c}" style="background:${c}" aria-label="cor ${c}"></button>`).join('')}</div></div>
      <div><small>Cor de dentro</small><div class="fbcores">${PALETA.map(c => `<button class="fbcor ${st.c2 === c ? 'on' : ''}" data-c2="${c}" style="background:${c}" aria-label="cor ${c}"></button>`).join('')}</div></div>
      <div><small>Símbolo</small><div class="fbsims">${SIMBOLOS.map(y => `<button class="fbsim ${st.s === y ? 'on' : ''}" data-s="${y}" title="${y === 'mascote' ? 'Mascote do Budegames' : y}"><img src="${emblemaURL({ n: '', a: st.c1, b: st.c2, s: y })}" alt="${y}"></button>`).join('')}</div></div>
      <button class="btn gold" data-meu><i class="fa-solid fa-check"></i> Usar este botão</button>`;
    const re = () => preencherTimes(S);
    P.querySelectorAll('[data-c1]').forEach(b => b.onclick = () => { st.c1 = b.dataset.c1; re(); });
    P.querySelectorAll('[data-c2]').forEach(b => b.onclick = () => { st.c2 = b.dataset.c2; re(); });
    P.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { st.s = b.dataset.s; re(); });
    const nm = P.querySelector('#fbNome'); nm.oninput = () => { st.n = nm.value; };
    P.querySelector('[data-meu]').onclick = () => { S.ctx.som('clique'); S.ctx.enviar({ a: 'meu', c1: st.c1, c2: st.c2, s: st.s, n: st.n }); };
    P.querySelector('.fbforms').innerHTML = Object.entries(FORMS).map(([k, F]) => `<button class="fbform ${v.forms[me] === k ? 'on' : ''}" data-f="${k}">${svgForm(F)}<span>${F.n}</span></button>`).join('');
    P.querySelectorAll('.fbteam').forEach(b => b.onclick = () => { S.ctx.som('clique'); S.ctx.enviar({ a: 'time', t: +b.dataset.t }); });
    P.querySelectorAll('.fbform').forEach(b => b.onclick = () => { S.ctx.som('clique'); S.ctx.enviar({ a: 'form', f: b.dataset.f }); });
  }

  function mostraGol(S) {
    const v = S.v, g = S.golEl; g.hidden = false; g.querySelector('small').textContent = S.ctx.nomes[S.golT] || '';
    g.classList.remove('go'); void g.offsetWidth; g.classList.add('go'); S.ctx.som('gol');
    clearTimeout(S.golT2); S.golT2 = setTimeout(() => g.hidden = true, 2300);
  }
  function layout(S) {
    { // o campo ocupa o que sobra da tela, sem precisar rolar
      const t = S.wrap.getBoundingClientRect().top + (window.scrollY || 0), ac = document.getElementById('mActs'), bh = S.bar.offsetHeight + 14 + (ac && ac.offsetHeight ? ac.offsetHeight + 12 : 0), livre = Math.max(260, Math.min(760, innerHeight - t - bh - 10));
      if (Math.abs(S.wrap.offsetHeight - livre) > 2) S.wrap.style.height = livre + 'px';
    }
    const r = S.wrap.getBoundingClientRect(), cw = Math.max(50, r.width), ch = Math.max(50, r.height), dpr = Math.min(2, devicePixelRatio || 1);
    const key = [cw, ch, dpr, S.flip, S.v.campo].join();
    if (S.key === key) return; S.key = key; S.dpr = dpr;
    S.cv.width = Math.round(cw * dpr); S.cv.height = Math.round(ch * dpr); S.cv.style.width = cw + 'px'; S.cv.style.height = ch + 'px';
    const scL = Math.min(cw / WX, ch / WY), scP = Math.min(cw / WY, ch / WX), port = scP > scL * 1.15, sc = (port ? scP : scL) * dpr;
    const fu = S.flip ? -1 : 1, cu = S.flip ? W : 0, fv = S.flip ? -1 : 1, cv = S.flip ? H : 0, CW = cw * dpr, CH = ch * dpr;
    let m;
    if (!port) { const tx = (CW - sc * WX) / 2 - sc * X0, ty = (CH - sc * WY) / 2 - sc * Y0; m = new DOMMatrix([sc * fu, 0, 0, sc * fv, sc * cu + tx, sc * cv + ty]); }
    else { const tx = (CW - sc * WY) / 2 - sc * Y0, ty = (CH - sc * WX) / 2 + sc * X1; m = new DOMMatrix([0, -sc * fu, sc * fv, 0, sc * cv + tx, -sc * cu + ty]); }
    S.m = m; S.inv = m.inverse(); S.port = port; S.sc = sc;
    S.bg.width = S.cv.width; S.bg.height = S.cv.height; const b = S.bg.getContext('2d'); b.setTransform(m); campoDraw(b, S.v.campo);
    // o texto das placas é escrito na orientação da tela (nunca de cabeça para baixo)
    let ang = Math.atan2(m.b, m.a); if (ang > Math.PI / 2 + .01) ang -= Math.PI; if (ang < -Math.PI / 2 + .01) ang += Math.PI;
    b.font = `800 ${Math.round(22 * sc)}px "Barlow Condensed", sans-serif`; b.textAlign = 'center'; b.textBaseline = 'middle'; b.fillStyle = '#2a1a04';
    for (const [x, y] of PLACAS) { const p = m.transformPoint(new DOMPoint(x, y)); b.setTransform(1, 0, 0, 1, p.x, p.y); b.rotate(ang); b.fillText('BUDEGAMES', 0, sc); }
  }
  function frame(S) {
    const v = S.v; if (!v) return;
    layout(S);
    let P = v.pos, ang = S.ballAng || 0;
    if (S.anim) {
      const A = S.anim, idx = Math.floor((performance.now() - A.t0) / (1000 / 60));
      // sons do que aconteceu até este quadro
      while (A.done < A.ev.length && A.ev[A.done][0] / 4 <= idx) { const [, k, val] = A.ev[A.done++]; const vol = Math.min(1, val / 1800);
        if (k === 'gol') { S.golAt = performance.now(); S.golT = val; } else if (k === 'trave') S.uh = true;
        else if (k === 'rede') S.ctx.som('tabela', { vol: .3 * vol + .1 }); else S.ctx.som(k, { vol: .15 + vol * .85 }); }
      if (idx >= A.fr.length - 1) { S.anim = null; S.lastBall = null; if (S.golAt) { S.golShown = A.seq; mostraGol(S); S.golAt = 0; } else if (S.uh) S.ctx.som('uh'); } // bola na trave: "uuuh" da torcida
      else { const f = A.fr[idx]; P = []; for (let i = 0; i < 11; i++) P.push([f[i * 2], f[i * 2 + 1]]);
        if (S.lastBall) { const dx = P[0][0] - S.lastBall[0], dy = P[0][1] - S.lastBall[1]; ang += Math.sqrt(dx * dx + dy * dy) / RB * .5; } S.lastBall = P[0]; S.ballAng = ang; }
      S.dirty = true;
    }
    const now = performance.now(), my = v.phase === 'mira' && v.turn === S.ctx.gi && !S.anim;
    // barra do tempo
    const tf = S.top.querySelector('.fbtime > i');
    if (tf) { const left = S.turnEnd ? Math.max(0, S.turnEnd - now) : 0; tf.style.width = (S.turnEnd && v.phase === 'mira' ? left / S.turnTotal * 100 : 0) + '%'; tf.parentElement.classList.toggle('low', left < 4000 && left > 0);
      if (my && S.turnEnd) { const sec = Math.ceil(left / 1000); if (sec <= 3 && sec > 0 && sec !== S.ticSec) { S.ticSec = sec; S.ctx.som('tic'); } } }
    if (!S.dirty && !my) return; S.dirty = false;
    const c = S.c; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = (CAMPOS[v.campo] || CAMPOS.grama).out; c.fillRect(0, 0, S.cv.width, S.cv.height); c.drawImage(S.bg, 0, 0); /* limpa a tela toda (a mira não deixa rastro fora do campo) */ c.setTransform(S.m);
    const pulse = .55 + .45 * Math.sin(now / 220);
    for (let k = 1; k <= 10; k++) {
      const t = team(k), on = my && t === S.ctx.gi;
      botaoDraw(c, P[k][0], P[k][1], RD, getT(v.teams[t]), on ? { brilho: S.drag && S.drag.k === k ? '#ffe680' : '#fff6c2', alfa: S.drag && S.drag.k === k ? 1 : pulse } : null);
    }
    bolaDraw(c, P[0][0], P[0][1], ang);
    if (S.drag && my) {
      const a = mira(S, S.drag), k = S.drag.k, x = P[k][0], y = P[k][1];
      if (a) {
        const col = a.pw < .5 ? '#7cf29a' : a.pw < .85 ? '#ffd24a' : '#ff6a4a', len = 70 + a.pw * 330;
        c.save(); c.lineCap = 'round';
        c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 5; c.setLineDash([2, 14]); c.beginPath(); c.moveTo(x + a.dx * (RD + 8), y + a.dy * (RD + 8)); c.lineTo(x + a.dx * (RD + len), y + a.dy * (RD + len)); c.stroke(); c.setLineDash([]);
        const hx = x + a.dx * (RD + len), hy = y + a.dy * (RD + len), px = -a.dy, py = a.dx; c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.moveTo(hx + a.dx * 18, hy + a.dy * 18); c.lineTo(hx + px * 11, hy + py * 11); c.lineTo(hx - px * 11, hy - py * 11); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 10; c.beginPath(); c.arc(x, y, RD + 12, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = col; c.lineWidth = 7; c.beginPath(); const a0 = Math.atan2(-a.dy, -a.dx); c.arc(x, y, RD + 12, a0 - Math.PI * a.pw, a0 + Math.PI * a.pw); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(S.drag.x, S.drag.y); c.stroke();
        c.restore();
      }
    }
  }
  if (typeof window !== 'undefined') window.__botao = { simular, kickoff, FORMS, TIMES, VMAX, team, robo };
})();
