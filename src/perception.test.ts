import { describe, expect, it } from "vitest";
import { chooseDefensiveReaction, evaluateEnemyPerception, segmentsBlockLineOfSight, shareTeamIntel } from "./perception";

const observer = { x: 10, y: 10, facing: 0, visionRange: 30, hearingRange: 42, awareness: 75, reaction: 70 };

describe("enemy perception and defensive reactions", () => {
  it("detects an enemy inside the visual cone and range", () => {
    const result = evaluateEnemyPerception({ observer, enemy: { x: 25, y: 10, moving: true }, lineOfSight: true });
    expect(result.detected).toBe(true);
    expect(result.channel).toBe("visual");
    expect(result.confidence).toBeGreaterThan(0.5);
  });

  it("does not grant visual information through smoke or walls", () => {
    const enemy = { x: 20, y: 10, moving: false, noise: 0 };
    const throughWall = evaluateEnemyPerception({ observer, enemy, lineOfSight: false });
    const throughSmoke = evaluateEnemyPerception({ observer, enemy, lineOfSight: true, smokeObscured: true });
    expect(throughWall.channel).toBe("none");
    expect(throughSmoke.channel).toBe("none");
  });

  it("raycasts visibility against walls, including endpoints and collinear contact", () => {
    const wall = { from: [17, 5] as [number, number], to: [17, 15] as [number, number] };
    const blocked = evaluateEnemyPerception({ observer, enemy: { x: 25, y: 10, moving: false }, obstacles: [wall] });
    const clear = evaluateEnemyPerception({ observer, enemy: { x: 25, y: 10, moving: false }, obstacles: [] });
    expect(blocked.channel).toBe("none");
    expect(clear.channel).toBe("visual");
    expect(segmentsBlockLineOfSight([10, 10], [25, 10], { from: [17, 10], to: [20, 10] })).toBe(true);
    expect(segmentsBlockLineOfSight([10, 10], [25, 10], { from: [17, 10], to: [17, 15] })).toBe(true);
    expect(segmentsBlockLineOfSight([10, 10], [25, 10], { from: [17, 11], to: [17, 15] })).toBe(false);
  });

  it("blocks visual perception between different vertical levels", () => {
    const result = evaluateEnemyPerception({
      observer: { ...observer, level: "upper" },
      enemy: { x: 25, y: 10, moving: true, noise: 0.3, level: "lower" },
    });
    expect(result.channel).toBe("audio");
    expect(result.estimatedPosition).not.toEqual([25, 10]);
  });
  it("detects loud movement by sound without revealing exact coordinates", () => {
    const result = evaluateEnemyPerception({ observer, enemy: { x: 25, y: 10, moving: true, sprinting: true }, lineOfSight: false });
    expect(result.channel).toBe("audio");
    expect(result.estimatedPosition).not.toEqual([25, 10]);
  });

  it("chooses to hold a known angle, retreat from utility, or investigate uncertain sound", () => {
    const visible = evaluateEnemyPerception({ observer, enemy: { x: 25, y: 10, moving: true }, lineOfSight: true });
    expect(chooseDefensiveReaction({ perception: visible, teammatesAlive: 4, enemiesEstimated: 1, bombThreat: false, utilityThreat: false, hasCover: true, assignedToSite: true })).toBe("hold-angle");
    expect(chooseDefensiveReaction({ perception: visible, teammatesAlive: 4, enemiesEstimated: 1, bombThreat: false, utilityThreat: true, hasCover: false, assignedToSite: true })).toBe("retreat");
    const sound = evaluateEnemyPerception({ observer, enemy: { x: 25, y: 10, moving: true, noise: 0.3 }, lineOfSight: false });
    expect(chooseDefensiveReaction({ perception: sound, teammatesAlive: 4, enemiesEstimated: 1, bombThreat: false, utilityThreat: false, hasCover: true, assignedToSite: true })).toBe("investigate");
  });

  it("shares information with a skill-dependent delay and confidence", () => {
    const perception = evaluateEnemyPerception({ observer, enemy: { x: 25, y: 10, moving: true }, lineOfSight: true });
    const skilled = shareTeamIntel(perception, 90);
    const unskilled = shareTeamIntel(perception, 20);
    expect(skilled.delaySeconds).toBeLessThan(unskilled.delaySeconds);
    expect(skilled.confidence).toBeGreaterThan(unskilled.confidence);
  });
});
