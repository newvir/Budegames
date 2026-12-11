"""Bot de interface dos jogos por turnos do Budegames: abre o jogo no Chrome, cria a sala no computador,
um amigo entra pelo celular com o código, completa com robôs e jogam partidas inteiras CLICANDO na tela.
Uso: python3 bots/mesa_ui_test.py <pasta do site> <pasta de saída> [jogos...]
Precisa de: playwright (python) e Chrome; o PeerJS é trocado por um simulador local (bots/fakepeer.js)."""
import re, sys, os, json, time, http.server, socketserver, functools, threading
from playwright.sync_api import sync_playwright
SITE = os.path.abspath(sys.argv[1]); OUT = os.path.abspath(sys.argv[2]); os.makedirs(OUT, exist_ok=True)
GAMES = sys.argv[3:] or ['velha', 'lig4', 'naval', 'ludo', 'truco']
FP = open(os.path.join(SITE, 'bots', 'fakepeer.js')).read()
FA = os.environ.get('FA_DIR', '/opt/npm-tools/node_modules/@fortawesome/fontawesome-free')
def fa(r):
    u = r.request.url
    if not os.path.exists(FA): return r.fulfill(body='', content_type='text/css')
    if '/webfonts/' in u: return r.fulfill(body=open(FA + '/webfonts/' + u.split('/webfonts/')[1], 'rb').read(), content_type='font/woff2')
    r.fulfill(body=open(FA + '/css/all.min.css').read(), content_type='text/css')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=SITE)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_address[1]}/'
# quantos humanos (abas) e robôs por jogo
SETUP = {'velha': (2, 0), 'lig4': (2, 0), 'naval': (2, 0), 'ludo': (2, 1), 'truco': (2, 2), 'ppt': (2, 0), 'forca': (2, 1), 'trilha': (2, 0), 'minado': (2, 1), 'burro': (2, 1), 'pife': (2, 1), 'fodinha': (2, 2), 'sueca': (2, 2), 'buraco': (2, 0), 'botao': (2, 0), 'musashi': (2, 0)}
CFG = {'truco': ('modo', 'mineiro'), 'buraco': ('meta', '600'), 'pife': ('meta', '1')}
report = {}

def card(pg, sel):
    """clica na parte visível da carta (as cartas da mão ficam sobrepostas, como na mão de verdade)"""
    try: pg.locator(sel).first.click(position={'x': 7, 'y': 26}, timeout=1500)
    except Exception as e:
        if 'not stable' not in str(e): raise
        pg.locator(sel).first.click(position={'x': 7, 'y': 26}, timeout=1500, force=True)  # carta ainda subindo da animação: clica mesmo assim

