# Cartografia tática 2D

Os esquemas WebP e os pontos de referência desta pasta são derivados do projeto [sink3x/cs2-server-admin-callouts](https://github.com/sink3x/cs2-server-admin-callouts), em particular de `schematic/maps/` e `schematic/callouts.json`.

Licença da fonte: MIT. O texto da licença original está em `LICENSE-sink3x.txt`.

Os pontos foram normalizados de 0–1000 para 0–100. A fonte publica os indicadores `fit` e `conf`; estes são preservados em `src/mapData.ts` e apresentados no replay. Não são coordenadas oficiais nem telemetria do servidor. A própria fonte recomenda usar os pontos como referência, sobretudo em mapas reworkados. Inferno e Cache têm confiança média/baixa; Nuke tem níveis verticais e exige uma futura camada de piso antes de ser considerado cartograficamente completo.

O mapa é uma visualização 2D da simulação de treinador. Não reproduz motor 3D, colisões ou balística do CS2.
