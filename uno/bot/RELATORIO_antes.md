# Relatório do bot de testes: Quatro Cores

Data: 07/12/2026

**Testes que já vinham no projeto:** `logic.test.js` passou em 53 de 53. O `visual.test.js` não rodou aqui porque depende de `npm install` sem rede.

**Bot de lógica (novo):**
- 3.000 partidas, cerca de 422 mil ações.
- Todos os modos, de 2 a 12 jogadores, mãos de 5, 7 e 10 cartas.
- Mistura de humanos e bots, com intromissões, tempo esgotado, quedas e reconexões.
- A cada jogada, um modelo de referência confere se o próximo jogador, o sentido, a compra pendente e a cor estão certos.

**Bot visual (novo):**
- Chrome real, com 2 ou 3 abas jogando pela interface.
- PeerJS simulado entre as abas, porque o ambiente não tem internet.
- 7 tamanhos de tela (de 280 a 1366 px), nos dois temas.

**O que está sólido:**
- Nenhuma carta some nem se duplica.
- Nenhuma jogada ilegal é aceita e nenhuma jogada legal é recusada.
- Pular, Inverter, +2, +4, acumulado e intromissão: o próximo jogador e o sentido saem sempre certos.
- Nenhuma partida trava em jogo normal.
- As visões não vazam mãos nem tokens.
- O HTML nunca mostra undefined ou NaN.
- As telas dos jogadores ficam sincronizadas.
- A rolagem da mão não se perde.

---

## 1. Erros de lógica e de jogo

| # | Gravidade | Erro | Onde |
|---|---|---|---|
| L1 | **Alta** | **A multa de "última carta" cai na pessoa errada com 7 e 0.** Exemplo: quem joga 7 com 2 cartas e não avisou compra 2 *antes* da troca, então as 3 cartas vão para o alvo e quem esqueceu escapa da multa. Com o 0 acontece o mesmo: a mão multada gira para o vizinho. O fuzz encontrou o caso 16 vezes em partidas normais. | `playCard`: a multa (linha ~202) roda antes do bloco do 7 e do 0 (linhas ~213 a 221). **Correção:** aplicar a multa depois da troca ou do giro, na mão que ficou com quem jogou. |
| L2 | Média | **Quem caiu durante a partida continua no salão como "fantasma".** Depois de "Voltar ao salão", o jogador desconectado segue na lista sem nenhum aviso e ocupa vaga. Na próxima partida ele é jogado por bot, mas aparece como humano. | `toLobby` não remove nem marca quem tem `connected=false`. **Correção:** remover esses jogadores em `toLobby` ou mostrar o ícone de ausente no salão. |
| L3 | Média | **O aviso de "última carta" fica preso à pessoa, não à mão.** Depois de uma troca com 7, quem recebe uma mão de 2 cartas que já tinha sido avisada fica "não avisado". E quem já tinha avisado continua "avisado" com outra mão. | O campo `called` não é trocado junto com `hand`. **Correção:** zerar ou trocar o `called` na troca e no giro. |
| L4 | Baixa | **Escolher "Personalizado" no seletor de modo não faz nada.** O seletor volta sozinho para o modo anterior. | `applySettings` ignora `mode: 'custom'`. **Correção:** tirar a opção do seletor (ela aparece sozinha quando as chaves são mexidas) ou aceitar a escolha sem mudar as regras. |
| L5 | Baixa | **Log duplicado:** quem clica em Sair no meio da partida aparece duas vezes como "X saiu. Um bot assumiu o lugar.". | A mensagem `leave` e depois o `close` da conexão chamam `dropPlayer` duas vezes. **Correção:** em `dropPlayer`, sair cedo se `!p.connected`. |
| L6 | Baixa | **A partida pode ficar infinita** se ninguém tem carta jogável e o baralho e o descarte acabaram. Os jogadores só passam a vez para sempre. É raro e só aconteceu em cenário forçado. | `actDraw` / `refill`. **Correção:** encerrar a rodada quando ninguém consegue jogar nem comprar (vence quem tem menos pontos na mão). |
| L7 | Baixa | **O seletor de cor (ou de alvo do 7) continua aberto depois que a vez passou** por tempo esgotado. Ao escolher, só aparece "Não é a sua vez.". | `onState` só fecha o modal se a carta saiu da mão. **Correção:** fechar também quando a carta deixa de ser jogável. |

