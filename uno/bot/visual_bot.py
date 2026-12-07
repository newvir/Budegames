"""Bot VISUAL do Quatro Cores: Chrome real, várias abas jogando pela interface.
Uso: python3 -I visual_bot.py <pasta do jogo> <pasta de saída>
"""
import sys, os, json, random, threading, time, functools, http.server, socketserver, re
from playwright.sync_api import sync_playwright

GAME = os.path.abspath(sys.argv[1]); OUT = os.path.abspath(sys.argv[2]); os.makedirs(OUT + '/shots', exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
FAKEPEER = open(os.path.join(HERE, 'fakepeer.js')).read()
# Font Awesome não carrega offline: cada ícone vira um quadradinho de 1em para o layout ficar realista
FA_STUB = 'i.fa-solid,i.fa-regular{display:inline-block;width:1em;height:1em;background:currentColor;border-radius:3px;vertical-align:-.125em;opacity:.8}.fa-spin{animation:none}'
QUICK = os.environ.get('QUICK')

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=GAME)); srv.daemon_threads = True
PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'

findings = {}
def report(key, msg, ex, shot=None):
    f = findings.setdefault(key, {'msg': msg, 'count': 0, 'examples': [], 'shot': shot})
    f['count'] += 1
    if len(f['examples']) < 4 and ex not in f['examples']: f['examples'].append(ex)
    if shot and not f['shot']: f['shot'] = shot

