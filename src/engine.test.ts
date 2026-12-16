import { describe, expect, it } from "vitest";
import { MAPS, simulateMatch, starterTeam } from "./engine";

describe("simulateMatch", () => {
  it("simulates a valid MR12 match and records all rounds", () => {
    const home = starterTeam("Home");
    const away = starterTeam("Away");
    const result = simulateMatch(home, away, "Mirage");

    expect(result.rounds.length).toBeGreaterThanOrEqual(24);
    expect(result.rounds.length).toBeLessThanOrEqual(84);
    expect(result.score[0] + result.score[1]).toBe(result.rounds.length);
    expect(result.map).toBe("Mirage");
    expect(["home", "away", "draw"]).toContain(result.winner);
    expect(Object.keys(result.playerStats)).toHaveLength(10);
  });

  it("records cumulative scores that add up to the round number", () => {
    const result = simulateMatch(starterTeam("Home"), starterTeam("Away"), MAPS[1]);
    result.rounds.forEach((round, index) => {
      expect(round.round).toBe(index + 1);
      expect(round.score[0] + round.score[1]).toBe(index + 1);
    });
  });

  it("rejects teams that do not field five players", () => {
    const incomplete = starterTeam("Incomplete");
    incomplete.players.pop();
    expect(() => simulateMatch(incomplete, starterTeam("Away"))).toThrow(
      "Cada equipa tem de apresentar cinco jogadores.",
    );
  });

  it("keeps individual statistics non-negative", () => {
    const result = simulateMatch(starterTeam("Home"), starterTeam("Away"));
    Object.values(result.playerStats).forEach((stats) => {
      expect(stats.kills).toBeGreaterThanOrEqual(0);
      expect(stats.deaths).toBeGreaterThanOrEqual(0);
      expect(stats.assists).toBeGreaterThanOrEqual(0);
      expect(stats.rating).toBeGreaterThan(0);
    });
  });
});