# Correções – 07/12/2026

As regras de empilhar cartas de compra (+2/+4) e a regra de quando o +4 pode ser jogado **não foram alteradas**.

## Lógica e jogo (`game.js`)
- **Multa de "última carta" com 7 e 0:** agora a multa é aplicada depois da troca ou do giro, na mão de quem esqueceu de avisar. Antes, ela ia junto com a mão para outro jogador.
- **O aviso acompanha a mão:** na troca do 7 e no giro do 0, o "avisado" vai junto com as cartas.
- **Salão sem "fantasmas":** ao voltar ao salão, quem caiu durante a partida sai da lista. Se voltar, entra de novo normalmente.
- **Seletor de modo:** a opção "Personalizado" só aparece quando as chaves já formam uma combinação personalizada. Antes ela aparecia sempre e não fazia nada.
- **Log duplicado:** "X saiu" não aparece mais duas vezes.
- **Fim por falta de cartas:** se o baralho e o descarte acabam e ninguém consegue jogar por uma volta inteira, a rodada termina. Vence quem tem menos pontos na mão; em caso de empate, quem tem menos cartas. Antes a partida ficava infinita.
- **Seletores de cor e de alvo do 7:** fecham sozinhos (com o aviso "A vez passou.") quando a carta deixa de ser jogável.
- **Inverter como carta inicial:** com 3 ou mais jogadores, a vez vai para o outro lado, como no oficial.
- **Sair da partida pede confirmação.** Para o anfitrião, a mensagem avisa que a sala será encerrada para todos.
- **Rolagem da mão preservada:** a mão não volta mais para o começo quando a tela é atualizada.

## Visual (`style.css`)
- **Tema Realista:** os botões "Iniciar partida", "Próxima rodada", "Voltar ao salão" e "Última carta!" voltaram a ter a cor dourada.
- **Cartoon:** os botões rosa passaram a usar texto escuro (contraste de 2,9:1 para cerca de 6:1).
- **"Sua vez"** ganhou um destaque em pílula, legível nos dois temas.
- **Botões de cor:** "Amarelo" (nos dois temas) e "Verde" (no Cartoon) passaram a usar texto escuro.
- **Cantos das cartas:** ganharam contorno escuro para ler melhor. O selo "+N" ficou com um vermelho mais escuro.
- **Celular pequeno (320×568):** a mesa não invade mais os adversários, o histórico não cobre o status e os botões de baixo ficam numa linha só.
- **Telas de até 340 px (como o Galaxy Fold):** o chip do modo some do topo para não ficar por baixo dos botões.

## Testes
- `tests/logic.test.js`: 53 de 53 (o teste do Inverter inicial foi atualizado para a regra nova).
- `bot/logic_bot.js`: 2.000 partidas, 0 achados. No código original, ele acha 9.
- `bot/visual_bot.py`: 6 sessões em 7 tamanhos de tela, com o Font Awesome de verdade, 0 achados.
  O bot também confere se algum ícone usado não existe na fonte.