CHECK_JS = r"""
(label) => {
  const out = [];
  const W = innerWidth, H = innerHeight;
  const vis = e => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const inScroller = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowX + s.overflowY) && (p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1)) return p; } return null; };
  const name = e => (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : e.tagName.toLowerCase()) + (e.innerText ? ' "' + e.innerText.trim().slice(0, 30).replace(/\s+/g, ' ') + '"' : '');
  // 1. elementos para fora da tela (fora de áreas com rolagem)
  const sel = 'button, .chip, .plabel, .status span, .me-info, .room-code, h1, h2, .opp, .pile, .panel, .sheet, .toast, input, select, .seg';
  for (const e of document.querySelectorAll(sel)) {
    if (!vis(e)) continue; const r = e.getBoundingClientRect();
    const sc = inScroller(e);
    if (sc) continue;
    if (e.closest('.hand') || e.closest('.screen')) { if (r.right > W + 1 || r.left < -1) out.push(['OFFSCREEN_X', name(e), Math.round(r.left) + '..' + Math.round(r.right) + ' de ' + W]); continue; }
    if (r.right > W + 1 || r.left < -1 || r.bottom > H + 1 || r.top < -1) out.push(['OFFSCREEN', name(e), `x ${Math.round(r.left)}..${Math.round(r.right)} y ${Math.round(r.top)}..${Math.round(r.bottom)} (tela ${W}x${H})`]);
  }
  if (document.documentElement.scrollWidth > W + 1) out.push(['PAGE_HSCROLL', 'página', document.documentElement.scrollWidth + ' > ' + W]);
  // 2. texto cortado sem reticências
  for (const e of document.querySelectorAll('button, .chip, .plabel, .status, .me-info, .opp b, .nm, h1, h2, h3, small, .tt b, .feed div, label span')) {
    if (!vis(e) || !e.innerText.trim()) continue;
    const s = getComputedStyle(e);
    if (e.scrollWidth > e.clientWidth + 2 && s.overflow !== 'visible' && s.textOverflow !== 'ellipsis') out.push(['CLIPPED', name(e), e.scrollWidth + ' > ' + e.clientWidth]);
  }
  // 3. sobreposições entre blocos da mesa
  const box = s => { const e = document.querySelector(s); return e && vis(e) ? e.getBoundingClientRect() : null; };
  const inter = (a, b) => a && b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
  if (document.querySelector('.game') && !document.querySelector('.overlay') && document.querySelector('#modal').classList.contains('hidden')) {
    const pairs = [['.topbar', '.opps'], ['.opps', '.piles'], ['.piles', '.status'], ['.feed', '.status'], ['.status', '.hand-in'], ['.hand', '.actions'], ['.piles', '.hand']];
    for (const [a, b] of pairs) if (inter(box(a), box(b))) out.push(['OVERLAP', a + ' x ' + b, JSON.stringify([box(a), box(b)].map(r => [Math.round(r.top), Math.round(r.bottom)]))]);
    // cartas jogáveis: o topo não pode ser cortado pela área da mão
    const hand = box('.hand');
    for (const c of document.querySelectorAll('.card-btn.playable .card')) { const r = c.getBoundingClientRect(); if (hand && r.top < hand.top - 1) { out.push(['CARD_CLIPPED', 'carta jogável', `topo ${Math.round(r.top)} < mão ${Math.round(hand.top)}`]); break; } }
    // controles essenciais precisam estar clicáveis (não cobertos)
    for (const e of document.querySelectorAll('.actions .btn, .pile.draw, .topbar .icon-btn')) {
      if (!vis(e)) continue; const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x > W || y > H) { out.push(['UNREACHABLE', name(e), 'fora da tela']); continue; }
      const hit = document.elementFromPoint(x, y); if (hit && !e.contains(hit) && !document.querySelector('#toasts').contains(hit)) out.push(['COVERED', name(e), 'coberto por ' + name(hit)]);
    }
  }
  // 4. contraste de texto
  const lum = c => { const m = c.match(/[\d.]+/g); if (!m) return null; const [r, g, b] = m.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return { L: .2126 * r + .7152 * g + .0722 * b, a: m[3] === undefined ? 1 : +m[3] }; };
  const bgOf = e => { for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.backgroundImage !== 'none' && !p.matches('body')) return null; const l = lum(s.backgroundColor); if (l && l.a > .9) return l; } return lum(getComputedStyle(document.body).backgroundColor); };
  const seen = new Set();
  for (const e of document.querySelectorAll('button, .chip, .plabel, .status span, .me-info, .feed div, h1, h2, h3, p, small, .nm, .opp b, .room-code, label span, .tt b, .badge, .corner')) {
    if (!vis(e) || !e.innerText || !e.innerText.trim()) continue;
    const fg = lum(getComputedStyle(e).color), bg = bgOf(e); if (!fg || !bg) continue;
    const ratio = (Math.max(fg.L, bg.L) + .05) / (Math.min(fg.L, bg.L) + .05);
    const big = parseFloat(getComputedStyle(e).fontSize) >= 18.6;
    const shadowed = /rgba?\(0, 0, 0/.test(getComputedStyle(e).textShadow) && ratio >= 3;  // texto claro com contorno escuro
    if (!shadowed && ratio < (big ? 3 : 4.5) * (e.closest('button:disabled') ? 0 : 1)) { const k = name(e).slice(0, 50); if (!seen.has(k)) { seen.add(k); out.push(['CONTRAST', k, ratio.toFixed(2) + ':1 (' + getComputedStyle(e).color + ')']); } }
  }
  // 5. ícones Font Awesome que não existem (ficam em branco)
  for (const i of document.querySelectorAll('i[class*="fa-"]')) {
    if (!vis(i.parentElement)) continue;
    const c = getComputedStyle(i, '::before').content;
    if (!c || c === 'none' || c === 'normal' || c === '""') out.push(['ICON_MISSING', 'ícone ' + i.className, 'sem glifo']);
    else if (i.getBoundingClientRect().width < 2) out.push(['ICON_EMPTY', 'ícone ' + i.className, 'largura zero']);
  }
  // 6. lixo no texto
  const txt = document.body.innerText; if (/undefined|NaN|\[object|null\b/.test(txt)) out.push(['BADTEXT', 'texto', (txt.match(/.{0,20}(undefined|NaN|\[object|null\b).{0,20}/) || [''])[0]]);
  return out;
}
"""

