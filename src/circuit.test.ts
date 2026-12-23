import { describe, expect, it } from "vitest";
import { ANNUAL_CIRCUIT_EVENTS, applyCircuitPoints, buildCircuitCompetition, circuitQualificationRules, getCircuitCalendar, rankCircuitClubs, simulateCircuitFixture } from "./circuit";

describe("annual competitive circuit", () => {
  it("provides a complete annual calendar with regional, international and major events", () => {
    expect(ANNUAL_CIRCUIT_EVENTS.some(event => event.tier === "regional")).toBe(true);
    expect(ANNUAL_CIRCUIT_EVENTS.some(event => event.tier === "international")).toBe(true);
    expect(ANNUAL_CIRCUIT_EVENTS.some(event => event.tier === "major")).toBe(true);
    expect(getCircuitCalendar({ season: 2, month: 7 }).find(event => event.id === "summer-major")?.status).toBe("current");
    expect(getCircuitCalendar({ season: 2, month: 8 }).find(event => event.id === "summer-major")?.status).toBe("past");
  });

  it("documents regional slots, ranking points, tie-breaks and eligibility", () => {
    const rules = circuitQualificationRules().join(" ");
    expect(rules).toContain("2 vagas base");
    expect(rules).toContain("3 pontos por vitória");
    expect(rules).toContain("taxa de vitórias");
    expect(rules).toContain("bye quando há mais de 8 equipas");
  });

  it("ranks clubs by points, wins, win rate and deterministic name", () => {
    const ranked = rankCircuitClubs({
      a: { teamName: "Beta", region: "Iberia", matches: 10, wins: 6, draws: 0, losses: 4, points: 18 },
      b: { teamName: "Alpha", region: "Iberia", matches: 10, wins: 6, draws: 0, losses: 4, points: 18 },
      c: { teamName: "Gamma", region: "Nordics", matches: 10, wins: 5, draws: 0, losses: 5, points: 15 },
    });
    expect(ranked.map(club => club.teamName)).toEqual(["Alpha", "Beta", "Gamma"]);
  });
});
