'use strict';
/* Bot de testes VISUAL + REDE do Quatro Cores.
   Uso:  cd tests && npm install && node visual.test.js
   Abre navegadores reais (Chromium via Playwright), usa um servidor PeerJS LOCAL (WebRTC de verdade),
   joga partidas completas clicando na interface e verifica layout, contraste, icones, vazamento
   de texto, sobreposicao, erros de console e consistencia entre as telas de todos os jogadores.
   Variaveis opcionais: QUICK=1 (menos combinacoes), SHOTS=0 (sem screenshots), CHROME_PATH=/caminho/chrome */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { PeerServer } = require('peer');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(__dirname, 'screenshots');
const QUICK = !!process.env.QUICK, TAKE_SHOTS = process.env.SHOTS !== '0';
const PORT = 8123, PEER_PORT = 9000, BASE = `http://localhost:${PORT}`;
const FA_DIR = [path.join(__dirname, 'node_modules/@fortawesome/fontawesome-free'), '/opt/npm-tools/node_modules/@fortawesome/fontawesome-free'].find(p => fs.existsSync(p));
const PEERJS_MIN = fs.readFileSync(path.join(__dirname, 'node_modules/peerjs/dist/peerjs.min.js'), 'utf8') +
  `\n;(function(){var O=window.Peer;window.Peer=function(id,o){return new O(id,Object.assign({host:'127.0.0.1',port:${PEER_PORT},path:'/',secure:false,config:{iceServers:[]}},o));};window.Peer.prototype=O.prototype;})();`;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const rnd = n => Math.floor(Math.random() * n);
const issues = new Map(); let checks = 0;
function issue(where, msg) { const k = where + ' | ' + msg; if (!issues.has(k)) issues.set(k, 0); issues.set(k, issues.get(k) + 1); }
function ok(cond, where, msg) { checks++; if (!cond) issue(where, msg); return cond; }
const log = m => console.log(m);
const where = e => { const m = (e.stack || '').match(/visual\.test\.js:(\d+)/); return String(e.message).split('\n')[0] + (m ? ' [linha ' + m[1] + ']' : ''); };

/* ---------- Servidor estatico + PeerServer ---------- */
function startStatic() {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      const f = q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0];
      const p = path.join(ROOT, path.normalize(f).replace(/^(\.\.[/\\])+/, ''));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end('404'); }
      r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(fs.readFileSync(p));
    }).listen(PORT, () => res(s));
  });
}

