# Análise visual dos mapas CS2 como referência para a geometria

## Objetivo e regra de autoridade

As imagens de radar e plantas superiores ajudam a reconstruir a topologia, identificar zonas, entradas, ligações, cobertura aparente e pontos de referência. **Não são fonte suficiente para colisão física, alturas, espessura de paredes, visibilidade balística ou escala do mundo.** A geometria física autoritativa continua a ser a exportação da build Source 2 instalada e a validação dentro do CS2, conforme `MAP_GEOMETRY_PIPELINE.md`.

Não converter pixels diretamente em unidades Source 2 sem transformação calibrada. Não inventar coordenadas, alturas ou colisores a partir de uma imagem.

## Referências visuais iniciais consultadas

Estas referências servem para análise de layout e nomenclatura, não como substituto dos ficheiros de mapa:

- Mirage: radar de CS2 com Mid, Connector, Window, Catwalk/Short, Underpass, A Ramp, Palace, B Apartments, Market e spawns. Referência visual: https://zsiguel.github.io/cs2_utilities/mirage.html
- Dust II: radar com Long, Short, Mid, Upper/Lower Tunnels, Doors, A e B. Referência visual: https://csnades.gg/dust2/callouts
- Inferno: radar com Banana, Mid, Second Mid, Arch, Library, A e B. Referência visual: https://www.gamemaps.co.uk/game/cs2
- Nuke: radar com Outside, Garage, Secret, Ramp, Heaven, Lobby, Vent e níveis distintos de A/B. Referência visual: https://steamcommunity.com/sharedfiles/filedetails/?id=2721539148
- Ancient: radar com A Main, Mid, Donut, Temple, B Main, Ruins, Water e spawns. Referência visual: https://www.gamemaps.co.uk/game/cs2
- Mirage com base de radar proveniente dos ficheiros do jogo, distinguindo base Valve de anotações comunitárias: https://gamemapa.com/en/cs-2/map/mirage/

As imagens podem representar versões/builds diferentes. Antes de as usar, registar mapa, modo, build/data da imagem, origem e se a imagem é radar oficial, radar anotado ou planta comunitária. Não assumir que os rótulos comunitários são entidades oficiais do mapa.

## Leitura espacial por mapa

### Mirage
- Estrutura de três corredores: aproximações A por Ramp/Palace, B por Apartments e eixo central Mid.
- Mid liga-se a A por Connector e a B por Catwalk/Short; Underpass cria uma ligação inferior.
- A geometria precisa de distinguir plataformas e desníveis de Window, Catwalk, Connector, Stairs e entradas dos edifícios.
- Coberturas relevantes devem ser objetos individuais, não uma única área genérica: caixas de Mid, Tetris/caixas de A, Van/Bench em B e elementos de Market.
- O radar ajuda a definir o grafo de zonas e as rotas; não determina os ângulos de tiro nem a altura das janelas.

### Dust II
- Eixos Long, Mid/Doors e Short ligam a zona T aos dois bombsites; Upper/Lower Tunnels acrescentam a rota subterrânea para B.
- Separar portas, arcos, janelas, caixas, carros, barrels e outros objetos de cobertura.
- Tratar o túnel como volume fechado e com altura própria, não como linha no plano.
- Medir tempos de rotação pela rede de navegação real, não pela distância em linha reta do radar.

### Inferno
- Banana é um corredor estreito com curvas, pontos de estrangulamento e cobertura variável até B.
- Mid, Second Mid, Apartments, Arch e Library formam ligações importantes para A e rotações.
- Modelar paredes, cantos, arcos, caixas e desníveis localmente; o radar não revela espessura nem a possibilidade de penetração de cada superfície.

### Nuke
- É obrigatória uma representação 3D multi-piso: A e B não podem ser reduzidos a uma única planta 2D.
- Separar Outside, Garage, Secret, Ramp, Lobby, Heaven, Rafters, Vent e corredores subterrâneos por pisos e ligações verticais.
- Escadas, rampas, elevadores/aberturas, vent e quedas precisam de conexões 3D explícitas e alturas exportadas.
- O radar anotado é útil para nomes e topologia, mas não basta para resolver linhas de visão entre pisos.

