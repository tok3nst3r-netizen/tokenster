import { describe, expect, it } from "vitest";
import { DEFAULT_TACTICS, ACTIVE_DUTY_MAPS, isRoundApproachAvailable, getRoundApproachOptions, runBestOfThreeVeto, tacticalEdge } from "./tactics";
import { starterTeam } from "./engine";
describe("tactical system", () => {
  it("rewards map-aware tactical preparation", () => {
    const tactic = { ...DEFAULT_TACTICS.attack, style: "structured" as const, utilityFocus: 90 };
    expect(tacticalEdge(tactic, "T", "Anubis", starterTeam("A").players)).toBeGreaterThan(tacticalEdge(DEFAULT_TACTICS.attack, "T", "Anubis", starterTeam("A").players));
  });
  it("maps the three pre-match game identities to distinct tactical outcomes", () => {
    const players = starterTeam("A").players;
    const aggressive = { ...DEFAULT_TACTICS.attack, style: "aggressive" as const, aggression: 78, pace: 82, risk: 72 };
    const passive = { ...DEFAULT_TACTICS.attack, style: "defensive" as const, aggression: 30, pace: 28, risk: 24 };
    const cadenced = { ...DEFAULT_TACTICS.attack, style: "structured" as const, aggression: 48, pace: 52, risk: 38 };
    const values = [aggressive, passive, cadenced].map(tactic => tacticalEdge(tactic, "T", "Mirage", players));
    expect(new Set(values).size).toBe(3);
  });
  it("uses different player role fit on attack and defence", () => {
    const players = starterTeam("A").players;
    expect(tacticalEdge(DEFAULT_TACTICS.attack, "T", "Mirage", players)).not.toBe(tacticalEdge(DEFAULT_TACTICS.defence, "CT", "Mirage", players));
  });
  it("offers realistic tactical orders for the active side and round phase", () => {
    expect(isRoundApproachAvailable("rush-a", "T")).toBe(true);
    expect(isRoundApproachAvailable("fake-b", "T")).toBe(true);
    expect(isRoundApproachAvailable("hold-a", "CT")).toBe(true);
    expect(isRoundApproachAvailable("retake", "T", "post-plant")).toBe(false);
    expect(isRoundApproachAvailable("retake", "CT", "pre-plant")).toBe(false);
    expect(isRoundApproachAvailable("retake", "CT", "post-plant")).toBe(true);
    expect(isRoundApproachAvailable("rush-a", "CT")).toBe(false);
    expect(isRoundApproachAvailable("stack-b", "T")).toBe(false);
  });
  it("offers map-specific positions with distinct T and CT calls", () => {
    const mirageT = getRoundApproachOptions("Mirage", "T");
    const mirageCT = getRoundApproachOptions("Mirage", "CT");
    const infernoT = getRoundApproachOptions("Inferno", "T");
    const nukeCT = getRoundApproachOptions("Nuke", "CT");
    expect(mirageT).toContain("mirage-palace");
    expect(mirageT).toContain("mirage-connector");
    expect(mirageCT).toContain("mirage-ticket");
    expect(mirageCT).toContain("mirage-b-anchor");
    expect(mirageCT).not.toContain("mirage-palace");
    expect(infernoT).toContain("inferno-banana");
    expect(infernoT).not.toContain("mirage-palace");
    expect(nukeCT).toContain("nuke-ramp-anchor");
    expect(getRoundApproachOptions("Dust II", "T")).toContain("dust2-long");
  });
  it("produces a BO3 with unique maps and a recorded veto", () => {
    const result = runBestOfThreeVeto(["Mirage", "Nuke"], ["Inferno", "Ancient"]);
    expect(result.maps).toHaveLength(3);
    expect(new Set(result.maps).size).toBe(3);
    expect(result.actions).toHaveLength(5);
    expect(ACTIVE_DUTY_MAPS).toContain(result.decider);
  });
  it("rejects duplicate map picks", () => {
    expect(() => runBestOfThreeVeto(["Mirage", "Mirage"], ["Nuke"])).toThrow();
  });
});