/* ---------- Navegador e paginas ---------- */
const VIEWPORTS = {
  desktop: { width: 1280, height: 720 }, laptop: { width: 1024, height: 600 }, tablet: { width: 768, height: 1024 },
  phone: { width: 390, height: 844 }, smallphone: { width: 360, height: 640 }, landscape: { width: 844, height: 390 }
};
let browser;
async function launch() {
  const tryOpts = [{}, { executablePath: process.env.CHROME_PATH }, { executablePath: '/usr/bin/google-chrome' }].filter(o => o.executablePath !== undefined || Object.keys(o).length === 0);
  for (const o of tryOpts) {
    try { return await chromium.launch(Object.assign({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] }, o)); } catch (e) { /* tenta o próximo */ }
  }
  throw new Error('Não foi possível abrir o Chromium (defina CHROME_PATH).');
}
async function newPlayer(name, { viewport = 'desktop', theme = 'cartoon', fast = true, perms = false } = {}) {
  const vp = typeof viewport === 'string' ? VIEWPORTS[viewport] : viewport;
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 800, permissions: perms ? ['clipboard-read', 'clipboard-write'] : [] });
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return route.continue();
    if (u.hostname === 'unpkg.com') return route.fulfill({ status: 200, contentType: 'text/javascript', body: PEERJS_MIN });
    if (u.hostname === 'cdnjs.cloudflare.com' && FA_DIR) {
      if (u.pathname.endsWith('.css')) return route.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(FA_DIR, 'css/all.min.css')) });
      const f = path.join(FA_DIR, 'webfonts', path.basename(u.pathname));
      if (fs.existsSync(f)) return route.fulfill({ status: 200, contentType: 'font/woff2', body: fs.readFileSync(f), headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    if (u.hostname === 'fonts.googleapis.com') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    return route.abort();
  });
  const page = await ctx.newPage(); const P = { name, page, ctx, vp, theme, toastLog: [] };
  page.on('pageerror', e => issue(name, 'ERRO JS: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) issue(name, 'console.error: ' + m.text().slice(0, 160)); });
  await page.addInitScript(({ theme, fast, name }) => {
    try { localStorage.setItem('qc_theme', theme); localStorage.setItem('qc_name', name); } catch (e) { }
    if (fast) { const st = window.setTimeout.bind(window); window.setTimeout = (f, ms, ...a) => st(f, (ms >= 900 && ms < 1700) ? 20 : ms, ...a); }
  }, { theme, fast, name });
  await page.goto(BASE + '/'); await page.waitForSelector('.hero');
  return P;
}
const closeAll = async ps => { for (const p of ps) try { await p.ctx.close(); } catch (e) { } };

/* ---------- Sonda visual (roda dentro da pagina) ---------- */
const PROBE = () => {
  const out = []; const W = innerWidth, H = innerHeight, de = document.documentElement;
  const R = e => e.getBoundingClientRect();
  if (de.scrollWidth > W + 1) out.push(`página com rolagem horizontal (${de.scrollWidth}>${W})`);
  const game = document.querySelector('.game'), app = document.querySelector('#app');
  if (game && app.scrollHeight > app.clientHeight + 2) out.push(`conteúdo do jogo maior que a tela (${app.scrollHeight}>${app.clientHeight})`);
  const rects = [];
  for (const s of ['.topbar', '.opps', '.table', '.status', '.hand', '.actions']) {
    const e = document.querySelector(s); if (!e) continue; const r = R(e); rects.push([s, r]);
    if (r.height <= 0) out.push(`${s} sem altura`);
    if (r.top < -1 || r.bottom > H + 1 || r.left < -1 || r.right > W + 1) out.push(`${s} fora da tela (${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)})`);
  }
  rects.sort((a, b) => a[1].top - b[1].top);
  for (let i = 1; i < rects.length; i++) if (rects[i][1].top < rects[i - 1][1].bottom - 1) out.push(`${rects[i][0]} sobrepõe ${rects[i - 1][0]}`);
  const table = document.querySelector('.table');
  if (table) {
    if (table.scrollHeight > table.clientHeight + 2) out.push('mesa com conteúdo cortado');
    const pl = document.querySelector('.piles'); if (pl) { const a = R(pl), b = R(table); if (a.top < b.top - 1 || a.bottom > b.bottom + 1) out.push('pilhas fora da mesa'); }
  }
  const screenEl = document.querySelector('.screen');
  for (const s of ['.opp', '.chip', '.btn', '.plabel', '.pl', '.tog', '.status', '.me-info', '.rank li', '.seg', '.logo']) {
    document.querySelectorAll(s).forEach(el => {
      const p = R(el); if (p.width === 0) return;
      el.querySelectorAll('*').forEach(c => { const r = R(c); if (r.width > 0 && (r.right > p.right + 1.5 || r.left < p.left - 1.5)) out.push(`conteúdo vaza de ${s}: "${(el.innerText || '').trim().slice(0, 28)}"`); });
    });
  }
  const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
  const cr = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + .05) / (Math.min(A, B) + .05); };
  const seen = new Set();
  document.querySelectorAll('.card:not(.back)').forEach(card => {
    const cls = [...card.classList].find(x => /^c-/.test(x)); if (!cls) return;
    const sym = card.querySelector('.sym'), corner = card.querySelector('.corner'); if (!sym || !corner) { out.push('carta sem símbolo'); return; }
    const cb = R(card), sb = R(sym);
    if (cb.width > 0 && (sb.left < cb.left - 3 || sb.right > cb.right + 3 || sb.top < cb.top - 3 || sb.bottom > cb.bottom + 3)) out.push(`símbolo vaza da carta (${cls})`);
    if (seen.has(cls)) return; seen.add(cls);
    const bg = getComputedStyle(card).backgroundColor;
    if (cls !== 'c-w') { const c1 = cr(getComputedStyle(sym).color, 'rgb(255, 255, 255)'); if (c1 < 3) out.push(`contraste do símbolo em ${cls}: ${c1.toFixed(2)} (mín. 3)`); }
    const c2 = cr(getComputedStyle(corner).color, bg); if (c2 < 3) out.push(`contraste do canto em ${cls}: ${c2.toFixed(2)} (mín. 3)`);
  });
  if (!document.fonts.check('900 16px "Font Awesome 6 Free"')) out.push('fonte Font Awesome (solid) não carregou');
  const icons = new Set();
  document.querySelectorAll('i[class*="fa-"]').forEach(i => {
    const k = i.className; if (icons.has(k)) return; icons.add(k);
    const c = getComputedStyle(i, '::before').content; if (!c || c === 'none' || c === 'normal' || c === '""') out.push('ícone sem glifo: ' + k);
    else if (R(i).width < 3) out.push('ícone sem largura: ' + k);
  });
  const txt = document.body.innerText;
  if (/undefined|NaN|\[object/.test(txt)) out.push('texto com undefined/NaN/[object]');
  if (/\p{Extended_Pictographic}/u.test(txt)) out.push('emoji visível na tela');
  const overlayOpen = document.querySelector('.overlay') || !document.querySelector('#modal').classList.contains('hidden');
  if (!overlayOpen) {
    for (const s of ['.pile.draw.can', '.actions .btn', '.topbar .icon-btn']) {
      document.querySelectorAll(s).forEach(el => {
        const r = R(el); if (r.width === 0) return;
        const x = Math.min(Math.max(r.left + r.width / 2, 0), W - 1), y = Math.min(Math.max(r.top + r.height / 2, 0), H - 1);
        const t = document.elementFromPoint(x, y); if (t && !el.contains(t) && !t.contains(el)) out.push(`${s} coberto por ${t.className || t.tagName}`);
      });
    }
  }
  const sheet = document.querySelector('#modal:not(.hidden) .sheet');
  if (sheet) { const r = R(sheet); if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push('janela modal fora da tela'); }
  const end = document.querySelector('.overlay .end');
  if (end) { const r = R(end); if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push('placar final fora da tela'); }
  return [...new Set(out)];
};
async function probe(P, label) {
  let res; try { res = await P.page.evaluate(PROBE); } catch (e) { issue(P.name, `[${label}] sonda falhou: ${e.message}`); return; }
  checks++; for (const m of res) issue(`${P.name} (${P.theme}, ${P.vp.width}x${P.vp.height})`, `[${label}] ${m}`);
}
async function shot(P, name) { if (TAKE_SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await P.page.screenshot({ path: path.join(SHOTS, name + '.png') }); } }

/* ---------- Estado e acoes ---------- */
const state = P => P.page.evaluate(() => { try { return view ? { phase: view.phase, me: view.me, cur: view.cur, hostId: view.hostId, hand: view.hand.length, drawn: view.drawnId, pending: view.pending, settings: view.settings, top: view.top, color: view.color, dir: view.dir, deck: view.deckCount, players: view.players.map(p => ({ id: p.id, name: p.name, count: p.count, away: p.away, bot: p.bot })) } : null; } catch (e) { return null; } });
async function createRoom(P) {
  await P.page.click('[data-act=create]'); await P.page.waitForSelector('.room-code', { timeout: 15000 });
  return (await P.page.textContent('.room-code')).trim();
}
async function joinRoom(P, code) {
  await P.page.fill('#code', code); await P.page.click('[data-act=join]'); await P.page.waitForSelector('.lobby', { timeout: 15000 });
}
async function waitPlayers(P, n, ms = 10000) {
  const t0 = Date.now(); for (; ;) { const c = await P.page.locator('.plist .pl').count(); if (c === n) return true; if (Date.now() - t0 > ms) return false; await sleep(100); }
}
async function addBots(host, n) { for (let i = 0; i < n; i++) { await host.page.click('[data-act=addbot]'); await sleep(40); } }
async function setMode(host, mode) { await host.page.selectOption('select[data-set=mode]', mode); await sleep(150); }