STATE_JS = r"""() => {
  const g = document.querySelector('.game'); if (!g) return { screen: document.querySelector('.lobby') ? 'lobby' : 'home' };
  const top = document.querySelector('.pile.discard .card');
  return { screen: 'game', over: !!document.querySelector('.overlay'), mine: !!document.querySelector('.status.mine'),
    status: (document.querySelector('.status span') || {}).innerText || '', top: top ? top.className.replace(/\s*pop\s*/, ' ').trim() + '|' + top.innerText.replace(/\s+/g,'') : '',
    deck: (document.querySelector('.pile.draw + .plabel, .pilebox .plabel') || {}).innerText || '', hand: document.querySelectorAll('.card-btn').length,
    color: (document.querySelector('.cdot') || {}).className || '', opps: [...document.querySelectorAll('.opp')].map(o => o.innerText.replace(/\s+/g, ' ').trim()) };
}"""

def new_page(ctx, vp, name, theme='cartoon', speed=True):
    pg = ctx.new_page(); pg.set_viewport_size(vp)
    pg._errs = []; pg._name = name
    pg.on('console', lambda m: m.type == 'error' and pg._errs.append(m.text))
    pg.on('pageerror', lambda e: pg._errs.append('pageerror: ' + str(e)))
    init = f"try{{localStorage.setItem('qc_theme','{theme}')}}catch(e){{}};"
    if speed:  # acelera bots/timers (só delays de jogo, não animações)
        init += "(()=>{const st=window.setTimeout;window.setTimeout=(f,ms,...a)=>st(f,ms>=800&&ms<=2000?ms/5:ms,...a);})();"
    pg.add_init_script(init)
    return pg

# Font Awesome de verdade, se houver uma cópia local (FA_DIR = pasta do pacote @fortawesome/fontawesome-free)
FA_DIR = os.environ.get('FA_DIR', '/opt/npm-tools/node_modules/@fortawesome/fontawesome-free')
HAS_FA = os.path.exists(os.path.join(FA_DIR, 'css', 'all.min.css'))
def fa_route(r):
    u = r.request.url
    if not HAS_FA: return r.fulfill(status=200, content_type='text/css', body=FA_STUB)
    if '/webfonts/' in u:
        f = os.path.join(FA_DIR, 'webfonts', u.split('/webfonts/')[1].split('?')[0])
        if os.path.exists(f): return r.fulfill(status=200, content_type='font/woff2', body=open(f, 'rb').read())
        return r.fulfill(status=404, body='')
    return r.fulfill(status=200, content_type='text/css', body=open(os.path.join(FA_DIR, 'css', 'all.min.css')).read())
def route_ctx(ctx):
    ctx.route(re.compile(r'.*(unpkg\.com|jsdelivr\.net)/.*peerjs.*'), lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKEPEER))
    ctx.route(re.compile(r'.*font-awesome.*'), fa_route)
    ctx.route(re.compile(r'.*fonts\.(googleapis|gstatic)\.com.*'), lambda r: r.fulfill(status=200, content_type='text/css', body=''))

shotn = [0]
def shot(pg, tag):
    shotn[0] += 1; p = f'{OUT}/shots/{shotn[0]:03d}_{tag}.png'
    try: pg.screenshot(path=p)
    except Exception: return None
    return p

def run_checks(pg, label, take=False):
    try: res = pg.evaluate(CHECK_JS, label)
    except Exception as e: return
    sp = None
    for k, what, det in res:
        key = k + ':' + re.sub(r'"[^"]*"', '', what)[:40] + ':' + label.split('|')[0]
        if key not in findings and not sp: sp = shot(pg, k.lower() + '_' + label.split('|')[0].replace(' ', '_'))
        report(key, f'{k} em {what}', f'{label}: {det}', sp)
    if pg._errs:
        for e in pg._errs: report('CONSOLE:' + e[:60], 'Erro no console: ' + e[:200], label)
        pg._errs.clear()

