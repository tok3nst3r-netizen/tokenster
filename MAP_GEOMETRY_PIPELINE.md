# CS2 map geometry pipeline

The match simulator accepts real map geometry only when it is exported from the installed Counter-Strike 2 build and converted to the versioned JSON contract in `src/mapGeometry.ts`.

## Export source data

1. Install/open Source 2 Viewer (ValveResourceFormat) and point it at the local CS2 installation.
2. Open the map package under `game/csgo/maps/<map>.vpk`, then select `maps/<map>.vmap_c` (do not use the `_vanity` package).
3. Export/decompile the map. Source 2 Viewer can export glTF for mesh inspection and decompile to VMAP for Hammer.
4. Extract collision-relevant surfaces, static props, floor heights, and named tactical landmarks from that same map/build.
5. Convert the extracted data into the JSON contract below. Do not normalize coordinates to 0..100; preserve Source 2 world units and the original axis orientation.

Source 2 Viewer documentation:
- https://s2v.app/ValveResourceFormat/guides/exporting-maps
- https://s2v.app/ValveResourceFormat/guides/format-support

## Runtime JSON contract

Each map export must contain:
- `schemaVersion: 1`
- A `validation` block with `collision`, `visibility`, `movement`, and `landmarks` all set to `"passed"`, plus `comparedToGameBuild` equal to `sourceBuild` and a named `reviewer`. The runtime rejects any map whose in-game validation is pending or refers to another CS2 build.
- `mapName`, `source: "source2viewer"`, `sourceBuild`, and `sourceHash`
- `coordinateSystem: "source2-world-units"`
- `walls`: vertical collision segments with bottom/top heights
- `objects`: 3D collision boxes and material/destructibility properties
- `tacticalAnchors`: A site, B site, mid, attack spawn, and defence spawn in world coordinates
- `floorRegions`: XY regions with their floor Z

Use `parseMapGeometryJson` / `hydrateMapGeometry` to validate and load the data. Invalid, normalized, incomplete, or unversioned exports are rejected; the importer never guesses a scale.

## Accuracy and limitations

A decompiled VMAP is not guaranteed to reproduce every original compiled detail. The exporter documents that some compiled information is lost. Therefore, the imported geometry must be checked against the in-game map and the exact CS2 build before being described as exact. Render meshes alone are not sufficient: collision surfaces, props, floor levels, ladders, ramps, doors, and navigation links must be extracted separately where applicable.

The repository does not include Valve's proprietary map packages or extracted official map datasets. Do not commit the game's original VPK/VMAP assets. Keep generated geometry exports local or distribute only data where the user has the rights to do so.

## Mandatory fidelity gate

A map is **not certified** by successful JSON parsing or by the presence of plausible coordinates. Before setting all four validation fields to `"passed"`, the reviewer must compare the export against the exact CS2 build in-game and record the evidence used.

Required review:
1. Compare the full playable boundary, walls, cover, doors, windows, stairs, ladders, ramps, and all traversable floor levels against the game.
2. Check player movement and collision at choke points, narrow passages, ledges, stairs, and transitions between stacked floors.
3. Check line-of-sight and bullet obstruction from representative positions on both teams; verify that props and destructible objects change collision/visibility consistently.
4. Verify A/B sites, mid, and both spawn anchors against in-game positions and orientation.
5. Record the CS2 build, export hash, reviewer, and unresolved discrepancies. Any unresolved collision-critical discrepancy keeps the relevant check at `"pending"`.

Do not use a self-authored or guessed map outline as a substitute for Source 2 collision data. Do not mark checks as passed merely to make a map load. A pending map must remain in abstract tactical fallback mode and must not be described as physically accurate.

## Current repository status

There are currently no exported official map geometry datasets in this repository. Therefore no map can honestly be certified as geometrically faithful yet. The code now enforces the certification metadata at load time, but the metadata itself still requires a real in-game review by a human with access to the matching CS2 build and exported assets.

Do not commit Valve's original VPK/VMAP packages. Keep generated geometry exports local or distribute only data where the user has the rights to do so.


## Modo de simulação 2D (planta superior)

O jogo usa plantas 2D como representação principal das partidas. **Callouts e nomes de posições são opcionais**: o motor não deve depender de rótulos escritos na imagem. Uma planta sem nomes pode ser importada/anotada através de IDs internos estáveis e regiões geométricas.

- A camada tática 2D usa coordenadas locais normalizadas X/Y, independentes das unidades Source 2. Guardar a transformação/calibração da imagem e a orientação para manter consistência entre renderização, movimento e minimapa.
- Representar limites, paredes, portas/passagens, obstáculos/coberturas e áreas transitáveis com polígonos ou segmentos. Associar IDs internos; nomes legíveis são apenas etiquetas opcionais da interface.
- Calcular movimento, rotas, distância, proximidade, bloqueio planar e linhas de visão sobre essa mesma geometria 2D, evitando que o desenho visual e o motor usem mapas divergentes.
- Mapas com pisos sobrepostos usam uma planta/camada 2D por piso e ligações explícitas entre camadas (escadas, rampas, elevadores, vents ou quedas). Não ligar posições de pisos diferentes só porque os seus pixels se sobrepõem.
- Altura, dano de queda, trajetória vertical de granadas e penetração podem usar atributos adicionais simplificados por objeto/camada. Devem ser identificados como aproximações enquanto não forem confrontados com dados oficiais e testes no CS2.
- A exportação Source 2 descrita acima continua a ser necessária apenas para afirmar fidelidade física 3D/valores oficiais. Não é pré-requisito para começar a simulação tática 2D, mas a ausência desses dados deve ficar visível no estado de precisão.

### Separação de dados

Manter dois formatos/camadas distintos: (1) **mapa tático 2D**, suficiente para a simulação planar e animação; (2) **geometria física Source 2**, complementar e necessária para certificação 3D. Nunca alimentar coordenadas normalizadas da imagem diretamente em funções que esperam unidades Source 2.


## Arquitetura: simulação espacial fiel com apresentação 2D

O requisito do produto é inequívoco: **o utilizador acompanha toda a partida numa planta 2D, mas os acontecimentos são simulados no motor com regras espaciais e físicas inspiradas no CS2, e não calculados como um simples jogo de ícones em duas dimensões.**

- Manter o estado do mundo separado do renderizador. Entidades móveis guardam posição e orientação; o estado físico inclui Z/altura, velocidade e piso sempre que necessário.
- Executar movimento, colisão, saltos, quedas, trajetórias de granadas, explosões, tiros, penetração, visibilidade e efeitos de smoke/flash sobre dados do mundo e geometria, não sobre pixels do mapa.
- Projetar o resultado para a planta 2D usando uma transformação calibrada entre coordenadas do mundo e coordenadas da imagem. O renderizador só representa o resultado; não altera o resultado da simulação.
- Usar o mesmo relógio/tick para simulação e animação, para que movimentos, disparos, utilitários e efeitos apareçam no momento correto.
- Preservar pisos/alturas internamente e mostrar a planta/camada correta. Passagens verticais são transições explícitas entre camadas.
- Callouts e nomes de posições são opcionais; IDs geométricos são suficientes para lógica, navegação e eventos.
- Dados de radar sem nomes podem definir o alinhamento visual/topológico, mas não fornecem por si só física exata. A precisão “igual ao CS2” exige geometria, materiais, parâmetros e validação contra a build correspondente. Até lá, indicar honestamente o que é aproximado.

A camada de planta 2D e a camada de física do mundo são, portanto, complementares: **2D para o que o jogador vê; mundo espacial para o que o simulador calcula.**
