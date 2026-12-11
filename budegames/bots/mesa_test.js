'use strict';
/* Testador comum dos jogos por turnos do Budegames (sem navegador).
   Uso: node bots/mesa_test.js <pasta do jogo> [partidas]
   - carrega comum/mesa.js e <jogo>/jogo.js e pega as regras do jogo;
   - joga partidas inteiras só com robôs (níveis misturados) e várias quantidades de jogadores;
   - a cada passo manda também mensagens inválidas/aleatórias e confere que elas são recusadas sem mudar nada;
   - confere que a partida sempre termina, que "vez" nunca fica vazia antes do fim e que a visão de cada
     jogador não traz o que é segredo dos outros (se o jogo exportar segredo(estado, i)). */
const vm = require('vm'), fs = require('fs'), path = require('path');
const dir = path.resolve(process.argv[2]); const GAMES = +(process.argv[3] || 300);
const root = path.resolve(dir, '..');
function load() {
  let def = null;
  const ctx = { __TESTE__: true, console, Math, Date, JSON, Object, Array, String, Number, Set, Map, Error, isNaN, parseInt, setTimeout, clearTimeout, setInterval: () => 0 };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'comum/mesa.js'), 'utf8') + '\n;globalThis.Mesa=Mesa;', ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'comum/cartas.js'), 'utf8') + '\n;globalThis.Cartas=Cartas;', ctx);
  ctx.Mesa.iniciar = d => { def = d; };
  vm.runInContext(fs.readFileSync(path.join(dir, 'jogo.js'), 'utf8'), ctx);
  return def;
}
const D = load();
const LV = ['facil', 'medio', 'dificil'];
const counts = D.lugares.validos || Array.from({ length: (typeof D.lugares.max === 'number' ? D.lugares.max : 4) - D.lugares.min + 1 }, (_, k) => D.lugares.min + k);
const problems = new Map(); const bad = (k, ex) => { if (!problems.has(k)) problems.set(k, { n: 0, ex }); problems.get(k).n++; };
const stats = { games: 0, steps: 0, wins: {}, draws: 0, maxSteps: 0, byLevel: {} };
const junk = [{}, { k: 99 }, { c: -1 }, { t: 'nada' }, { k: '<script>' }, null, { x: 1e9, y: -5 }, { a: 'jogar', id: 'xx' }, { a: 'truco' }, { a: 'rolar' }, { a: 'mover', p: 9 }, { a: 'tiro', x: 11, y: 0 }];
const t0 = Date.now();
for (let gnum = 0; gnum < GAMES; gnum++) {
  const n = counts[gnum % counts.length];
  const cfg = {}; for (const c of D.config) cfg[c.k] = c.opcoes[(gnum + c.k.length) % c.opcoes.length][0];
  const lv = Array.from({ length: n }, (_, i) => LV[(gnum + i) % 3]);
  let e, prev = null;
  try { e = D.novo(cfg, n, prev); } catch (err) { bad('novo() lançou exceção: ' + err.message, JSON.stringify(cfg)); continue; }
  let steps = 0, ended = null;
  const LIM = +(process.env.LIMITE || 5000);
  while (steps < LIM) {
    let r; try { r = D.fim(e); } catch (err) { bad('fim() lançou: ' + err.message, ''); break; }
    if (r) { ended = r; break; }
    // passo automático; se alguém também pode jogar (ex.: relógio da vez), quase sempre a pessoa joga antes do tempo acabar
    if (D.tick && D.tick(e) > 0 && (!(D.vez(e) || []).length || Math.random() < .08)) { try { D.passo(e); } catch (x) { bad('passo() lançou: ' + x.message, (x.stack || '').split('\n')[1]); break; } steps++; continue; }
    const who = D.vez(e) || [];
    if (!who.length) { bad('Partida sem ninguém para jogar e sem fim', JSON.stringify(D.visao(e, -1)).slice(0, 300)); break; }
    // mensagens inválidas de quem não é a vez e lixo de quem é a vez
    const notTurn = Array.from({ length: n }, (_, i) => i).filter(i => !who.includes(i));
    const snap = JSON.stringify(e);
    if (notTurn.length && Math.random() < .3) {
      const i = notTurn[Math.floor(Math.random() * notTurn.length)];
      let m = null; try { m = D.robo(e, i, 'medio'); } catch (err) { m = { k: 0 }; }
      const err = D.agir(e, i, m || {});
      if (!err && JSON.stringify(e) !== snap) bad('Jogada de quem NÃO é a vez foi aceita', JSON.stringify(m));
    }
    if (Math.random() < .2) {
      const i = who[0], m = junk[Math.floor(Math.random() * junk.length)]; const s2 = JSON.stringify(e);
      let err; try { err = D.agir(e, i, m || {}); } catch (x) { bad('agir() lançou com mensagem estranha: ' + x.message, JSON.stringify(m)); }
      if (err && JSON.stringify(e) !== s2) bad('Mensagem recusada mas o estado mudou', JSON.stringify(m));
      if (!err && JSON.stringify(e) !== s2) { steps++; continue; } // era uma jogada válida por acaso
    }
    const i = who[Math.floor(Math.random() * who.length)];
    let m; try { m = D.robo(e, i, lv[i]); } catch (err) { bad('robo() lançou: ' + err.message, err.stack.split('\n')[1]); break; }
    if (!m) { bad('Robô não achou jogada', JSON.stringify(D.visao(e, i)).slice(0, 300)); break; }
    let err; try { err = D.agir(e, i, m); } catch (x) { bad('agir() lançou exceção: ' + x.message, (x.stack || '').split('\n').slice(1, 3).join(' | ')); break; }
    if (err) { bad('Robô fez jogada recusada: ' + err, JSON.stringify(m)); break; }
    steps++;
    if (steps % 5 === 0) for (let k = -1; k < n; k++) {
      let v; try { v = D.visao(e, k); D.status(v, k, Array.from({ length: n }, (_, j) => 'J' + j)); } catch (x) { bad('visao/status lançou: ' + x.message, ''); continue; }
      if (D.segredo) for (let j = 0; j < n; j++) if (j !== k) { const sec = D.segredo(e, j); if (sec && JSON.stringify(v).includes(sec)) bad('Visão do jogador ' + k + ' mostra segredo do jogador ' + j, sec.slice(0, 80)); }
    }
  }
  stats.games++; stats.steps += steps; stats.maxSteps = Math.max(stats.maxSteps, steps);
  if (!ended) { bad('Partida não terminou em ' + LIM + ' passos', `${n} jogadores, cfg ${JSON.stringify(cfg)}`); continue; }
  if (ended.empate) stats.draws++; else for (const w of ended.vencedores) { const key = lv[w]; stats.byLevel[key] = (stats.byLevel[key] || 0) + 1; }
}
console.log(`${D.titulo}: ${stats.games} partidas, ${stats.steps} jogadas (máx ${stats.maxSteps} numa partida), ${stats.draws} empates, vitórias por nível ${JSON.stringify(stats.byLevel)}, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (!problems.size) console.log('  nenhum problema encontrado');
for (const [k, v] of problems) console.log(`  PROBLEMA x${v.n}: ${k}\n     ex.: ${v.ex}`);
process.exitCode = problems.size ? 1 : 0;
