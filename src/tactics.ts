import type { Player } from "./engine";

export type TeamStyle = "aggressive" | "balanced" | "defensive" | "structured";
export type SideTactic = { style: TeamStyle; aggression: number; pace: number; utilityFocus: number; risk: number };
export type MatchTactics = { attack: SideTactic; defence: SideTactic };
export type RoundApproach = "rush-mid" | "rush-a" | "rush-b" | "mid-control" | "fake-a" | "fake-b" | "split-a" | "split-b" | "slow-default" | "contact-a" | "contact-b" | "fast-retake" | "retake" | "stack-a" | "stack-b" | "aggressive-push" | "hold-a" | "hold-b" | "crossfire-a" | "crossfire-b" | "early-info" | "utility-denial" | "late-a" | "late-b" | "lurker-mid" | "rotate-a" | "rotate-b" | "save" | "default";
export const ROUND_APPROACH_LABELS: Record<RoundApproach, string> = {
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
export type RoundPhase = "pre-plant" | "post-plant";
export function isRoundApproachAvailable(approach: RoundApproach, side: "T" | "CT", phase: RoundPhase = "pre-plant"): boolean {
  if ((approach === "retake" || approach === "fast-retake") && (side !== "CT" || phase !== "post-plant")) return false;
  return (side === "T" ? ATTACK_ROUND_OPTIONS : DEFENCE_ROUND_OPTIONS).includes(approach);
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
  if (!approach || approach === "default" || !isRoundApproachAvailable(approach, side, phase)) return 0;
  const attack = ["rush-mid", "rush-a", "rush-b", "mid-control", "fake-a", "fake-b", "split-a", "split-b", "slow-default", "contact-a", "contact-b", "late-a", "late-b", "lurker-mid"].includes(approach);
  if (approach === "save") return clamp((players.reduce((sum, player) => sum + player.gamesense + player.consistency, 0) / Math.max(1, players.length * 2) - 50) * .00012 + .004, 0, .012);\n  if ((side === "T" && !attack && !["rotate-a", "rotate-b"].includes(approach)) || (side === "CT" && attack && approach !== "mid-control")) return 0;
  const mapFit = approachMapFit[map]?.[approach] ?? (approach === "rotate-a" || approach === "rotate-b" ? .006 : approach === "retake" || approach === "fast-retake" ? .008 : 0);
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
