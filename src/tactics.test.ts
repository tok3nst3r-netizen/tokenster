import { describe, expect, it } from "vitest";
import { DEFAULT_TACTICS, ACTIVE_DUTY_MAPS, runBestOfThreeVeto, tacticalEdge } from "./tactics";
import { starterTeam } from "./engine";
describe("tactical system", () => {
  it("rewards map-aware tactical preparation", () => {
    const tactic = { ...DEFAULT_TACTICS.attack, style: "structured" as const, utilityFocus: 90 };
    expect(tacticalEdge(tactic, "T", "Anubis", starterTeam("A").players)).toBeGreaterThan(tacticalEdge(DEFAULT_TACTICS.attack, "T", "Anubis", starterTeam("A").players));
  });
  it("uses different player role fit on attack and defence", () => {
    const players = starterTeam("A").players;
    expect(tacticalEdge(DEFAULT_TACTICS.attack, "T", "Mirage", players)).not.toBe(tacticalEdge(DEFAULT_TACTICS.defence, "CT", "Mirage", players));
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