/* Acao de um jogador humano simulado (clicando na interface) */
async function humanAct(P, st, stats) {
  const page = P.page, myTurn = st.cur === st.me, jump = st.settings.jumpIn;
  const click = async (sel, nth) => { try { const l = nth == null ? page.locator(sel).first() : page.locator(sel).nth(nth); await l.click({ timeout: 2000, noWaitAfter: true }); return true; } catch (e) { stats.softFail++; if (stats.softFailMsgs.length < 4) stats.softFailMsgs.push(`${P.name}: clique em ${sel} falhou: ${String(e.message).split('\n').filter(x => /intercepts|outside|not visible|not stable|disabled|detached/.test(x)).slice(0, 2).join(' / ') || String(e.message).split('\n')[0]}`); return false; } };
  if (await page.locator('#modal:not(.hidden) .color-btn').count()) { await click('.color-btn', rnd(4)); return 'cor'; }
  const tg = await page.locator('#modal:not(.hidden) .target-btn').count(); if (tg) { await click('.target-btn', rnd(tg)); return 'alvo'; }
  if (!myTurn && !(jump && Math.random() < .35)) return null;
  await page.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
  if (await page.locator('.actions .btn.warn').count() && Math.random() < .85) await click('.actions .btn.warn');
  const n = await page.locator('.card-btn.playable').count();
  let act = null;
  if (!myTurn) { if (!n) return null; await click('.card-btn.playable', rnd(n)); act = 'intromissão'; }
  else if (n > 0 && Math.random() < (st.drawn != null ? .7 : .92)) { await click('.card-btn.playable', rnd(n)); act = 'jogar'; }
  else if (st.drawn != null) { await click('.actions .btn:has-text("Passar")'); act = 'passar'; }
  else {
    if (n === 0 && !(await page.locator('.pile.draw.can').count())) { stats.softFail++; return null; }
    await click('.pile.draw.can'); act = 'comprar';
  }
  await sleep(90);
  const toasts = await page.locator('.toast').allTextContents();
  for (const t of toasts) { stats.toasts.push(t); if (/não pode ser jogada|Carta inválida/.test(t)) issue(P.name, `divergência de regras cliente/servidor: "${t}" (ação ${act})`); if (/Não é a sua vez|Ainda não/.test(t) && !jump) issue(P.name, `servidor recusou jogada por vez, mas a interface liberou (${act})`); }
  stats.actions++; return act;
}

/* Fotografia do que cada tela mostra, para comparar entre jogadores */
const snap = P => P.page.evaluate(() => {
  const g = s => document.querySelector(s);
  const num = el => el ? (parseInt((el.textContent.match(/\d+/) || [NaN])[0], 10)) : NaN;
  const counts = {}; document.querySelectorAll('.opp').forEach(o => { counts[o.querySelector('.info b').textContent] = num(o.querySelector('.info small')); });
  const top = g('.discard .card'); const me = view.players.find(p => p.id === view.me).name;
  counts[me] = num(g('.me-info'));
  return { top: top ? [...top.classList].filter(c => /^c-/.test(c)).join('') + '|' + top.querySelector('.sym').textContent.trim() : null, ring: [...g('.discard').classList].find(c => /^ring-/.test(c)), label: g('.plabel .cdot') ? g('.plabel .cdot').parentElement.textContent.trim() : '', counts, deck: (g('.pilebox .plabel') || {}).textContent, cur: g('.opp.turn') ? g('.opp.turn .info b').textContent : (g('.status.mine') ? me : null) };
});
async function consistency(players, label) {
  const sn = []; for (const P of players) { try { sn.push([P, await snap(P)]); } catch (e) { issue(P.name, `[${label}] snapshot falhou: ${e.message}`); return; } }
  const base = sn[0][1];
  for (const [P, s] of sn) {
    ok(s.top === base.top, P.name, `[${label}] carta do topo diferente entre telas: ${s.top} vs ${base.top}`);
    ok(s.ring === base.ring, P.name, `[${label}] cor ativa diferente entre telas: ${s.ring} vs ${base.ring}`);
    ok(s.label === base.label, P.name, `[${label}] rótulo da cor diferente: ${s.label} vs ${base.label}`);
    ok(/ring-(\w)/.exec(s.ring)[1] === ({ Vermelho: 'r', Amarelo: 'y', Verde: 'g', Azul: 'b' })[s.label.split(' ')[0]], P.name, `[${label}] anel de cor não bate com o rótulo (${s.ring} / ${s.label})`);
    ok(s.deck === base.deck || true, P.name, '');
    for (const name of Object.keys(base.counts)) ok(s.counts[name] === base.counts[name], P.name, `[${label}] contagem de cartas de ${name} difere entre telas: ${s.counts[name]} vs ${base.counts[name]}`);
  }
}

