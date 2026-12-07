# Budegames

Site de jogos online para jogar com os amigos, sem cadastro. É feito só com HTML, CSS e JavaScript, sem servidor próprio.

```
index.html     página inicial: logos que se revezam, nome compartilhado, escolha do jogo
uno/           Quatro Cores: cartas no estilo UNO, de 2 a 12 jogadores
domino/        Dominó de Mesa: de 2 a 8 jogadores, com duplas
damas/         Damas: brasileiras 8×8 ou internacionais 10×10, com robô, relógio e plateia
blocos/        Duelo de Blocos: blocos caindo em tempo real, de 2 a 6 jogadores, com robôs
truco/         Truco paulista (com vira) e mineiro (manilhas fixas), em duplas ou 1 contra 1
ludo/          Ludo, de 2 a 4 jogadores
naval/         Batalha Naval, 2 jogadores
lig4/          Lig 4 (quatro em linha), 2 jogadores
velha/         Jogo da Velha, 2 jogadores
ppt/           Pedra, Papel e Tesoura (melhor de 3, 5 ou 7)
forca/         Forca, de 2 a 8 jogadores (palavra da turma ou sorteada)
trilha/        Trilha (moinho), 2 jogadores
minado/        Campo Minado em Duelo, de 2 a 4 jogadores ao mesmo tempo
comum/         base comum dos jogos por turnos (sala, cadeiras, robôs, reconexão, placar, conversa)
img/           logos leves usadas pelo site e ícones da aba/celular
logos/         logos em PNG na resolução original, com fundo transparente
bots/          testes automáticos das Damas e do Duelo de Blocos
```

## Como publicar
Suba a pasta inteira, mantendo a estrutura, em qualquer hospedagem estática: GitHub Pages, Netlify, Vercel ou Cloudflare Pages.

A conexão entre os jogadores usa WebRTC (PeerJS), que só funciona em `https://` ou em `localhost`.

## Como funciona
- Quem cria a sala é o anfitrião: a partida roda no navegador dele. Se ele fechar a aba, a sala acaba.
- Quem cai volta sozinho para a mesma cadeira. Enquanto isso, um robô joga por ele.
- O nome digitado em qualquer página aparece preenchido nas outras.
- Os links de convite levam direto para a sala (`/damas/#CODIGO`, por exemplo).

## Damas
- **Regras oficiais:** captura obrigatória, lei da maioria, dama voadora. A peça capturada só sai no fim do lance, e a pedra só vira dama se terminar o lance na última linha.
- **Empates:** por acordo, por 3 repetições da mesma posição ou por 20 lances seguidos de cada lado só com damas (25 no 10×10).
- **Notação:** casas numeradas como no lidraughts (1 a 32 no 8×8, 1 a 50 no 10×10).

## Duelo de Blocos
- **Peças:** rotação SRS com chutes de parede, saco de 7 peças e a mesma sequência de peças para todos.
- **Comandos:** guardar peça e peça fantasma.
- **Ataques:** 2 linhas mandam 1, 3 mandam 2, 4 mandam 4. T-spin manda 2, 4 ou 6. B2B, combos e mesa limpa somam mais.
- **Pressão:** depois de 2 minutos, todos recebem lixo de tempos em tempos, para a rodada sempre terminar.
- **Controles:** teclado (setas, espaço, Z/X, C) ou botões na tela do celular.

## Jogos por turnos (pasta `comum/`)
Truco, Ludo, Batalha Naval, Lig 4 e Jogo da Velha usam a mesma base (`comum/mesa.js`). Ela cuida da sala, das cadeiras, dos robôs, da reconexão, do placar e da conversa.

Cada jogo é só um `jogo.js` com as regras (`novo`, `vez`, `agir`, `visao`, `robo`, `fim`) e o desenho, mais um `jogo.css`. Para criar um jogo novo, copie uma dessas pastas e troque as regras.

- **Truco:**
  - **Manilhas:** no paulista vira-se uma carta e a manilha é a seguinte (paus > copas > espadas > ouros); no mineiro são fixas (4♣, 7♥, A♠, 7♦).
  - **Valores:** paulista 1 → 3 → 6 → 9 → 12; mineiro 2 → 4 → 6 → 10 → 12.
  - **Regras especiais:** mão de onze/dez, mão de ferro e carta coberta da 2ª vaza em diante.
  - **Robô difícil:** simula distribuições possíveis das cartas escondidas para decidir.
- **Ludo:** sair com 6 (ou com 1 ou 6, se combinado), casas seguras, captura, joga de novo com 6, captura ou chegada, e três 6 seguidos perdem a vez.
- **Batalha Naval:** frota de 5 navios (5, 4, 3, 3, 2). Os navios podem ou não encostar, e quem acerta pode ou não atirar de novo. O robô difícil usa um mapa de probabilidade.
- **Lig 4 e Jogo da Velha:** robôs com busca (o difícil do Jogo da Velha não perde).

## Testes
```
node bots/damas_test.js ./bots/damas_engine.js     # regras das damas + partidas robô x robô
node bots/blocos_test.js ./bots/blocos_engine.js   # motor dos blocos + rodadas robô x robô
node uno/bot/logic_bot.js uno/game.js 3000         # Quatro Cores
node bots/mesa_test.js truco 600                   # qualquer jogo por turnos: partidas robô x robô + jogadas inválidas + segredos
node bots/truco_test.js                            # regras específicas do truco
python3 bots/mesa_ui_test.py . saida velha lig4 naval ludo truco   # partidas inteiras clicando na tela (Chrome)
```
