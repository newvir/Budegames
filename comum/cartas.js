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
  return { SUITS, SYM, SNAME, R52, R40, rank, suit, isJoker, nome, baralho, shuffle, html };
})();
if (typeof module !== 'undefined') module.exports = Cartas;
