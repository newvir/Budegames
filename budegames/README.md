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
musashi/       Musashi e os 16 Policiais (Juroku Musashi): robôs fácil, médio, difícil e impossível
botao/         Futebol de Botão: 5 botões de cada lado, física de verdade e robôs
buraco/        Buraco: 1 contra 1 ou em duplas, com morto, canastras e robôs
sueca/         Sueca: 4 jogadores em duplas, trunfo virado
pife/          Cacheta e Pife: trincas e sequências, de 2 a 6 jogadores
fodinha/       Fodinha: palpites e vidas, de 2 a 8 jogadores (com a rodada cega)
burro/         Burro: siga o naipe ou compre, de 2 a 6 jogadores
comum/         base comum dos jogos por turnos (sala, cadeiras, robôs, reconexão, placar, conversa)
               o baralho compartilhado (cartas.js e cartas.css) e os sons do site (sons.js)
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
Truco, Ludo, Batalha Naval, Lig 4, Jogo da Velha, os jogos rápidos e os de baralho usam a mesma base (`comum/mesa.js`). Ela cuida da sala, das cadeiras, dos robôs, da reconexão, do placar e da conversa.

Cada jogo é só um `jogo.js` com as regras (`novo`, `vez`, `agir`, `visao`, `robo`, `fim`) e o desenho, mais um `jogo.css`. Para criar um jogo novo, copie uma dessas pastas e troque as regras.

- **Truco:**
  - **Manilhas:** no paulista vira-se uma carta e a manilha é a seguinte (paus > copas > espadas > ouros); no mineiro são fixas (4♣, 7♥, A♠, 7♦).
  - **Valores:** paulista 1 → 3 → 6 → 9 → 12; mineiro 2 → 4 → 6 → 10 → 12.
  - **Regras especiais:** mão de onze/dez, mão de ferro e carta coberta da 2ª vaza em diante.
  - **Robô difícil:** simula distribuições possíveis das cartas escondidas para decidir.
- **Ludo:** sair com 6 (ou com 1 ou 6, se combinado), casas seguras, captura, joga de novo com 6, captura ou chegada, e três 6 seguidos perdem a vez.
- **Batalha Naval:** frota de 5 navios (5, 4, 3, 3, 2). Os navios podem ou não encostar, e quem acerta pode ou não atirar de novo. O robô difícil usa um mapa de probabilidade.
- **Lig 4 e Jogo da Velha:** robôs com busca (o difícil do Jogo da Velha não perde).
- **Buraco:** dois baralhos com 4 coringas, 11 cartas e 2 mortos. Jogos são sequências do mesmo naipe com no máximo um curinga (coringa ou 2). Canastra limpa vale 200 e suja 100; para bater precisa do morto e de canastra limpa (ou qualquer canastra, se combinado). Partida até 1.500, 2.000 ou 3.000.
- **Sueca:** A > 7 > K > J > Q > 6 … 2, 120 pontos por mão; mais de 60 vale 1 jogo, 91 ou mais vale 2 e todas as vazas valem 4.
- **Cacheta e Pife:** pife com 9 cartas, cacheta com 10; trincas de naipes diferentes (ou livres, se combinado) e sequências do mesmo naipe.
- **Fodinha:** manilha é a carta seguinte à vira; o último a dar palpite não pode fechar a conta; na rodada de 1 carta você vê a dos outros e não a sua.
- **Burro:** quem não tem o naipe compra até achar; a maior do naipe puxado leva a vaza; o último com cartas é o burro.

## Sons
Tudo fica em `comum/`:
- `sons.js`: toca os sons. Cada jogo chama `Sons.tocar('nome')` (por exemplo `carta`, `embaralhar`, `dado`, `pedra`, `ficha`, `explosao`, `vitoria`).
- `sons/`: gravações de cada som, com várias versões (`carta-0.mp3`, `carta-1.mp3`...). A cada toque sai uma diferente, com um leve ajuste de afinação, para não ficar repetitivo. Cada página baixa só os sons do seu jogo.
- `musica/`: uma música de fundo para cada jogo (`truco.mp3`, `naval.mp3`...). Ela toca baixinho em loop e abaixa sozinha quando toca vitória, truco ou explosão.
- `FONTES-DOS-SONS.md`: de onde saiu cada arquivo, para conferir as licenças.

O botão de som liga e desliga tudo. Ao lado dele aparece o botão de música, que liga e desliga só a música. As duas escolhas ficam salvas no navegador e valem para o site inteiro.
Se um arquivo não carregar (por exemplo, abrindo o site direto do disco, sem servidor), o jogo usa o som sintetizado antigo no lugar.

Para trocar um som, substitua o arquivo em `sons/` mantendo o nome. Para mudar quantas versões existem, ajuste a lista `ARQ` no começo de `sons.js`; o volume de cada som fica na tabela `GANHO`.

## Testes
```
node bots/damas_test.js ./bots/damas_engine.js     # regras das damas + partidas robô x robô
node bots/blocos_test.js ./bots/blocos_engine.js   # motor dos blocos + rodadas robô x robô
node uno/bot/logic_bot.js uno/game.js 3000         # Quatro Cores
node bots/mesa_test.js truco 600                   # qualquer jogo por turnos: partidas robô x robô + jogadas inválidas + segredos
node bots/truco_test.js                            # regras específicas do truco
node bots/pife_test.js                             # trincas, sequências e batida da cacheta/pife
python3 bots/mesa_ui_test.py . saida velha lig4 naval ludo truco buraco sueca   # partidas inteiras clicando na tela (Chrome)
```