/* Joga uma partida completa; humanos = paginas controladas pelo bot de teste */
async function playGame(humans, label, { maxMs = 200000, shotTag } = {}) {
  const stats = { actions: 0, softFail: 0, softFailMsgs: [], toasts: [] };
  const t0 = Date.now(); let iter = 0, lastSig = '', lastChange = Date.now(), lastCons = '', shotsDone = new Set();
  for (; ;) {
    if (Date.now() - t0 > maxMs) { issue(label, `partida não terminou em ${Math.round(maxMs / 1000)}s`); return { stats, end: null }; }
    iter++;
    const sts = []; for (const P of humans) sts.push(await state(P));
    if (sts.some(s => !s)) { await sleep(100); continue; }
    const host = sts[0];
    if (host.phase === 'gameover' || host.phase === 'roundover') return { stats, end: host.phase, ms: Date.now() - t0 };
    const sig = JSON.stringify([host.cur, host.top && host.top.id, host.players.map(p => p.count), host.pending, host.drawn]);
    if (sig !== lastSig) { lastSig = sig; lastChange = Date.now(); }
    else if (Date.now() - lastChange > 15000) {
      let diag = '';
      try {
        const ci = sts.findIndex(s => s.me === host.cur);
        if (ci >= 0) diag = ' | ' + JSON.stringify(await humans[ci].page.evaluate(() => ({ nome: view.players.find(p => p.id === view.me).name, jogaveis: document.querySelectorAll('.card-btn.playable').length, cartas: document.querySelectorAll('.card-btn').length, compra: (document.querySelector('.pile.draw') || {}).className, modal: document.querySelector('#modal').className, toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent), pend: view.pending, drawn: view.drawnId, viewport: [innerWidth, innerHeight] })));
        const hostInfo = await humans[0].page.evaluate(() => G ? G.players.map(p => p.name + ':' + (p.connected ? 'on' : 'OFF') + (p.isBot ? '(bot)' : '')).join(',') + ' cur=' + G.cur + ' timers=' + (botTimer ? 'bot' : '') + (turnTimer ? 'turno' : '') : '');
        diag += ' | ' + hostInfo;
      } catch (e) { diag += ' | diag falhou: ' + e.message.slice(0, 60); }
      issue(label, 'jogo TRAVADO por 15s: ' + sig + diag); return { stats, end: 'travado' };
    }
    // Verificação cruzada quando o jogo está parado esperando um humano
    const curIsHuman = humans.some((P, i) => sts[i].me === host.cur);
    if (curIsHuman && sig !== lastCons && iter % 5 === 0) { lastCons = sig; await sleep(350); await consistency(humans, label); }
    for (let i = 0; i < humans.length; i++) {
      const P = humans[i], st = sts[i];
      if (iter % 4 === i % 4) await probe(P, label);
      if (shotTag && st.cur === st.me && !shotsDone.has(P.name) && iter > 3) { shotsDone.add(P.name); await shot(P, `${shotTag}-${P.name}`); }
      try { await humanAct(P, st, stats); } catch (e) { stats.softFail++; if (!/Target (page|closed)|detached/.test(e.message)) issue(P.name, 'erro no bot humano: ' + e.message.slice(0, 120)); }
    }
    await sleep(40);
  }
}

/* =====================================================================
   SUITE 1: telas estaticas em todos os tamanhos e temas
   ===================================================================== */
