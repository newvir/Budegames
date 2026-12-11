/* Pedra, Papel e Tesoura · Budegames */
(() => {
  const OPS = ['pedra', 'papel', 'tesoura'], ICON = { pedra: 'fa-hand-back-fist', papel: 'fa-hand', tesoura: 'fa-hand-scissors' };
  const NOME = { pedra: 'Pedra', papel: 'Papel', tesoura: 'Tesoura' };
  const beats = (a, b) => (a === 'pedra' && b === 'tesoura') || (a === 'tesoura' && b === 'papel') || (a === 'papel' && b === 'pedra');
  const counter = x => ({ pedra: 'papel', papel: 'tesoura', tesoura: 'pedra' })[x];
  Mesa.iniciar({
    id: 'ppt', titulo: 'Pedra, Papel e Tesoura', prefixo: 'ppt-budegames-',
    descricao: 'Jo-ken-pô valendo placar! Cada um escolhe em segredo, as mãos aparecem juntas e quem vencer a melhor de 3, 5 ou 7 leva.',
    cores: ['#e0574b', '#3d8bff'], lugares: { min: 2, max: 2 },
    config: [{ k: 'melhor', label: 'Partida', opcoes: [[3, 'Melhor de 3'], [5, 'Melhor de 5'], [7, 'Melhor de 7']], padrao: 5 }],
    regras: '<li>Os dois escolhem ao mesmo tempo, em segredo: <b>pedra</b>, <b>papel</b> ou <b>tesoura</b>.</li><li>Pedra quebra a tesoura, tesoura corta o papel e papel embrulha a pedra. Escolhas iguais empatam a rodada.</li><li>Vence quem ganhar a maioria das rodadas (melhor de 3, 5 ou 7).</li>',
    capa: `<div class="pcap"><i class="fa-solid fa-hand-back-fist"></i><i class="fa-solid fa-hand"></i><i class="fa-solid fa-hand-scissors"></i></div>`,
    roboDelay: lv => lv === 'dificil' ? 500 : 900,
    novo: (cfg, n, prev) => ({ best: +cfg.melhor || 5, ch: [null, null], score: [0, 0], hist: [], phase: 'escolha', round: 1, win: null }),
    vez: e => e.win !== null || e.phase !== 'escolha' ? [] : [0, 1].filter(i => !e.ch[i]),
    tick: e => e.phase === 'mostra' && e.win === null ? 2200 : 0,
    passo(e) { e.ch = [null, null]; e.phase = 'escolha'; e.round++; },
    agir(e, i, m) {
      if (e.win !== null) return 'A partida acabou.';
      if (e.phase !== 'escolha') return 'Aguarde a próxima rodada.';
      if (!m || !OPS.includes(m.x)) return 'Escolha pedra, papel ou tesoura.';
      if (e.ch[i]) return 'Você já escolheu.';
      e.ch[i] = m.x;
      if (e.ch[0] && e.ch[1]) {
        const [a, b] = e.ch, r = a === b ? -1 : beats(a, b) ? 0 : 1;
        if (r >= 0) e.score[r]++;
        e.hist.push({ a, b, r }); e.phase = 'mostra';
        const need = Math.floor(e.best / 2) + 1;
        if (e.score[0] >= need) e.win = 0; else if (e.score[1] >= need) e.win = 1;
      }
    },
    visao(e, i) {
      const show = e.phase === 'mostra' || e.win !== null;
      return { best: e.best, score: e.score, hist: e.hist, phase: e.phase, round: e.round, win: e.win, chose: e.ch.map(Boolean), mine: i >= 0 ? e.ch[i] : null, ch: show ? (e.hist[e.hist.length - 1] ? [e.hist[e.hist.length - 1].a, e.hist[e.hist.length - 1].b] : e.ch) : null };
    },
    fim: e => e.win !== null ? { vencedores: [e.win], texto: `{n${e.win}} venceu por ${e.score[e.win]} a ${e.score[1 - e.win]}!` } : null,
    robo(e, i, lvl) {
      if (lvl === 'facil' || e.hist.length < 2) return { x: OPS[Math.floor(Math.random() * 3)] };
      const opp = e.hist.map(h => i === 0 ? h.b : h.a), mine = e.hist.map(h => i === 0 ? h.a : h.b);
      if (lvl === 'medio') { const f = {}; opp.forEach(x => f[x] = (f[x] || 0) + 1); const top = OPS.slice().sort((a, b) => (f[b] || 0) - (f[a] || 0))[0]; return { x: Math.random() < .55 ? counter(top) : OPS[Math.floor(Math.random() * 3)] }; }
      // difícil: aprende o que o adversário costuma jogar depois de cada jogada dele (e um pouco de surpresa)
      const last = opp[opp.length - 1], nxt = {};
      for (let k = 1; k < opp.length; k++) if (opp[k - 1] === last) nxt[opp[k]] = (nxt[opp[k]] || 0) + 2;
      const lastR = e.hist[e.hist.length - 1].r, lost = lastR >= 0 && lastR !== i;
      // quem perde tende a trocar para o que venceria a jogada anterior do outro
      if (lost) { const guess = counter(mine[mine.length - 1]); nxt[guess] = (nxt[guess] || 0) + 1; }
      const guess = OPS.slice().sort((a, b) => (nxt[b] || 0) - (nxt[a] || 0))[0];
      return { x: Math.random() < .8 ? counter(guess) : OPS[Math.floor(Math.random() * 3)] };
    },
    status(v, i, ns) {
      if (v.phase === 'mostra') { const h = v.hist[v.hist.length - 1]; return h.r < 0 ? 'Empate na rodada!' : (h.r === i ? 'Você ganhou a rodada!' : `${ns[h.r]} ganhou a rodada`); }
      if (i < 0) return `Rodada ${v.round}: escolhendo...`;
      return v.mine ? `Você escolheu ${NOME[v.mine].toLowerCase()}. Aguardando ${ns[1 - i]}...` : `Rodada ${v.round}: escolha a sua mão`;
    },
    desenhar(el, v, ctx) {
      const me = ctx.gi, opp = me >= 0 ? 1 - me : 1, mineI = me >= 0 ? me : 0;
      const showing = v.phase === 'mostra' || v.win !== null;
      const h = v.hist[v.hist.length - 1];
      const hand = (who, choice, side) => `<div class="phand ${side} ${showing ? 'shown' : v.chose[who] ? 'ready' : 'think'} ${showing && h && h.r === who ? 'won' : ''}"><div class="pfist"><i class="fa-solid ${showing ? ICON[choice] : 'fa-hand-back-fist'}"></i></div><b>${ctx.esc(ctx.nomes[who])}</b><span class="mute">${showing ? NOME[choice] : v.chose[who] ? 'já escolheu' : 'pensando...'}</span></div>`;
      const need = Math.floor(v.best / 2) + 1;
      const pips = who => Array.from({ length: need }, (_, k) => `<i class="${k < v.score[who] ? 'on' : ''}"></i>`).join('');
      const fresh = showing && ctx.anterior && ctx.anterior.phase === 'escolha';
      el.innerHTML = `<div class="ppt"><div class="pscore"><span>${ctx.esc(ctx.nomes[mineI])} <span class="pp">${pips(mineI)}</span></span><b>${v.score[mineI]} × ${v.score[opp]}</b><span><span class="pp">${pips(opp)}</span> ${ctx.esc(ctx.nomes[opp])}</span></div>
        <div class="parena ${fresh ? 'reveal' : ''}">${hand(mineI, showing && h ? (mineI === 0 ? h.a : h.b) : null, 'l')}<div class="pvs">${showing && h ? (h.r < 0 ? 'EMPATE' : h.r === mineI ? (me >= 0 ? 'GANHOU' : 'VENCEU') : (me >= 0 ? 'PERDEU' : 'VENCEU')) : 'VS'}</div>${hand(opp, showing && h ? (opp === 0 ? h.a : h.b) : null, 'r')}</div>
        ${me >= 0 && v.phase === 'escolha' && v.win === null ? `<div class="pbtns">${OPS.map(o => `<button class="pbtn ${v.mine === o ? 'sel' : ''}" data-x="${o}" ${v.mine ? 'disabled' : ''}><i class="fa-solid ${ICON[o]}"></i><span>${NOME[o]}</span></button>`).join('')}</div>` : ''}
        <div class="phist">${v.hist.map((x, k) => `<span title="Rodada ${k + 1}" class="${x.r < 0 ? 'e' : x.r === mineI ? 'w' : 'l'}"><i class="fa-solid ${ICON[mineI === 0 ? x.a : x.b]}"></i><i class="fa-solid ${ICON[mineI === 0 ? x.b : x.a]}"></i></span>`).join('')}</div></div>`;
      el.querySelectorAll('.pbtn').forEach(b => b.onclick = () => { ctx.som('clique'); ctx.enviar({ x: b.dataset.x }); });
      if (fresh) { // jo... ken... pô! (no ritmo da animação das mãos)
        ctx.som('tambor'); setTimeout(() => ctx.som('tambor'), 290); setTimeout(() => ctx.som('revelar'), 560);
        setTimeout(() => ctx.som(h.r < 0 ? 'empate' : me < 0 || h.r === mineI ? 'certo' : 'errado'), 820);
      } else if (ctx.anterior && v.phase === 'escolha' && ctx.anterior.phase === 'escolha' && JSON.stringify(ctx.anterior.chose) !== JSON.stringify(v.chose)) ctx.som('pedra'); // alguém escolheu
    }
  });
})();