def click_move(pg, gid, m, gi):
    """faz a jogada m clicando na interface da página pg"""
    if getattr(pg, '_front', None) is not True:  # aba em segundo plano não anima (o Chrome pausa): traz para a frente
        for o in pg.context.pages: o._front = False
        pg.bring_to_front(); pg._front = True
    a = m.get('a')
    if gid == 'velha': pg.click(f'.vc[data-k="{m["k"]}"]', timeout=3000)
    elif gid == 'lig4': pg.click(f'.col[data-c="{m["c"]}"]', timeout=3000)
    elif gid == 'naval':
        if a == 'frota': pg.click('[data-rand]'); pg.wait_for_timeout(80); pg.click('[data-ready]')
        else: pg.click(f'.enemy .nc[data-k="{m["k"]}"]', timeout=3000)
    elif gid == 'ludo':
        if a == 'rolar': pg.click('#lDice', timeout=3000, force=True)
        else: pg.dispatch_event(f'#t{gi}-{m["p"]}', 'click')
    elif gid == 'truco':
        if a == 'jogar':
            if m.get('coberta'): pg.click('[data-cov]', timeout=3000)
            pg.click(f'.thand.mine .tcard[data-k="{m["c"]}"]', timeout=3000)
        else: pg.click(f'[data-ta="{a}"]', timeout=3000)
    elif gid == 'ppt': pg.click(f'.pbtn[data-x="{m["x"]}"]', timeout=3000)
    elif gid == 'forca':
        if a == 'sortear': pg.click('#fRand', timeout=3000)
        elif a == 'letra': pg.click(f'.fk[data-l="{m["l"]}"]', timeout=3000)
        elif a == 'chute': pg.fill('#fGuess', m['w']); pg.click('#fGo', timeout=3000)
    elif gid == 'trilha':
        if a == 'por' or a == 'tirar': pg.dispatch_event(f'.trboard [data-k="{m["k"]}"]' + (':is(.pc)' if a == 'tirar' else ''), 'click')
        else: pg.dispatch_event(f'.trboard .pc[data-k="{m["de"]}"]', 'click'); pg.wait_for_timeout(60); pg.dispatch_event(f'.trboard .pt[data-k="{m["para"]}"]', 'click')
    elif gid == 'minado':
        if a == 'marca': pg.click(f'.mc[data-k="{m["k"]}"]', button='right', timeout=3000)
        else: pg.click(f'.mc[data-k="{m["k"]}"]', timeout=3000)
    elif gid in ('burro', 'sueca', 'fodinha'):
        if a == 'comprar': pg.click('#bDraw', timeout=3000)
        elif a == 'palpite': pg.click(f'[data-b="{m["b"]}"]', timeout=3000)
        elif pg.locator(f'.chand .bc[data-c="{m["c"]}"]').count(): card(pg, f'.chand .bc[data-c="{m["c"]}"]')
        else: card(pg, '.chand .bc')  # rodada cega da fodinha: a carta está virada
    elif gid == 'pife':
        if a in ('monte', 'lixo'): pg.click('#p' + a.capitalize(), timeout=3000)
        else:
            card(pg, f'.chand .bc[data-c="{m["c"]}"]'); pg.wait_for_timeout(60)
            pg.click('#pBater' if a == 'bater' else '#pDesc', timeout=3000)
    elif gid == 'musashi':
        if gi == 0: pg.locator(f'.mtoque [data-k="{m["de"]}"]').click(force=True, timeout=3000); pg.wait_for_timeout(80)
        pg.locator(f'.mtoque [data-k="{m["para"]}"]').click(force=True, timeout=3000)
    elif gid == 'botao':
        pg.wait_for_function('() => window.__fb && !window.__fb.anim && window.__fb.v.phase === "mira"', timeout=15000)
        S = pg.evaluate('''m => { const S = window.__fb, v = S.v, p = v.pos[m.k], sp = Math.sqrt(m.vx * m.vx + m.vy * m.vy), pw = sp / 2300, dl = pw * 32 * 4.6 + 16, dx = m.vx / sp, dy = m.vy / sp;
            return [S.toScreen(p[0], p[1]), S.toScreen(p[0] - dx * dl, p[1] - dy * dl)] }''', m)
        (ax, ay), (bx, by) = S
        pg.mouse.move(ax, ay); pg.mouse.down(); pg.mouse.move((ax + bx) / 2, (ay + by) / 2, steps=3); pg.mouse.move(bx, by, steps=3); pg.mouse.up()
    elif gid == 'buraco':
        if a in ('monte', 'lixo'): pg.click('#bu' + a.capitalize(), timeout=3000); return
        if pg.locator('#buLimpa').count(): pg.click('#buLimpa'); pg.wait_for_timeout(40)
        for c in (m['cs'] if 'cs' in m else [m['c']]):
            card(pg, f'.chand .bc[data-c="{c}"]:not(.sel)'); pg.wait_for_timeout(40)
        if a == 'baixar': pg.click('#buBaixar', timeout=3000)
        elif a == 'descartar': pg.click('#buDesc', timeout=3000)
        else: pg.click(f'.bumeld[data-t="{gi % 2}"][data-j="{m["j"]}"]', timeout=3000)

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=os.environ.get('CHROME_PATH', '/usr/bin/google-chrome'), headless=True, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    for gid in GAMES:
        humans, bots = SETUP[gid]
        ctx = br.new_context()
        ctx.add_init_script("""Object.defineProperty(window,'Sons',{configurable:true,get(){return this.__S},set(v){v.aoTocar=n=>{(window.__sons=window.__sons||{})[n]=(window.__sons[n]||0)+1};this.__S=v}})""")
        ctx.route(re.compile(r'.*peerjs.*'), lambda r: r.fulfill(body=FP, content_type='application/javascript'))
        ctx.route(re.compile('.*font-awesome.*'), fa); ctx.route(re.compile(r'.*fonts\.g.*'), lambda r: r.fulfill(body='', content_type='text/css'))
        errs = []; probs = []
        def mk(vp, name):
            p = ctx.new_page(); p.set_viewport_size(vp); p._n = name
            p.on('pageerror', lambda e: errs.append(name + ': ' + str(e))); p.on('console', lambda x: x.type == 'error' and errs.append(name + ': ' + x.text))
            return p
        h = mk({'width': 1366, 'height': 800}, 'host'); h.goto(BASE + gid + '/index.html'); h.wait_for_timeout(300)
        h.screenshot(path=f'{OUT}/{gid}_inicio.png')
        h.fill('#mName', 'Ana'); h.click('#mCreate'); h.wait_for_selector('#mLobby:not([hidden])'); code = h.inner_text('#mLobCode').strip()
        c = mk({'width': 390, 'height': 844}, 'cel'); c.goto(BASE + gid + '/index.html#' + code); c.fill('#mName', 'Beto'); c.click('#mJoin'); c.wait_for_selector('#mLobby:not([hidden])')
        h.wait_for_timeout(300)
        for k in range(bots): h.click(f'[data-bot="{humans + k}"]'); h.wait_for_timeout(100)
        if gid in CFG: h.select_option(f'select[data-set="{CFG[gid][0]}"]', CFG[gid][1])
        h.wait_for_timeout(200); h.screenshot(path=f'{OUT}/{gid}_sala.png'); c.screenshot(path=f'{OUT}/{gid}_sala_cel.png', full_page=True)
        h.click('#mStart'); h.wait_for_selector('#mGame:not([hidden])'); c.wait_for_selector('#mGame:not([hidden])')
        if gid not in ("minado", "botao"): h.evaluate("()=>{window.__mesa.H.fast=true}")
        pages = {h.evaluate("()=>window.__mesa.PID"): h, c.evaluate("()=>window.__mesa.PID"): c}
        games = 0; moves = 0; t0 = time.time(); shot_mid = False; stuck = 0; last_sig = ''
        while time.time() - t0 < float(os.environ.get('TEMPO', 200)) and games < 2:
            st = h.evaluate("()=>{const H=window.__mesa.H;if(!H.g)return null;return {over:!!H.g.__over,vez:window.__mesa.D.vez(H.g)||[],seats:H.gseats,tick:window.__mesa.D.tick?window.__mesa.D.tick(H.g):0}}")
            if not st: break
            if st['over']:
                games += 1; h.wait_for_timeout(500)
                if h.locator('#mEnd:not([hidden])').count(): probs.append('janela de fim abriu sem esperar a última jogada')
                h.wait_for_timeout(2700)  # a janela espera ~2 s para deixar ver a jogada final
                h.screenshot(path=f'{OUT}/{gid}_fim_{games}.png'); c.screenshot(path=f'{OUT}/{gid}_fim_cel_{games}.png')
                if not h.locator('#mEnd:not([hidden])').count(): h.wait_for_timeout(800)
                if not h.locator('#mEnd:not([hidden])').count(): probs.append('tela de fim não apareceu')
                if games < 2: h.click('[data-again]'); h.wait_for_timeout(400)
                continue
            acted = False
            for gi in st['vez']:
                pid = st['seats'][gi]; pg = pages.get(pid)
                if not pg: continue
                m = h.evaluate("gi=>{const D=window.__mesa.D,H=window.__mesa.H;return D.robo(H.g,gi,'medio')}", gi)
                if not m: continue
                before = h.evaluate("()=>JSON.stringify(window.__mesa.H.g)")
                try: click_move(pg, gid, m, gi)
                except Exception as e: probs.append(f'clique falhou ({pg._n}, {json.dumps(m)}): {str(e)[-400:]}'); break
                pg.wait_for_timeout(60)
                after = h.evaluate("()=>JSON.stringify(window.__mesa.H.g)")
                if after == before:
                    pg.wait_for_timeout(250); after = h.evaluate("()=>JSON.stringify(window.__mesa.H.g)")
                    if after == before: probs.append(f'clique não teve efeito ({pg._n}): {json.dumps(m)}')
                moves += 1; acted = True
                if moves == 6 and not shot_mid: shot_mid = True; h.screenshot(path=f'{OUT}/{gid}_mesa.png'); c.screenshot(path=f'{OUT}/{gid}_mesa_cel.png')
                break
            if not acted: h.wait_for_timeout(120)
            sig = h.evaluate("()=>JSON.stringify(window.__mesa.H.g)")
            stuck = stuck + 1 if sig == last_sig else 0; last_sig = sig
            if stuck > 60: probs.append('partida parada: ninguém joga'); break
            # telas sincronizadas
            if moves % 7 == 0:
                a = h.evaluate("()=>{const v=window.__mesa.state();return v&&v.g?JSON.stringify(v.g.vez):''}"); b = c.evaluate("()=>{const v=window.__mesa.state();return v&&v.g?JSON.stringify(v.g.vez):''}")
        for p in (h, c):
            ov = p.evaluate("()=>document.documentElement.scrollWidth>innerWidth+1")
            if ov: probs.append(f'{p._n}: página com rolagem lateral')
        sons = {}
        for p in (h, c):
            for k, n in (p.evaluate('()=>window.__sons||{}') or {}).items(): sons[k] = sons.get(k, 0) + n
        report[gid] = {'partidas': games, 'jogadas pela tela': moves, 'sons': dict(sorted(sons.items(), key=lambda x: -x[1])), 'problemas': list(dict.fromkeys(probs))[:8], 'erros': errs[:6]}
        print(gid, json.dumps(report[gid], ensure_ascii=False))
        ctx.close()
    br.close()
json.dump(report, open(f'{OUT}/resultado.json', 'w'), ensure_ascii=False, indent=1)
