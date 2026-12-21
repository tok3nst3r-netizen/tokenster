# Contrato de ronda pausada e mapa tático 2D

## Objetivo
O jogador é o treinador. A simulação executa a partida e interrompe o avanço sempre que existe uma decisão que pertence ao treinador. O utilizador acompanha os acontecimentos num mapa tático 2D e decide com base na informação disponível.

## Máquina de estados da ronda
1. **Preparação / início:** compra, plano de abertura, abordagem e distribuição tática.
2. **Meio da ronda:** a simulação apresenta contacto, uso de utilitários ou informação recolhida; pausa para rotação, continuação, fake, controlo de zona ou recuperação.
3. **Entrada falhada (quando aplicável):** pausa para recuperar a bomba, lutar pelo controlo, rodar, fazer fake ou salvar.
4. **Pós-plant (quando aplicável):** pausa para defender o site, retake ou save.
5. **Fim da ronda:** pausa para preservar equipamento, recolher armas ou intercetar uma saída quando as condições permitem.
6. **Resolução:** só depois da escolha pendente é que o motor fecha a ronda, atualiza economia/inventário/estatísticas e avança.

Não existe autoplay enquanto uma escolha estiver pendente. Não existe timeout que escolha pelo utilizador.

## Contrato de dados do mapa
O mapa não pode inventar acontecimentos à parte do motor. O motor deve ser a fonte única para:
- Identidade, lado, posição/zona, orientação e estado de cada jogador.
- Bomba, portador, localização, estado e temporizador.
- Armas, armadura, kits e utilitários comprados, usados, largados ou recuperados.
- Granadas lançadas, zonas de efeito, duração e estado (smoke, flash, HE, molotov/incendiária).
- Rotas e rotações, controlo de zonas, linhas de pressão e informação observada.
- Dano, eliminações, assistências, trades, plant, defuse, explosão e save.
- Relógio da ronda e eventos ordenados.

Cada item visível deve ter um identificador e uma ligação ao evento/estado que o originou. O feed e o relatório usam a mesma sequência temporal.

## Regras de informação
- Distinguir informação observada, estimada e desconhecida.
- Não mostrar posições adversárias exatas se a equipa não as detetou.
- Não representar granadas ou efeitos que não foram comprados/lançados.
- Não apresentar coordenadas genéricas como se fossem o radar real de um mapa.
- Mapas com pisos diferentes usam camadas 2D distintas e transições explícitas.

## Critérios de aceitação
- A UI mostra claramente **SIMULAÇÃO PAUSADA** e a fase/decisão pendente.
- O motor não avança enquanto a decisão não for submetida.
- Todas as fases condicionais só aparecem quando as suas condições são verdadeiras.
- Os dez jogadores e os elementos ativos são representados quando conhecidos; informação oculta é tratada como fog-of-war.
- Mapa, feed, estatísticas, economia e relatório concordam sobre a ordem e resultado dos eventos.
- Cada mapa tem geometria tática própria verificada; até lá, a visualização é assumidamente esquemática.
- Não há dependência de renderização 3D nem de física Source 2.

## Reprodução temporal da ronda (obrigatório)
- O motor emite quadros táticos ordenados ao longo da ronda; a interface reproduz cada quadro com transições animadas, em vez de saltar diretamente entre posições.
- Cada quadro contém a fotografia de estado dos dez jogadores, lado, coordenadas 2D, estado vivo/eliminado e equipamento conhecido.
- As deslocações de abertura e as rotações após a decisão intermédia são reproduzidas como movimentos individuais, com o estado atualizado em cada quadro.
- Cada granada comprada e lançada tem evento de lançamento, percurso visual, ponto de chegada e efeito com duração/área. A trajetória é uma representação tática 2D, não uma simulação física 3D.
- A bomba acompanha o portador, podendo ser mostrada largada, transportada, plantada, desativada ou explodida.
- Eliminações e combates são mostrados a partir dos resultados calculados pelo motor, incluindo jogador eliminado e sobreviventes.
- A reprodução automática termina exatamente no quadro anterior a cada decisão pendente. A escolha do treinador é apresentada apenas quando a animação desse segmento termina; não há avanço enquanto a decisão estiver pendente.
- A UI consome os quadros de evento visual do motor e não cria movimentos ou granadas de forma independente.