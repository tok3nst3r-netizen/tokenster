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
