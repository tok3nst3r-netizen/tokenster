import type { Player } from "./engine";

export type TeamStyle = "aggressive" | "balanced" | "defensive" | "structured";
export type SideTactic = { style: TeamStyle; aggression: number; pace: number; utilityFocus: number; risk: number };
export type MatchTactics = { attack: SideTactic; defence: SideTactic };
export type MapPositionApproach =
  | "mirage-connector" | "mirage-window" | "mirage-palace" | "mirage-apartments"
  | "inferno-banana" | "inferno-apps" | "inferno-mid" | "inferno-arch"
  | "nuke-outside" | "nuke-secret" | "nuke-ramp" | "nuke-heaven"
  | "ancient-cave" | "ancient-donut" | "ancient-mid" | "ancient-temple"
  | "anubis-canal" | "anubis-water" | "anubis-mid" | "anubis-connector"
  | "dust2-long" | "dust2-short" | "dust2-tunnels" | "dust2-catwalk"
  | "cache-highway" | "cache-vents" | "cache-garage" | "cache-squeaky"
  | "mirage-ticket" | "mirage-b-anchor" | "inferno-arch-anchor" | "inferno-library-crossfire"
  | "nuke-ramp-anchor" | "nuke-heaven-rotate" | "ancient-b-anchor" | "ancient-temple-crossfire"
  | "anubis-b-anchor" | "anubis-connector-crossfire" | "dust2-a-crossfire" | "dust2-b-anchor"
  | "cache-a-crossfire" | "cache-b-anchor";
