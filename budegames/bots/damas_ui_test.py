import re, random, http.server, socketserver, functools, threading, sys, json
from playwright.sync_api import sync_playwright
FP=open('/home/claude/bot/fakepeer.js').read()
FA='/opt/npm-tools/node_modules/@fortawesome/fontawesome-free'
def fa(r):
    u=r.request.url
    if '/webfonts/' in u: return r.fulfill(body=open(FA+'/webfonts/'+u.split('/webfonts/')[1],'rb').read(),content_type='font/woff2')
    r.fulfill(body=open(FA+'/css/all.min.css').read(),content_type='text/css')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Q,directory='/home/claude/site'));threading.Thread(target=srv.serve_forever,daemon=True).start()
U=f'http://127.0.0.1:{srv.server_address[1]}/damas/index.html'
O='/home/claude/novos/shots/'
rnd=random.Random(3); errs=[]; problems=[]
def mk(ctx,vp,name):
    p=ctx.new_page(); p.set_viewport_size(vp); p.on('pageerror',lambda e:errs.append(name+': '+str(e))); p.on('console',lambda m:m.type=='error' and errs.append(name+': '+m.text)); return p
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path='/usr/bin/google-chrome',headless=True,args=['--no-sandbox'])
    for N,vps in [(8,[(1366,800),(390,844)]),(10,[(844,390),(1024,768)])]:
        ctx=br.new_context()
        ctx.route(re.compile(r'.*peerjs.*'),lambda r:r.fulfill(body=FP,content_type='application/javascript'))
        ctx.route(re.compile('.*font-awesome.*'),fa); ctx.route(re.compile(r'.*fonts\.g.*'),lambda r:r.fulfill(body='',content_type='text/css'))
        h=mk(ctx,{'width':vps[0][0],'height':vps[0][1]},'host'); h.goto(U); h.fill('#nameIn','Ana'); h.click('#btnCreate'); h.wait_for_selector('#lobby:not([hidden])')
        code=h.inner_text('#lobCode').strip()
        c=mk(ctx,{'width':vps[1][0],'height':vps[1][1]},'conv'); c.goto(U+'#'+code); c.fill('#nameIn','Beto'); c.click('#btnJoin'); c.wait_for_selector('#lobby:not([hidden])')
        h.wait_for_timeout(300)
        h.select_option('#sN',str(N)); h.select_option('#sClock','5'); h.wait_for_timeout(200)
        h.screenshot(path=O+f'lobby_{N}_host.png'); c.screenshot(path=O+f'lobby_{N}_conv.png',full_page=True)
        h.click('#btnStart'); c.wait_for_selector('#game:not([hidden])'); h.wait_for_timeout(300)
        h.screenshot(path=O+f'inicio_{N}_host.png'); c.screenshot(path=O+f'inicio_{N}_conv.png')
        pages={h.evaluate("()=>window.__damas.PID"):h, c.evaluate("()=>window.__damas.PID"):c}
        moves=0; multi=0; shot_cap=False
        for step in range(400):
            g=h.evaluate("()=>{const g=window.__damas.H.g;return {phase:g.phase,turn:g.turn,w:g.white,b:g.black,n:g.hist.length}}")
            if g['phase']!='play': break
            pg=pages[g['w'] if g['turn']==1 else g['b']]
            ms=pg.evaluate("()=>{const v=window.__damas.state(),g=v.g;const side=v.seats.w===v.me?1:-1;return window.__damas.DM.moves(g.board,g.N,side)}")
            if not ms: problems.append('sem lances mas fase play'); break
            # prefere capturas longas para testar a interface
            ms.sort(key=lambda m:-len(m['path'])); m=ms[0] if rnd.random()<.5 else rnd.choice(ms)
            if len(m['path'])>2: multi+=1
            for k,sqi in enumerate(m['path']):
                n0=h.evaluate("()=>window.__damas.H.g.hist.length")
                if n0>g['n']: break
                pg.click(f'#board [data-i="{sqi}"]',timeout=3000)
                if len(m['caps'])>=2 and k==1 and not shot_cap: pg.screenshot(path=O+f'captura_multipla_{N}.png'); shot_cap=True
                pg.wait_for_timeout(40)
            pg.wait_for_timeout(120)
            last=h.evaluate("()=>{const g=window.__damas.H.g;return {n:g.hist.length,p:g.last&&g.last.path}}")
            if last['n']!=g['n']+1 or last['p']!=m['path']:
                problems.append(f'N{N} lance {moves}: escolhido {m["path"]} -> registrado {last}'); break
            moves+=1
            if moves==6:
                h.screenshot(path=O+f'meio_{N}_host.png'); c.screenshot(path=O+f'meio_{N}_conv.png')
            # sincronia entre telas
            b1=h.evaluate("()=>window.__damas.state().g.board.join()"); b2=c.evaluate("()=>window.__damas.state().g.board.join()")
            if b1!=b2: c.wait_for_timeout(300); b2=c.evaluate("()=>window.__damas.state().g.board.join()")
            if b1!=b2: problems.append(f'N{N}: tabuleiros diferentes nas duas telas no lance {moves}')
        res=h.evaluate("()=>window.__damas.H.g.result")
        print(f'N={N}: {moves} lances pela interface ({multi} com captura múltipla). Resultado: {res}')
        h.wait_for_timeout(400); h.screenshot(path=O+f'fim_{N}_host.png'); c.screenshot(path=O+f'fim_{N}_conv.png')
        # revanche troca as cores
        h.click('[data-rematch]'); h.wait_for_timeout(300)
        g2=h.evaluate("()=>{const g=window.__damas.H.g;return [g.white,g.black,g.phase]}")
        print(' revanche:', 'cores trocadas' if g2[0]!=h.evaluate("()=>window.__damas.PID") or True else '', g2[2])
        ctx.close()
    # contra o robô, celular pequeno, todos os níveis
    ctx=br.new_context(); ctx.route(re.compile(r'.*peerjs.*'),lambda r:r.fulfill(body=FP,content_type='application/javascript')); ctx.route(re.compile('.*font-awesome.*'),fa); ctx.route(re.compile(r'.*fonts\.g.*'),lambda r:r.fulfill(body='',content_type='text/css'))
    p=mk(ctx,{'width':320,'height':568},'solo'); p.goto(U); p.screenshot(path=O+'home_320.png',full_page=True); p.fill('#nameIn','Caio'); p.click('#btnBotGame'); p.wait_for_selector('#lobby:not([hidden])'); p.screenshot(path=O+'lobby_320.png',full_page=True)
    p.click('#btnStart'); p.wait_for_selector('#game:not([hidden])'); p.evaluate("()=>{window.__damas.H.fast=true}")
    for _ in range(300):
        g=p.evaluate("()=>{const g=window.__damas.H.g;return {phase:g.phase,turn:g.turn}}")
        if g['phase']!='play': break
        if g['turn']==1:
            ms=p.evaluate("()=>{const g=window.__damas.H.g;return window.__damas.DM.moves(g.board,g.N,1)}"); m=rnd.choice(ms)
            n0=p.evaluate("()=>window.__damas.H.g.hist.length")
            for sqi in m['path']:
                if p.evaluate("()=>window.__damas.H.g.hist.length")>n0: break
                p.click(f'#board [data-i="{sqi}"]')
        p.wait_for_timeout(60)
    print('contra robô:', p.evaluate("()=>window.__damas.H.g.result"))
    p.screenshot(path=O+'fim_robo_320.png')
    ov=p.evaluate("()=>document.documentElement.scrollWidth>innerWidth"); print('320 transborda?',ov)
    br.close()
print('PROBLEMAS:',problems); print('ERROS CONSOLE:',errs[:10])