### Ancient
- Distinguir A Main/Temple, Mid/Donut, B Main/Ruins/Water e os corredores de ligação.
- Registar ângulos e coberturas em torno de Donut, Temple, Red e Ruins como geometrias separadas.
- A vegetação, água, elementos decorativos e objetos só bloqueiam movimento/visão se a colisão e o material exportados do jogo assim o indicarem.

## Pipeline de análise de imagens

1. **Catalogar a referência**: mapa, build, data, origem, resolução, tipo de vista, orientação e se contém rótulos.
2. **Normalizar a imagem apenas para análise**: recortar margens e legendas; preservar o original e nunca modificar o ficheiro-fonte.
3. **Registar pontos de controlo**: spawn T/CT, centro de A/B, Mid e pelo menos mais dois marcos reconhecíveis. Guardar os pontos em pixels e os correspondentes pontos Source 2 apenas quando estes forem obtidos da exportação oficial.
4. **Calibrar transformação**: ajustar rotação, escala, translação e, se necessário, transformação projetiva. Calcular erro residual dos pontos de controlo. Se não houver coordenadas de referência Source 2, a transformação permanece visual/relativa e não pode gerar coordenadas físicas.
5. **Segmentar zonas**: bombsites, corredores, salas, escadas, rampas, janelas, portas, passagens e áreas de cobertura. Manter cada piso/camada separado.
6. **Construir grafo tático**: nós para zonas e ligações dirigidas para passagens; registar largura aproximada apenas como observação, entradas/saídas, lado de acesso e relações de adjacência.
7. **Correlacionar com exportação Source 2**: associar cada zona visual a meshes, colisores, superfícies, props, materiais, nav/ladder links e alturas exportadas. Resolver divergências com inspeção in-game.
8. **Validar jogabilidade**: testar percursos, colisões, saltos, linhas de visão, tiros/penetração, smokes, granadas e rotações nos dois lados.
9. **Guardar proveniência e incerteza**: cada elemento deve indicar origem (imagem, exportação, medição in-game), confiança, build e estado de validação. Elementos derivados apenas de imagem ficam como `visual-reference`, nunca como colisão certificada.

## Esquema de anotação recomendado

Para cada elemento visual, manter pelo menos:
- `mapName`, `sourceBuild`, `referenceId`, `referenceType`
- `pixelPolygon` ou `pixelPoint` na imagem original
- `worldGeometryId` apenas quando houver correspondência comprovada na exportação
- `floorId` para separar níveis
- `semanticType`: site, corridor, room, doorway, window, stair, ramp, ladder, cover, spawn, callout
- `confidence` e `validationStatus`: visual-reference, pending ou passed
- `notes` para divergências e observações

## Critérios de aceitação

- A imagem e a exportação devem corresponder ao mesmo mapa e build.
- Os pontos de controlo devem alinhar dentro de uma tolerância documentada; não aceitar alinhamento visual manual sem erro residual.
- Todas as zonas importantes e ligações de rotação devem estar identificadas.
- Nuke e qualquer mapa com níveis sobrepostos exigem pisos separados e conexões verticais.
- Nenhum elemento obtido apenas de radar/imagem pode definir colisão, altura, espessura, penetração ou bloqueio de visão.
- Divergências entre imagem e jogo ficam registadas e resolvidas contra a build do jogo.
- A certificação final continua dependente da comparação in-game prevista no pipeline de geometria.

## Estado

Análise visual de referência documentada para Mirage, Dust II, Inferno, Nuke e Ancient. Ainda não foram adicionados dados oficiais de geometria Source 2 nem coordenadas de mundo derivados destas imagens. Nenhum destes mapas fica certificado por este documento.


## Decisão de implementação: simulação em mapas 2D sem callouts

A simulação de partidas será apresentada e executada sobre **plantas 2D vistas de cima**. Por isso, as imagens de radar/planta podem ser usadas mesmo quando não incluem nomes de posições, callouts ou legendas. Os nomes não são requisito para reconstruir o espaço nem para a lógica tática: o motor trabalha com regiões, passagens, obstáculos, linhas de visão, distâncias e ligações entre zonas. Os rótulos, quando existirem, são apenas metadados opcionais para a interface.

