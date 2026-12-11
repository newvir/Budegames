/* Budegames · sonoplastia
   Sons gravados (comum/sons/), música de fundo de cada jogo (comum/musica/) e, como reserva, sons sintetizados na hora com Web Audio.
   Uso: Sons.tocar('carta')  ·  Sons.tocar('dado', { vol: .8 })  ·  Sons.botao(elemento)
   O "mudo" e o volume valem para o site inteiro (ficam guardados no navegador). */
const Sons = (() => {
  const KEY = 'budegames-som';
  let cfg = { mudo: false, vol: .8, musica: true, volMus: .32 };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) cfg = Object.assign(cfg, s); } catch (e) { }
  try { // mudo antigo de cada jogo
    if (!localStorage.getItem(KEY) && (localStorage.getItem('mesa-mudo') === '1' || localStorage.getItem('blocos-mudo') === '1')) cfg.mudo = true;
  } catch (e) { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { } };
  let AC = null, OUT = null, ROOM = null, NOISE = null, last = {};
  const R = Math.random;

  function ctx() {
    if (AC) { if (AC.state === 'suspended') AC.resume().catch(() => { }); return AC; }
    const K = window.AudioContext || window.webkitAudioContext; if (!K) return null;
    AC = new K(); build(AC); decodificarPendentes(); return AC;
  }
  function build(ac) {
    // saída: volume geral → compressor (nada estoura) → caixa de som, com um pouco de "sala"
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = .003; comp.release.value = .18;
    OUT = ac.createGain(); OUT.gain.value = cfg.vol; OUT.connect(comp).connect(ac.destination);
    const len = Math.floor(ac.sampleRate * .9), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const conv = ac.createConvolver(); conv.buffer = ir; ROOM = ac.createGain(); ROOM.gain.value = .16; ROOM.connect(conv).connect(OUT);
    NOISE = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const n = NOISE.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = R() * 2 - 1;
  }
  // destravar o áudio no primeiro toque (exigência dos navegadores, principalmente no celular)
  const unlock = () => { if (!cfg.mudo) { ctx(); musicaAtualiza(); } };
  if (typeof addEventListener === 'function') ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, unlock, { capture: true, passive: true }));

  /* ---------- peças de montar som ---------- */
  function dest(o, sala) { const g = AC.createGain(); g.gain.value = o.vol == null ? 1 : o.vol; g.connect(OUT); if (sala !== false && ROOM) { const s = AC.createGain(); s.gain.value = sala == null ? 1 : sala; g.connect(s).connect(ROOM); } if (o.pan && AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); p.connect(g); return p; } return g; }
  function env(g, t, a, peak, d, curve) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0.0001, t + a, d / (curve || 4)); }
  // ruído filtrado: arrasto de carta, batida de madeira, água, explosão...
  function ruido(o) {
    const t = AC.currentTime + (o.t || 0), s = AC.createBufferSource(); s.buffer = NOISE; s.loop = true;
    const f = AC.createBiquadFilter(); f.type = o.tipo || 'bandpass'; f.frequency.setValueAtTime(o.f || 1000, t); f.Q.value = o.q == null ? 1 : o.q;
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + (o.dur || .1));
    const g = AC.createGain(); env(g, t, o.a || .002, o.g || .5, o.dur || .1, o.curva);
    let node = s.connect(f); if (o.f3) { const f2 = AC.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = o.f3; node = node.connect(f2); }
    node.connect(g).connect(dest(o, o.sala)); s.start(t, R() * 1.5); s.stop(t + (o.dur || .1) * 1.6 + .05);
  }
  // tom: sinos, apitos, fanfarras, batidas graves
  function tom(o) {
    const t = AC.currentTime + (o.t || 0), osc = AC.createOscillator(); osc.type = o.onda || 'sine';
    osc.frequency.setValueAtTime(o.f, t); if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.dur || .1)); if (o.det) osc.detune.value = o.det;
    const g = AC.createGain(); env(g, t, o.a || .004, o.g || .3, o.dur || .2, o.curva);
    let n = osc; if (o.lp) { const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + (o.dur || .2)); f.Q.value = o.q || .7; n = n.connect(f); }
    n.connect(g).connect(dest(o, o.sala)); osc.start(t); osc.stop(t + (o.dur || .2) * 1.7 + .05);
  }
  const sino = (f, t, g, dur, o) => { tom(Object.assign({ f, t, g, dur, onda: 'sine', a: .002 }, o)); tom(Object.assign({ f: f * 2.01, t, g: g * .35, dur: dur * .6, onda: 'sine', a: .002 }, o)); tom(Object.assign({ f: f * 3.02, t, g: g * .12, dur: dur * .35, onda: 'sine', a: .002 }, o)); };
  const madeira = (f, t, g, o) => { ruido(Object.assign({ f: f * 1.6, q: 3, dur: .035, g: g * .9, t }, o)); tom(Object.assign({ f, f2: f * .82, dur: .07, g: g * .7, t, onda: 'triangle', a: .001 }, o)); tom(Object.assign({ f: f * 2.7, dur: .03, g: g * .25, t, onda: 'sine', a: .001 }, o)); };
  const swish = (t, g, o) => ruido(Object.assign({ f: 2200 + R() * 900, f2: 5200 + R() * 1500, q: .9, dur: .07 + R() * .03, g, t, a: .012, curva: 3, f3: 900 }, o));
  const toc = (t, g, o) => { ruido(Object.assign({ tipo: 'lowpass', f: 420, q: .6, dur: .05, g: g * .9, t }, o)); tom(Object.assign({ f: 130, f2: 70, dur: .06, g: g * .8, t, a: .001 }, o)); };
  const nota = n => 440 * Math.pow(2, (n - 69) / 12);

  /* ---------- a biblioteca ---------- */
  const LIB = {
    /* interface */
    clique: o => { tom(Object.assign({ f: 1800, f2: 1200, dur: .03, g: .12, a: .001, sala: .2 }, o)); },
    vez: o => { [76, 81].forEach((n, k) => { madeira(nota(n), k * .11, .5, o); sino(nota(n), k * .11, .18, .35, o); }); },
    entrou: o => { [72, 79].forEach((n, k) => sino(nota(n), k * .09, .2, .3, o)); },
    saiu: o => { [79, 72].forEach((n, k) => sino(nota(n), k * .09, .16, .3, o)); },
    msg: o => { tom(Object.assign({ f: 700, f2: 1300, glide: .05, dur: .09, g: .22, a: .002, sala: .3 }, o)); tom(Object.assign({ f: 1300, f2: 1700, glide: .04, dur: .07, g: .12, t: .06, sala: .3 }, o)); },
    erro: o => { [0, .12].forEach(t => tom(Object.assign({ f: 180, dur: .09, g: .14, onda: 'square', lp: 900, t, a: .003 }, o))); },
    tic: o => { madeira(1900, 0, .25, Object.assign({ sala: .2 }, o)); },
    alerta: o => { madeira(2600, 0, .4, o); tom(Object.assign({ f: 1760, dur: .08, g: .1, t: 0 }, o)); },
    inicio: o => { [60, 64, 67].forEach((n, k) => { sino(nota(n + 12), k * .08, .16, .5, o); }); toc(.24, .4, o); },
    ponto: o => { sino(nota(88), 0, .22, .45, o); sino(nota(93), .07, .2, .6, o); },
    vitoria: o => {
      const mel = [[72, 0], [76, .12], [79, .24], [84, .38], [79, .56], [84, .68]];
      mel.forEach(([n, t], k) => { tom(Object.assign({ f: nota(n), dur: k === 5 ? .9 : .2, g: .16, onda: 'sawtooth', lp: 2600, lp2: 900, t, a: .01 }, o)); tom(Object.assign({ f: nota(n), dur: k === 5 ? .9 : .2, g: .14, onda: 'triangle', t, det: 6 }, o)); });
      [48, 55, 60].forEach(n => tom(Object.assign({ f: nota(n), dur: 1.2, g: .08, onda: 'triangle', t: .68 }, o)));
      for (let k = 0; k < 10; k++) sino(nota(96 + Math.floor(R() * 8)), .7 + k * .06, .05, .3, o);
      toc(0, .5, o); toc(.68, .7, o);
    },
    derrota: o => { [[64, 0], [63, .3], [62, .6], [61, .9]].forEach(([n, t], k) => tom(Object.assign({ f: nota(n - 12), f2: k === 3 ? nota(n - 13.5) : null, glide: .7, dur: k === 3 ? 1 : .26, g: .16, onda: 'sawtooth', lp: 1400, lp2: 500, t, a: .02 }, o))); },
    empate: o => { [67, 67].forEach((n, k) => sino(nota(n), k * .18, .2, .4, o)); },

    /* cartas */
    carta: o => { swish(0, .55, o); toc(.045, .18, o); },
    virar: o => { swish(0, .35, o); swish(.06, .45, Object.assign({ f: 3200, f2: 6400 }, o)); toc(.1, .12, o); },
    comprar: o => { ruido(Object.assign({ tipo: 'bandpass', f: 1500, f2: 3500, q: .7, dur: .16, g: .35, a: .03, f3: 600 }, o)); toc(.15, .14, o); },
    distribuir: o => { const n = (o && o.n) || 6; for (let k = 0; k < n; k++) { swish(k * .085, .4, Object.assign({ pan: (k % 2 ? .35 : -.35) }, o)); toc(k * .085 + .04, .08, o); } },
    embaralhar: o => {
      for (let k = 0; k < 26; k++) { const t = k * .026 + R() * .008; ruido(Object.assign({ f: 2600 + R() * 2400, q: 1.8, dur: .022, g: .22 + R() * .12, t, a: .001, pan: Math.sin(k / 4) * .3 }, o)); }
      ruido(Object.assign({ tipo: 'lowpass', f: 900, dur: .09, g: .35, t: .74 }, o)); toc(.76, .45, o); toc(.98, .3, o);
    },
    vaza: o => { for (let k = 0; k < 3; k++) swish(k * .05, .25, Object.assign({ f: 1500, f2: 3000 }, o)); toc(.17, .25, o); },
    bater: o => { toc(0, .8, o); toc(.13, .9, o); sino(nota(84), .16, .18, .6, o); },
    grito: o => { // pedido de truco / aumento: metais
      [0, 7, 12].forEach(i => tom(Object.assign({ f: nota(55 + i), dur: .45, g: .11, onda: 'sawtooth', lp: 300, lp2: 2400, a: .03, curva: 2.4, det: R() * 10 - 5 }, o)));
      toc(0, .7, o); madeira(240, .02, .5, o);
    },
    aceitar: o => { [67, 72].forEach((n, k) => tom(Object.assign({ f: nota(n), dur: .22, g: .12, onda: 'sawtooth', lp: 1800, t: k * .1, a: .01 }, o))); },
    correr: o => { tom(Object.assign({ f: 500, f2: 160, glide: .3, dur: .35, g: .14, onda: 'triangle' }, o)); ruido(Object.assign({ f: 1200, f2: 300, dur: .3, g: .2, a: .02 }, o)); },
    especial: o => { tom(Object.assign({ f: 300, f2: 1400, glide: .2, dur: .25, g: .12, onda: 'triangle' }, o)); swish(.05, .4, o); swish(.12, .35, o); },
    reverso: o => { ruido(Object.assign({ f: 5200, f2: 1300, q: .8, dur: .22, g: .4, a: .02 }, o)); tom(Object.assign({ f: 1200, f2: 400, glide: .22, dur: .24, g: .1, onda: 'triangle' }, o)); },
    pular: o => { ruido(Object.assign({ f: 600, f2: 4800, q: 1, dur: .2, g: .4, a: .01 }, o)); tom(Object.assign({ f: 400, f2: 1600, glide: .16, dur: .18, g: .1 }, o)); },
    castigo: o => { toc(0, .9, o); for (let k = 0; k < ((o && o.n) || 2); k++) swish(.08 + k * .07, .35, o); },
    uno: o => { [0, .16].forEach(t => { sino(nota(91), t, .22, .35, o); tom(Object.assign({ f: nota(79), dur: .12, g: .12, onda: 'square', lp: 2500, t }, o)); }); },
    cor: o => { for (let k = 0; k < 6; k++) sino(nota(84 + [0, 4, 7, 12, 16, 19][k]), k * .04, .09, .3, o); },

    /* peças e tabuleiros */
    misturar: o => { // pedras do dominó sendo mexidas na mesa
      ruido(Object.assign({ tipo: 'bandpass', f: 700, q: .6, dur: 1.1, g: .16, a: .15, curva: 2 }, o));
      for (let k = 0; k < 22; k++) madeira(1100 + R() * 900, k * .05 + R() * .03, .18 + R() * .2, Object.assign({ pan: R() * .8 - .4 }, o));
      madeira(1300, 1.15, .6, o); toc(1.15, .4, o);
    },
    puxar: o => { ruido(Object.assign({ tipo: 'bandpass', f: 600, f2: 1100, q: .8, dur: .16, g: .3, a: .03 }, o)); madeira(1700, .15, .35, o); },
    peca: o => { madeira(1500 + R() * 200, 0, .9, o); toc(.008, .3, o); },        // dominó batendo na mesa
    pecaForte: o => { madeira(1200, 0, 1, o); toc(0, .8, o); madeira(1400, .09, .5, o); },
    pedra: o => { madeira(700 + R() * 80, 0, .9, o); toc(.004, .45, o); },      // dama / peça de madeira no tabuleiro
    arrastar: o => { ruido(Object.assign({ tipo: 'bandpass', f: 500, f2: 900, q: .8, dur: .14, g: .2, a: .03 }, o)); },
    captura: o => { madeira(700, 0, .8, o); madeira(1050, .07, .6, o); ruido(Object.assign({ f: 900, f2: 250, dur: .2, g: .25, t: .1, a: .02 }, o)); },
    coroa: o => { [79, 83, 86, 91].forEach((n, k) => sino(nota(n), k * .07, .16, .5, o)); },
    dado: o => {
      for (let k = 0; k < 9; k++) { const t = k * .045 + R() * .02; madeira(1700 + R() * 1600, t, .35 + R() * .3, Object.assign({ pan: R() * .6 - .3 }, o)); }
      toc(.44, .55, o); madeira(1400, .46, .55, o); madeira(1900, .56, .3, o);
    },
    passo: o => { madeira(((o && o.f) || 900) * (1 + R() * .05), 0, .55, o); },
    comer: o => { tom(Object.assign({ f: 900, f2: 120, glide: .25, dur: .3, g: .16, onda: 'triangle' }, o)); toc(.2, .9, o); madeira(500, .22, .6, o); },
    casa: o => { [72, 76, 79, 84].forEach((n, k) => sino(nota(n), k * .06, .17, .45, o)); },
    ficha: o => { // ficha do Lig 4 caindo e batendo
      const d = (o && o.queda) || .3; tom(Object.assign({ f: 1300, f2: 500, glide: d, dur: d, g: .05, onda: 'sine' }, o));
      madeira(2600, d, .7, o); toc(d, .4, o); madeira(3100, d + .07, .3, o); madeira(2900, d + .12, .15, o);
    },
    giz: o => { for (let k = 0; k < 7; k++) ruido(Object.assign({ f: 3500 + R() * 2500, q: 2.5, dur: .03, g: .2 + R() * .1, t: k * .035, a: .004, f3: 2000, sala: .3 }, o)); },
    tiro: o => { ruido(Object.assign({ f: 300, f2: 2600, q: .9, dur: .32, g: .45, a: .05, curva: 2.5 }, o)); toc(0, .6, o); },
    agua: o => { ruido(Object.assign({ tipo: 'lowpass', f: 4000, f2: 350, q: .5, dur: .5, g: .55, a: .005, curva: 2.5 }, o)); for (let k = 0; k < 6; k++) tom(Object.assign({ f: 500 + R() * 700, f2: 1400 + R() * 800, glide: .05, dur: .05, g: .07, t: .12 + k * .06 + R() * .04 }, o)); },
    explosao: o => { ruido(Object.assign({ tipo: 'lowpass', f: 2600, f2: 70, q: .8, dur: 1.1, g: 1, a: .003, curva: 2.2 }, o)); tom(Object.assign({ f: 90, f2: 35, glide: .6, dur: .7, g: .55, a: .002 }, o)); ruido(Object.assign({ f: 3000, q: .5, dur: .08, g: .4 }, o)); },
    afundou: o => { LIB.explosao(o); tom(Object.assign({ f: 140, f2: 38, glide: 1.4, dur: 1.4, g: .16, onda: 'sawtooth', lp: 500, t: .35 }, o)); for (let k = 0; k < 8; k++) tom(Object.assign({ f: 300 + R() * 400, f2: 900, glide: .06, dur: .06, g: .05, t: .6 + k * .1 }, o)); },
    abrir: o => { tom(Object.assign({ f: 700 + R() * 200, f2: 1500, glide: .03, dur: .05, g: .14, a: .001 }, o)); toc(0, .15, o); },
    cascata: o => { for (let k = 0; k < 7; k++) tom(Object.assign({ f: 600 + k * 140, f2: 1400 + k * 140, glide: .03, dur: .05, g: .1, t: k * .035 }, o)); },
    bandeira: o => { ruido(Object.assign({ f: 1100, f2: 2500, q: .7, dur: .09, g: .3, a: .01 }, o)); madeira(1200, .07, .5, o); },
    certo: o => { sino(nota(88), 0, .24, .6, o); },
    errado: o => { tom(Object.assign({ f: 150, f2: 90, dur: .22, g: .3, onda: 'triangle' }, o)); ruido(Object.assign({ tipo: 'lowpass', f: 300, dur: .15, g: .35 }, o)); },
    tambor: o => { tom(Object.assign({ f: 160, f2: 48, glide: .12, dur: .22, g: .7, a: .001 }, o)); ruido(Object.assign({ f: 1800, q: .6, dur: .06, g: .35 }, o)); },
    revelar: o => { ruido(Object.assign({ f: 400, f2: 5000, q: .8, dur: .18, g: .35, a: .04 }, o)); toc(.17, .9, o); sino(nota(84), .18, .15, .4, o); },
    moinho: o => { [67, 71, 74, 79].forEach((n, k) => { madeira(nota(n) * 2, k * .07, .35, o); sino(nota(n), k * .07, .15, .45, o); }); },

    /* futebol de botão */
    chute: o => { tom(Object.assign({ f: 210, f2: 90, glide: .06, dur: .09, g: .7, a: .001 }, o)); ruido(Object.assign({ f: 1400, q: .9, dur: .04, g: .5 }, o)); madeira(900, 0, .35, o); },
    botao: o => { madeira(2300 + R() * 500, 0, .6, o); tom(Object.assign({ f: 3400, dur: .025, g: .12, a: .001 }, o)); },
    tabela: o => { tom(Object.assign({ f: 120, f2: 80, dur: .07, g: .5, a: .001 }, o)); ruido(Object.assign({ tipo: 'lowpass', f: 700, dur: .05, g: .4 }, o)); },
    trave: o => { [1, 2.76, 5.4].forEach((m, k) => tom(Object.assign({ f: 640 * m, dur: .7 / (k + 1), g: .18 / (k + 1), a: .001, curva: 3 }, o))); toc(0, .5, o); },
    apito: o => { // apito de juiz: tom agudo com trinado
      const t = AC.currentTime + ((o && o.t) || 0), longo = (o && o.longo) ? .9 : .38;
      const os = AC.createOscillator(), lfo = AC.createOscillator(), lg = AC.createGain(), g = AC.createGain(), f = AC.createBiquadFilter();
      os.type = 'triangle'; os.frequency.value = 2650; lfo.frequency.value = 34; lg.gain.value = 140; lfo.connect(lg).connect(os.frequency);
      f.type = 'bandpass'; f.frequency.value = 2700; f.Q.value = 2; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.35, t + .02); g.gain.setValueAtTime(.35, t + longo - .05); g.gain.linearRampToValueAtTime(.0001, t + longo);
      os.connect(f).connect(g).connect(dest(o || {}, .5)); os.start(t); lfo.start(t); os.stop(t + longo + .05); lfo.stop(t + longo + .05);
      ruido(Object.assign({ f: 3000, q: 1.5, dur: longo, g: .06, a: .02, curva: 1.2 }, o));
    },
    gol: o => { // torcida explodindo
      ruido(Object.assign({ tipo: 'bandpass', f: 500, f2: 1300, q: .5, dur: 2.6, g: .55, a: .35, curva: 1.6, sala: 1.4 }, o));
      ruido(Object.assign({ tipo: 'bandpass', f: 2200, f2: 3200, q: .7, dur: 2.2, g: .18, a: .4, curva: 1.6, t: .1 }, o));
      for (let k = 0; k < 14; k++) ruido(Object.assign({ f: 1800 + R() * 2500, q: 3, dur: .03, g: .12, t: .3 + R() * 1.6, f3: 1200 }, o)); // palmas
      [0, .32].forEach(t => [55, 59, 62].forEach(n => tom(Object.assign({ f: nota(n), dur: .5, g: .07, onda: 'sawtooth', lp: 1600, t: .15 + t, a: .03 }, o)))); // corneta
      toc(0, .8, o);
    },
    uh: o => { ruido(Object.assign({ tipo: 'bandpass', f: 380, f2: 260, q: .6, dur: 1, g: .4, a: .15, curva: 1.8, sala: 1.3 }, o)); },

    /* blocos */
    mover: o => { madeira(2400, 0, .12, Object.assign({ sala: .1 }, o)); },
    girar: o => { tom(Object.assign({ f: 900, f2: 1300, glide: .04, dur: .05, g: .08, onda: 'triangle', sala: .1 }, o)); },
    travar: o => { madeira(380, 0, .55, o); toc(0, .3, o); },
    queda: o => { ruido(Object.assign({ f: 3000, f2: 400, q: .8, dur: .12, g: .25, a: .01 }, o)); madeira(330, .1, .7, o); toc(.1, .6, o); },
    linha: o => { ruido(Object.assign({ f: 1500, f2: 7000, q: .6, dur: .25, g: .3, a: .02 }, o)); [76, 83].forEach((n, k) => sino(nota(n), .05 + k * .06, .15, .4, o)); },
    tetra: o => { ruido(Object.assign({ f: 800, f2: 8000, q: .6, dur: .4, g: .35, a: .02 }, o)); [72, 76, 79, 84, 88].forEach((n, k) => sino(nota(n), .04 + k * .05, .15, .55, o)); toc(0, .8, o); },
    lixo: o => { ruido(Object.assign({ tipo: 'lowpass', f: 600, f2: 120, dur: .45, g: .7, a: .03 }, o)); tom(Object.assign({ f: 70, f2: 45, dur: .4, g: .35 }, o)); },
    ko: o => { tom(Object.assign({ f: 400, f2: 50, glide: .9, dur: 1, g: .2, onda: 'sawtooth', lp: 1800, lp2: 200 }, o)); LIB.explosao(Object.assign({}, o, { vol: .5 })); }
  };


  /* ---------- gravações (comum/sons/*.mp3) ----------
     Cada nome tem algumas variações gravadas; a cada toque sai uma diferente.
     Enquanto os arquivos carregam (ou se não carregarem), toca o som sintético acima. */
  const BASE = (() => { try { return new URL('.', document.currentScript.src).href; } catch (e) { return '../comum/'; } })();
  const JOGO = (() => { try { const p = location.pathname.split('/').filter(Boolean); if (p.length && p[p.length - 1].includes('.')) p.pop(); return p[p.length - 1] || ''; } catch (e) { return ''; } })();
  const ARQ = { abrir: 4, aceitar: 1, afundou: 1, agitar: 2, agua: 2, arrastar: 1, bandeira: 2, bater: 2, carta: 8, casa: 1, cascata: 2, certo: 1, clique: 1, comer: 1, comprar: 5, coroa: 1, correr: 1, dado: 3, distribuir: 8, embaralhar: 2, entrou: 1, especial: 1, explosao: 2, ficha: 1, giz: 14, grito: 3, inicio: 1, ko: 1, misturar: 2, passo: 7, peca: 6, pecaForte: 2, pedra: 7, ponto: 1, puxar: 3, rangido: 4, saiu: 1, sonar: 2, tiro: 1, vaza: 6, vez: 2, virar: 5, vitoria: 2 }; // quantas variações de cada som existem
  // volume de cada som gravado (todos os arquivos já vêm com o mesmo volume; aqui é a mixagem)
  const GANHO = { carta: .8, virar: .65, comprar: .7, distribuir: .55, embaralhar: .7, vaza: .7, bater: .9, grito: 1, aceitar: .75, correr: .6, especial: .8,
    misturar: .6, puxar: .6, peca: .9, pecaForte: 1, pedra: .9, arrastar: .5, coroa: .45, dado: .9, agitar: .55, passo: .7, comer: .7, casa: .45, ficha: .85,
    giz: .6, tiro: .85, agua: .8, explosao: 1, afundou: 1, sonar: .6, abrir: .5, cascata: .6, bandeira: .6, certo: .4, vez: .5, ponto: .6,
    entrou: .5, saiu: .45, inicio: .5, clique: .5, vitoria: .85, rangido: .55, ko: .9 };
  const AFINADO = new Set(['vez', 'certo', 'casa', 'coroa', 'vitoria', 'inicio', 'entrou', 'saiu', 'sonar']); // notas musicais: não mudar a afinação
  // sons montados com outros (nome, atraso em s, volume)
  const SEQ = {
    dado: [['agitar', 0, .7], ['dado', .4, 1]],
    captura: [['pedra', 0, 1], ['pedra', .085, .7]],
    moinho: [['pedra', 0, .9], ['certo', .06, .9]],
    empate: [['certo', 0, .8], ['certo', .24, .7]],
    revelar: [['virar', 0, 1], ['pecaForte', .14, .6]],
    clack: [['pedra', 0, 1]]
  };
  // trocas por jogo: 'nome@jogo' → outro som gravado, ou null para usar o sintético
  const TROCA = { 'vez@naval': 'sonar', 'grito@naval': 'sonar', 'errado@forca': 'rangido', 'virar@blocos': null, 'grito@blocos': null };
  // o que cada jogo usa (para baixar só o necessário)
  const CARTAS = ['carta', 'virar', 'comprar', 'distribuir', 'embaralhar', 'vaza'];
  const USO = {
    truco: [...CARTAS, 'grito', 'aceitar', 'correr'], buraco: [...CARTAS, 'bater', 'especial'], sueca: CARTAS, pife: [...CARTAS, 'bater'],
    fodinha: [...CARTAS, 'pedra'], burro: CARTAS, uno: [...CARTAS, 'especial', 'bater'], domino: ['misturar', 'puxar', 'peca', 'pecaForte'],
    damas: ['pedra', 'coroa', 'arrastar'], trilha: ['pedra', 'arrastar'], ludo: ['dado', 'agitar', 'passo', 'comer', 'casa', 'pedra'],
    lig4: ['ficha'], velha: ['giz'], forca: ['giz', 'rangido'], ppt: ['virar', 'pecaForte', 'pedra'],
    naval: ['tiro', 'agua', 'explosao', 'afundou', 'sonar', 'pedra'], botao: [], musashi: ['pedra', 'comer', 'arrastar'], minado: ['abrir', 'cascata', 'bandeira', 'explosao'], blocos: ['explosao']
  };
  const COMUNS = ['clique', 'vez', 'entrou', 'saiu', 'inicio', 'ponto', 'vitoria', 'certo', 'ko'];
  const BUF = {}, ultimo = {}, FONTE = {};
  let brutos = null; // arquivos baixados antes do áudio ser liberado
  function listaParaBaixar() {
    const quer = USO[JOGO] ? COMUNS.concat(USO[JOGO]) : Object.keys(ARQ);
    const out = new Set();
    const add = n => { if (ARQ[n]) out.add(n); if (SEQ[n]) SEQ[n].forEach(x => { if (ARQ[x[0]]) out.add(x[0]); }); };
    quer.forEach(add); Object.keys(TROCA).forEach(k => { if (k.endsWith('@' + JOGO) && TROCA[k]) add(TROCA[k]); });
    return [...out];
  }
  function baixar() { // só a rede; a decodificação espera o primeiro toque
    if (brutos || typeof fetch !== 'function' || typeof location === 'undefined' || location.protocol === 'file:') return;
    brutos = {};
    for (const n of listaParaBaixar()) for (let k = 0; k < ARQ[n]; k++) {
      fetch(BASE + 'sons/' + n + '-' + k + '.mp3').then(r => r.ok ? r.arrayBuffer() : null).then(b => { if (!b) return; if (AC) decodificar(n, b); else (brutos[n] = brutos[n] || []).push(b); }).catch(() => { });
    }
  }
  function decodificar(n, b) { try { AC.decodeAudioData(b, buf => { (BUF[n] = BUF[n] || []).push(buf); }, () => { }); } catch (e) { } }
  function decodificarPendentes() { if (!brutos) return; for (const n in brutos) { brutos[n].forEach(b => decodificar(n, b)); delete brutos[n]; } }
  function tocarArquivo(n, atraso, o, vol) {
    const lista = BUF[n]; if (!lista || !lista.length) return false;
    let k = Math.floor(R() * lista.length); if (lista.length > 1 && k === ultimo[n]) k = (k + 1) % lista.length; ultimo[n] = k;
    const t = AC.currentTime + (atraso || 0) + (o.t || 0), src = AC.createBufferSource(); src.buffer = lista[k];
    if (!AFINADO.has(n)) src.playbackRate.value = 1 + (R() - .5) * .08;
    const g = AC.createGain(); g.gain.value = (GANHO[n] || .7) * (vol == null ? 1 : vol) * (o.vol == null ? 1 : o.vol);
    let no = src.connect(g);
    if (o.pan && AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); no = no.connect(p); }
    no.connect(OUT); src.start(t); return true;
  }
  // sons que dependem de quantidade (distribuir 7 cartas, comprar 4...)
  const ESPECIAL = {
    distribuir: o => { const n = Math.min(10, (o && o.n) || 6); if (!BUF.distribuir) return false; for (let k = 0; k < n; k++) tocarArquivo('distribuir', k * .085, Object.assign({}, o, { pan: k % 2 ? .3 : -.3 }), .9); return true; },
    castigo: o => { if (!BUF.bater || !BUF.distribuir) return false; tocarArquivo('bater', 0, o, .8); const n = Math.min(6, (o && o.n) || 2); for (let k = 0; k < n; k++) tocarArquivo('distribuir', .1 + k * .075, o, .8); return true; },
    ficha: o => tocarArquivo('ficha', (o && o.queda) || .3, o, 1) // o toque acontece quando a ficha chega no fundo
  };
  function gravado(nome, o) {
    if (!AC) return false;
    const chave = nome + '@' + JOGO; let n = nome;
    if (chave in TROCA) { n = TROCA[chave]; if (n === null) return false; }
    if (ESPECIAL[n]) return ESPECIAL[n](o || {});
    if (SEQ[n]) { if (!SEQ[n].every(x => BUF[x[0]])) return false; SEQ[n].forEach(([m, t, v]) => tocarArquivo(m, t, o || {}, v)); return true; }
    return tocarArquivo(n, 0, o || {}, 1);
  }

  /* ---------- música de fundo (comum/musica/<jogo>.mp3) ---------- */
  const MUSICAS = ['truco', 'sueca', 'buraco', 'pife', 'fodinha', 'burro', 'domino', 'damas', 'trilha', 'forca', 'velha', 'ludo', 'lig4', 'ppt', 'uno', 'naval', 'minado', 'blocos'];
  let MUS = null, musEl = null;
  const MUSICA_DE = { botao: 'domino', musashi: 'damas' }; // jogos sem faixa própria usam a de outro (samba no futebol)
  const FAIXA = MUSICA_DE[JOGO] || JOGO;
  const temMusica = () => typeof location !== 'undefined' && MUSICAS.includes(FAIXA) && location.protocol !== 'file:';
  function musicaAtualiza() {
    if (!temMusica()) return;
    const quer = cfg.musica !== false && !cfg.mudo && !(typeof document !== 'undefined' && document.hidden);
    if (!quer) { if (musEl) musEl.pause(); return; }
    if (!ctx()) return;
    if (!musEl) {
      musEl = new Audio(); musEl.src = BASE + 'musica/' + FAIXA + '.mp3'; musEl.loop = true; musEl.preload = 'auto';
      try { MUS = AC.createGain(); MUS.gain.value = cfg.volMus; AC.createMediaElementSource(musEl).connect(MUS).connect(OUT); } catch (e) { MUS = null; musEl.volume = cfg.volMus; }
    }
    if (musEl.paused) { const p = musEl.play(); if (p && p.catch) p.catch(() => { }); }
  }
  function abaixarMusica(seg) { // a música dá espaço para vitória, truco, explosão...
    if (!MUS || !AC) return; const t = AC.currentTime, g = MUS.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(cfg.volMus * .25, t + .15); g.setValueAtTime(cfg.volMus * .25, t + seg); g.linearRampToValueAtTime(cfg.volMus, t + seg + 1.2);
  }
  const ABAIXA = { gol: 3, vitoria: 3.5, derrota: 2.5, grito: 1.2, afundou: 2.5, ko: 2, empate: 1.5 };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (AC) musicaAtualiza(); });

  // ajuste de volume de cada som (medido: os sons principais de cada jogo ficam com o mesmo peso)
  const NIVEL = { botao: 1.6, tabela: 1.4, chute: 1.2, uh: 1.6, puxar: 1.6, clique: 3, tic: 2.5, alerta: 2.5, msg: 2, carta: 2.3, virar: 1.4, comprar: 2.4, distribuir: 1.2, vaza: 1.2, peca: 2, pecaForte: 1.1, pedra: 2, arrastar: 3, passo: 2.5, abrir: 3.5, cascata: 2, tiro: 2.6, giz: 2, pular: 3.5, correr: 3, aceitar: 2.8, reverso: 2, mover: 2.5, girar: 3.5, travar: 2.5, errado: 2.5, certo: 1.8, aceite: 1, grito: 1.8, erro: 1.6, saiu: 1.3, tambor: 1.6, cor: 1.4, empate: 1.4, derrota: 1.8 };
  function tocar(nome, o) {
    if (cfg.mudo || !(LIB[nome] || SEQ[nome] || ARQ[nome] || ESPECIAL[nome])) return;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (last[nome] && now - last[nome] < 35) return; // nada de 10 sons iguais no mesmo instante
    last[nome] = now;
    try { if (!ctx() || !OUT) return; if (ABAIXA[nome]) abaixarMusica(ABAIXA[nome]); const g = gravado(nome, o); FONTE[nome] = g ? 'gravado' : 'sintetico'; if (!g) { const x = Object.assign({}, o); x.vol = (x.vol == null ? 1 : x.vol) * (NIVEL[nome] || 1); LIB[nome](x); } } catch (e) { }
    if (Sons.aoTocar) try { Sons.aoTocar(nome); } catch (e) { }
  }
  const icone = () => `<i class="fa-solid ${cfg.mudo ? 'fa-volume-xmark' : 'fa-volume-high'}"></i>`;
  const botoes = new Set();
  function atualiza() { botoes.forEach(b => { if (!b.isConnected) return botoes.delete(b); b.innerHTML = icone(); b.setAttribute('aria-label', cfg.mudo ? 'Ligar o som' : 'Desligar o som'); b.title = cfg.mudo ? 'Som desligado' : 'Som ligado'; b.classList.toggle('mudo', cfg.mudo); }); }
  function setMudo(m) { cfg.mudo = !!m; save(); atualiza(); if (!cfg.mudo) { ctx(); tocar('clique'); } musicaAtualiza(); }
  const botoesMus = new Set();
  function atualizaMus() { botoesMus.forEach(b => { if (!b.isConnected) return botoesMus.delete(b); const on = cfg.musica !== false; b.innerHTML = '<i class="fa-solid fa-music"></i>'; b.style.opacity = on ? '' : '.45'; b.style.textDecoration = on ? '' : 'line-through'; b.setAttribute('aria-label', on ? 'Desligar a música' : 'Ligar a música'); b.title = on ? 'Música ligada' : 'Música desligada'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
  function setMusica(m) { cfg.musica = !!m; save(); atualizaMus(); musicaAtualiza(); }
  function botaoMusica(b) { if (!b) return; botoesMus.add(b); b.onclick = e => { e.preventDefault(); setMusica(cfg.musica === false); }; atualizaMus(); }
  function botao(b) { if (!b) return; botoes.add(b); b.onclick = e => { e.preventDefault(); setMudo(!cfg.mudo); }; atualiza();
    if (temMusica() && !b.dataset.semMusica) { // o botão de música aparece sozinho ao lado do botão de som
      const m = document.createElement('button'); m.type = 'button'; m.className = b.className; try { const od = getComputedStyle(b).order; if (od && od !== '0') m.style.order = od; } catch (e) { }
      b.insertAdjacentElement('afterend', m); botaoMusica(m);
    } }
  function volumeMusica(v) { if (v === undefined) return cfg.volMus; cfg.volMus = Math.max(0, Math.min(1, +v || 0)); save(); if (MUS) MUS.gain.value = cfg.volMus; else if (musEl) musEl.volume = cfg.volMus; }
  function volume(v) { if (v === undefined) return cfg.vol; cfg.vol = Math.max(0, Math.min(1, +v || 0)); save(); if (OUT) OUT.gain.value = cfg.vol; }
  if (typeof addEventListener === 'function') addEventListener('storage', e => { if (e.key === KEY) { try { cfg = Object.assign(cfg, JSON.parse(e.newValue)); if (OUT) OUT.gain.value = cfg.vol; atualiza(); atualizaMus(); musicaAtualiza(); } catch (x) { } } });
  baixar();
  return { tocar, botao, botaoMusica, mudo: () => cfg.mudo, setMudo, musica: () => cfg.musica !== false, setMusica, volume, volumeMusica, jogo: JOGO, _buf: BUF, _fonte: FONTE, _mus: () => musEl, nomes: () => Object.keys(LIB), aoTocar: null, _lib: LIB, _ctx: () => AC, _novo: () => { AC = null; last = {}; } };
})();
if (typeof window !== 'undefined') window.Sons = Sons;
