import type { MatchResult, Player, Team } from "./engine";

export type PlayerDevelopmentRecord = {
  season: number;
  totalXp: number;
  annualXp: number;
  competitionXp: Record<string, number>;
  matches: number;
  bestRating: number;
  lastBonus: number;
};
export type PlayerDevelopmentLedger = Record<string, PlayerDevelopmentRecord>;
export type DevelopmentResult = { players: Player[]; ledger: PlayerDevelopmentLedger; bonuses: Record<string, number>; enemyDifficulty: number };

const overall = (player: Player) => player.aim * .34 + player.gamesense * .28 + player.utility * .16 + player.consistency * .22;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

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
    const xp = Math.round((performance + winBonus) * difficultyMultiplier * eventMultiplier * 10) / 10;
    const old = previous[player.id];
    const record: PlayerDevelopmentRecord = old?.season === season
      ? { ...old, competitionXp: { ...old.competitionXp } }
      : { season, totalXp: old?.totalXp ?? 0, annualXp: 0, competitionXp: {}, matches: 0, bestRating: 0, lastBonus: 0 };
    record.totalXp += xp;
    record.annualXp += xp;
    record.competitionXp[competition] = (record.competitionXp[competition] ?? 0) + xp;
    record.matches += 1;
    record.bestRating = Math.max(record.bestRating, stats.rating);
    record.lastBonus = xp;
    ledger[player.id] = record;
    bonuses[player.id] = xp;
    // Every 100 XP grants one attribute point; the player's role determines the growth focus.
    const availablePoints = Math.floor(record.annualXp / 100);
    const alreadyApplied = Math.floor((record.annualXp - xp) / 100);
    const growth = Math.max(0, availablePoints - alreadyApplied);
    if (!growth) return player;
    const focus: keyof Pick<Player, "aim" | "gamesense" | "utility" | "consistency"> =
      player.role === "AWPer" || player.role === "Entry" ? "aim" :
      player.role === "IGL" || player.role === "Lurker" ? "gamesense" :
      player.role === "Support" ? "utility" : "consistency";
    return { ...player, [focus]: clamp(player[focus] + growth, 0, 100) };
  });
  return { players: updatedPlayers, ledger, bonuses, enemyDifficulty: Math.round(enemyDifficulty * 10) / 10 };
}

/** End-of-season recognition: small extra growth for sustained performance across events. */
export function applyAnnualDevelopmentBonus(players: Player[], ledger: PlayerDevelopmentLedger, season: number): Player[] {
  return players.map(player => {
    const record = ledger[player.id];
    if (!record || record.season !== season || record.matches < 5) return player;
    const competitionCount = Object.values(record.competitionXp).filter(xp => xp > 0).length;
    const bonus = Math.min(2, Math.floor(record.annualXp / 500) + (competitionCount >= 2 ? 1 : 0));
    if (!bonus) return player;
    const focus: keyof Pick<Player, "aim" | "gamesense" | "utility" | "consistency"> =
      player.role === "AWPer" || player.role === "Entry" ? "aim" :
      player.role === "IGL" || player.role === "Lurker" ? "gamesense" :
      "utility";
    return { ...player, [focus]: clamp(player[focus] + bonus, 0, 100) };
  });
}
