# Mapas táticos 2D — base visual da simulação

## Objetivo do produto

O CS2 Manager é um jogo de gestão e simulação da carreira de um treinador de Counter-Strike 2. **Não é um simulador 3D, não recria o motor Source 2 e não precisa de reproduzir a física interna do CS2.**

Os mapas 2D são a representação visual principal das partidas. A simulação utiliza padrões competitivos reais de CS2 — posicionamento, rotas, timings, controlo de zonas, ângulos, execuções, rotações, economia, utilitários, leitura do adversário e decisões do treinador — para calcular o que acontece. O mapa mostra esses acontecimentos de forma clara e acompanhável.

## O que deve ser simulado

- Preparação antes da partida: mapa, lado, veto, plano de jogo, estilo e leitura do adversário.
- Decisões no início de cada ronda: compra, abordagem, execução, contacto, rush, fake, controlo de meio, distribuição dos jogadores e utilitários.
- Decisões durante a ronda: reagir à informação, rodar para outro bombsite, adaptar a execução, recuperar a bomba, contestar espaço e gerir o tempo.
- Pós-plant: defender o bombsite, retake, save, gestão do relógio e utilização dos recursos restantes.
- Fim da ronda: preservar equipamento, procurar armas, controlar saídas e preparar a economia da ronda seguinte.
- Comportamento individual: funções, qualidade de decisão, aim, game sense, consistência, comunicação, confiança, forma, fadiga e adaptação.
- Comportamento adversário: estilos, tendências, padrões repetidos, capacidade de leitura e adaptação às decisões da equipa.

## O papel do mapa 2D

O mapa 2D é uma camada de visualização ligada ao estado tático da ronda. Deve representar:
- Imagem/planta superior do mapa escolhido, sem necessidade de callouts escritos.
- Jogadores individuais com identificador, equipa, orientação e estado.
- Rotas e deslocações animadas entre zonas e posições plausíveis.
- Linhas de visão e ângulos de controlo como informação tática, não como ray tracing físico.
- Smokes, flashes, HE, molotovs/incendiárias e respetivas áreas/efeitos de jogo.
- Plant da bomba, temporizador, explosão, defuse, retake e save.
- Eliminações, trades, assistências, dano e eventos relevantes.
- Mudanças de plano e rotações com indicação visual e temporal.
- Mudanças de lado e de ronda, mantendo continuidade e legibilidade.

A apresentação deve acompanhar a simulação em sequência temporal. As decisões do treinador devem ter consequências observáveis no mapa e no relatório da ronda.

## Regras para as referências visuais

- Utilizar plantas/radares 2D de cada mapa como base visual, preservando a origem e os direitos de utilização.
- Preferir imagens limpas, sem callouts, publicidade ou marcas de água; os nomes de posições são etiquetas opcionais.
- Manter zonas, passagens, bombsites, spawns, coberturas e rotas identificadas por IDs internos estáveis.
- Cada mapa deve ter o seu próprio layout e rede tática. Não reutilizar coordenadas genéricas iguais para mapas diferentes.
- Quando houver pisos distintos (por exemplo, Nuke), apresentar a planta 2D do piso relevante e transições visuais entre pisos. Não é necessário construir geometria 3D.
- Não converter pixels em unidades do mundo Source 2. As coordenadas normalizadas da planta servem exclusivamente para posicionamento e animação no mapa 2D.

## Como a simulação calcula os acontecimentos

O motor usa um modelo de jogo abstrato, determinístico quando possível e com variação controlada, com base em:
1. Atributos e funções dos jogadores.
2. Lado CT/T e mapa selecionado.
3. Estratégia económica e equipamento.
4. Plano tático e decisões ronda a ronda.
5. Zonas, rotas, timings, controlo de espaço e ângulos plausíveis do mapa.
6. Informação disponível para cada equipa e incerteza sobre os adversários.
7. Utilitários, estado da bomba, tempo restante e número de jogadores vivos.
8. Histórico de rondas e adaptação dos treinadores/equipas.

O realismo vem da coerência das decisões, probabilidades, consequências, economia e comportamento competitivo. Os valores de dano, precisão, duração e efeitos devem ser configurados como regras de jogo baseadas em referências públicas do CS2, sem alegar que o programa reproduz internamente o motor original.

## Critérios de aceitação

- O jogador consegue acompanhar a ronda no mapa 2D e compreender o que cada atleta está a fazer.
- Os movimentos e acontecimentos refletem as decisões e o contexto tático da ronda.
- Os mapas têm layouts e opções táticas distintos e coerentes com as suas características.
- As opções CT e T são diferentes e apropriadas ao mapa e à situação.
- A simulação suporta decisões no início, durante, após o plant e no fim da ronda.
- As animações, logs e estatísticas descrevem os mesmos acontecimentos e respeitam a mesma ordem temporal.
- As rondas seguintes refletem economia, equipamento, sobreviventes, informação e tendências observadas.

## Estado atual

A aplicação já contém uma base de carreira, economia, táticas, duelos abstratos, resultados e relatórios de ronda. A representação visual de partida em mapa 2D ainda precisa de ser integrada e ligada ao fluxo de eventos do motor. Os perfis de mapa também precisam de ser completados com referências visuais e rotas específicas verificadas.

Não fazem parte do âmbito: exportar mapas Source 2, reconstruir colisões 3D, simular cápsulas/hulls de jogadores, fazer ray tracing físico, reproduzir trajetórias físicas exatas ou criar um motor de jogo 3D.