def create(pg, name):
    pg.goto(URL); pg.fill('#name', name); pg.click('[data-act=create]')
    pg.wait_for_selector('.room-code', timeout=8000)
    return pg.inner_text('.room-code').strip()

def join(pg, name, code):
    pg.goto(URL + '#' + code); pg.fill('#name', name); pg.click('[data-act=join]')
    pg.wait_for_selector('.lobby', timeout=8000)

def human_turn(pg, rnd, call_rate=.8):
    """Um passo de jogo pela interface. Devolve True se fez algo."""
    try:
        if pg.locator('#modal:not(.hidden) [data-act=pickcolor]').count():
            pg.locator('[data-act=pickcolor]').nth(rnd.randrange(4)).click(); return True
        if pg.locator('#modal:not(.hidden) [data-act=picktarget]').count():
            t = pg.locator('[data-act=picktarget]'); t.nth(rnd.randrange(t.count())).click(); return True
        call = pg.locator('.actions [data-act=call]')
        if call.count() and rnd.random() < call_rate: call.click(timeout=1500); return True
        if not pg.locator('.status.mine').count():
            # tentativa de intromissão
            pl = pg.locator('.card-btn.playable')
            if pl.count() and rnd.random() < .5: pl.first.click(timeout=1500); return True
            return False
        pl = pg.locator('.card-btn.playable')
        if pl.count() and rnd.random() < .9:
            c = pl.nth(rnd.randrange(pl.count())); c.click(timeout=1500, force=True); return True
        if pg.locator('.actions [data-act=pass]').count(): pg.click('.actions [data-act=pass]', timeout=1500); return True
        if pg.locator('.actions [data-act=draw]').count(): pg.click('.actions [data-act=draw]', timeout=1500); return True
        if rnd.random() < .1:  # clica numa carta escura para ver o aviso
            d = pg.locator('.card-btn.dim');
            if d.count(): d.first.click(timeout=800)
    except Exception as e:
        if 'Timeout' in str(e): return False  # carta/botão foi redesenhado no meio do clique: tenta de novo no próximo passo
        report('UI_ACTION', 'Falha ao interagir com a interface (elemento sumiu/coberto)', f'{pg._name}: {str(e)[:160]}')
    return False

def consistency(pages, label):
    st = []
    for p in pages:
        try: st.append((p._name, p.evaluate(STATE_JS)))
        except Exception: pass
    gs = [(n, s) for n, s in st if s.get('screen') == 'game']
    if len(gs) < 2: return
    if len({s['top'] for _, s in gs}) > 1 and not getattr(consistency, 'retry', False):
        pages[0].wait_for_timeout(500); consistency.retry = True  # diferença momentânea (mensagem ainda chegando): confere de novo
        try: return consistency(pages, label)
        finally: consistency.retry = False
    for fld in ('top', 'color'):
        vals = {s[fld] for _, s in gs}
        if len(vals) > 1: report('DESYNC:' + fld, f'Telas dos jogadores mostram "{fld}" diferente ao mesmo tempo (dessincronização ou atraso)', label + ': ' + ' / '.join(f'{n}={s[fld][:40]}' for n, s in gs))
    mine = [n for n, s in gs if s['mine'] and not s['over']]
    if len(mine) > 1: report('TWOTURNS', 'Duas telas dizem "Sua vez" ao mesmo tempo', label + ': ' + ','.join(mine))