**Regras diferentes do UNO oficial** (podem ser intencionais, mas vale deixar claro na descrição do modo):
- O +4 pode ser jogado mesmo tendo carta da cor atual. No oficial ele só vale sem carta da cor, ou com desafio.
- No Acumulado, um +2 de qualquer cor pode ir em cima de um +4, e a cor ativa muda para a do +2.
- Quando a carta virada no início é Inverter, quem ia abrir continua abrindo. No oficial, a vez vai para o outro lado.
- Sair da mesa não pede confirmação. Para o anfitrião, isso encerra a sala de todo mundo.

## 2. Erros visuais

| # | Gravidade | Erro | Evidência |
|---|---|---|---|
| V1 | **Alta** | **No tema Realista, os botões principais ficam quase invisíveis:** "Iniciar partida", "Próxima rodada", "Voltar ao salão" e "Última carta!" mostram texto escuro sobre fundo escuro (contraste de 1,3 a 1,5:1). A regra `body.theme-real .btn { background: rgba(255,255,255,.08) }` tem mais especificidade que `.btn.primary` e `.btn.warn` e apaga a cor deles. **Correção:** `body.theme-real .btn.primary { background: var(--accent); }` e `body.theme-real .btn.warn { background: var(--warn); }`. | `evidencias/real_start_button.png`, `evidencias/real_ultima_carta.png` |
| V2 | Média | **Em celular pequeno (320×568, iPhone SE),** a área das cartas invade a lista de adversários: a 3ª fileira fica escondida atrás das pilhas, e o histórico encosta em "Vez de…". Isso acontece porque `.table` usa `justify-content: center` e o conteúdo vaza para cima quando não cabe. **Correção:** `justify-content: safe center` (ou `flex-start` com margens automáticas) e diminuir `--cw` das pilhas nessa altura. | `evidencias/320_sobreposicao.png` |
| V3 | Média | **Em telas muito estreitas (≤ 300 px, como o Galaxy Fold),** a barra do topo não cabe: o chip do modo ("Intromissão") fica por baixo dos botões de paleta e de sair. **Correção:** permitir `min-width: 0; overflow: hidden; text-overflow: ellipsis` nos chips ou esconder o chip do modo abaixo de 340 px. | `evidencias/280_topo.png` |
| V4 | Média | **"Sua vez" no tema Cartoon** (rosa #d81b60 sobre o azul do fundo) tem contraste de 2,7:1 e fica difícil de ler. Justamente o aviso mais importante. | Bot de contraste |
| V5 | Baixa | **Texto branco nos botões de cor:** "Amarelo" fica em 1,4:1 e "Verde" em 1,8:1 (Cartoon). A sombra ajuda, mas fica fraco no celular. **Correção:** texto escuro nos botões amarelo e verde. | Bot de contraste |
| V6 | Baixa | **Cantos das cartas vermelhas e azuis no Cartoon** (número branco pequeno) ficam em cerca de 3,3:1. O botão primário rosa do Cartoon com texto branco fica em 2,9:1. | Bot de contraste |

## Como rodar os bots

```
# lógica (sem dependências)
node bot/logic_bot.js game.js 3000

# visual (Python + Playwright; usa o Chrome instalado e PeerJS simulado, não precisa de internet)
python3 bot/visual_bot.py . saida_visual
QUICK=1 python3 bot/visual_bot.py . saida_visual   # versão curta
```

Limitação: aqui não havia internet, então o Font Awesome e as fontes do Google não carregaram. Os ícones aparecem como quadradinhos nas capturas, mas o espaço que ocupam é o mesmo. A conexão WebRTC de verdade (o servidor PeerJS) também não foi testada, porque foi simulada.