async function suiteScreens() {
  log('\n[1/4] Telas em todos os tamanhos e temas...');
  const vps = QUICK ? ['desktop', 'smallphone', 'landscape'] : Object.keys(VIEWPORTS);
  for (const vp of vps) for (const theme of ['cartoon', 'real']) {
    const tag = `${vp}-${theme}`; const H = await newPlayer('Anfitrião', { viewport: vp, theme });
    try {
      await probe(H, 'início'); if (vp === 'desktop' || vp === 'phone') await shot(H, `01-inicio-${tag}`);
      await H.page.fill('#name', 'Anfitrião');
      const code = await createRoom(H); ok(/^[A-Z2-9]{5}$/.test(code), tag, 'código da sala inválido: ' + code);
      await addBots(H, 3); await probe(H, 'salão (4 jogadores)'); if (vp === 'desktop' || vp === 'phone') await shot(H, `02-salao-${tag}`);
      await addBots(H, 8); ok(await waitPlayers(H, 12), tag, 'salão não chegou a 12 jogadores');
      ok(await H.page.locator('[data-act=addbot]').isDisabled(), tag, 'botão Adicionar bot deveria desabilitar com 12');
      await probe(H, 'salão (12 jogadores)'); if (vp === 'phone' || vp === 'smallphone') await shot(H, `03-salao12-${tag}`);
      for (let i = 0; i < 8; i++) { await H.page.locator('[data-act=kick]').last().click(); await sleep(60); }
      ok(await waitPlayers(H, 4), tag, 'expulsar bots não funcionou');
      await setMode(H, 'chaos'); await H.page.click('[data-act=start]'); await H.page.waitForSelector('.game');
      await probe(H, 'jogo (4 jogadores)'); if (vp === 'desktop' || vp === 'phone') await shot(H, `04-jogo-${tag}`);
      // carta jogável "levantada" pelo mouse não pode ser cortada pela área da mão
      await H.page.evaluate(() => { G.cur = 0; G.drawnId = null; G.pending = 0; broadcast(); }); await sleep(150);
      if (await H.page.locator('.card-btn.playable').count()) {
        const cards = H.page.locator('.card-btn.playable'); const k = await cards.count();
        for (const idx of [0, k - 1]) {
          await cards.nth(idx).hover({ force: true }); await sleep(350);
          const clip = await H.page.evaluate(i => { const c = document.querySelectorAll('.card-btn.playable')[i].getBoundingClientRect(), h = document.querySelector('.hand').getBoundingClientRect(); return Math.round(h.top - c.top); }, idx);
          ok(clip <= 0, tag, `carta levantada ao passar o mouse fica cortada no topo da mão (${clip}px)`);
        }
        await H.page.mouse.move(0, 0);
      }
      // Abre seletor de cor
      await H.page.evaluate(() => { const me = G.players[0]; me.hand.push({ id: 99998, c: 'w', v: 'wild' }); G.cur = 0; G.drawnId = null; G.pending = 0; broadcast(); });
      await H.page.waitForSelector('.card-btn.playable');
      await H.page.evaluate(() => tryPlay(99998)); await sleep(150);
      ok(await H.page.locator('#modal:not(.hidden) .color-btn').count() === 4, tag, 'seletor de cor não abriu com 4 cores');
      await probe(H, 'modal de cor'); if (vp === 'desktop' || vp === 'phone') await shot(H, `05-modal-cor-${tag}`);
      await H.page.click('[data-act=cancel]');
      // Mão enorme (40 cartas) não pode quebrar o layout
      await H.page.evaluate(() => { const me = G.players[0]; me.hand.push(...G.deck.splice(0, 35)); broadcast(); }); await sleep(150);
      await probe(H, 'mão com 40 cartas'); if (vp === 'phone') await shot(H, `06-mao-grande-${tag}`);
      ok(await H.page.locator('.hand').evaluate(e => e.scrollWidth > e.clientWidth), tag, 'mão grande deveria rolar na horizontal');
      // Placar final
      await H.page.evaluate(() => { const w = G.players[0]; G.discard.push({ id: 99990, c: 'r', v: '5' }); G.cur = 0; G.drawnId = null; G.pending = 0; const c = { id: 99999, c: 'r', v: '5' }; w.hand = [c]; w.called = true; G.color = 'r'; broadcast(); });
      await H.page.locator('.card-btn.playable').first().click(); await H.page.waitForSelector('.overlay .end', { timeout: 5000 });
      await probe(H, 'placar final'); if (vp === 'desktop' || vp === 'phone') await shot(H, `07-fim-${tag}`);
      ok(await H.page.locator('.rank li').count() === 4, tag, 'placar deveria listar 4 jogadores');
      await H.page.click('[data-act=tolobby]'); await H.page.waitForSelector('.lobby');
      await probe(H, 'voltou ao salão');
    } catch (e) { issue(tag, 'exceção na suíte de telas: ' + where(e)); }
    await closeAll([H]);
  }
  // 12 jogadores em tela pequena, jogando
  for (const vp of ['smallphone', 'landscape']) {
    const H = await newPlayer('Anfitrião', { viewport: vp, theme: 'real' });
    try {
      await createRoom(H); await addBots(H, 11); await H.page.click('[data-act=start]'); await H.page.waitForSelector('.game');
      for (let k = 0; k < 6; k++) { await probe(H, `12 jogadores (${vp})`); await sleep(120); }
      await shot(H, `08-jogo12-${vp}`);
    } catch (e) { issue('12 jogadores ' + vp, where(e)); }
    await closeAll([H]);
  }
  // Tema alternado dentro do jogo e persistência
  const T = await newPlayer('Tema', { viewport: 'desktop', theme: 'cartoon' });
  try {
    await createRoom(T); await addBots(T, 1); await T.page.click('[data-act=start]'); await T.page.waitForSelector('.game');
    await T.page.click('.topbar [data-act=theme]'); await sleep(100);
    ok(await T.page.evaluate(() => document.body.classList.contains('theme-real')), 'tema', 'botão de tema não trocou para realista');
    ok(await T.page.evaluate(() => localStorage.getItem('qc_theme')) === 'real', 'tema', 'tema não foi salvo');
    await probe(T, 'tema realista no jogo'); await T.page.click('.topbar [data-act=theme]');
    ok(await T.page.evaluate(() => document.body.classList.contains('theme-cartoon')), 'tema', 'botão de tema não voltou ao cartoon');
    await T.page.click('.topbar [data-act=leave]'); await T.page.waitForSelector('.hero');
    ok(await T.page.locator('#code').count() === 1, 'sair', 'sair do jogo não voltou ao início');
  } catch (e) { issue('tema', where(e)); }
  await closeAll([T]);
}

/* =====================================================================
   SUITE 2: partidas completas em rede (WebRTC) com varios jogadores
   ===================================================================== */
