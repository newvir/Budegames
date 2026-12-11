/* Budegames · cartas de baralho (desenho e utilidades comuns aos jogos de cartas).
   Carta = texto: valor + naipe. Valores A 2..10 J Q K; naipes p (paus) c (copas) e (espadas) o (ouros). Coringa: 'X1', 'X2'... */
const Cartas = (() => {
  const SUITS = ['p', 'c', 'e', 'o'];
  const SYM = { o: '♦︎', e: '♠︎', c: '♥︎', p: '♣︎' }, SNAME = { o: 'ouros', e: 'espadas', c: 'copas', p: 'paus' };
  const RN = { A: 'Ás', J: 'Valete', Q: 'Dama', K: 'Rei' };
  const rank = c => c[0] === 'X' ? 'X' : c.slice(0, -1);
  const suit = c => c[0] === 'X' ? 'x' : c.slice(-1);
  const isJoker = c => c[0] === 'X';
  const nome = c => isJoker(c) ? 'Coringa' : (RN[rank(c)] || rank(c)) + ' de ' + SNAME[suit(c)];
  function baralho(ranks, decks = 1, jokers = 0) {
    const d = []; for (let k = 0; k < decks; k++) for (const r of ranks) for (const s of SUITS) d.push(r + s);
    for (let j = 0; j < jokers; j++) d.push('X' + (j + 1));
    return d;
  }
  const R52 = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], R40 = ['A', '2', '3', '4', '5', '6', '7', 'J', 'Q', 'K'];
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // HTML de uma carta. o: { cls, attrs, back, mini }
  function html(c, o = {}) {
    if (!c || o.back || c === '?') return `<span class="bc back ${o.cls || ''}" ${o.attrs || ''}></span>`;
    if (isJoker(c)) return `<span class="bc joker ${o.cls || ''}" ${o.attrs || ''} title="Coringa"><b>★</b><small>CORINGA</small></span>`;
    const r = rank(c), s = suit(c), red = s === 'c' || s === 'o';
    return `<span class="bc ${red ? 'r' : ''} ${o.cls || ''}" ${o.attrs || ''} title="${nome(c)}"><span class="ix">${r}<i>${SYM[s]}</i></span><span class="pip">${SYM[s]}</span></span>`;
  }
  /* sons de mesa de baralho: compara a tela anterior (A) com a nova (v) e toca o que aconteceu.
     o.mesa = nome do campo com as cartas jogadas na rodada; o.monte = campo com o tamanho do monte. */
  function sons(ctx, A, v, o) {
    if (!A || !v || (A.seq === v.seq && A.phase === v.phase)) return;
    o = o || {}; const sum = x => (x.counts || []).reduce((a, b) => a + b, 0);
    const T0 = (o.mesa && A[o.mesa]) || [], T1 = (o.mesa && v[o.mesa]) || [];
    const mon0 = o.monte ? A[o.monte] : null, mon1 = o.monte ? v[o.monte] : null;
    const dealt = sum(v) - sum(A) >= 2 && T1.length === 0 && !(o.monte && mon1 < mon0 && mon0 - mon1 === sum(v) - sum(A) && sum(A) > 0);
    if (dealt) { ctx.som('distribuir', { n: Math.min(8, sum(v) - sum(A)) }); return; }
    if (A.phase === 'mostra' && v.phase !== 'mostra') ctx.som('vaza');
    if (T1.length > T0.length) { const x = T1[T1.length - 1]; ctx.som(x && (x.c === null) ? 'clique' : 'carta'); }
    if (o.monte && mon1 < mon0 && mon0 - mon1 <= 12) { const d = Math.min(3, mon0 - mon1); for (let q = 0; q < d; q++) setTimeout(() => ctx.som('comprar'), q * 140); }
  }
  const curto = c => isJoker(c) ? 'Coringa' : rank(c) + SYM[suit(c)];
  const lista = a => a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
  return { SUITS, SYM, SNAME, R52, R40, rank, suit, isJoker, nome, curto, lista, baralho, shuffle, html, sons };
})();
if (typeof module !== 'undefined') module.exports = Cartas;
/* mão que não cabe na largura: aumenta a sobreposição das cartas (sem rolagem e sem cortar a primeira carta) */
(() => {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  const fit = h => {
    const cs = h.querySelectorAll(':scope > .bc'), n = cs.length; if (n < 2) { h.style.removeProperty('--ml'); return; }
    const w = cs[0].offsetWidth, box = h.parentElement; if (!w || !box) return;
    const pad = parseFloat(getComputedStyle(h).paddingLeft) + parseFloat(getComputedStyle(h).paddingRight);
    const avail = Math.min(box.clientWidth, innerWidth) - pad - 4, base = -(h.classList.contains('wide') ? .18 : .38) * w;
    let ml = (avail - w) / (n - 1) - w, rows = 1;
    if (ml < -.7 * w && n > 12) { rows = 2; const per = Math.ceil(n / 2); ml = (avail - w) / (per - 1) - w; cs.forEach((c, k) => c.style.marginLeft = k === per ? '0' : ''); } // mão enorme (ex.: pegou o lixo do buraco): duas fileiras
    else cs.forEach(c => c.style.marginLeft = '');
    h.classList.toggle('duas', rows === 2);
    ml = Math.max(-.7 * w, Math.min(base, ml));
    const v = ml.toFixed(1) + 'px'; if (h.style.getPropertyValue('--ml') !== v) h.style.setProperty('--ml', v);
  };
  const fix = () => document.querySelectorAll('.chand').forEach(fit);
  // o MutationObserver roda antes da pintura: a mão já aparece no lugar certo, sem pulo a cada redesenho
  let q = 0; const later = () => { if (!q) q = requestAnimationFrame(() => { q = 0; fix(); }); };
  const go = () => { new MutationObserver(fix).observe(document.body, { childList: true, subtree: true }); addEventListener('resize', later); fix(); };
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
})();
