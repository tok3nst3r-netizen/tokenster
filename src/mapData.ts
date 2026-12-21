/**
 * Cartografia tática 2D derivada de sink3x/cs2-server-admin-callouts.
 * Coordenadas normalizadas a partir de schematic/callouts.json (0–1000 -> 0–100).
 * fit/conf são a confiança declarada pela fonte; não representam telemetria oficial.
 * Licença dos dados e esquemas: MIT. Ver public/maps/README.md.
 */
export type TacticalMapProfile = {
  image: string;
  fit: number;
  confidence: "high" | "mid" | "low";
  sites: { A: [number, number]; B: [number, number] };
  mid: [number, number];
  routes: Record<"A" | "B" | "mid", [number, number][]>;
  attackSpawns: { T: [number, number]; CT: [number, number] };
  defendSpawns: { T: [number, number]; CT: [number, number] };
};
export const MAP_DATA: Record<string, TacticalMapProfile> = {
  Ancient: { image: "/maps/de_ancient.webp", fit: 0.915, confidence: "high", sites: { A: [25.9, 26.3], B: [78.2, 38.8] }, mid: [46.9, 50.0], attackSpawns: { T: [48.6, 80.7], CT: [49.9, 14.6] }, defendSpawns: { T: [48.6, 80.7], CT: [49.9, 14.6] }, routes: {"A":[[48.6,80.7],[28.4,65.6],[21.5,44.4],[25.9,26.3]],"B":[[48.6,80.7],[69.6,79.5],[75.5,68.5],[83.1,52.9],[78.2,38.8]],"mid":[[48.6,80.7],[47.9,39],[46.9,50]]} },
  Anubis: { image: "/maps/de_anubis.webp", fit: 0.795, confidence: "mid", sites: { A: [75.8, 28.4], B: [29.0, 51.8] }, mid: [55.4, 42.6], attackSpawns: { T: [51.9, 88.7], CT: [42.5, 14.9] }, defendSpawns: { T: [51.9, 88.7], CT: [42.5, 14.9] }, routes: {"A":[[51.9,88.7],[48.7,63.9],[41.9,59.6],[82.4,39.6],[75.8,28.4]],"B":[[51.9,88.7],[48.7,63.9],[29,51.8]],"mid":[[51.9,88.7],[48.7,63.9],[55.4,42.6]]} },
  Cache: { image: "/maps/de_cache.webp", fit: 0.773, confidence: "mid", sites: { A: [33.6, 29.3], B: [32.3, 74.0] }, mid: [37.7, 54.4], attackSpawns: { T: [83.4, 56.4], CT: [10.6, 50.6] }, defendSpawns: { T: [83.4, 56.4], CT: [10.6, 50.6] }, routes: {"A":[[83.4,56.4],[62.1,50.6],[55.4,29.7],[33.6,29.3]],"B":[[83.4,56.4],[48.7,74.9],[32.3,74]],"mid":[[83.4,56.4],[62.1,50.6],[37.7,54.4]]} },
  "Dust II": { image: "/maps/de_dust2.webp", fit: 0.846, confidence: "mid", sites: { A: [78.5, 12.8], B: [15.3, 21.1] }, mid: [44.4, 48.0], attackSpawns: { T: [35.8, 88.3], CT: [58.6, 21.7] }, defendSpawns: { T: [35.8, 88.3], CT: [58.6, 21.7] }, routes: {"A":[[35.8,88.3],[46.4,65.8],[44.4,48],[43.6,25],[78.5,12.8]],"B":[[35.8,88.3],[18.9,67.4],[15,45],[15.3,21.1]],"mid":[[35.8,88.3],[46.4,65.8],[44.4,48]]} },
  Inferno: { image: "/maps/de_inferno.webp", fit: 0.742, confidence: "low", sites: { A: [83.0, 68.1], B: [50.7, 20.0] }, mid: [52.9, 65.1], attackSpawns: { T: [13.7, 70.5], CT: [81.8, 32.3] }, defendSpawns: { T: [13.7, 70.5], CT: [81.8, 32.3] }, routes: {"A":[[13.7,70.5],[36.4,59.7],[52.9,65.1],[70.2,63.9],[83,68.1]],"B":[[13.7,70.5],[36.4,59.7],[49.2,42.4],[50.7,20]],"mid":[[13.7,70.5],[36.4,59.7],[52.9,65.1]]} },
  Mirage: { image: "/maps/de_mirage.webp", fit: 0.893, confidence: "high", sites: { A: [56.4, 71.9], B: [26.6, 29.2] }, mid: [54.7, 47.8], attackSpawns: { T: [87.4, 38.0], CT: [33.9, 66.1] }, defendSpawns: { T: [87.4, 38.0], CT: [33.9, 66.1] }, routes: {"A":[[87.4,38],[69.1,63.9],[81.8,57.6],[56.4,71.9]],"B":[[87.4,38],[43.2,35.1],[26.6,29.2]],"mid":[[87.4,38],[68.6,44.3],[54.7,47.8]]} },
  Nuke: { image: "/maps/de_nuke.webp", fit: 0.912, confidence: "high", sites: { A: [57.8, 52.8], B: [57.9, 51.4] }, mid: [57.8, 52.1], attackSpawns: { T: [19.2, 53.7], CT: [89.3, 48.1] }, defendSpawns: { T: [19.2, 53.7], CT: [89.3, 48.1] }, routes: {"A":[[19.2,53.7],[60.9,62.2],[57.1,37.1],[57.8,52.8]],"B":[[19.2,53.7],[60.9,62.2],[69.1,70.9],[62.1,62.6],[57.9,51.4]],"mid":[[19.2,53.7],[60.9,62.2],[47.5,51.8],[57.8,52.1]]} }
};