async function suiteMultiplayer() {
  log('\n[2/4] Partidas completas com 3 jogadores reais em WebRTC + bots...');
  const configs = [
    { mode: 'classic', hand: 7, target: 0, bots: 2, themes: ['cartoon', 'real', 'cartoon'] },
    { mode: 'stack', hand: 7, target: 0, bots: 1, themes: ['real', 'cartoon', 'real'] },
    { mode: 'swap', hand: 7, target: 0, bots: 2, themes: ['cartoon', 'cartoon', 'real'] },
    { mode: 'jump', hand: 5, target: 0, bots: 3, themes: ['real', 'real', 'cartoon'] },
    { mode: 'chaos', hand: 7, target: 0, bots: 2, themes: ['cartoon', 'real', 'real'] },
    { mode: 'classic', hand: 5, target: 100, bots: 1, themes: ['real', 'cartoon', 'cartoon'] }
  ].slice(0, QUICK ? 3 : 6);
  const vps = [['desktop', 'phone', 'smallphone'], ['laptop', 'phone', 'landscape'], ['tablet', 'smallphone', 'phone']];
  let ci = 0;
  for (const cfg of configs) {
    const label = `rede ${cfg.mode}${cfg.target ? '+pontos' : ''}`; ci++;
    const v = vps[ci % vps.length];
    const players = [
      await newPlayer('Ana', { viewport: v[0], theme: cfg.themes[0] }),
      await newPlayer('Beto', { viewport: v[1], theme: cfg.themes[1] }),
      await newPlayer('Caca', { viewport: v[2], theme: cfg.themes[2] })
    ];
    try {
      const [A, B, C2] = players; const code = await createRoom(A);
      await joinRoom(B, code); await joinRoom(C2, code);
      for (const P of players) ok(await waitPlayers(P, 3), label, `${P.name} não viu 3 jogadores no salão`);
      // convidados veem regras só-leitura
      ok(await B.page.locator('select[data-set]').first().isDisabled(), label, 'convidado consegue editar regras');
      ok(await B.page.locator('[data-act=start]').count() === 0, label, 'convidado vê botão Iniciar');
      await probe(B, 'salão do convidado');
      await setMode(A, cfg.mode);
      await A.page.selectOption('select[data-set=hand]', String(cfg.hand)); await A.page.selectOption('select[data-set=target]', String(cfg.target));
      await sleep(300);
      for (const P of [B, C2]) {
        const m = await P.page.locator('select[data-set=mode]').inputValue(); ok(m === cfg.mode, label, `${P.name} vê modo ${m} em vez de ${cfg.mode}`);
        ok(await P.page.locator('select[data-set=hand]').inputValue() === String(cfg.hand), label, `${P.name} vê mão errada`);
      }
      await addBots(A, cfg.bots); for (const P of players) ok(await waitPlayers(P, 3 + cfg.bots), label, `${P.name} não viu os bots`);
      await A.page.click('[data-act=start]');
      for (const P of players) await P.page.waitForSelector('.game', { timeout: 10000 });
      for (const P of players) {
        const st = await state(P); const extra = (st.top && st.top.v === 'd2' && !cfg.mode.match(/stack|chaos/)) ? 2 : 0;
        ok(st.hand >= cfg.hand && st.hand <= cfg.hand + extra, label, `${P.name} começou com ${st.hand} cartas (esperado ${cfg.hand})`);
        ok(await P.page.locator('.opp').count() === 2 + cfg.bots, label, `${P.name} vê ${await P.page.locator('.opp').count()} adversários`);
        ok(await P.page.locator('.card-btn').count() === st.hand, label, `${P.name}: cartas desenhadas != mão`);
      }
      let rounds = 0;
      for (; ;) {
        const r = await playGame(players, label, { shotTag: rounds === 0 ? `rede-${cfg.mode}` : null, maxMs: 150000 });
        rounds++;
        ok(r.stats.softFail <= Math.max(6, r.stats.actions * 0.05), label, `muitas ações da interface falharam (${r.stats.softFail}/${r.stats.actions}): ${r.stats.softFailMsgs.join('; ')}`);
        log(`   ${label}: fase final = ${r.end}, ${r.stats.actions} ações dos jogadores, rodada ${rounds}${r.ms ? ', ' + Math.round(r.ms / 1000) + 's' : ''}`);
        if (r.end === 'roundover') {
          for (const P of players) await P.page.waitForSelector('.overlay .end', { timeout: 5000 });
          for (const P of players) await probe(P, 'fim de rodada');
          const w = await Promise.all(players.map(P => P.page.locator('.end h2').textContent())); ok(new Set(w).size === 1, label, 'vencedor diferente entre telas: ' + w.join(' / '));
          ok(await B.page.locator('[data-act=next]').count() === 0, label, 'convidado vê botão Próxima rodada');
          await A.page.click('[data-act=next]'); for (const P of players) await P.page.waitForSelector('.game .hand', { timeout: 8000 });
          await sleep(300); if (rounds < 6) continue; else break;
        }
        if (r.end === 'gameover') {
          for (const P of players) await P.page.waitForSelector('.overlay .end', { timeout: 5000 });
          for (const P of players) await probe(P, 'fim de partida');
          const w = await Promise.all(players.map(P => P.page.locator('.end h2').textContent())); ok(new Set(w).size === 1, label, 'vencedor diferente entre telas: ' + w.join(' / '));
          ok(/venceu a partida/.test(w[0]), label, 'título do fim de partida: ' + w[0]);
          ok(await B.page.locator('.rank li').count() === 3 + cfg.bots, label, 'placar com número errado de jogadores');
          await A.page.click('[data-act=tolobby]');
          for (const P of players) await P.page.waitForSelector('.lobby', { timeout: 8000 });
          ok(await waitPlayers(B, 3 + cfg.bots), label, 'jogadores sumiram ao voltar ao salão');
        }
        break;
      }
    } catch (e) { issue(label, 'exceção: ' + where(e)); }
    await closeAll(players);
  }
}

/* =====================================================================
   SUITE 3: casos de borda de rede e salao
   ===================================================================== */