export type RoundApproach = "rush-mid" | "rush-a" | "rush-b" | "mid-control" | "fake-a" | "fake-b" | "split-a" | "split-b" | "slow-default" | "contact-a" | "contact-b" | "fast-retake" | "retake" | "stack-a" | "stack-b" | "aggressive-push" | "hold-a" | "hold-b" | "crossfire-a" | "crossfire-b" | "early-info" | "utility-denial" | "late-a" | "late-b" | "lurker-mid" | "rotate-a" | "rotate-b" | "save" | "default" | MapPositionApproach;
export const ROUND_APPROACH_LABELS: Record<string, string> = {
  "mirage-connector": "Mirage · conquistar Connector", "mirage-window": "Mirage · controlar Window", "mirage-palace": "Mirage · pressão Palace", "mirage-apartments": "Mirage · controlar Apartments",
  "inferno-banana": "Inferno · disputar Banana", "inferno-apps": "Inferno · controlar Apartments", "inferno-mid": "Inferno · disputar Mid", "inferno-arch": "Inferno · controlar Arch / Library",
  "nuke-outside": "Nuke · controlo Outside", "nuke-secret": "Nuke · ganhar Secret", "nuke-ramp": "Nuke · controlar Ramp", "nuke-heaven": "Nuke · defender Heaven",
  "ancient-cave": "Ancient · conquistar Cave", "ancient-donut": "Ancient · controlar Donut", "ancient-mid": "Ancient · disputar Mid", "ancient-temple": "Ancient · controlar Temple",
  "anubis-canal": "Anubis · controlar Canal", "anubis-water": "Anubis · disputar Water", "anubis-mid": "Anubis · controlar Mid", "anubis-connector": "Anubis · ganhar Connector",
  "dust2-long": "Dust II · controlo Long", "dust2-short": "Dust II · conquistar Short", "dust2-tunnels": "Dust II · controlar Tunnels", "dust2-catwalk": "Dust II · defender Catwalk",
  "cache-highway": "Cache · controlar Highway", "cache-vents": "Cache · usar / defender Vents", "cache-garage": "Cache · disputar Garage", "cache-squeaky": "Cache · controlar Squeaky",
  "mirage-ticket": "Mirage · CT: âncora Ticket / A", "mirage-b-anchor": "Mirage · CT: âncora B / Bench", "inferno-arch-anchor": "Inferno · CT: âncora Arch", "inferno-library-crossfire": "Inferno · CT: crossfire Library / Mid",
  "nuke-ramp-anchor": "Nuke · CT: âncora Ramp", "nuke-heaven-rotate": "Nuke · CT: rotação Heaven / Rafters", "ancient-b-anchor": "Ancient · CT: âncora B / Donut", "ancient-temple-crossfire": "Ancient · CT: crossfire Temple",
  "anubis-b-anchor": "Anubis · CT: âncora B / Backsite", "anubis-connector-crossfire": "Anubis · CT: crossfire Connector", "dust2-a-crossfire": "Dust II · CT: crossfire A / Long", "dust2-b-anchor": "Dust II · CT: âncora B / Tunnels",
  "cache-a-crossfire": "Cache · CT: crossfire A / Highway", "cache-b-anchor": "Cache · CT: âncora B / Checkers",
  "rush-mid": "Rush Meio", "rush-a": "Rush A", "rush-b": "Rush B", "mid-control": "Garantir domínio do meio",
  "fake-a": "Fake A", "fake-b": "Fake B", "split-a": "Split A", "split-b": "Split B", "slow-default": "Default lento",
  "contact-a": "Contacto A", "contact-b": "Contacto B", "fast-retake": "Retake rápido", retake: "Retake coordenado",
  "stack-a": "Stack A", "stack-b": "Stack B", "aggressive-push": "Push agressivo", "hold-a": "Defender A recuado", "hold-b": "Defender B recuado", "crossfire-a": "Crossfire A", "crossfire-b": "Crossfire B", "early-info": "Recolha de informação", "utility-denial": "Negar espaço com utilitários", "late-a": "Execução tardia A", "late-b": "Execução tardia B", "lurker-mid": "Lurker pelo Meio", "rotate-a": "Rodar para o site A", "rotate-b": "Rodar para o site B", save: "Dar save — preservar equipamento", default: "Setup padrão",
};
const ATTACK_ROUND_OPTIONS: readonly RoundApproach[] = [
  "default", "rush-mid", "rush-a", "rush-b", "mid-control", "fake-a", "fake-b",
  "split-a", "split-b", "slow-default", "contact-a", "contact-b", "late-a",
  "late-b", "lurker-mid", "rotate-a", "rotate-b", "save",
];
const DEFENCE_ROUND_OPTIONS: readonly RoundApproach[] = [
  "default", "hold-a", "hold-b", "stack-a", "stack-b", "crossfire-a", "crossfire-b",
  "mid-control", "early-info", "utility-denial", "aggressive-push", "rotate-a",
  "rotate-b", "retake", "fast-retake", "save",
];
const MAP_POSITION_OPTIONS: Record<string, { attack: MapPositionApproach[]; defence: MapPositionApproach[] }> = {
  Mirage: { attack: ["mirage-connector", "mirage-window", "mirage-palace", "mirage-apartments"], defence: ["mirage-window", "mirage-ticket", "mirage-b-anchor"] },
  Inferno: { attack: ["inferno-banana", "inferno-apps", "inferno-mid", "inferno-arch"], defence: ["inferno-banana", "inferno-mid", "inferno-arch-anchor", "inferno-library-crossfire"] },
  Nuke: { attack: ["nuke-outside", "nuke-secret", "nuke-ramp", "nuke-heaven"], defence: ["nuke-outside", "nuke-secret", "nuke-ramp-anchor", "nuke-heaven-rotate"] },
  Ancient: { attack: ["ancient-cave", "ancient-donut", "ancient-mid", "ancient-temple"], defence: ["ancient-cave", "ancient-mid", "ancient-b-anchor", "ancient-temple-crossfire"] },
  Anubis: { attack: ["anubis-canal", "anubis-water", "anubis-mid", "anubis-connector"], defence: ["anubis-water", "anubis-mid", "anubis-b-anchor", "anubis-connector-crossfire"] },
  "Dust II": { attack: ["dust2-long", "dust2-short", "dust2-tunnels", "dust2-catwalk"], defence: ["dust2-long", "dust2-catwalk", "dust2-a-crossfire", "dust2-b-anchor"] },
  Cache: { attack: ["cache-highway", "cache-vents", "cache-garage", "cache-squeaky"], defence: ["cache-vents", "cache-garage", "cache-a-crossfire", "cache-b-anchor"] },
};
const MAP_POSITION_ATTACKS: MapPositionApproach[] = ["mirage-connector", "mirage-window", "mirage-palace", "mirage-apartments", "inferno-banana", "inferno-apps", "inferno-mid", "inferno-arch", "nuke-outside", "nuke-secret", "nuke-ramp", "nuke-heaven", "ancient-cave", "ancient-donut", "ancient-mid", "ancient-temple", "anubis-canal", "anubis-water", "anubis-mid", "anubis-connector", "dust2-long", "dust2-short", "dust2-tunnels", "dust2-catwalk", "cache-highway", "cache-vents", "cache-garage", "cache-squeaky"];
export type RoundPhase = "pre-plant" | "post-plant";
export function getRoundApproachOptions(map: string, side: "T" | "CT", phase: RoundPhase = "pre-plant"): RoundApproach[] {
  const base = side === "T" ? ATTACK_ROUND_OPTIONS : DEFENCE_ROUND_OPTIONS;
  const positions = MAP_POSITION_OPTIONS[map]?.[side === "T" ? "attack" : "defence"] ?? [];
  return [...base.filter(option => phase === "post-plant" || (option !== "retake" && option !== "fast-retake")), ...positions];
}
export function isRoundApproachAvailable(approach: RoundApproach, side: "T" | "CT", phase: RoundPhase = "pre-plant", map?: string): boolean {
  if ((approach === "retake" || approach === "fast-retake") && (side !== "CT" || phase !== "post-plant")) return false;
  if (side === "T" && phase === "post-plant" && ["hold-a", "hold-b", "crossfire-a", "crossfire-b", "rotate-a", "rotate-b", "default"].includes(approach)) return true;
  return (side === "T" ? ATTACK_ROUND_OPTIONS : DEFENCE_ROUND_OPTIONS).includes(approach)
    || (!!map && (MAP_POSITION_OPTIONS[map]?.[side === "T" ? "attack" : "defence"] ?? []).includes(approach as MapPositionApproach));
}
export const DEFAULT_TACTICS: MatchTactics = {
  attack: { style: "structured", aggression: 48, pace: 52, utilityFocus: 60, risk: 38 },
  defence: { style: "structured", aggression: 46, pace: 50, utilityFocus: 70, risk: 36 },
};
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const approachMapFit: Record<string, Partial<Record<RoundApproach, number>>> = {
  Mirage: { "rush-mid": .014, "mid-control": .018, "split-a": .012, "fake-b": .008, "rush-b": -.004, "late-a": .014, "late-b": .01, "lurker-mid": .016, "stack-a": .012, "stack-b": .01, "hold-a": .01, "hold-b": .008, "crossfire-a": .016, "crossfire-b": .012, "early-info": .01, "utility-denial": .012 },
  Ancient: { "mid-control": .014, "rush-b": .012, "split-b": .012, "fake-a": .008, "rush-a": -.004, "late-a": .01, "late-b": .014, "lurker-mid": .012, "stack-a": .01, "stack-b": .014, "hold-a": .012, "hold-b": .014, "crossfire-a": .012, "crossfire-b": .016, "early-info": .012, "utility-denial": .014 },
  Anubis: { "rush-mid": .012, "rush-b": .014, "split-a": .01, "fake-b": .012, "late-a": .012, "late-b": .014, "lurker-mid": .01, "stack-a": .01, "stack-b": .014, "hold-a": .01, "hold-b": .014, "crossfire-a": .012, "crossfire-b": .016, "early-info": .01, "utility-denial": .014 },
  "Dust II": { "rush-mid": .018, "rush-a": .012, "rush-b": .012, "mid-control": .014, "late-a": .012, "late-b": .012, "lurker-mid": .018, "stack-a": .01, "stack-b": .01, "hold-a": .012, "hold-b": .012, "crossfire-a": .014, "crossfire-b": .014, "early-info": .014, "utility-denial": .01 },
  Inferno: { "mid-control": .012, "contact-a": .014, "contact-b": .014, "fake-a": .01, "fake-b": .01, "late-a": .014, "late-b": .014, "lurker-mid": .008, "stack-a": .014, "stack-b": .014, "hold-a": .016, "hold-b": .016, "crossfire-a": .016, "crossfire-b": .016, "early-info": .008, "utility-denial": .016 },
  Nuke: { "mid-control": .01, "slow-default": .014, "fake-a": .012, "fake-b": .012, "rush-a": -.006, "late-a": .014, "late-b": .014, "lurker-mid": .006, "stack-a": .012, "stack-b": .012, "hold-a": .014, "hold-b": .014, "crossfire-a": .014, "crossfire-b": .014, "early-info": .01, "utility-denial": .014 },
  Cache: { "rush-mid": .012, "split-a": .014, "split-b": .014, "fake-a": .008, "fake-b": .008, "late-a": .012, "late-b": .012, "lurker-mid": .014, "stack-a": .012, "stack-b": .012, "hold-a": .012, "hold-b": .012, "crossfire-a": .014, "crossfire-b": .014, "early-info": .012, "utility-denial": .012 },
};
export function roundApproachEdge(approach: RoundApproach | undefined, map: string, side: "T" | "CT", players: Player[], repetitionCount = 0, phase: RoundPhase = "pre-plant"): number {
  if (!approach || approach === "default" || !isRoundApproachAvailable(approach, side, phase, map)) return 0;
  const postPlantDefence = side === "T" && phase === "post-plant" && ["hold-a", "hold-b", "crossfire-a", "crossfire-b", "rotate-a", "rotate-b"].includes(approach);
  const attack = ["rush-mid", "rush-a", "rush-b", "mid-control", "fake-a", "fake-b", "split-a", "split-b", "slow-default", "contact-a", "contact-b", "late-a", "late-b", "lurker-mid"].includes(approach) || (side === "T" && MAP_POSITION_ATTACKS.includes(approach as MapPositionApproach));
  if (approach === "save") return clamp((players.reduce((sum, player) => sum + player.gamesense + player.consistency, 0) / Math.max(1, players.length * 2) - 50) * .00012 + .004, 0, .012);
  if ((side === "T" && !attack && !postPlantDefence && !["rotate-a", "rotate-b"].includes(approach)) || (side === "CT" && attack && approach !== "mid-control")) return 0;
  const mapFit = approachMapFit[map]?.[approach] ?? (MAP_POSITION_OPTIONS[map]?.[side === "T" ? "attack" : "defence"].includes(approach as MapPositionApproach) ? .014 : approach === "rotate-a" || approach === "rotate-b" ? .006 : approach === "retake" || approach === "fast-retake" ? .008 : 0);
  const utility = players.reduce((sum, player) => sum + player.utility, 0) / Math.max(1, players.length);
  const gamesense = players.reduce((sum, player) => sum + player.gamesense, 0) / Math.max(1, players.length);
  const skillFit = side === "T"
    ? (approach.startsWith("fake") || approach === "mid-control" || approach.startsWith("split") ? (gamesense - 50) * .00012 : (utility - 50) * .0001)
    : (["stack-a", "stack-b", "crossfire-a", "crossfire-b", "early-info"].includes(approach) ? (gamesense - 50) * .00012 : (utility - 50) * .00008);
  const risk = approach.startsWith("rush") || approach === "aggressive-push" ? -.004 : approach.startsWith("rotate") ? -.002 : 0;
  const opponentReadPenalty = Math.min(.018, Math.max(0, repetitionCount) * .004);
  return clamp(mapFit + skillFit + risk - opponentReadPenalty, -.04, .03);
}
const styleBonus: Record<TeamStyle, number> = { aggressive: 0.012, balanced: 0, defensive: 0.006, structured: 0.01 };
const mapTraits: Record<string, { attack: number; defence: number }> = {
  Mirage: { attack: 0.004, defence: 0.004 }, Inferno: { attack: 0.006, defence: 0.002 },
  Nuke: { attack: -0.004, defence: 0.008 }, Ancient: { attack: 0.002, defence: 0.006 },
  Anubis: { attack: 0.008, defence: 0 }, "Dust II": { attack: 0.006, defence: -0.002 }, Train: { attack: 0, defence: 0.006 },
  Cache: { attack: 0.004, defence: 0.004 },
};
export function tacticalEdge(tactic: SideTactic, side: "T" | "CT", map: string, players: Player[]): number {
  const roleFit = players.reduce((sum, p) => sum + (side === "T"
    ? ({ Entry: 0.004, Lurker: 0.003, IGL: 0.002, Support: 0.001, AWPer: 0 }[p.role] ?? 0)
    : ({ Support: 0.003, AWPer: 0.003, IGL: 0.002, Lurker: 0.001, Entry: 0 }[p.role] ?? 0)), 0) / 5;
  const aggression = (tactic.aggression - 50) * (tactic.style === "aggressive" ? 0.00032 : -0.00008);
  const pace = (tactic.pace - 50) * 0.00012;
  const utility = (tactic.utilityFocus - 50) * 0.00014;
  const riskPenalty = Math.max(0, tactic.risk - 65) * 0.00035;
  const mapEdge = mapTraits[map]?.[side === "T" ? "attack" : "defence"] ?? 0;
  return clamp(styleBonus[tactic.style] + aggression + pace + utility + roleFit + mapEdge - riskPenalty, -0.045, 0.045);
}
export const ACTIVE_DUTY_MAPS = ["Ancient", "Anubis", "Cache", "Dust II", "Inferno", "Mirage", "Nuke"] as const;
export type VetoAction = { team: "home" | "away"; action: "ban" | "pick"; map: string };
export function runBestOfThreeVeto(homePicks: string[], awayPicks: string[], pool: readonly string[] = ACTIVE_DUTY_MAPS): { maps: string[]; actions: VetoAction[]; decider: string } {
  if (pool.length < 3 || new Set(pool).size !== pool.length) throw new Error("O conjunto de mapas tem de conter pelo menos três mapas únicos.");
  const valid = (picks: string[]) => picks.every(m => pool.includes(m)) && new Set(picks).size === picks.length;
  if (!valid(homePicks) || !valid(awayPicks)) throw new Error("Cada equipa só pode escolher mapas únicos do conjunto ativo.");
  const remaining = [...pool]; const actions: VetoAction[] = [];
  const remove = (team: "home" | "away", action: "ban" | "pick", map: string) => {
    if (!remaining.includes(map)) throw new Error(`Mapa indisponível: ${map}`);
    remaining.splice(remaining.indexOf(map), 1); actions.push({ team, action, map });
  };
  const homeBan = remaining.find(m => !homePicks.includes(m)) ?? remaining[0]; remove("home", "ban", homeBan);
  const awayBan = remaining.find(m => !awayPicks.includes(m)) ?? remaining[0]; remove("away", "ban", awayBan);
  const homePick = homePicks.find(m => remaining.includes(m)) ?? remaining[0]; remove("home", "pick", homePick);
  const awayPick = awayPicks.find(m => remaining.includes(m)) ?? remaining[0]; remove("away", "pick", awayPick);
  remove("home", "ban", remaining[0]);
  const decider = remaining[0];
  return { maps: [homePick, awayPick, decider], actions, decider };
}
