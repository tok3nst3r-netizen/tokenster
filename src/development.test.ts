import { describe, expect, it } from "vitest";
import { starterTeam, type MatchResult } from "./engine";
import { ageDevelopmentMultiplier, agePlayersOneYear, applyAnnualDevelopmentBonus, recordMatchDevelopment, setPlayerDevelopmentFocus, type PlayerDevelopmentLedger } from "./development";

const result = (players: ReturnType<typeof starterTeam>["players"], rating: number, winner: "home" | "away" = "home"): MatchResult => ({
  home: starterTeam("Home"), away: starterTeam("Away"), score: [13, 8], winner, rounds: [], overtimeCount: 0,
  map: "Mirage", durationMinutes: 35,
  playerStats: Object.fromEntries(players.map(player => [player.id, {
    kills: 20, deaths: 10, assists: 5, rating, shotsFired: 30, shotsHit: 20, damageDealt: 2000,
    headshots: 10, positionalErrors: 0, backstabKills: 0,
  }])),
  finalEconomy: { home: {}, away: {} }, finalInventory: { home: {}, away: {} },
});

describe("individual development bonuses", () => {
  it("gives young players a substantially higher age-based growth rate", () => {
    expect(ageDevelopmentMultiplier(15)).toBeGreaterThan(ageDevelopmentMultiplier(20));
    expect(ageDevelopmentMultiplier(20)).toBeGreaterThan(ageDevelopmentMultiplier(25));
    expect(ageDevelopmentMultiplier(25)).toBeGreaterThan(ageDevelopmentMultiplier(30));
  });
  it("awards more match XP to a young player than to an older player", () => {
    const team = starterTeam("Home");
    const opponent = starterTeam("Rival");
    const young = team.players.map(player => ({ ...player, age: 16, potential: 99 }));
    const veteran = team.players.map(player => ({ ...player, age: 30, potential: 99 }));
    const youngResult = recordMatchDevelopment(young, opponent, result(young, 1.5), "regional", 1);
    const veteranResult = recordMatchDevelopment(veteran, opponent, result(veteran, 1.5), "regional", 1);
    expect(youngResult.bonuses[young[0].id]).toBeGreaterThan(veteranResult.bonuses[veteran[0].id]);
  });
  it("uses a saved individual training focus instead of the player role default", () => {
    const team = starterTeam("Home");
    const opponent = starterTeam("Hard");
    const trained = team.players.map(player => ({ ...player, age: 18, potential: 99 }));
    const target = trained[0];
    let ledger = setPlayerDevelopmentFocus({}, target.id, 1, "consistency");
    let players: ReturnType<typeof starterTeam>["players"] = trained;
    for (let match = 0; match < 12; match++) {
      const next = recordMatchDevelopment(players, opponent, result(players, 2), "international", 1, ledger);
      players = next.players;
      ledger = next.ledger;
    }
    expect(ledger[target.id].focus).toBe("consistency");
    expect(players[0].consistency).toBeGreaterThan(target.consistency);
    expect(players[0].aim).toBe(target.aim);
  });
  it("does not grant attribute growth when overall already exceeds potential", () => {
    const team = starterTeam("Home");
    const capped = team.players.map(player => ({ ...player, aim: 90, gamesense: 90, utility: 90, consistency: 90, potential: 70, age: 16 }));
    const update = recordMatchDevelopment(capped, starterTeam("Rival"), result(capped, 2), "international", 1);
    expect(update.players[0].aim).toBe(90);
    expect(update.players[0].gamesense).toBe(90);
  });
  it("rewards stronger performance and harder opponents more", () => {
    const team = starterTeam("Home");
    const easy = starterTeam("Easy");
    easy.players = easy.players.map(p => ({ ...p, aim: 45, gamesense: 45, utility: 45, consistency: 45 }));
    const hard = starterTeam("Hard");
    hard.players = hard.players.map(p => ({ ...p, aim: 95, gamesense: 95, utility: 95, consistency: 95 }));
    const low = recordMatchDevelopment(team.players, easy, result(team.players, 1.2), "regional", 1);
    const high = recordMatchDevelopment(team.players, hard, result(team.players, 1.2), "international", 1);
    expect(high.bonuses[team.players[0].id]).toBeGreaterThan(low.bonuses[team.players[0].id]);
    expect(high.enemyDifficulty).toBeGreaterThan(low.enemyDifficulty);
  });

  it("tracks annual and tournament XP separately and applies annual awards", () => {
    const team = starterTeam("Home");
    const opponent = starterTeam("Hard");
    let ledger: PlayerDevelopmentLedger = {};
    let players = team.players;
    for (let i = 0; i < 10; i++) {
      const next = recordMatchDevelopment(players, opponent, result(players, 1.8), i % 2 ? "regional" : "international", 1, ledger);
      players = next.players;
      ledger = next.ledger;
    }
    const record = ledger[team.players[0].id];
    expect(record.annualXp).toBeGreaterThan(0);
    expect(record.competitionXp.regional).toBeGreaterThan(0);
    expect(record.competitionXp.international).toBeGreaterThan(0);
    const awarded = applyAnnualDevelopmentBonus(players, ledger, 1);
    const overall = (player: typeof players[number]) => player.aim + player.gamesense + player.utility + player.consistency;
    expect(overall(awarded[0])).toBeGreaterThanOrEqual(overall(players[0]));
  });

  it("ages professional players once per season without mutating the original roster", () => {
    const team = starterTeam("Home");
    const aged = agePlayersOneYear(team.players);
    expect(aged[0].age).toBe((team.players[0].age ?? 24) + 1);
    expect(team.players[0].age).toBe(24);
    expect(agePlayersOneYear(aged)[0].age).toBe((team.players[0].age ?? 24) + 2);
  });

  it("does not grant a seasonal award before five matches", () => {
    const team = starterTeam("Home");
    const next = recordMatchDevelopment(team.players, starterTeam("Rival"), result(team.players, 1.4), "regional", 1);
    expect(applyAnnualDevelopmentBonus(next.players, next.ledger, 1)).toEqual(next.players);
  });
});