Regras para preparar as referências sem nomes:
- Preferir a imagem limpa, sem callouts, publicidade ou marcas de água; preservar o ficheiro original e a sua origem.
- Registar orientação, limites jogáveis, paredes, aberturas, corredores, escadas/rampas, caixas e coberturas visíveis como polígonos/segmentos na camada 2D.
- Usar coordenadas locais normalizadas da própria planta (por exemplo, 0–1 em X/Y) para posicionamento visual e simulação tática 2D. Não as confundir com unidades do mundo Source 2.
- Identificar zonas internamente por IDs estáveis (ex.: `zone_001`, `cover_014`, `link_006`); a interface pode mostrar nomes de posições mais tarde, mas a simulação não depende deles.
- Modelar bloqueios de movimento, cobertura, visibilidade e trajetos a partir da geometria desenhada/validada. Uma caixa ou parede não deve ser inferida apenas pela cor/sombra da imagem sem confirmação suficiente.
- Manter pisos/camadas 2D separados quando houver sobreposição vertical. Em Nuke, por exemplo, cada piso é uma planta 2D própria; escadas, ventilações, rampas e quedas são ligações entre camadas, não linhas que atravessem pisos.
- Se a simulação precisar de altura (granadas, saltos, queda, penetração ou visão sobre cobertura), guardar esses valores como atributos simplificados da entidade/camada. A planta continua 2D; não se deve fingir que uma imagem superior contém toda a geometria vertical.

### Separação entre mapa tático 2D e física Source 2

A planta 2D é a fonte de layout para o simulador tático e para a animação do minimapa. Pode sustentar movimento em plano, rotas, posicionamento, distâncias, cobertura e visibilidade planar depois de validada. Não certifica por si só alturas exatas, colisão 3D, espessura de paredes, materiais de penetração ou comportamento vertical. Esses dados, quando necessários, permanecem numa camada física complementar obtida da build do CS2. Até essa confirmação, os efeitos verticais devem ser tratados como aproximações explícitas e configuráveis, nunca como reprodução exata.

Os nomes de posições são opcionais em todo o pipeline. A geometria e os IDs internos são obrigatórios; callouts são apenas uma camada de apresentação.


## Requisito visual e de simulação: realidade simulada, apresentação 2D

**A planta 2D é a forma como o utilizador vê a partida; não é uma simplificação da lógica da partida.** A simulação deve reproduzir o comportamento espacial do CS2 com o máximo rigor tecnicamente possível, enquanto a interface apresenta uma projeção superior 2D dos acontecimentos.

Arquitetura obrigatória:
1. **Estado de simulação independente da imagem:** cada jogador, granada, projétil e objeto tem posição, orientação, velocidade e estado próprios. Quando relevante, a posição inclui X/Y/Z, mesmo que o utilizador só veja X/Y no mapa.
2. **Geometria de jogo:** paredes, aberturas, caixas, portas, coberturas, pisos e ligações verticais são dados do mundo de simulação. A imagem serve para alinhar e apresentar essa geometria, não para substituir a física.
3. **Regras físicas e de combate:** movimento, aceleração, travagem, saltos, quedas, colisões, linhas de visão, bloqueio e penetração de tiros, dano, explosões, smokes e flashes são calculados no estado de simulação e na geometria correspondente. Não devem ser decididos apenas pela distância em pixels no ecrã.
4. **Projeção 2D:** a interface converte as posições reais simuladas para coordenadas da planta, desenhando jogadores, direção/ângulo de visão, tiros, trajetórias, granadas, áreas de smoke/flash, explosões, dano e animações no minimapa em tempo coerente com a simulação.
5. **Pisos e altura:** mapas com vários níveis mantêm altura e piso no estado interno. O utilizador vê a planta do piso relevante; mudanças de piso são mostradas por transições/indicadores, sem projetar jogadores de pisos diferentes como se estivessem lado a lado.
6. **Sem callouts obrigatórios:** IDs geométricos e coordenadas alimentam a simulação. Os nomes de posições são apenas etiquetas opcionais da interface.

A expressão “igual à realidade” é o objetivo de fidelidade, não uma alegação automática. A precisão depende de dados corretos da build do CS2, parâmetros de armas e física verificados, geometria e testes comparativos. Onde esses dados ainda não existirem, a funcionalidade deve ser marcada como aproximada e melhorada, nunca apresentada como reprodução perfeita.
