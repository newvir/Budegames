/* Budegames · base comum dos jogos por turnos.
   Cuida de: tela inicial, sala com código, cadeiras, robôs, plateia, conexão (PeerJS, anfitrião é a autoridade),
   reconexão, placar da sala, conversa e fim de partida. Cada jogo só informa as regras e como desenhar:

   Mesa.iniciar({
     id, titulo, prefixo, cores:[...], nomesLugar:[...]?,
     lugares: { min, max, validos?:[..] },
     config: [{ k, label, opcoes:[[valor, texto]], padrao }],
     regras: '<li>..</li>', capa: '<html da arte>', descricao,
     novo(cfg, n, anterior)          -> estado (só no anfitrião)
     vez(estado)                     -> [índices de quem precisa agir agora]
     agir(estado, i, msg)            -> texto de erro ou nada (altera o estado)
     visao(estado, i)                -> o que o jogador i (ou -1, plateia) pode ver
     robo(estado, i, nivel)          -> mensagem (como se fosse o jogador) ou null
     fim(estado)                     -> null | { vencedores:[i...], empate?:bool, texto }
     status(visao, i, nomes)         -> texto da linha de status
     desenhar(el, visao, ctx)        -> desenha a área do jogo
     ultima?(visão, nomes, i)        -> frase da última jogada ('{n0} comprou do monte'), mostrada embaixo do status
     fimEspera?: ms                  -> quanto esperar antes de abrir a janela de fim (padrão 1800)
     tick?(estado)                   -> ms até o próximo passo automático (ex.: dado do Ludo), ou 0
     passo?(estado)                  -> executa o passo automático
   }) */