def play_session(br, cfg, rnd):
    """cfg: mode, humans:[viewport...], bots, theme, rounds"""
    ctx = br.new_context(); route_ctx(ctx)
    label0 = f"{cfg['mode']}/{cfg['theme']}"
    pages = []
    host = new_page(ctx, cfg['humans'][0], 'host', cfg['theme']); pages.append(host)
    code = create(host, cfg.get('hostname', 'Anfitriã'))
    for i, vp in enumerate(cfg['humans'][1:]):
        pg = new_page(ctx, vp, f'h{i+2}', cfg['theme']); join(pg, cfg.get('names', ['Bruno', 'Carla', 'Dani', 'Elisa'])[i % 4], code); pages.append(pg)
    for _ in range(cfg['bots']): host.click('[data-act=addbot]'); host.wait_for_timeout(40)
    host.select_option('select[data-set=mode]', cfg['mode'])
    for k, v in cfg.get('sel', {}).items(): host.select_option(f'select[data-set={k}]', str(v))
    host.wait_for_timeout(200)
    for p in pages:
        run_checks(p, f'salão {p.viewport_size["width"]}x{p.viewport_size["height"]}|{label0}')
        if cfg.get('shots'): shot(p, f'lobby_{cfg["theme"]}_{p.viewport_size["width"]}x{p.viewport_size["height"]}')
    host.click('[data-act=start]'); host.wait_for_selector('.game')
    rounds = 0; steps = 0; t0 = time.time(); shots_taken = set()
    while time.time() - t0 < cfg.get('secs', 90):
        steps += 1
        for p in pages: human_turn(p, rnd, cfg.get('call', .8))
        host.wait_for_timeout(120)
        if steps % 4 == 0:
            for p in pages:
                vp = p.viewport_size; lab = f'mesa {vp["width"]}x{vp["height"]}|{label0}'
                run_checks(p, lab)
                k = (p._name, 'game')
                if cfg.get('shots') and k not in shots_taken and p.locator('.status.mine').count(): shots_taken.add(k); shot(p, f'mesa_{cfg["theme"]}_{vp["width"]}x{vp["height"]}')
            consistency(pages, label0 + f' passo {steps}')
        if host.locator('.overlay').count():
            host.wait_for_timeout(300)
            for p in pages:
                vp = p.viewport_size; run_checks(p, f'fim {vp["width"]}x{vp["height"]}|{label0}')
                if cfg.get('shots') and (p._name, 'end') not in shots_taken: shots_taken.add((p._name, 'end')); shot(p, f'fim_{cfg["theme"]}_{vp["width"]}x{vp["height"]}')
            rounds += 1
            if host.locator('[data-act=next]').count() and rounds < cfg.get('rounds', 2): host.click('[data-act=next]')
            else: break
    for p in pages:
        if p._errs: run_checks(p, 'final|' + label0)
    ctx.close()
    return rounds, steps

VIEWPORTS = {'desktop': {'width': 1366, 'height': 768}, 'tablet': {'width': 768, 'height': 1024}, 'phone': {'width': 390, 'height': 844},
             'small': {'width': 320, 'height': 568}, 'landscape': {'width': 844, 'height': 390}, 'tiny_land': {'width': 640, 'height': 360}}

