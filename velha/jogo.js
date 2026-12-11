/* Jogo da Velha · Budegames */
(() => {
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const winner = b => { for (const l of LINES) if (b[l[0]] >= 0 && b[l[0]] === b[l[1]] && b[l[1]] === b[l[2]]) return l; return null; };
  function mm(b, p, me) { // minimax: +10 vitória de me
    const w = winner(b); if (w) return b[w[0]] === me ? 10 : -10;
    if (b.every(x => x >= 0)) return 0;
    let best = p === me ? -99 : 99;
    for (let k = 0; k < 9; k++) if (b[k] < 0) { b[k] = p; const v = mm(b, 1 - p, me) * .9; b[k] = -1; best = p === me ? Math.max(best, v) : Math.min(best, v); }
    return best;
  }
  const X = '<svg viewBox="0 0 100 100" class="mk x"><path d="M22 22 L78 78" pathLength="1"/><path d="M78 22 L22 78" pathLength="1"/></svg>';
  const O = '<svg viewBox="0 0 100 100" class="mk o"><circle cx="50" cy="50" r="30" pathLength="1"/></svg>';
  Mesa.iniciar({
    id: 'velha', titulo: 'Jogo da Velha', prefixo: 'velha-budegames-',
    descricao: 'O clássico de três em linha, para jogar rapidinho enquanto espera a turma. Contra um amigo ou contra o robô.',
    cores: ['#e0574b', '#3d8bff'], lugares: { min: 2, max: 2 },
    nomesLugar: (k) => k === 0 ? 'joga com X na 1ª partida' : 'joga com O na 1ª partida',
    config: [{ k: 'inicio', label: 'Quem começa', opcoes: [['alterna', 'Alterna a cada partida'], ['perdedor', 'Quem perdeu a última'], ['p1', 'Sempre o jogador 1']], padrao: 'alterna' }],
    regras: '<li>Cada um marca uma casa por vez: quem começa joga com <b>X</b>, o outro com <b>O</b>.</li><li>Vence quem fizer <b>três em linha</b> (na horizontal, vertical ou diagonal).</li><li>Se as 9 casas encherem sem ninguém fechar uma linha, <b>deu velha</b>: empate.</li>',
    capa: `<svg viewBox="0 0 300 300" style="width:70%;filter:drop-shadow(0 8px 14px rgba(0,0,0,.4))"><rect x="20" y="20" width="260" height="260" rx="18" fill="#f6efdc"/><g stroke="#3b2210" stroke-width="7" stroke-linecap="round"><path d="M110 45v210M190 45v210M45 110h210M45 190h210"/></g><g stroke="#e0574b" stroke-width="10" stroke-linecap="round"><path d="M60 60l35 35M95 60l-35 35M205 135l35 35M240 135l-35 35M60 205l35 35M95 205l-35 35"/></g><g fill="none" stroke="#3d8bff" stroke-width="10"><circle cx="150" cy="77" r="20"/><circle cx="150" cy="150" r="20"/></g><path d="M50 78L250 222" stroke="#e9b84a" stroke-width="0"/></svg>`,
    novo(cfg, n, prev) {
      let first = 0;
      if (prev) { if (cfg.inicio === 'alterna') first = 1 - prev.first; else if (cfg.inicio === 'perdedor') first = prev.win ? 1 - prev.win.i : 1 - prev.first; }
      return { b: new Array(9).fill(-1), first, turn: first, win: null, draw: false, last: -1 };
    },
    vez: e => e.win || e.draw ? [] : [e.turn],
    agir(e, i, m) {
      if (e.win || e.draw) return 'A partida acabou.';
      if (i !== e.turn) return 'Não é a sua vez.';
      const k = m.k | 0; if (k < 0 || k > 8 || e.b[k] >= 0) return 'Essa casa já está marcada.';
      e.b[k] = i; e.last = k;
      const l = winner(e.b); if (l) e.win = { i, line: l };
      else if (e.b.every(x => x >= 0)) e.draw = true;
      else e.turn = 1 - i;
    },
    visao: e => ({ b: e.b, first: e.first, turn: e.turn, win: e.win, draw: e.draw, last: e.last }),
    fim: e => e.win ? { vencedores: [e.win.i], texto: `{n${e.win.i}} fez três em linha!` } : e.draw ? { empate: true, texto: 'Deu velha! Ninguém fechou uma linha.' } : null,
    robo(e, i, lvl) {
      const free = e.b.map((x, k) => x < 0 ? k : -1).filter(k => k >= 0);
      const miss = { facil: .55, medio: .18, dificil: 0 }[lvl] ?? .18;
      if (Math.random() < miss) return { k: free[Math.floor(Math.random() * free.length)] };
      let best = -999, opts = [];
      for (const k of free) { e.b[k] = i; const v = mm(e.b, 1 - i, i); e.b[k] = -1; if (v > best + 1e-9) { best = v; opts = [k]; } else if (Math.abs(v - best) < 1e-9) opts.push(k); }
      return { k: opts[Math.floor(Math.random() * opts.length)] };
    },
    status: (v, i, ns) => i < 0 ? `Vez de ${ns[v.turn]} (${v.turn === v.first ? 'X' : 'O'})` : v.turn === i ? `Sua vez: você joga com ${i === v.first ? 'X' : 'O'}` : `Vez de ${ns[v.turn]} · você é ${i === v.first ? 'X' : 'O'}`,
    extraChip: (v, i) => ` <b style="margin-left:4px">${i === v.first ? 'X' : 'O'}</b>`,
    desenhar(el, v, ctx) {
      const can = ctx.meuTurno, ant = ctx.anterior;
      const mark = p => p < 0 ? '' : (p === v.first ? X : O).replace('<svg ', `<svg style="stroke:${ctx.cores[p]}" `); // a cor da marca é a cor de quem jogou (igual ao chip)
      el.innerHTML = `<div class="velha">${v.b.map((p, k) => `<button class="vc ${p < 0 && can ? 'can' : ''} ${v.win && v.win.line.includes(k) ? 'win' : ''} ${ant && ant.b[k] < 0 && p >= 0 ? 'new' : ''}" data-k="${k}" ${p >= 0 || !can ? 'tabindex="-1"' : ''} aria-label="casa ${k + 1}${p >= 0 ? (p === v.first ? ': X' : ': O') : ''}">${mark(p)}${p < 0 && can ? `<span class="ghost">${ctx.gi === v.first ? X : O}</span>` : ''}</button>`).join('')}
        <svg class="grid" viewBox="0 0 300 300" aria-hidden="true"><path d="M100 12v276M200 12v276M12 100h276M12 200h276"/></svg>
        ${v.win ? (() => { const a = v.win.line[0], b = v.win.line[2], cx = k => (k % 3) * 100 + 50, cy = k => Math.floor(k / 3) * 100 + 50; return `<svg class="wl" viewBox="0 0 300 300" aria-hidden="true"><path pathLength="1" d="M${cx(a) - (cx(b) - cx(a)) * .18} ${cy(a) - (cy(b) - cy(a)) * .18}L${cx(b) + (cx(b) - cx(a)) * .18} ${cy(b) + (cy(b) - cy(a)) * .18}"/></svg>`; })() : ''}</div>`;
      el.querySelectorAll('.vc').forEach(b => b.onclick = () => { if (!ctx.meuTurno) return ctx.toast('Aguarde a sua vez.'); if (v.b[+b.dataset.k] >= 0) return; ctx.enviar({ k: +b.dataset.k }); });
      if (ant && v.last >= 0 && ant.b[v.last] < 0) ctx.som('giz');
    }
  });
})();