const Mesa = (() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LV = { facil: 'Fácil', medio: 'Médio', dificil: 'Difícil', impossivel: 'Impossível' }; // 'impossível' só nos jogos que listam em roboNiveis
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  const newCode = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += c[Math.floor(Math.random() * c.length)]; return s; };
  let D = null, PID = '';

  /* ================= ANFITRIÃO ================= */
  const H = { people: [], seats: [], cfg: {}, code: '', peer: null, g: null, gseats: [], score: {}, chat: [], chatN: 0, botT: null, autoT: null, num: 0, prev: null };
  const person = pid => H.people.find(p => p.pid === pid);
  const gIndex = pid => H.g ? H.gseats.indexOf(pid) : -1;
  const fmtH = t => String(t || '').replace(/\{n(\d)\}/g, (_, k) => { const p = person(H.gseats[+k]); return p ? p.name : '?'; });
  const log = (t, k) => { H.chat.push({ sys: 1, text: t, id: ++H.chatN, k }); if (H.chat.length > 80) H.chat.shift(); };
  const maxSeats = () => (typeof D.lugares.max === 'function' ? D.lugares.max(H.cfg) : D.lugares.max);
  function validCount(n) { const L = D.lugares; if (L.validos) return L.validos.includes(n); return n >= L.min && n <= maxSeats(); }
  function start() {
    const filled = H.seats.filter(Boolean);
    if (!validCount(filled.length)) return toast(D.lugares.validos ? `Este jogo precisa de ${D.lugares.validos.join(' ou ')} jogadores.` : `Precisa de ${D.lugares.min} a ${maxSeats()} jogadores.`);
    H.gseats = filled.slice(); H.num++;
    H.g = D.novo(Object.assign({}, H.cfg), H.gseats.length, H.prev);
    H.g.__id = H.num + '-' + Date.now(); H.g.__over = null;
    for (const p of H.gseats) if (!(p in H.score)) H.score[p] = 0;
    log(`Partida ${H.num}: ${H.gseats.map(p => person(p).name).join(', ')}.`);
    after();
  }
  function after() {
    const g = H.g;
    if (g && !g.__over) {
      const r = D.fim(g);
      if (r) {
        g.__over = r; H.prev = g;
        if (r.empate) for (const p of H.gseats) H.score[p] = (H.score[p] || 0) + .5;
        else for (const i of r.vencedores) H.score[H.gseats[i]] = (H.score[H.gseats[i]] || 0) + 1;
        log(fmtH(r.texto) || 'Fim de partida.');
      }
    }
    sync(); schedule();
  }
  function isAuto(i) { const p = person(H.gseats[i]); return !p || p.bot || p.away; }
  function schedule() {
    clearTimeout(H.botT); clearTimeout(H.autoT);
    const g = H.g; if (!g || g.__over) return;
    if (D.tick) { const ms = D.tick(g); if (ms > 0) { H.autoT = setTimeout(() => { if (H.g === g && !g.__over) { D.passo(g); after(); } }, H.fast ? 0 : ms); } }
    const who = (D.vez(g) || []).filter(isAuto); if (!who.length) return;
    const id = g.__id;
    H.botT = setTimeout(() => {
      if (H.g !== g || g.__over || g.__id !== id) return;
      H.rr = (H.rr || 0) + 1; // rodízio entre robôs que podem agir ao mesmo tempo
      const order = who.slice(H.rr % who.length).concat(who.slice(0, H.rr % who.length));
      for (const i of order) {
        if (!(D.vez(g) || []).includes(i) || !isAuto(i)) continue;
        const p = person(H.gseats[i]);
        let m = null; try { m = D.robo(g, i, p && p.bot ? p.lvl : 'medio'); } catch (e) { console.error(e); }
        if (m) { const err = D.agir(g, i, m); if (err) console.warn('robô', err, m); }
        break; // um passo por vez
      }
      after();
    }, H.fast ? 0 : (() => { const p = person(H.gseats[who[0]]), lv = p && p.bot ? p.lvl : 'medio', d = typeof D.roboDelay === 'function' ? D.roboDelay(lv) : (D.roboDelay || 650); return d + Math.random() * Math.min(400, d * .6); })());
  }
  function viewFor(pid) {
    const g = H.g, gi = gIndex(pid);
    const v = { t: 'state', me: pid, code: H.code, online: !!H.peer, cfg: H.cfg, seats: H.seats, score: H.score, chat: H.chat.slice(-40), num: H.num,
      people: H.people.map(p => ({ pid: p.pid, name: p.name, bot: !!p.bot, lvl: p.lvl, away: !!p.away, host: p.pid === PID })) };
    if (g) { v.g = { id: g.__id, seats: H.gseats, gi, over: g.__over, vez: D.vez(g) || [], v: D.visao(g, gi) }; }
    return v;
  }
  function sync() {
    for (const p of H.people) { if (p.pid === PID || p.bot) continue; if (p.conn && p.conn.open) try { p.conn.send(viewFor(p.pid)); } catch (e) { } }
    onState(viewFor(PID));
  }
  function hostHandle(pid, m) {
    const p = person(pid); if (!p || !m || typeof m !== 'object') return;
    const isH = pid === PID, g = H.g, inGame = g && !g.__over;
    if (m.t === 'chat') { const t = String(m.text || '').trim().slice(0, 200); if (t) { H.chat.push({ name: p.name, text: t, id: ++H.chatN, pid: p.pid }); if (H.chat.length > 80) H.chat.shift(); sync(); } return; }
    if (m.t === 'jogo') {
      const gi = gIndex(pid); if (!inGame || gi < 0) return;
      const err = D.agir(g, gi, m.m || {}, { soRobos: H.gseats.every((q, k) => k === gi || (person(q) || {}).bot) }); if (err) return sendErr(pid, err); // 4º argumento: o jogador está sozinho contra robôs (ex.: permite desfazer)
      return after();
    }
    if (m.t === 'sit') { if (g) return; const k = +m.seat; if (k >= 0 && k < maxSeats() && !H.seats[k] && !H.seats.includes(pid)) { H.seats[k] = pid; sync(); } return; }
    if (m.t === 'stand') { if (g) return; const k = H.seats.indexOf(pid); if (k >= 0) { H.seats[k] = null; sync(); } return; }
    if (!isH) return;
    if (m.t === 'set' && !g) { const c = D.config.find(x => x.k === m.k); if (c && c.opcoes.some(o => String(o[0]) === String(m.v))) { H.cfg[m.k] = c.opcoes.find(o => String(o[0]) === String(m.v))[0]; fitSeats(); sync(); } }
    else if (m.t === 'bot' && !g) { const k = +m.seat; if (k >= 0 && k < maxSeats() && !H.seats[k]) addBot(k, m.lvl); }
    else if (m.t === 'free' && !g) { const k = +m.seat, t = H.seats[k]; if (t && t !== PID) { H.seats[k] = null; const tp = person(t); if (tp && tp.bot) H.people = H.people.filter(x => x !== tp); sync(); } }
    else if (m.t === 'start' && !g) start();
    else if (m.t === 'again' && g && g.__over) { if (H.gseats.every(person)) { H.g = null; H.seats = H.seats.map(s => s && person(s) ? s : null); start(); } }
    else if (m.t === 'lobby' && g) { clearTimeout(H.botT); clearTimeout(H.autoT); if (!g.__over) log('O anfitrião encerrou a partida.'); H.g = null; H.people = H.people.filter(x => x.pid === PID || x.bot || (x.conn && x.conn.open)); H.seats = H.seats.map(s => s && person(s) ? s : null); fitSeats(); sync(); }
    else if (m.t === 'kick' && !g) { const t = person(m.pid); if (t && t.pid !== PID) { if (t.conn) { try { t.conn.send({ t: 'err', msg: 'Você foi removido da sala.', fatal: 1 }); } catch (e) { } setTimeout(() => { try { t.conn.close(); } catch (e) { } }, 300); } H.people = H.people.filter(x => x !== t); H.seats = H.seats.map(s => s === t.pid ? null : s); sync(); } }
  }
  function fitSeats() { const n = maxSeats(); while (H.seats.length < n) H.seats.push(null); for (let k = n; k < H.seats.length; k++) { const t = H.seats[k]; if (t) { const tp = person(t); if (tp && tp.bot) H.people = H.people.filter(x => x !== tp); } } H.seats.length = n; }
  function addBot(k, lvl) {
    const names = D.robos || ['Robô Zé', 'Robô Dita', 'Robô Tião', 'Robô Nena', 'Robô Biu', 'Robô Cida', 'Robô Lula', 'Robô Teco'];
    const used = H.people.map(p => p.name);
    const p = { pid: 'bot-' + Math.random().toString(36).slice(2, 8), name: names.find(n => !used.includes(n)) || 'Robô', bot: true, lvl: LV[lvl] && (lvl !== 'impossivel' || (D.roboNiveis || []).some(x => x[0] === lvl)) ? lvl : 'medio' };
    H.people.push(p); H.seats[k] = p.pid; sync();
  }
  function sendErr(pid, msg) { if (pid === PID) return toast(msg); const p = person(pid); if (p && p.conn && p.conn.open) try { p.conn.send({ t: 'err', msg }); } catch (e) { } }
  function onHostData(conn, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') {
      const name = cleanName(m.name) || 'Jogador', pid = String(m.pid || '').slice(0, 40) || ('x' + Math.random());
      let p = person(pid);
      if (p && !p.bot) { const old = p.conn; p.conn = conn; p.seen = Date.now(); if (old && old !== conn) try { old.close(); } catch (e) { } if (p.away) { p.away = false; log(`${p.name} voltou.`); } }
      else {
        if (H.people.length >= 30) { try { conn.send({ t: 'err', msg: 'A sala está cheia.', fatal: 1 }); } catch (e) { } return setTimeout(() => conn.close(), 500); }
        let nm = name, k = 2; while (H.people.some(x => x.name === nm)) nm = name + ' ' + k++;
        p = { pid, name: nm, conn, seen: Date.now() }; H.people.push(p);
        if (!H.g) { const free = H.seats.findIndex(s => !s); if (free >= 0) H.seats[free] = pid; }
        log(`${nm} entrou${H.seats.includes(pid) ? '' : ' para assistir'}.`, 'entrou');
      }
      conn._pid = p.pid; sync(); return schedule();
    }
    const p = conn._pid && person(conn._pid); if (!p || p.conn !== conn) return;
    p.seen = Date.now();
    if (p.away) { p.away = false; log(`${p.name} voltou.`); sync(); schedule(); }
    if (m.t === 'pong') return;
    hostHandle(p.pid, m);
  }
  function dropPerson(p) {
    if (!p || p.pid === PID || p.bot) return;
    if (p.conn) { const c = p.conn; p.conn = null; try { c.close(); } catch (e) { } }
    if (!H.g) { H.people = H.people.filter(x => x !== p); H.seats = H.seats.map(s => s === p.pid ? null : s); log(`${p.name} saiu.`, 'saiu'); return sync(); }
    if (!p.away) { p.away = true; log(H.gseats.includes(p.pid) ? `${p.name} caiu. O robô joga por ele até ele voltar.` : `${p.name} saiu.`, 'saiu'); sync(); schedule(); }
  }
  setInterval(() => {
    if (!S.isHost) return; const now = Date.now();
    for (const p of H.people.slice()) { if (p.pid === PID || p.bot) continue; if (p.conn && p.conn.open) try { p.conn.send({ t: 'ping' }); } catch (e) { } if (!p.away && now - (p.seen || 0) > 9000) dropPerson(p); }
  }, 2500);
  function openHostPeer() {
    if (typeof Peer === 'undefined') { H.peer = null; sync(); return toast('Sem acesso ao servidor de conexão. Dá para jogar contra robôs.'); }
    const peer = new Peer(D.prefixo + H.code, { debug: 0 });
    peer.on('open', () => { H.peer = peer; sync(); });
    peer.on('connection', conn => { conn.on('data', d => onHostData(conn, d)); const cl = () => { if (conn._pid) { const p = person(conn._pid); if (p && p.conn === conn) dropPerson(p); } }; conn.on('close', cl); conn.on('error', cl); });
    peer.on('error', e => { if (e.type === 'unavailable-id') { peer.destroy(); H.code = newCode(); return openHostPeer(); } if (!H.peer) { toast('Não foi possível abrir a sala online. Dá para jogar contra robôs.'); sync(); } });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { } });
  }
  function createRoom(name, vsBot) {
    S.isHost = true; H.code = newCode(); H.people = [{ pid: PID, name }]; H.cfg = {}; for (const c of D.config) H.cfg[c.k] = c.padrao;
    H.seats = []; fitSeats(); H.seats[0] = PID; H.g = null; H.prev = null; H.score = {}; H.chat = []; H.num = 0;
    if (vsBot) { const n = D.lugares.validos ? D.lugares.validos[0] : D.lugares.min; for (let k = 1; k < n; k++) addBot(k, 'medio'); } else sync();
    openHostPeer();
  }

  /* ================= JOGADOR ================= */
  const S = { isHost: false, peer: null, conn: null, code: '', name: '', lastMsg: 0, retry: 0, leaving: false };
  let V = null, prevV = null, endHidden = false;
  function send(m) { if (S.isHost) return hostHandle(PID, m); try { if (S.conn && S.conn.open) S.conn.send(m); } catch (e) { } }
  function banner(t) { const b = $('#mNet'); b.hidden = !t; if (t) b.innerHTML = t; }
  function joinRoom(name, code) {
    if (typeof Peer === 'undefined') return toast('Não foi possível carregar a biblioteca de conexão. Verifique a internet.');
    S.code = code; S.name = name; S.leaving = false; S.retry = 0;
    try { sessionStorage.setItem(D.id + '-room', JSON.stringify({ code, name })); } catch (e) { }
    toast('Conectando à sala ' + code + '...'); connect();
  }
  function connect() {
    const go = () => {
      if (S.conn) try { S.conn.close(); } catch (e) { }
      const conn = S.peer.connect(D.prefixo + S.code, { reliable: true }); S.conn = conn;
      conn.on('open', () => { S.lastMsg = Date.now(); conn.send({ t: 'hello', name: S.name, pid: PID }); });
      conn.on('data', m => {
        if (conn !== S.conn || !m) return; S.lastMsg = Date.now();
        if (m.t === 'ping') return send({ t: 'pong' });
        if (S.retry) { S.retry = 0; banner(''); }
        if (m.t === 'state') onState(m);
        else if (m.t === 'err') { toast(m.msg); if (m.fatal) { S.leaving = true; forget(); V = null; render(); } }
      });
      conn.on('close', () => { if (conn === S.conn) lost(); });
    };
    if (S.peer && !S.peer.destroyed) { go(); return; }
    const peer = new Peer({ debug: 0 }); S.peer = peer;
    peer.on('open', go);
    peer.on('error', e => { if (e.type === 'peer-unavailable') { if (S.retry) return; toast('Sala não encontrada. Confira o código.'); forget(); return; } if (!S.retry) toast('Erro de conexão: ' + e.type); });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { } });
  }
  function lost() {
    if (S.leaving || S.isHost || !V) return;
    S.retry++;
    if (S.retry > 16) { banner(''); toast('Não deu para reconectar. A sala pode ter sido fechada.'); forget(); V = null; render(); return; }
    banner(`<i class="fa-solid fa-wifi"></i> Conexão perdida. Reconectando (tentativa ${S.retry})...`);
    setTimeout(() => { if (!S.leaving && S.retry) connect(); }, 2500);
  }
  setInterval(() => { if (!S.isHost && V && !S.leaving && !S.retry && S.lastMsg && Date.now() - S.lastMsg > 9000) lost(); }, 1500);
  function forget() { try { sessionStorage.removeItem(D.id + '-room'); } catch (e) { } }
  function leave() {
    S.leaving = true; forget();
    if (S.isHost) { for (const p of H.people) if (p.conn && p.conn.open) try { p.conn.send({ t: 'err', msg: 'O anfitrião fechou a sala.', fatal: 1 }); } catch (e) { }
      const pr = H.peer; setTimeout(() => { try { pr && pr.destroy(); } catch (e) { } }, 400); H.peer = null; clearTimeout(H.botT); clearTimeout(H.autoT); H.g = null; H.people = []; }
    if (S.conn) try { S.conn.close(); } catch (e) { }
    if (S.peer) try { S.peer.destroy(); } catch (e) { }
    S.peer = null; S.conn = null; S.isHost = false; S.retry = 0; banner(''); V = null; render();
  }

  /* ---------- som (comum/sons.js) ---------- */
  const APELIDO = { clack: 'pedra', ok: 'certo', ruim: 'errado', fogo: 'explosao' };
  function som(kind, o) { if (typeof Sons !== 'undefined') Sons.tocar(APELIDO[kind] || kind, o); }

  /* ================= TELA ================= */
  let toastT;
  /* aviso de vez: faixa fixa no rodapé, título da aba e vibração */
  const TITULO0 = typeof document !== 'undefined' ? document.title : '';
  function avisoVez(mine, txt, chegou) {
    const b = $('#mTurn'); if (!b) return;
    b.hidden = true; document.body.classList.remove('mvez'); // o aviso agora é o próprio status (em destaque), sem nada por cima do jogo
    document.title = mine ? '● Sua vez · ' + TITULO0 : TITULO0;
    if (chegou && mine) { som('vez'); try { if (navigator.vibrate) navigator.vibrate([90, 60, 90]); } catch (e) { } const st = $('#mStatus'); if (st) { st.classList.remove('pop'); void st.offsetWidth; st.classList.add('pop'); } }
  }
  /* o texto que a pessoa está digitando sobrevive ao redesenho */
  function guardaTexto(area) {
    const a = document.activeElement, out = { vals: {}, foco: null };
    area.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea').forEach((el, k) => { const key = el.id || el.name || ('#' + k); out.vals[key] = el.value; if (el === a) out.foco = { key, s: el.selectionStart, e: el.selectionEnd }; });
    return out;
  }
  function voltaTexto(area, keep) {
    area.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea').forEach((el, k) => {
      const key = el.id || el.name || ('#' + k);
      if (keep.vals[key] && !el.value) el.value = keep.vals[key];
      if (keep.foco && keep.foco.key === key && !el.disabled) { el.focus({ preventScroll: true }); try { el.setSelectionRange(keep.foco.s, keep.foco.e); } catch (e) { } }
    });
  }
  /* o jogo cabe na tela sem rolar: se a mesa for mais alta que o espaço, ela encolhe (zoom) */
  function caber() {
    const area = $('#mArea'); if (!area || !V || !V.g) return; if (D.semCaber) return;
    area.style.zoom = ''; const r = area.getBoundingClientRect(); if (!r.height) return;
    const acts = $('#mActs'), ah = acts && acts.offsetHeight ? acts.offsetHeight + 10 : 0;
    const top = r.top + (window.scrollY || 0), livre = innerHeight - top - ah - 12;
    let z = Math.max(.55, Math.min(1, livre / r.height));
    if (z < .995) area.style.zoom = z.toFixed(3);
    // confere de verdade: se a mesa ainda passa do fundo da tela, encolhe mais um pouco
    for (let k = 0; k < 3 && z > .55; k++) { const mm = $('.mmain').getBoundingClientRect().bottom + (window.scrollY || 0) - (window.scrollY || 0), sobra = mm - innerHeight - (window.scrollY ? 0 : 0); if (sobra <= 1) break;
      const h = area.getBoundingClientRect().height; z = Math.max(.55, z * (h - sobra - 4) / h); area.style.zoom = z.toFixed(3); }
  }
  function toast(s) { const t = $('#mToast'); if (!t) return; t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3200); }
  let freshState = false, lastDrawn = null, endAt = 0, endT = null, turnWas = false;
  function onState(v) {
    prevV = V; V = v; freshState = true;
    if (!prevV) { const t = $('#mToast'); if (t && /^Conectando/.test(t.textContent)) t.hidden = true; } // conectou: some o aviso
    // sons de sala: mensagem nova, alguém entrou ou saiu, partida começou
    if (prevV && v.chat) { const seen = prevV.chat && prevV.chat.length ? Math.max(...prevV.chat.map(m => m.id || 0)) : 0; const novos = v.chat.filter(m => (m.id || 0) > seen);
      const k = novos.find(m => !m.sys && m.pid !== v.me) ? 'msg' : novos.find(m => m.k === 'entrou') ? 'entrou' : novos.find(m => m.k === 'saiu') ? 'saiu' : null; if (k) som(k); }
    if (v.g && prevV && (!prevV.g || prevV.g.id !== v.g.id)) som(D.somInicio || 'inicio');
    if (prevV && prevV.g && v.g && prevV.g.id === v.g.id && !prevV.g.over && v.g.over) { endHidden = false; endAt = Date.now() + (D.fimEspera || 1800); } // deixa ver a jogada final antes da janela
    if (v.g && (!prevV || !prevV.g || prevV.g.id !== v.g.id)) endHidden = false;
    render(); freshState = false;
  }
  const fmt = t => String(t || '').replace(/\{n(\d)\}/g, (_, k) => nomes()[+k] || '?');
  const nomes = () => V && V.g ? V.g.seats.map(pid => { const p = V.people.find(x => x.pid === pid); return p ? p.name : '?'; }) : [];
  function render() {
    const ph = !V ? 'home' : !V.g ? 'lobby' : 'game';
    if (ph !== render._ph) { render._ph = ph; try { window.scrollTo(0, 0); } catch (e) { } } // mudou de tela (sala → jogo): volta para o topo
    $('#mHome').hidden = ph !== 'home'; $('#mLobby').hidden = ph !== 'lobby'; $('#mGame').hidden = ph !== 'game';
    if (ph !== 'game') $('#mEnd').hidden = true
    if (ph !== 'game') { const b = $('#mTurn'); if (b) b.hidden = true; document.body.classList.remove('mvez'); document.title = TITULO0; }
    if (ph === 'lobby') renderLobby(); else if (ph === 'game') renderGame();
  }
  const color = i => (D.cores || [])[i % (D.cores || []).length] || '#666';
  function renderLobby() {
    const isH = S.isHost, mine = V.seats.indexOf(V.me);
    $('#mLobCode').textContent = V.code;
    $('#mSeats').innerHTML = V.seats.map((pid, k) => {
      const p = pid && V.people.find(x => x.pid === pid); let acts = '';
      if (!p) {
        if (mine < 0) acts += `<button class="btn sm gold" data-sit="${k}"><i class="fa-solid fa-chair"></i> Sentar</button>`;
        if (isH && !D.semRobo) acts += `<select data-lvlfor="${k}" aria-label="Nível do robô">${(D.roboNiveis || [['facil', 'Robô fácil'], ['medio', 'Robô médio'], ['dificil', 'Robô difícil']]).map(([v, t]) => `<option value="${v}" ${v === 'medio' ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="btn sm" data-bot="${k}"><i class="fa-solid fa-robot"></i> Robô</button>`;
      } else {
        if (pid === V.me) acts += `<button class="btn sm" data-stand><i class="fa-solid fa-person-walking-arrow-right"></i> Levantar</button>`;
        else if (isH) acts += `<button class="btn sm red" data-free="${k}" aria-label="Tirar da cadeira"><i class="fa-solid fa-xmark"></i></button>`;
      }
      const lbl = D.nomesLugar ? D.nomesLugar(k, V.seats.length, V.cfg) : '';
      return `<div class="seat"><span class="tag" style="background:${color(k)}">${k + 1}</span>
        <span class="nm">${p ? esc(p.name) + (pid === V.me ? ' <span class="mute">(você)</span>' : '') : '<span class="free">Cadeira livre</span>'}${lbl ? ` <span class="mute" style="font-weight:500;font-size:13px">· ${esc(lbl)}</span>` : ''}</span>
        ${p && p.bot ? `<span class="chip"><i class="fa-solid fa-robot"></i> ${LV[p.lvl]}</span>` : ''}${p && p.host ? '<i class="fa-solid fa-crown" style="color:var(--gold)" title="Anfitrião"></i>' : ''}
        ${acts ? `<span class="acts">${acts}</span>` : ''}</div>`;
    }).join('');
    const specs = V.people.filter(p => !p.bot && !V.seats.includes(p.pid));
    $('#mSpecs').innerHTML = specs.length ? `<i class="fa-solid fa-eye"></i> Assistindo: ${specs.map(p => esc(p.name) + (p.pid === V.me ? ' (você)' : '')).join(', ')}` : `<i class="fa-solid fa-share-nodes"></i> ${V.online ? 'Mande o código ou o convite para os amigos sentarem. Quem entrar com as cadeiras cheias fica assistindo.' : 'Sala sem conexão online: dá para jogar contra robôs neste aparelho.'}`;
    $('#mSets').innerHTML = D.config.map(c => `<label class="f">${esc(c.label)}<select data-set="${c.k}" ${isH ? '' : 'disabled'}>${c.opcoes.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(V.cfg[c.k]) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`).join('');
    const filled = V.seats.filter(Boolean).length, L = D.lugares, okN = L.validos ? L.validos.includes(filled) : filled >= L.min;
    $('#mStart').hidden = !isH; $('#mStart').disabled = !okN;
    $('#mHint').innerHTML = isH ? (okN ? '' : `<i class="fa-solid fa-circle-info"></i> ${L.validos ? 'Este jogo é com ' + L.validos.join(' ou ') + ' jogadores' : 'Precisa de pelo menos ' + L.min + ' jogadores'}: chame os amigos ou coloque robôs.`) : '<i class="fa-solid fa-hourglass-half"></i> Aguardando o anfitrião começar.';
  }
  function renderGame() {
    const G = V.g, ns = nomes(), gi = G.gi;
    $('#mChipCode').innerHTML = `<i class="fa-solid fa-door-open"></i> Sala ${esc(V.code)}`;
    $('#mStrip').innerHTML = G.seats.map((pid, i) => { const p = V.people.find(x => x.pid === pid) || {};
      return `<div class="pchip ${!G.over && G.vez.includes(i) ? 'turn' : ''} ${p.away ? 'away' : ''}">${p.bot ? `<span class="tag bot" style="background:${color(i)}"><img src="../img/robo.webp" alt=""></span>` : `<span class="tag" style="background:${color(i)}">${esc((ns[i] || '?')[0].toUpperCase())}</span>`}<span><b>${esc(ns[i])}</b>${pid === V.me ? ' <span class="mute">(você)</span>' : ''}${p.bot ? ' <i class="fa-solid fa-robot mute"></i>' : ''}${p.away ? ' <span class="mute">· caiu</span>' : ''}${D.extraChip ? D.extraChip(G.v, i) : ''}</span></div>`; }).join('');
    const st = $('#mStatus'), mine = !G.over && G.vez.includes(gi), stTxt = G.over ? fmt(G.over.texto || 'Fim de partida') : D.status(G.v, gi, ns);
    st.className = 'mstatus' + (mine ? ' me' : ''); st.innerHTML = mine ? `<span class="mvz"><i class="fa-solid fa-hand-pointer"></i> SUA VEZ</span> ${esc(stTxt.replace(/^Sua vez:?\s*/i, ''))}` : esc(stTxt);
    // última jogada (quando o jogo sabe contar)
    const ul = D.ultima && !G.over ? fmt(D.ultima(G.v, ns, gi) || '') : ''; const lastEl = $('#mLast'); lastEl.innerHTML = ul ? `<i class="fa-solid fa-clock-rotate-left"></i> ${esc(ul)}` : ''; lastEl.hidden = !ul;
    avisoVez(mine, stTxt, freshState && prevV && prevV.g && prevV.g.id === G.id && !prevV.g.vez.includes(gi));
    const sig = JSON.stringify(G.v) + '|' + gi + '|' + !!G.over + '|' + ns.join();
    const area = $('#mArea');
    if (freshState || lastDrawn !== sig || area._w !== area.clientWidth) { // redimensionar não conta como jogada nova
      const ctx = { gi, soRobos: gi >= 0 && (G.seats || []).every((q, k) => k === gi || ((V.people || []).find(p => p.pid === q) || {}).bot), nomes: ns, cores: D.cores, enviar: m => send({ t: 'jogo', m }), meuTurno: mine, toast, som, anterior: freshState ? (prevV && prevV.g && prevV.g.id === G.id ? prevV.g.v : null) : G.v, fim: G.over, esc };
      const keep = guardaTexto(area);
      try { D.desenhar(area, G.v, ctx); } catch (e) { console.error(e); }
      voltaTexto(area, keep); lastDrawn = sig; area._w = area.clientWidth;
    }
    let a = '';
    if (S.isHost && !G.over) a += `<button class="btn sm" data-abort><i class="fa-solid fa-xmark"></i> Encerrar partida</button>`;
    if (G.over && endHidden) a += `<button class="btn sm gold" data-showend><i class="fa-solid fa-trophy"></i> Ver resultado</button>`;
    $('#mActs').innerHTML = a;
    const sc = Object.keys(V.score).map(pid => [pid, V.score[pid]]).sort((x, y) => y[1] - x[1]);
    $('#mScore').innerHTML = sc.map(([pid, s]) => { const p = V.people.find(x => x.pid === pid); const i = G.seats.indexOf(pid); return `<li><span class="tag" style="width:12px;height:12px;border-radius:50%;background:${i >= 0 ? color(i) : '#666'}"></span><span class="nm">${esc(p ? p.name : '?')}</span><span class="pt">${String(s).replace('.5', '½')}</span></li>`; }).join('') || '<li class="mute">Ninguém pontuou ainda.</li>';
    const cb = $('#mChat'); cb.innerHTML = V.chat.map(m => m.sys ? `<div class="mute">${esc(m.text)}</div>` : `<div><b>${esc(m.name)}:</b> ${esc(m.text)}</div>`).join(''); cb.scrollTop = cb.scrollHeight;
    renderEnd(); caber();
  }
  function renderEnd() {
    const G = V.g, m = $('#mEnd');
    if (!G.over || endHidden) { m.hidden = true; return; }
    if (Date.now() < endAt) { m.hidden = true; clearTimeout(endT); endT = setTimeout(() => { if (V && V.g === G) { renderEnd(); } }, endAt - Date.now() + 20); return; }
    const r = G.over, ns = nomes(), me = G.gi, isH = S.isHost;
    const won = me >= 0 && !r.empate && r.vencedores.includes(me);
    if (m.hidden && m._g !== G.id + ':' + JSON.stringify(r)) { m._g = G.id + ':' + JSON.stringify(r); som(me < 0 ? 'ponto' : won ? 'vitoria' : r.empate ? 'empate' : 'derrota'); }
    const head = r.empate ? 'Empate' : me >= 0 ? (won ? 'Você venceu!' : 'Não foi dessa vez') : r.vencedores.map(i => esc(ns[i])).join(' e ') + ' venceu';
    $('#mEndBody').innerHTML = `<p class="mute" style="margin:0">Fim da partida</p><h2 style="font-size:40px;color:var(--gold)">${head}</h2><p style="margin:0">${esc(fmt(r.texto))}</p>
      <ul class="score">${G.seats.map((pid, i) => `<li><span class="tag" style="width:12px;height:12px;border-radius:50%;background:${color(i)}"></span><span class="nm">${esc(ns[i])}</span><span class="pt">${String(V.score[pid] || 0).replace('.5', '½')}</span></li>`).join('')}</ul>
      <div style="display:flex;flex-wrap:wrap;gap:10px">${isH ? '<button class="btn gold" data-again><i class="fa-solid fa-rotate"></i> Jogar de novo</button><button class="btn" data-tolobby><i class="fa-solid fa-users"></i> Voltar à sala</button>' : '<span class="mute"><i class="fa-solid fa-hourglass-half"></i> Aguardando o anfitrião.</span>'}<button class="btn" data-peek><i class="fa-solid fa-eye"></i> Ver a mesa</button></div>`;
    m.hidden = false;
  }

  /* ================= MONTAGEM ================= */
  function shell() {
    document.body.insertAdjacentHTML('afterbegin', `
<section id="mHome">
  <header class="hdr"><a class="logo" href="../index.html" title="Budegames · outros jogos" aria-label="Budegames"></a><span class="sp"></span><a class="btn sm" href="../index.html"><i class="fa-solid fa-house"></i> Outros jogos</a></header>
  <div class="mhome">
    <div class="mhero" aria-hidden="true">${D.capa || ''}<h1>${esc(D.titulo)}</h1></div>
    <div class="card mjoin">
      <h2 id="mJoinTitle">${esc(D.titulo)}</h2>
      <p class="mute" id="mInvite" style="margin:-6px 0 0">${esc(D.descricao || '')}</p>
      <label class="f">Seu nome<input type="text" id="mName" maxlength="16" placeholder="Como os amigos te chamam" autocomplete="nickname"></label>
      <button class="btn gold" id="mCreate"><i class="fa-solid fa-plus"></i> Criar sala</button>
      <button class="btn" id="mBotGame" ${D.semRobo ? 'hidden' : ''}><i class="fa-solid fa-robot"></i> Jogar contra robô${(D.lugares.validos ? D.lugares.validos[0] : D.lugares.min) > 2 ? 's' : ''}</button>
      <div class="or">ou entre com o código</div>
      <div class="row2"><input type="text" id="mCode" maxlength="5" placeholder="CÓDIGO" aria-label="Código da sala" autocomplete="off"><button class="btn" id="mJoin"><i class="fa-solid fa-right-to-bracket"></i> Entrar</button></div>
      <div class="links"><button class="btn sm" data-help><i class="fa-regular fa-circle-question"></i> Como jogar</button></div>
    </div>
  </div>
</section>
<section id="mLobby" hidden>
  <header class="hdr"><a class="logo" href="../index.html" title="Budegames" aria-label="Budegames"></a><span class="gname">· ${esc(D.titulo)}</span></header>
  <div class="mlob">
    <div class="card">
      <div class="codebox"><div><div class="mute" style="font-size:14px">Código da sala</div><div class="code" id="mLobCode">-----</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" id="mCopyCode"><i class="fa-regular fa-copy"></i> Copiar código</button><button class="btn sm" id="mCopyLink"><i class="fa-solid fa-link"></i> Copiar convite</button></div></div>
      <h3 style="font-size:22px;margin-bottom:10px">Jogadores</h3>
      <div class="seats" id="mSeats"></div>
      <div class="specs mute" id="mSpecs"></div>
    </div>
    <div class="card sets">
      <h3 style="font-size:22px">Regras</h3>
      <div class="sets" id="mSets"></div>
      <button class="btn sm" data-help style="justify-self:start"><i class="fa-regular fa-circle-question"></i> Como jogar</button>
      <button class="btn gold" id="mStart"><i class="fa-solid fa-play"></i> Começar partida</button>
      <p class="mute" id="mHint" style="margin:-4px 0 0;font-size:14px"></p>
      <button class="btn red sm" id="mLeave" style="justify-self:start"><i class="fa-solid fa-door-open"></i> Sair da sala</button>
    </div>
  </div>
</section>
<section id="mGame" hidden>
  <header class="hdr"><a class="logo" href="../index.html" title="Budegames" aria-label="Budegames"></a><span class="gname">· ${esc(D.titulo)}</span><span class="chip" id="mChipCode"></span><span class="sp"></span>
    <button class="btn sm" id="mMute" aria-label="Som"></button><button class="btn sm" data-help aria-label="Como jogar"><i class="fa-regular fa-circle-question"></i></button><button class="btn sm red" id="mQuit" aria-label="Sair"><i class="fa-solid fa-door-open"></i></button></header>
  <div class="mgame">
    <div class="mmain"><div class="pstrip" id="mStrip"></div><div class="mstatus" id="mStatus"></div><div class="mlast" id="mLast" hidden></div><div id="mArea"></div><div class="macts" id="mActs"></div></div>
    <aside class="mside">
      <div class="card"><h3 style="font-size:20px">Placar da sala</h3><ul class="score" id="mScore"></ul></div>
      <div class="card"><h3 style="font-size:20px">Conversa</h3><div class="chatbox" id="mChat"></div>
        <form id="mChatForm" class="row2"><input type="text" id="mChatIn" maxlength="200" placeholder="Mensagem" aria-label="Mensagem"><button class="btn sm" aria-label="Enviar"><i class="fa-solid fa-paper-plane"></i></button></form></div>
    </aside>
  </div>
</section>
<div class="mturn" id="mTurn" hidden><i class="fa-solid fa-hand-pointer"></i> <b>SUA VEZ</b> <span></span></div>
<div class="modal" id="mEnd" hidden><div class="card" id="mEndBody"></div></div>
<div class="modal" id="mHelp" hidden><div class="card help"><h2>Como jogar ${esc(D.titulo)}</h2><ul>${D.regras}</ul><button class="btn gold" id="mHelpClose">Entendi</button></div></div>
<div class="toast" id="mToast" hidden></div>
<div class="netb" id="mNet" hidden></div>`);
  }
  function wire() {
    const getName = () => { const n = cleanName($('#mName').value); if (!n) { toast('Digite seu nome primeiro.'); $('#mName').focus(); return null; } store(D.id + '-nome', n); store('jogos-nome', n); return n; };
    $('#mCreate').onclick = () => { const n = getName(); if (n) createRoom(n, false); };
    $('#mBotGame').onclick = () => { const n = getName(); if (n) createRoom(n, true); };
    $('#mJoin').onclick = () => { const n = getName(); if (!n) return; const c = $('#mCode').value.trim().toUpperCase(); if (!/^[A-Z0-9]{5}$/.test(c)) return toast('O código tem 5 letras ou números.'); joinRoom(n, c); };
    $('#mCode').addEventListener('keydown', e => { if (e.key === 'Enter') $('#mJoin').click(); });
    $('#mName').addEventListener('keydown', e => { if (e.key === 'Enter') ($('#mCode').value.trim().length === 5 ? $('#mJoin') : $('#mCreate')).click(); });
    const copy = async (s, msg) => { try { await navigator.clipboard.writeText(s); toast(msg); } catch (e) { toast('Copie manualmente: ' + s); } };
    $('#mCopyCode').onclick = () => V && copy(V.code, 'Código copiado.');
    $('#mCopyLink').onclick = () => V && copy(location.href.split('#')[0] + '#' + V.code, 'Convite copiado.');
    $('#mStart').onclick = () => send({ t: 'start' });
    $('#mLeave').onclick = leave;
    $('#mQuit').onclick = () => { const b = $('#mQuit'); if (b.dataset.c) { b.dataset.c = ''; leave(); } else { b.dataset.c = '1'; b.innerHTML = S.isHost ? 'Fecha a sala de todos. Toque de novo' : 'Toque de novo para sair'; setTimeout(() => { b.dataset.c = ''; b.innerHTML = '<i class="fa-solid fa-door-open"></i>'; }, 3000); } };
    if (typeof Sons !== 'undefined') Sons.botao($('#mMute'));
    $('#mChatForm').onsubmit = e => { e.preventDefault(); const v = $('#mChatIn').value.trim(); if (v) { send({ t: 'chat', text: v }); $('#mChatIn').value = ''; } };
    $('#mHelpClose').onclick = () => $('#mHelp').hidden = true; $('#mHelp').onclick = e => { if (e.target.id === 'mHelp') $('#mHelp').hidden = true; };
    document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.set; if (k) send({ t: 'set', k, v: e.target.value }); });
    document.addEventListener('click', e => {
      const t = e.target.closest('button,[data-help]'); if (!t) return; const d = t.dataset;
      if ('help' in d) $('#mHelp').hidden = false;
      else if (d.sit) send({ t: 'sit', seat: +d.sit });
      else if ('stand' in d) send({ t: 'stand' });
      else if (d.bot) { const s = document.querySelector(`[data-lvlfor="${d.bot}"]`); send({ t: 'bot', seat: +d.bot, lvl: s ? s.value : 'medio' }); }
      else if (d.free) send({ t: 'free', seat: +d.free });
      else if ('again' in d) send({ t: 'again' });
      else if ('tolobby' in d) send({ t: 'lobby' });
      else if ('peek' in d) { endHidden = true; render(); }
      else if ('showend' in d) { endHidden = false; render(); }
      else if ('abort' in d) { if (t.dataset.c) send({ t: 'lobby' }); else { t.dataset.c = '1'; t.textContent = 'Toque de novo para encerrar'; setTimeout(() => { if (t.isConnected) { t.dataset.c = ''; t.innerHTML = '<i class="fa-solid fa-xmark"></i> Encerrar partida'; } }, 3000); } }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#mHelp').hidden) $('#mHelp').hidden = true; });
    window.addEventListener('beforeunload', e => { if (S.isHost && H.people.some(p => p.conn && p.conn.open)) { e.preventDefault(); e.returnValue = ''; } });
    let rzT = null; window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (V && V.g) renderGame(); }, 150); });
    window.addEventListener('load', () => { if (V && V.g) caber(); });
    // o conteúdo do jogo muda de tamanho sozinho (cartas encaixando, imagens, fontes): reencaixa na tela
    if (typeof ResizeObserver !== 'undefined') { let q = 0; const ro = new ResizeObserver(() => { if (q) return; q = requestAnimationFrame(() => { q = 0; if (V && V.g) caber(); }); }); ro.observe($('#mArea')); ro.observe($('#mStatus')); ro.observe($('#mActs')); }
  }
  function iniciar(def) {
    D = def;
    if (typeof document === 'undefined') return; // nos testes em node só as regras importam
    PID = (() => { try { let p = sessionStorage.getItem(D.id + '-pid'); if (!p) { p = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem(D.id + '-pid', p); } return p; } catch (e) { return Math.random().toString(36).slice(2); } })();
    shell(); wire();
    $('#mName').value = store(D.id + '-nome') || store('jogos-nome') || '';
    const hc = location.hash.slice(1).toUpperCase();
    if (/^[A-Z0-9]{5}$/.test(hc)) { $('#mCode').value = hc; $('#mJoinTitle').textContent = 'Você foi convidado'; $('#mInvite').textContent = `Sala ${hc}. Digite seu nome e toque em "Entrar".`; }
    try { const r = JSON.parse(sessionStorage.getItem(D.id + '-room') || 'null'); if (r && r.code && r.name) { $('#mName').value = r.name; joinRoom(r.name, r.code); } } catch (e) { }
    render();
    window.__mesa = { H, S, D, state: () => V, hostHandle, send, PID, toast };
  }
  return { iniciar, esc, def: () => D };
})();
if (typeof module !== 'undefined') module.exports = Mesa;
