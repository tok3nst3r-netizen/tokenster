import type { MatchResult, Player, Team } from "./engine";

export type PlayerTrainingFocus = "aim" | "gamesense" | "utility" | "consistency";
export type PlayerDevelopmentRecord = {
  focus?: PlayerTrainingFocus;
  season: number;
  totalXp: number;
  annualXp: number;
  competitionXp: Record<string, number>;
  matches: number;
  bestRating: number;
  lastBonus: number;
};
export type PlayerDevelopmentLedger = Record<string, PlayerDevelopmentRecord>;

/** Stores a persistent individual training focus without erasing accumulated development. */
export function setPlayerDevelopmentFocus(
  ledger: PlayerDevelopmentLedger,
  playerId: string,
  season: number,
  focus: PlayerTrainingFocus,
): PlayerDevelopmentLedger {
  const previous = ledger[playerId];
  return {
    ...ledger,
    [playerId]: previous
      ? { ...previous, focus }
      : { season, totalXp: 0, annualXp: 0, competitionXp: {}, matches: 0, bestRating: 0, lastBonus: 0, focus },
  };
}
export type DevelopmentResult = { players: Player[]; ledger: PlayerDevelopmentLedger; bonuses: Record<string, number>; enemyDifficulty: number };

const overall = (player: Player) => player.aim * .34 + player.gamesense * .28 + player.utility * .16 + player.consistency * .22;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function ageDevelopmentMultiplier(age = 24): number {
  if (age <= 12) return 1.65;
  if (age <= 15) return 1.55;
  if (age <= 17) return 1.4;
  if (age <= 20) return 1.2;
  if (age <= 23) return 1;
  if (age <= 26) return 0.8;
  if (age <= 29) return 0.55;
  return 0.3;
}

export function potentialDevelopmentMultiplier(potential = 85): number {
  if (potential >= 96) return 1.2;
  if (potential >= 90) return 1.1;
  if (potential >= 80) return 1;
  return 0.85;
}

function growthCapacity(player: Player, focus: keyof Pick<Player, "aim" | "gamesense" | "utility" | "consistency">): number {
  const weight = { aim: .34, gamesense: .28, utility: .16, consistency: .22 }[focus];
  return Math.max(0, Math.floor(((player.potential ?? 95) - overall(player)) / weight));
}

/** Awards individual development XP after each tournament match, weighted by opponent strength. */
export function recordMatchDevelopment(
  players: Player[],
  opponent: Team,
  result: MatchResult,
  competition: "regional" | "international",
  season: number,
  previous: PlayerDevelopmentLedger = {},
): DevelopmentResult {
  const enemyDifficulty = opponent.players.length
    ? opponent.players.reduce((sum, player) => sum + overall(player), 0) / opponent.players.length
    : opponent.rating;
  const teamWon = result.winner === "home";
  const difficultyMultiplier = clamp(0.75 + (enemyDifficulty - 60) / 80, 0.65, 1.35);
  const eventMultiplier = competition === "international" ? 1.3 : 1;
  const bonuses: Record<string, number> = {};
  const ledger: PlayerDevelopmentLedger = { ...previous };
  const updatedPlayers = players.map(player => {
    const stats = result.playerStats[player.id];
    if (!stats) return player;
    const performance = clamp((stats.rating - 0.75) * 24, 0, 18);
    const winBonus = teamWon ? 2 : 0;
    const ageMultiplier = ageDevelopmentMultiplier(player.age ?? 24);
    const potentialMultiplier = potentialDevelopmentMultiplier(player.potential ?? 85);
    const xp = Math.round((performance + winBonus) * difficultyMultiplier * eventMultiplier * ageMultiplier * potentialMultiplier * 10) / 10;
    const old = previous[player.id];
    const record: PlayerDevelopmentRecord = old?.season === season
      ? { ...old, competitionXp: { ...old.competitionXp } }
      : { season, totalXp: old?.totalXp ?? 0, annualXp: 0, competitionXp: {}, matches: 0, bestRating: 0, lastBonus: 0, focus: old?.focus };
    record.totalXp += xp;
    record.annualXp += xp;
    record.competitionXp[competition] = (record.competitionXp[competition] ?? 0) + xp;
    record.matches += 1;
    record.bestRating = Math.max(record.bestRating, stats.rating);
    record.lastBonus = xp;
    ledger[player.id] = record;
    bonuses[player.id] = xp;
    const focus: PlayerTrainingFocus = record.focus ??
      (player.role === "AWPer" || player.role === "Entry" ? "aim" :
      player.role === "IGL" || player.role === "Lurker" ? "gamesense" :
      player.role === "Support" ? "utility" : "consistency");
    // Every 100 XP grants one attribute point, subject to the player's weighted overall ceiling.
    const availablePoints = Math.floor(record.annualXp / 100);
    const alreadyApplied = Math.floor((record.annualXp - xp) / 100);
    const growth = Math.min(Math.max(0, availablePoints - alreadyApplied), growthCapacity(player, focus));
    if (!growth) return player;
    return { ...player, [focus]: clamp(player[focus] + growth, 0, player.potential ?? 95) };
  });
  return { players: updatedPlayers, ledger, bonuses, enemyDifficulty: Math.round(enemyDifficulty * 10) / 10 };
}

/** End-of-season recognition: small extra growth for sustained performance across events. */
export function applyAnnualDevelopmentBonus(players: Player[], ledger: PlayerDevelopmentLedger, season: number): Player[] {
  return players.map(player => {
    const record = ledger[player.id];
    if (!record || record.season !== season || record.matches < 5) return player;
    const focus: PlayerTrainingFocus = record.focus ??
      (player.role === "AWPer" || player.role === "Entry" ? "aim" :
      player.role === "IGL" || player.role === "Lurker" ? "gamesense" :
      "utility");
    const competitionCount = Object.values(record.competitionXp).filter(xp => xp > 0).length;
    const bonus = Math.min(2, Math.floor(record.annualXp / 500) + (competitionCount >= 2 ? 1 : 0), growthCapacity(player, focus));
    if (!bonus) return player;
    return { ...player, [focus]: clamp(player[focus] + bonus, 0, player.potential ?? 95) };
  });
}


/** Ages the professional roster once at season rollover; monthly advances never age players. */
export function agePlayersOneYear(players: Player[]): Player[] {
  return players.map(player => ({ ...player, age: Math.max(16, (player.age ?? 24) + 1) }));
}