def special_checks(br):
    ctx = br.new_context(); route_ctx(ctx)
    # A) Personalizado no seletor
    h = new_page(ctx, VIEWPORTS['desktop'], 'host'); create(h, 'Ana')
    h.select_option('select[data-set=mode]', 'stack'); h.wait_for_timeout(100)
    has_custom = h.locator('select[data-set=mode] option[value=custom]').count()
    if has_custom: h.select_option('select[data-set=mode]', 'custom'); h.wait_for_timeout(150)
    if has_custom and h.input_value('select[data-set=mode]') != 'custom':
        report('UI_CUSTOM', 'Escolher "Personalizado" no seletor de modo não faz nada: o seletor volta para o modo anterior', 'seletor voltou para ' + h.input_value('select[data-set=mode]'))
    # B) nome longo + 12 jogadores (salão e mesa no celular pequeno)
    c2 = new_page(ctx, VIEWPORTS['small'], 'longo'); join(c2, 'WWWWWWWWWWWWWWWW', h.inner_text('.room-code').strip())
    for _ in range(10): h.click('[data-act=addbot]')
    h.wait_for_timeout(200)
    run_checks(c2, 'salão 12 jogadores 320x568|nome longo'); shot(c2, 'lobby12_320')
    h.select_option('select[data-set=mode]', 'jump'); h.select_option('select[data-set=timer]', '15'); h.select_option('select[data-set=target]', '500')
    h.click('[data-act=start]'); c2.wait_for_selector('.game'); c2.wait_for_timeout(500)
    run_checks(c2, 'mesa 12 jogadores 320x568|Intromissão+tempo+pontos'); shot(c2, 'mesa12_320')
    c2.set_viewport_size(VIEWPORTS['tiny_land']); c2.wait_for_timeout(300)
    run_checks(c2, 'mesa 12 jogadores 640x360|Intromissão+tempo+pontos'); shot(c2, 'mesa12_640x360')
    c2.set_viewport_size({'width': 280, 'height': 600}); c2.wait_for_timeout(200)
    run_checks(c2, 'mesa 12 jogadores 280x600 (Galaxy Fold)|'); shot(c2, 'mesa12_280')
    ctx.close()
    # C) Rolagem da mão volta para o início quando muda o estado
    ctx = br.new_context(); route_ctx(ctx)
    h = new_page(ctx, VIEWPORTS['phone'], 'host', speed=False); create(h, 'Ana')
    for _ in range(5): h.click('[data-act=addbot]')
    h.select_option('select[data-set=mode]', 'jump'); h.select_option('select[data-set=hand]', '10')
    h.click('[data-act=start]'); h.wait_for_selector('.game')
    reset = 0; tries = 0
    for _ in range(int(os.environ.get('SCROLL_TRIES', 25))):
        h.evaluate("()=>{const e=document.querySelector('.hand'); e.scrollLeft=e.scrollWidth}")
        before = h.evaluate("()=>document.querySelector('.hand').scrollLeft")
        if before < 20: h.wait_for_timeout(300); continue
        h.wait_for_timeout(1700)  # um bot joga
        after = h.evaluate("()=>document.querySelector('.hand').scrollLeft"); tries += 1
        if after < before - 20: reset += 1
    if reset: report('HANDSCROLL', 'No celular a mão com muitas cartas tem rolagem lateral, mas ela volta para o começo sempre que alguém joga (a área da mão é recriada): o jogador perde a posição enquanto procura a carta', f'{reset} de {tries} jogadas de outros jogadores zeraram a rolagem (390x844, 10 cartas)', shot(h, 'handscroll'))
    # D) Seletor de cor aberto quando a vez passa (tempo esgotado)
    ctx.close()
    ctx = br.new_context(); route_ctx(ctx)
    h = new_page(ctx, VIEWPORTS['desktop'], 'host', speed=False); create(h, 'Ana')
    h.click('[data-act=addbot]'); h.select_option('select[data-set=timer]', '15'); h.click('[data-act=start]'); h.wait_for_selector('.game')
    # força ter um coringa na mão via estado do anfitrião (G é global no script)
    h.evaluate("()=>{ G.players[0].hand.push({id:9999,c:'w',v:'wild'}); G.cur=0; G.drawnId=null; G.pending=0; scheduleTurn(); broadcast(); }")
    h.wait_for_timeout(200)
    h.click('.card-btn[data-id="9999"]'); h.wait_for_selector('#modal:not(.hidden)')
    h.evaluate("()=>{ G.deadline=Date.now(); onTimeout(G.players[0]); }")
    h.wait_for_timeout(300)
    still = h.locator('#modal:not(.hidden) [data-act=pickcolor]').count()
    if still:
        h.locator('[data-act=pickcolor]').first.click(); h.wait_for_timeout(300)
        toasts = h.evaluate("()=>[...document.querySelectorAll('.toast')].map(t=>t.innerText)")
        report('MODALSTALE', 'O seletor de cor (ou de alvo do 7) continua aberto depois que a vez passou (tempo esgotado); ao escolher a cor aparece só um erro', 'toast: ' + ' | '.join(toasts), shot(h, 'modal_stale'))
    # E) Sair no meio da partida: log duplicado visível
    ctx.close()
    ctx = br.new_context(); route_ctx(ctx)
    h = new_page(ctx, VIEWPORTS['desktop'], 'host', speed=False); code = create(h, 'Ana')
    c = new_page(ctx, VIEWPORTS['phone'], 'c', speed=False); join(c, 'Beto', code)
    h.click('[data-act=addbot]'); h.click('[data-act=start]'); c.wait_for_selector('.game')
    c.click('.topbar [data-act=leave]'); c.wait_for_timeout(200)
    confirm = c.locator('#modal:not(.hidden) [data-act=leaveok]').count()
    if confirm: shot(c, 'sair_confirmacao'); c.click('[data-act=leaveok]')
    h.wait_for_timeout(800)
    feed = h.evaluate("()=>G.logs.map(l=>l.m).filter(m=>/Beto saiu/.test(m)).length")
    if feed > 1: report('UI_DUPLOG', 'Ao clicar em Sair no meio da partida, a mesa do anfitrião mostra "Beto saiu. Um bot assumiu o lugar." duas vezes', f'{feed} linhas iguais no histórico', shot(h, 'duplog'))
    # Sair não pede confirmação (para o anfitrião isso encerra a sala de todos)
    if not confirm: report('NOCONFIRM', 'O botão Sair da mesa sai na hora, sem confirmação; para o anfitrião isso encerra a sala de todo mundo', 'clique único em [data-act=leave] no topo')
    ctx.close()

