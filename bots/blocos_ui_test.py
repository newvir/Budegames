import re, random, http.server, socketserver, functools, threading, time
from playwright.sync_api import sync_playwright
FP=open('/home/claude/bot/fakepeer.js').read(); FA='/opt/npm-tools/node_modules/@fortawesome/fontawesome-free'
def fa(r):
    u=r.request.url
    if '/webfonts/' in u: return r.fulfill(body=open(FA+'/webfonts/'+u.split('/webfonts/')[1],'rb').read(),content_type='font/woff2')
    r.fulfill(body=open(FA+'/css/all.min.css').read(),content_type='text/css')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Q,directory='/home/claude/site'));threading.Thread(target=srv.serve_forever,daemon=True).start()
U=f'http://127.0.0.1:{srv.server_address[1]}/blocos/index.html'; O='/home/claude/novos/shots/'
errs=[]; rnd=random.Random(5)
def route(ctx):
    ctx.route(re.compile(r'.*peerjs.*'),lambda r:r.fulfill(body=FP,content_type='application/javascript'));ctx.route(re.compile('.*font-awesome.*'),fa);ctx.route(re.compile(r'.*fonts\.g.*'),lambda r:r.fulfill(body='',content_type='text/css'))
PLAN="""(bad)=>{const g=window.__blocos.game();if(!g||!g.alive||g.stopped)return null;const BK=window.__blocos.BK;let p=BK.plan(g,false);
 if(!p||Math.random()<bad)p={r:Math.floor(Math.random()*4),x:Math.floor(Math.random()*8)};return {r:g.cur.r,x:g.cur.x,pr:p.r,px:p.x,k:g.cur.k,n:g.pieces}}"""
def pilot(pg,mode,bad):
    st=pg.evaluate(PLAN,bad)
    if not st: return
    if st['k']!='O' and st['r']!=st['pr']: act='cw'
    elif st['x']<st['px']: act='right'
    elif st['x']>st['px']: act='left'
    else: act='hard'
    if mode=='kb':
        pg.keyboard.press({'cw':'ArrowUp','right':'ArrowRight','left':'ArrowLeft','hard':'Space'}[act])
        if act=='cw' and pg.evaluate("()=>window.__blocos.game().cur.r")==st['r']: pg.keyboard.press('Space')
    else:
        pg.click(f'#ctrl [data-k="{act}"]')
        if act=='cw' and pg.evaluate("()=>{const g=window.__blocos.game();return g&&g.cur.r}")==st['r']: pg.click('#ctrl [data-k="hard"]')
        if act in('left','right'):
            if pg.evaluate("()=>{const g=window.__blocos.game();return g&&g.cur.x}")==st['x']: pg.click('#ctrl [data-k="hard"]')
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path='/usr/bin/google-chrome',headless=True,args=['--no-sandbox'])
    c1=br.new_context(viewport={'width':1366,'height':768}); route(c1)
    h=c1.new_page(); h.on('pageerror',lambda e:errs.append('host: '+str(e))); h.on('console',lambda m:m.type=='error' and errs.append('host: '+m.text))
    h.goto(U); h.wait_for_timeout(500); h.screenshot(path=O+'b_home.png')
    h.fill('#nameIn','Ana'); h.click('#btnCreate'); h.wait_for_selector('#lobby:not([hidden])'); code=h.inner_text('#lobCode').strip()
    c2=br.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2); route(c2)
    # BroadcastChannel só liga abas do mesmo contexto: o celular simulado entra no mesmo contexto do anfitrião
    m=c1.new_page(); m.set_viewport_size({'width':390,'height':844})
    m.on('pageerror',lambda e:errs.append('cel: '+str(e))); m.on('console',lambda x:x.type=='error' and errs.append('cel: '+x.text))
    m.add_init_script("Object.defineProperty(window,'ontouchstart',{value:null});document.addEventListener('DOMContentLoaded',()=>document.body.classList.add('touch'))")
    m.goto(U+'#'+code); m.fill('#nameIn','Beto'); m.click('#btnJoin'); m.wait_for_selector('#lobby:not([hidden])')
    h.select_option('#botLvl','medio'); h.click('#btnBot'); h.select_option('#sWins','2'); h.select_option('#sSpeed','4'); h.wait_for_timeout(300)
    h.screenshot(path=O+'b_lobby.png'); m.screenshot(path=O+'b_lobby_cel.png',full_page=True)
    h.click('#btnStart'); h.wait_for_selector('#game:not([hidden])'); m.wait_for_selector('#game:not([hidden])')
    h.wait_for_timeout(1200); h.screenshot(path=O+'b_contagem.png')
    rounds=0; t0=time.time(); shots=set(); recv=0; sent=0
    while time.time()-t0<420 and rounds<3:
        ph=h.evaluate("()=>window.__blocos.state().phase")
        if ph in('roundEnd','matchEnd'):
            rounds+=1; h.wait_for_timeout(600); h.screenshot(path=O+f'b_fim_{rounds}.png'); m.screenshot(path=O+f'b_fim_cel_{rounds}.png')
            print('rodada',rounds,'vencedor:',h.evaluate("()=>{const v=window.__blocos.state();return v.people.find(p=>p.pid===v.winner).name}"),'fase',ph)
            if ph=='matchEnd': break
            h.click('[data-m="next"]'); h.wait_for_timeout(500); continue
        try:
            pilot(h,'kb',.25); pilot(m,'touch',.35)
        except Exception as e: errs.append('piloto: '+str(e)[:120])
        g1=h.evaluate("()=>{const g=window.__blocos.game();return g?[g.recv,g.sent,g.pieces]:[0,0,0]}"); g2=m.evaluate("()=>{const g=window.__blocos.game();return g?[g.recv,g.sent,g.pieces]:[0,0,0]}")
        recv=max(recv,g1[0]+g2[0]); sent=max(sent,g1[1]+g2[1])
        if g1[2]>=12 and 'mid' not in shots: shots.add('mid'); h.screenshot(path=O+'b_mesa_desk.png'); m.screenshot(path=O+'b_mesa_cel.png')
    print('lixo recebido pelos humanos:',recv,'enviado pelos humanos:',sent)
    # telas em outros tamanhos durante uma rodada
    if h.evaluate("()=>window.__blocos.state().phase")=='matchEnd':
        h.click('[data-m="again"]'); h.wait_for_timeout(4500)
        m.set_viewport_size({'width':844,'height':390}); m.wait_for_timeout(400); m.screenshot(path=O+'b_cel_deitado.png')
        m.set_viewport_size({'width':320,'height':568}); m.wait_for_timeout(400); m.screenshot(path=O+'b_cel_320.png')
        h.set_viewport_size({'width':1024,'height':700}); h.wait_for_timeout(400); h.screenshot(path=O+'b_1024.png')
        for pg,n in [(m,'cel'),(h,'host')]:
            print(n,'transborda:',pg.evaluate("()=>document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight+2"),
                  'tabuleiro inteiro visível:',pg.evaluate("()=>{const r=document.querySelector('#well').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth}"),
                  'botões visíveis:',pg.evaluate("()=>[...document.querySelectorAll('#ctrl button')].every(b=>{const r=b.getBoundingClientRect();return getComputedStyle(document.querySelector('#ctrl')).display==='none'||(r.bottom<=innerHeight+1&&r.top>=0)})"))
    br.close()
print('ERROS:',errs[:12])