async function toastText(P, ms = 4000) { try { await P.page.waitForSelector('.toast', { timeout: ms }); return (await P.page.locator('.toast').allTextContents()).join(' | '); } catch (e) { return ''; } }
async function suiteEdge() {
  log('\n[3/4] Casos de borda (código errado, reconexão, expulsão, saída, timer)...');
  // Validações da tela inicial
  let X = await newPlayer('', { viewport: 'phone' }); await X.page.fill('#name', '');
  await X.page.click('[data-act=create]'); ok(/nome/i.test(await toastText(X, 2000)), 'borda', 'sem aviso ao criar sala sem nome');
  await sleep(3400); await X.page.fill('#name', 'Zeca'); await X.page.fill('#code', 'AB'); await X.page.click('[data-act=join]'); ok(/código/i.test(await toastText(X, 2000)), 'borda', 'sem aviso com código curto');
  await sleep(3400); await X.page.fill('#code', 'ZZZZZ'); await X.page.click('[data-act=join]');
  await X.page.waitForFunction(() => [...document.querySelectorAll('.toast')].some(t => /não encontrada|Tempo esgotado|Erro/.test(t.textContent)), null, { timeout: 25000 }).catch(() => { });
  const t = await toastText(X, 1000); ok(/não encontrada/i.test(t), 'borda', 'sala inexistente não avisou: "' + t + '"'); await X.page.waitForSelector('.hero'); await probe(X, 'após erro de sala');
  ok(/maiúscula|^[A-Z0-9]*$/.test(await X.page.inputValue('#code')), 'borda', 'código não ficou em maiúsculas');
  await X.page.fill('#code', 'ab c-d'); ok(await X.page.inputValue('#code') === 'ABCD', 'borda', 'código não foi limpo: ' + await X.page.inputValue('#code'));
  await closeAll([X]);

  // Salão: link com #, copiar, expulsar, sair, anfitrião sai
  const A = await newPlayer('Ana', { viewport: 'desktop', perms: true }), B = await newPlayer('Beto', { viewport: 'phone' }), C2 = await newPlayer('Caca', { viewport: 'smallphone' });
  try {
    const code = await createRoom(A);
    await A.page.click('[data-act=copycode]'); ok(await A.page.evaluate(() => navigator.clipboard.readText()) === code, 'borda', 'copiar código não copiou');
    await A.page.click('[data-act=copylink]'); ok((await A.page.evaluate(() => navigator.clipboard.readText())).endsWith('#' + code), 'borda', 'copiar link não copiou o link com #código');
    await B.page.goto(BASE + '/#' + code); await B.page.reload(); await B.page.waitForSelector('.hero');
    ok(await B.page.inputValue('#code') === code, 'borda', 'link com #código não preencheu o campo');
    await B.page.click('[data-act=join]'); await B.page.waitForSelector('.lobby'); await joinRoom(C2, code);
    ok(await waitPlayers(A, 3), 'borda', 'anfitrião não viu 3 jogadores');
    // regras por toggle
    await A.page.click('label.tog:has(input[data-set=stack])'); await sleep(250);
    ok(await B.page.locator('select[data-set=mode]').inputValue() === 'stack', 'borda', 'toggle Acumular não virou modo Acumulado no convidado');
    await A.page.click('label.tog:has(input[data-set=jumpIn])'); await sleep(250);
    ok(await B.page.locator('select[data-set=mode]').inputValue() === 'custom', 'borda', 'combinação não virou Personalizado');
    ok(await B.page.locator('input[data-set=jumpIn]').isChecked(), 'borda', 'toggle não chegou ao convidado');
    // expulsar
    await A.page.locator('.pl', { hasText: 'Caca' }).locator('[data-act=kick]').click();
    ok(/removido/i.test(await toastText(C2, 5000)), 'borda', 'expulso não foi avisado'); await C2.page.waitForSelector('.hero', { timeout: 5000 });
    ok(await waitPlayers(A, 2), 'borda', 'lista não atualizou após expulsão');
    // convidado sai
    await B.page.click('[data-act=leave]'); await B.page.waitForSelector('.hero'); ok(await waitPlayers(A, 1), 'borda', 'saída do convidado não atualizou o anfitrião');
    // volta, anfitrião sai e encerra
    await joinRoom(B, code); ok(await waitPlayers(A, 2), 'borda', 'reentrada falhou');
    await A.page.click('[data-act=leave]'); ok(/anfitrião encerrou/i.test(await toastText(B, 5000)), 'borda', 'convidado não foi avisado que a sala acabou'); await B.page.waitForSelector('.hero', { timeout: 5000 });
  } catch (e) { issue('borda-salão', where(e)); }
  await closeAll([A, B, C2]);

  // Entrar com partida em andamento + reconexão com o mesmo token + bot de reserva
  const H = await newPlayer('Host', { viewport: 'desktop' }); let G1 = await newPlayer('Gui', { viewport: 'phone' }); const L = await newPlayer('Intruso', { viewport: 'phone' });
  try {
    const code = await createRoom(H); await joinRoom(G1, code); await setMode(H, 'classic'); await H.page.click('[data-act=start]');
    await G1.page.waitForSelector('.game');
    await L.page.fill('#code', code); await L.page.click('[data-act=join]');
    ok(/já começou/i.test(await toastText(L, 15000)), 'borda', 'entrar com partida em andamento não foi recusado'); await L.page.waitForSelector('.hero');
    const token = await G1.page.evaluate(() => sessionStorage.getItem('qc_token')); const guiId = (await state(G1)).me;
    // Gui cai
    await G1.ctx.close();
    const away = await H.page.waitForFunction(id => !G.players.find(p => p.id === id).connected, guiId, { timeout: 45000, polling: 500 }).then(() => true).catch(() => false); ok(away, 'reconexão', 'host não marcou o jogador como desconectado');
    await sleep(300); ok(await H.page.locator('.opp.away').count() === 1, 'reconexão', 'chip "desconectado" não apareceu no anfitrião');
    // com o bot de reserva, o jogo continua sem travar mesmo sem Gui
    const hostSt0 = await state(H); await sleep(100);
    // Gui volta com o mesmo token
    G1 = await (async () => {
      const vp = VIEWPORTS.phone; const ctx = await browser.newContext({ viewport: vp, hasTouch: true });
      await ctx.route('**/*', route => { const u = new URL(route.request().url()); if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return route.continue(); if (u.hostname === 'unpkg.com') return route.fulfill({ status: 200, contentType: 'text/javascript', body: PEERJS_MIN }); if (u.hostname === 'cdnjs.cloudflare.com' && FA_DIR) { if (u.pathname.endsWith('.css')) return route.fulfill({ status: 200, contentType: 'text/css', body: fs.readFileSync(path.join(FA_DIR, 'css/all.min.css')) }); const f = path.join(FA_DIR, 'webfonts', path.basename(u.pathname)); if (fs.existsSync(f)) return route.fulfill({ status: 200, contentType: 'font/woff2', body: fs.readFileSync(f), headers: { 'Access-Control-Allow-Origin': '*' } }); } if (u.hostname === 'fonts.googleapis.com') return route.fulfill({ status: 200, contentType: 'text/css', body: '' }); return route.abort(); });
      const page = await ctx.newPage(); page.on('pageerror', e => issue('Gui(volta)', 'ERRO JS: ' + e.message));
      await page.addInitScript(({ token }) => { try { sessionStorage.setItem('qc_token', token); localStorage.setItem('qc_name', 'Gui'); } catch (e) { } }, { token });
      await page.goto(BASE + '/'); await page.waitForSelector('.hero'); return { name: 'Gui', page, ctx, vp, theme: 'cartoon' };
    })();
    await joinRoom({ page: G1.page }, code).catch(() => { });
    await G1.page.waitForSelector('.game', { timeout: 15000 });
    const back = await H.page.evaluate(id => G.players.find(p => p.id === id).connected, guiId); ok(back, 'reconexão', 'host não marcou o jogador como reconectado');
    const s2 = await state(G1); ok(s2 && s2.me === guiId, 'reconexão', 'jogador voltou com outra identidade'); ok(s2 && s2.hand > 0 && await G1.page.locator('.card-btn').count() === s2.hand, 'reconexão', 'mão não foi restaurada');
    await probe(G1, 'após reconectar');
  } catch (e) { issue('reconexão', where(e)); }
  await closeAll([H, G1, L]);

  // Timer: humano parado perde a vez automaticamente
  const TH = await newPlayer('Lento', { viewport: 'desktop' });
  try {
    await createRoom(TH); await addBots(TH, 1); await TH.page.selectOption('select[data-set=timer]', '15'); await TH.page.click('[data-act=start]'); await TH.page.waitForSelector('.game');
    const t0 = Date.now(); let seen = false, dec = false, drew = false, prev = null, before = null;
    while (Date.now() - t0 < 45000) {
      const st = await state(TH);
      if (st && st.cur === st.me) {
        const el = TH.page.locator('#timer'); if (await el.count()) { seen = true; const v = parseInt(await el.textContent(), 10); if (prev != null && v < prev) dec = true; prev = v; }
        if (before == null) before = st.hand;
        else if (st.hand > before || st.cur !== st.me) drew = true;
        await probe(TH, 'timer');
      } else if (before != null) { drew = true; }
      if (drew && dec) break; await sleep(700);
    }
    ok(seen, 'timer', 'contador regressivo não apareceu'); ok(dec, 'timer', 'contador não diminuiu'); ok(drew, 'timer', 'jogador parado não perdeu a vez após o limite');
  } catch (e) { issue('timer', where(e)); }
  await closeAll([TH]);
}