def main():
    rnd = random.Random(7)
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox'])
        try: special_checks(br)
        except Exception as e: report('SPECIAL_EXC', 'Falha no bot ao rodar checagens especiais', str(e)[:300])
        sessions = [
            dict(mode='classic', theme='cartoon', humans=[VIEWPORTS['desktop'], VIEWPORTS['phone'], VIEWPORTS['small']], bots=2, shots=True, secs=70, sel={'target': 100}),
            dict(mode='chaos', theme='real', humans=[VIEWPORTS['desktop'], VIEWPORTS['landscape'], VIEWPORTS['tablet']], bots=3, shots=True, secs=70, sel={'timer': 15}),
            dict(mode='swap', theme='cartoon', humans=[VIEWPORTS['tiny_land'], VIEWPORTS['phone']], bots=1, shots=True, secs=60, call=.3),
            dict(mode='stack', theme='real', humans=[VIEWPORTS['small'], VIEWPORTS['desktop']], bots=6, shots=True, secs=60, sel={'hand': 10}),
            dict(mode='jump', theme='cartoon', humans=[VIEWPORTS['phone'], VIEWPORTS['phone'], VIEWPORTS['phone']], bots=0, secs=60),
            dict(mode='classic', theme='real', humans=[VIEWPORTS['phone'], VIEWPORTS['small']], bots=9, shots=True, secs=60),
        ]
        if QUICK: sessions = sessions[:2]
        summary = []
        for cfg in sessions:
            try: r, s = play_session(br, cfg, rnd); summary.append(f"{cfg['mode']}/{cfg['theme']}: {r} rodadas, {s} passos")
            except Exception as e: report('SESSION_EXC', 'Sessão de jogo quebrou', f"{cfg['mode']}/{cfg['theme']}: {str(e)[:300]}"); summary.append(f"{cfg['mode']} ERRO")
        br.close()
    json.dump({'summary': summary, 'findings': findings}, open(OUT + '/visual_findings.json', 'w'), ensure_ascii=False, indent=1)
    print('\n'.join(summary))
    print(f'\n=== ACHADOS VISUAIS ({len(findings)}) ===')
    for k, f in sorted(findings.items()):
        print(f"\n[{k}] x{f['count']}\n  {f['msg']}\n  ex.: {' || '.join(f['examples'][:2])}\n  shot: {f['shot']}")

main()
