/* Forca · Budegames */
(() => {
  const LISTA = {
    'Animal': 'cachorro gato cavalo galinha jacare tamandua capivara papagaio tucano onça arara macaco girafa elefante tartaruga golfinho baleia jabuti tatu porco vaca coelho sapo cobra urubu pinguim camelo leão tigre zebra formiga borboleta lagartixa minhoca pernilongo',
    'Comida': 'feijoada brigadeiro coxinha pastel tapioca acaraje cuscuz pamonha mandioca farofa churrasco moqueca pudim paçoca quindim canjica brigadeirao empada esfiha lasanha macarrao biscoito goiabada rapadura pipoca sorvete torresmo baiao vatapa caruru',
    'Fruta': 'banana abacaxi manga goiaba maracuja jabuticaba caju acerola pitanga melancia laranja limao morango uva graviola cupuaçu açai mamao abacate tangerina carambola pequi siriguela umbu',
    'Objeto': 'geladeira ventilador cadeira travesseiro escova panela chinelo guarda-chuva tesoura relogio mochila lanterna espelho computador celular violao pandeiro cavaquinho rede vassoura balde martelo bicicleta televisao controle',
    'Lugar': 'praia rodoviaria padaria escola hospital mercado feira farmacia biblioteca aeroporto cinema estadio igreja praça shopping fazenda sitio cachoeira floresta sertao favela quintal cozinha banheiro varanda',
    'Profissão': 'professor bombeiro padeiro motorista enfermeiro advogado pedreiro cozinheiro jardineiro carteiro eletricista dentista pescador costureira cabeleireiro engenheiro programador veterinario fotografo garcom vendedor',
    'Esporte': 'futebol volei basquete natação capoeira surfe skate judo boxe tenis ciclismo atletismo handebol xadrez corrida automobilismo ginastica canoagem',
    'Festa brasileira': 'carnaval quadrilha fogueira quentao bandeirinha pamonha forró frevo maracatu samba bloco abada fantasia confete serpentina batucada'
  };
  const CATS = Object.keys(LISTA), WORDS = CATS.flatMap(c => LISTA[c].split(/\s+/).map(w => ({ w, c })));
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const FREQ = 'aeosrinmdtculpvgqbfhjxzkwy'.split('');
  const MAXERR = 6;
  const masked = (word, got) => [...word].map(ch => /[a-zà-ü]/i.test(ch) ? (got.includes(norm(ch)) ? ch : '_') : ch);
  const solved = (word, got) => [...word].every(ch => !/[a-zà-ü]/i.test(ch) || got.includes(norm(ch)));
  function cleanWord(s) { return String(s || '').toLowerCase().replace(/[^a-zà-ü \-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24); }
  function guessers(e) { return [...Array(e.n).keys()].filter(i => i !== e.chooser); }
  function nextGuesser(e, from) { const g = guessers(e); const k = g.indexOf(from); return g[(k + 1) % g.length]; }
  function startRound(e) {
    e.got = []; e.wrong = []; e.err = 0; e.word = null; e.cat = ''; e.reveal = false; e.last = null; e.byRobot = false;
    if (e.modo === 'lista') { e.chooser = -1; const p = WORDS[Math.floor(Math.random() * WORDS.length)]; e.word = p.w; e.cat = p.c; e.phase = 'adivinha'; e.turn = (e.round + e.off) % e.n; }
    else { e.chooser = (e.round + e.off) % e.n; e.phase = 'escolhe'; e.turn = nextGuesser(e, e.chooser); }
  }
  Mesa.iniciar({
    id: 'forca', titulo: 'Forca', prefixo: 'forca-budegames-',
    descricao: 'Um da turma escolhe a palavra (ou o jogo sorteia) e os outros chutam letras na vez de cada um. Errou seis vezes, o boneco vai para a forca. De 2 a 8 jogadores.',
    cores: ['#e0574b', '#3d8bff', '#2fa84f', '#f2c230', '#a45be0', '#f59a3a', '#00acc1', '#d81b60'], lugares: { min: 2, max: 8 },
    config: [
      { k: 'modo', label: 'Quem escolhe a palavra', opcoes: [['turma', 'Um jogador por rodada (revezando)'], ['lista', 'O jogo sorteia (todos adivinham)']], padrao: 'turma' },
      { k: 'rodadas', label: 'Rodadas', opcoes: [[0, 'Uma por jogador (no revezamento, cada um escolhe uma vez)'], [3, '3 rodadas'], [6, '6 rodadas'], [10, '10 rodadas']], padrao: 0 }
    ],
    regras: '<li>Quem escolhe digita uma palavra e uma dica (ou toca em "Sortear"). Os outros chutam letras, cada um na sua vez.</li><li>Acertou a letra: ganha 1 ponto por vez que ela aparece e chuta de novo. Errou: o boneco ganha uma parte e a vez passa.</li><li>Na sua vez, dá para <b>arriscar a palavra inteira</b>: acertando, ganha 5 pontos mais as letras que faltavam; errando, conta como 2 erros.</li><li>Com 6 erros a palavra se revela e quem escolheu ganha 4 pontos. Acentos não importam: chutar A vale para Á, Ã e Â.</li><li>No fim das rodadas, vence quem tiver mais pontos.</li>',
    capa: `<svg viewBox="0 0 200 200" style="width:62%;filter:drop-shadow(0 8px 14px rgba(0,0,0,.4))"><rect x="10" y="10" width="180" height="180" rx="14" fill="#f6efdc"/><g stroke="#3b2210" stroke-width="7" stroke-linecap="round" fill="none"><path d="M40 170h70M60 170V35h70v22"/></g><g stroke="#1d1a14" stroke-width="5" stroke-linecap="round" fill="none"><circle cx="130" cy="72" r="14"/><path d="M130 86v40M130 98l-16 14M130 98l16 14M130 126l-14 22M130 126l14 22"/></g><text x="100" y="186" font-size="18" font-family="Barlow Condensed,sans-serif" font-weight="700" fill="#3b2210" text-anchor="middle">_ A _ A _ _ A</text></svg>`,
    roboDelay: lv => lv === 'facil' ? 1100 : 750,
    novo(cfg, n, prev) {
      const e = { n, modo: cfg.modo === 'lista' ? 'lista' : 'turma', total: +cfg.rodadas || n, round: 0, off: prev ? (prev.off + 1) % n : 0, pts: new Array(n).fill(0), done: 0, over: false };
      startRound(e); return e;
    },
    vez: e => e.over || e.phase === 'fim' ? [] : e.phase === 'escolhe' ? [e.chooser] : [e.turn],
    tick: e => !e.over && e.phase === 'fim' ? 3200 : 0,
    passo(e) { e.done++; e.round++; if (e.done >= e.total) { e.over = true; return; } startRound(e); },
    agir(e, i, m) {
      if (e.over) return 'A partida acabou.';
      if (!m || typeof m !== 'object') return 'Jogada inválida.';
      if (e.phase === 'escolhe') {
        if (i !== e.chooser) return 'Aguarde quem vai escolher a palavra.';
        if (m.a === 'sortear') { const p = WORDS[Math.floor(Math.random() * WORDS.length)]; e.word = p.w; e.cat = p.c; e.byRobot = true; e.phase = 'adivinha'; return; }
        if (m.a !== 'palavra') return 'Escolha a palavra.';
        const w = cleanWord(m.w); const letters = norm(w).replace(/[^a-z]/g, '');
        if (letters.length < 3) return 'A palavra precisa ter pelo menos 3 letras.';
        if (letters.length > 20) return 'Palavra grande demais (até 20 letras).';
        e.word = w; e.cat = String(m.dica || '').replace(/[<>]/g, '').trim().slice(0, 30) || 'Palavra da turma'; e.phase = 'adivinha'; return;
      }
      if (e.phase !== 'adivinha') return 'Aguarde.';
      if (i !== e.turn) return 'Não é a sua vez.';
      if (m.a === 'letra') {
        const L = norm(m.l).replace(/[^a-z]/g, '').slice(0, 1); if (!L) return 'Escolha uma letra.';
        if (e.got.includes(L) || e.wrong.includes(L)) return 'Essa letra já foi.';
        const hits = [...norm(e.word)].filter(ch => ch === L).length;
        if (hits) { e.got.push(L); e.pts[i] += hits; e.last = { i, l: L, ok: true, n: hits }; if (solved(e.word, e.got)) { e.phase = 'fim'; e.reveal = true; e.last.fim = 'acertou'; } }
        else { e.wrong.push(L); e.err++; e.last = { i, l: L, ok: false }; if (e.err >= MAXERR) { e.phase = 'fim'; e.reveal = true; e.last.fim = 'forca'; if (e.chooser >= 0) e.pts[e.chooser] += 4; } else e.turn = nextGuesser(e, i); }
        return;
      }
      if (m.a === 'chute') {
        const g = norm(cleanWord(m.w)); if (!g) return 'Digite a palavra.';
        if (g === norm(e.word)) { const miss = [...new Set([...norm(e.word)].filter(ch => /[a-z]/.test(ch) && !e.got.includes(ch)))]; const bonus = [...norm(e.word)].filter(ch => miss.includes(ch)).length; e.pts[i] += 5 + bonus; e.got.push(...miss); e.phase = 'fim'; e.reveal = true; e.last = { i, chute: g, ok: true, fim: 'acertou' }; return; }
        e.err += 2; e.last = { i, chute: g, ok: false };
        if (e.err >= MAXERR) { e.err = MAXERR; e.phase = 'fim'; e.reveal = true; e.last.fim = 'forca'; if (e.chooser >= 0) e.pts[e.chooser] += 4; } else e.turn = nextGuesser(e, i);
        return;
      }
      return 'Jogada inválida.';
    },
    visao(e, i) {
      const v = { n: e.n, modo: e.modo, phase: e.phase, chooser: e.chooser, turn: e.turn, pts: e.pts, err: e.err, wrong: e.wrong, got: e.got, cat: e.cat, last: e.last, round: e.done + 1, total: e.total, over: e.over, byRobot: e.byRobot };
      if (e.word) v.mask = e.reveal || i === e.chooser ? [...e.word] : masked(e.word, e.got);
      v.revealed = e.reveal; v.mineWord = i === e.chooser && e.phase !== 'escolhe';
      return v;
    },
    segredo: (e, j) => e.word && !e.reveal && j === e.chooser ? JSON.stringify([...e.word]) : null,
    fim(e) {
      if (!e.over) return null;
      const mx = Math.max(...e.pts), w = e.pts.map((p, i) => p === mx ? i : -1).filter(i => i >= 0);
      return w.length === e.n ? { empate: true, texto: `Empate geral com ${mx} pontos!` } : { vencedores: w, texto: `${w.map(i => `{n${i}}`).join(' e ')} ${w.length > 1 ? 'fizeram' : 'fez'} ${mx} pontos.` };
    },
    robo(e, i, lvl) {
      if (e.phase === 'escolhe') return { a: 'sortear' };
      const pat = masked(e.word, e.got).map(c => c === '_' ? '_' : norm(c)).join('');
      const cands = WORDS.map(x => x.w).filter(w => w.length === e.word.length && [...norm(w)].every((ch, k) => pat[k] === '_' ? !e.got.includes(ch) && !e.wrong.includes(ch) : pat[k] === ch));
      if (lvl !== 'facil' && cands.length === 1 && (lvl === 'dificil' || Math.random() < .6)) return { a: 'chute', w: cands[0] };
      const tried = new Set([...e.got, ...e.wrong]);
      if (lvl === 'facil') { const opts = LETTERS.filter(l => !tried.has(l)); const vow = opts.filter(l => 'aeiou'.includes(l)); const pool = Math.random() < .5 && vow.length ? vow : opts; return { a: 'letra', l: pool[Math.floor(Math.random() * pool.length)] }; }
      if (lvl === 'dificil' && cands.length) { const f = {}; for (const w of cands) for (const ch of new Set(norm(w))) if (/[a-z]/.test(ch) && !tried.has(ch)) f[ch] = (f[ch] || 0) + 1; const best = Object.keys(f).sort((a, b) => f[b] - f[a])[0]; if (best) return { a: 'letra', l: best }; }
      return { a: 'letra', l: FREQ.find(l => !tried.has(l)) || LETTERS.find(l => !tried.has(l)) };
    },
    status(v, i, ns) {
      if (v.phase === 'escolhe') return v.chooser === i ? 'Você escolhe a palavra desta rodada' : `${ns[v.chooser]} está escolhendo a palavra...`;
      if (v.phase === 'fim') return v.last && v.last.fim === 'acertou' ? `${v.last.i === i ? 'Você acertou' : ns[v.last.i] + ' acertou'} a palavra!` : 'Enforcado! Ninguém descobriu a palavra.';
      if (v.chooser === i) return `Sua palavra! Vez de ${ns[v.turn]} chutar`;
      return v.turn === i ? 'Sua vez: escolha uma letra' : `Vez de ${ns[v.turn]}`;
    },
    extraChip: (v, i) => ` <span class="mute" style="font-size:12px">${v.pts[i]} pts${v.chooser === i ? ' · escolheu' : ''}</span>`,
    desenhar(el, v, ctx) {
      const me = ctx.gi;
      const parts = ['<circle cx="150" cy="70" r="16"/>', '<path d="M150 86v44"/>', '<path d="M150 98l-18 16"/>', '<path d="M150 98l18 16"/>', '<path d="M150 130l-16 26"/>', '<path d="M150 130l16 26"/>'];
      const gallows = `<svg viewBox="0 0 220 200" class="fgal"><g class="wood"><path d="M30 186h100M60 186V24h90v30"/></g><g class="man ${v.err >= 6 ? 'dead' : ''}">${parts.slice(0, v.err).join('')}</g></svg>`;
      if (v.phase === 'escolhe' && v.chooser === me) {
        el.innerHTML = `<div class="forca"><div class="card fchoose"><h3>Escolha a palavra secreta</h3><p class="mute" style="margin:0">Ninguém vai ver o que você digitar. Pode ser nome da turma, apelido, o que quiser (de 3 a 20 letras).</p>
          <label class="f">Palavra<input type="text" id="fWord" maxlength="24" autocomplete="off" placeholder="ex.: capivara"></label>
          <label class="f">Dica (opcional)<input type="text" id="fTip" maxlength="30" autocomplete="off" placeholder="ex.: animal"></label>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn gold" id="fOk"><i class="fa-solid fa-check"></i> Usar esta palavra</button><button class="btn" id="fRand"><i class="fa-solid fa-shuffle"></i> Sortear uma</button></div></div></div>`;
        el.querySelector('#fOk').onclick = () => ctx.enviar({ a: 'palavra', w: el.querySelector('#fWord').value, dica: el.querySelector('#fTip').value });
        el.querySelector('#fWord').onkeydown = ev => { if (ev.key === 'Enter') el.querySelector('#fOk').click(); };
        el.querySelector('#fRand').onclick = () => ctx.enviar({ a: 'sortear' });
        return;
      }
      const can = ctx.meuTurno && v.phase === 'adivinha';
      const word = v.mask ? `<div class="fword ${v.revealed ? 'rev' : ''}">${v.mask.map(ch => ch === ' ' ? '<span class="sp"></span>' : ch === '-' ? '<span class="dash">-</span>' : `<span class="ch ${ch === '_' ? '' : 'on'}">${ch === '_' ? '' : ctx.esc(ch.toUpperCase())}</span>`).join('')}</div>` : `<div class="fword wait"><i class="fa-solid fa-hourglass-half"></i> ${ctx.esc(ctx.nomes[v.chooser])} está escolhendo...</div>`;
      const kb = v.phase === 'adivinha' && v.chooser !== me && me >= 0 ? `<div class="fkb">${LETTERS.map(l => `<button class="fk ${v.got.includes(l) ? 'ok' : v.wrong.includes(l) ? 'no' : ''}" data-l="${l}" ${!can || v.got.includes(l) || v.wrong.includes(l) ? 'disabled' : ''}>${l.toUpperCase()}</button>`).join('')}</div>
        <div class="fguess"><input type="text" id="fGuess" maxlength="24" placeholder="Arriscar a palavra inteira" autocomplete="off" ${can ? '' : 'disabled'}><button class="btn" id="fGo" ${can ? '' : 'disabled'}><i class="fa-solid fa-bolt"></i> Arriscar</button></div>` : '';
      const lastTxt = v.last ? (v.last.chute !== undefined ? `${ctx.esc(ctx.nomes[v.last.i])} arriscou "${ctx.esc(v.last.chute)}" e ${v.last.ok ? 'acertou!' : 'errou (2 erros)'}` : `${ctx.esc(ctx.nomes[v.last.i])} chutou ${v.last.l.toUpperCase()}: ${v.last.ok ? 'tem ' + v.last.n + '!' : 'não tem'}`) : '';
      el.innerHTML = `<div class="forca"><div class="fboard">${gallows}<div class="finfo"><span class="chip"><i class="fa-solid fa-tag"></i> ${ctx.esc(v.cat || 'Palavra')}</span><span class="chip">Rodada ${Math.min(v.round, v.total)} de ${v.total}</span><span class="chip ${v.err >= 4 ? 'warn' : ''}"><i class="fa-solid fa-skull"></i> ${v.err}/6 erros</span>${v.wrong.length ? `<span class="fwrong">${v.wrong.map(l => l.toUpperCase()).join(' ')}</span>` : ''}</div></div>
        ${word}<div class="flast">${ctx.esc(lastTxt)}</div>${kb}${v.mineWord && v.phase === 'adivinha' ? '<p class="mute" style="margin:0">Essa é a sua palavra: torça para errarem!</p>' : ''}</div>`;
      el.querySelectorAll('.fk').forEach(b => b.onclick = () => { ctx.som('clique'); ctx.enviar({ a: 'letra', l: b.dataset.l }); });
      const go = el.querySelector('#fGo'); if (go) { go.onclick = () => ctx.enviar({ a: 'chute', w: el.querySelector('#fGuess').value }); el.querySelector('#fGuess').onkeydown = ev => { if (ev.key === 'Enter') go.click(); }; }
      if (!el._kb) { el._kb = true; document.addEventListener('keydown', ev => { if (ev.target.closest && ev.target.closest('input,textarea,select')) return; const b = el.querySelector(`.fk[data-l="${ev.key.toLowerCase()}"]:not(:disabled)`); if (b) b.click(); }); }
      const A = ctx.anterior; if (A && v.last && JSON.stringify(A.last) !== JSON.stringify(v.last)) { const L = v.last; // uma badalada por letra achada; giz quando o boneco ganha um pedaço
        if (L.ok) for (let q = 0; q < Math.min(L.n || 1, 4); q++) setTimeout(() => ctx.som('certo'), q * 120); else { ctx.som('errado'); setTimeout(() => ctx.som('giz'), 160); }
        if (L.fim === 'acertou' || (L.chute && L.ok)) setTimeout(() => ctx.som('ponto'), 450); else if (L.fim === 'forca') setTimeout(() => ctx.som('derrota', { vol: .7 }), 500); }
    }
  });
})();