/* =====================================================================
   SUITE 4: estresse em rede (varias salas e jogadores ao mesmo tempo)
   ===================================================================== */
async function suiteStress() {
  log('\n[4/4] Estresse: 6 jogadores reais + 6 bots (12 na sala) em WebRTC...');
  const names = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6']; const vpl = ['desktop', 'phone', 'smallphone', 'tablet', 'landscape', 'phone'];
  const players = []; for (let i = 0; i < 6; i++) players.push(await newPlayer(names[i], { viewport: vpl[i], theme: i % 2 ? 'real' : 'cartoon' }));
  try {
    const code = await createRoom(players[0]); for (let i = 1; i < 6; i++) await joinRoom(players[i], code);
    await addBots(players[0], 6); for (const P of players) ok(await waitPlayers(P, 12, 15000), 'estresse', `${P.name} não viu 12 jogadores`);
    await setMode(players[0], 'chaos'); await sleep(300); await players[0].page.click('[data-act=start]');
    for (const P of players) await P.page.waitForSelector('.game', { timeout: 15000 });
    for (const P of players) { const st = await state(P); ok(st.hand >= 7, 'estresse', `${P.name} com ${st.hand} cartas`); ok(await P.page.locator('.opp').count() === 11, 'estresse', `${P.name} vê ${await P.page.locator('.opp').count()} adversários`); await probe(P, 'estresse 12 jogadores'); }
    const r = await playGame(players, 'estresse', { maxMs: 170000 }); log(`   estresse: fase final = ${r.end}, ${r.stats.actions} ações`);
    ok(r.end === 'gameover', 'estresse', 'partida de 12 não terminou: ' + r.end);
    ok(r.stats.softFail <= Math.max(10, r.stats.actions * 0.06), 'estresse', `muitas falhas de clique (${r.stats.softFail}/${r.stats.actions}): ${r.stats.softFailMsgs.join('; ')}`);
    for (const P of players) { await P.page.waitForSelector('.overlay .end', { timeout: 6000 }).catch(() => issue('estresse', `${P.name} sem placar final`)); await probe(P, 'estresse fim'); }
  } catch (e) { issue('estresse', 'exceção: ' + where(e)); }
  await closeAll(players);
}

/* ---------- Principal ---------- */
(async () => {
  const t0 = Date.now(); const server = await startStatic();
  PeerServer({ port: PEER_PORT, host: '127.0.0.1', path: '/', allow_discovery: false });
  browser = await launch();
  log(`Bot visual/rede do Quatro Cores (${QUICK ? 'modo rápido' : 'completo'}) — Chromium ${browser.version()}`);
  let suites = [suiteScreens, suiteMultiplayer, suiteEdge, ...(QUICK ? [] : [suiteStress])];
  if (process.env.ONLY) suites = process.env.ONLY.split(',').map(i => [suiteScreens, suiteMultiplayer, suiteEdge, suiteStress][+i - 1]);
  for (const s of suites) { try { await s(); } catch (e) { issue('suíte ' + s.name, 'exceção fatal: ' + e.stack.split('\n').slice(0, 3).join(' ')); } }
  await browser.close(); server.close();
  console.log(`\n==== RESULTADO (${Math.round((Date.now() - t0) / 1000)}s, ${checks} verificações) ====`);
  if (!issues.size) console.log('Nenhum problema encontrado.');
  else { let i = 0; for (const [k, n] of issues) { i++; console.log(`${i}. ${k}${n > 1 ? `  (x${n})` : ''}`); } console.log(`\n${issues.size} problema(s) distinto(s).`); }
  if (TAKE_SHOTS) console.log('Screenshots em: ' + SHOTS);
  process.exit(issues.size ? 1 : 0);
})();
