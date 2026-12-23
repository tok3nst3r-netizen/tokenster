import { describe, expect, it } from "vitest";
import { ANNUAL_CIRCUIT_EVENTS, applyCircuitPoints, buildCircuitCompetition, circuitQualificationRules, getCircuitCalendar, rankCircuitClubs, simulateCircuitFixture } from "./circuit";

describe("annual competitive circuit", () => {
  it("provides a complete annual calendar with regional, international and major events", () => {
    expect(ANNUAL_CIRCUIT_EVENTS.some(event => event.tier === "major")).toBe(true);
    expect(ANNUAL_CIRCUIT_EVENTS.some(event => event.tier === "international")).toBe(true);
    expect(ANNUAL_CIRCUIT_EVENTS.some(event => event.tier === "major")).toBe(true);
    expect(getCircuitCalendar({ season: 2, month: 6 }).find(event => event.id === "iem-cologne-major")?.status).toBe("current");
    expect(getCircuitCalendar({ season: 2, month: 7 }).find(event => event.id === "iem-cologne-major")?.status).toBe("past");
    expect(ANNUAL_CIRCUIT_EVENTS.find(event => event.id === "fissure-playground-4")?.eventStatus).toBe("postponed");
    expect(getCircuitCalendar({ season: 2, month: 9 }).find(event => event.id === "fissure-playground-4")?.status).toBe("current");
  });

  it("documents regional slots, ranking points, tie-breaks and eligibility", () => {
    const rules = circuitQualificationRules().join(" ");
    expect(rules).toContain("2 vagas base");
    expect(rules).toContain("3 pontos por vitória");
    expect(rules).toContain("taxa de vitórias");
    expect(rules).toContain("bye quando há mais de 8 equipas");
  });

  it("includes low-tier regional events and reserves them for developing teams", () => {
    const lowerTier = ANNUAL_CIRCUIT_EVENTS.find(event => event.id === "cct-sa-challengers-4")!;
    const topTier = ANNUAL_CIRCUIT_EVENTS.find(event => event.id === "iem-cologne-major")!;
    expect(lowerTier.tier).toBe("regional");
    expect(lowerTier.points).toBeLessThan(topTier.points);
    const records = Object.fromEntries(Array.from({ length: 10 }, (_, index) => {
      const teamName = `SA Club ${index + 1}`;
      return [teamName, { teamName, region: "South America" as const, matches: 10, wins: 10 - index, draws: 0, losses: index, points: 100 - index * 10 }];
    }));
    const competition = buildCircuitCompetition(lowerTier, 3, records);
    expect(competition.participants.length).toBeGreaterThan(0);
    expect(competition.participants.some(club => club.teamName === "SA Club 1")).toBe(false);
  });

  it("ranks clubs by points, wins, win rate and deterministic name", () => {
    const ranked = rankCircuitClubs({
      a: { teamName: "Beta", region: "Iberia", matches: 10, wins: 6, draws: 0, losses: 4, points: 18 },
      b: { teamName: "Alpha", region: "Iberia", matches: 10, wins: 6, draws: 0, losses: 4, points: 18 },
      c: { teamName: "Gamma", region: "Nordics", matches: 10, wins: 5, draws: 0, losses: 5, points: 15 },
    });
    expect(ranked.map(club => club.teamName)).toEqual(["Alpha", "Beta", "Gamma"]);
  });
  it("builds a seeded bracket, grants odd-field byes and resolves a champion", () => {
    const records = Object.fromEntries(Array.from({ length: 5 }, (_, index) => {
      const teamName = `Club ${index + 1}`;
      return [teamName, { teamName, region: "Iberia" as const, matches: 8, wins: 6 - Math.floor(index / 2), draws: 0, losses: 2 + Math.floor(index / 2), points: 18 - index * 3, rating: 70 - index }];
    }));
    const event = ANNUAL_CIRCUIT_EVENTS.find(item => item.id === "iem-cologne-major")!;
    let competition = buildCircuitCompetition(event, 3, records);
    expect(competition.participants).toHaveLength(5);
    expect(competition.fixtures).toHaveLength(2);
    expect(competition.completedFixtures).toHaveLength(1);
    while (competition.fixtures.length) competition = simulateCircuitFixture(competition, competition.fixtures[0].id);
    expect(competition.champion).toBeTruthy();
    expect(competition.pointsAwarded[competition.champion!]).toBe(500);
  });

  it("adds tournament points only to the matching season ranking", () => {
    const records = { a: { teamName: "Alpha", region: "Iberia" as const, matches: 4, wins: 3, draws: 0, losses: 1, points: 9 } };
    const competitions = {
      old: { eventId: "summer-major", season: 1, participants: [], fixtures: [], completedFixtures: [], champion: "Alpha", pointsAwarded: { Alpha: 500 } },
      current: { eventId: "spring-masters", season: 2, participants: [], fixtures: [], completedFixtures: [], champion: "Alpha", pointsAwarded: { Alpha: 250 } },
    };
    expect(applyCircuitPoints(records, competitions, 2).a.points).toBe(259);
    expect(applyCircuitPoints(records, competitions).a.points).toBe(759);
  });
});
