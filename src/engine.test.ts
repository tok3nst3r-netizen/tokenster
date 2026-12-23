import { describe, expect, it, vi } from "vitest";
import { buildCoordinatedUtilityPlan, calculateBombDamage, calculateKillBonuses, canGrenadeClearWalls, calculateShotAccuracy, calculateEffectiveShotAccuracy, activeMobilityMultiplier, applyMobilityImpact, applyHealthDamage, resolveFiringMovementState, hitZoneWeights, movementAccuracyMultiplier, burstRecoilAccuracyMultiplier, controlledBurstAccuracyMultiplier, rangeAccuracyMultiplier, weaponFireIntervalMs, shotsWithinFiringWindow, calculateShotDamage, resolveArmoredDamage, canShotReachTarget, resolveShotPenetration, shotIntersectsSmoke, smokeSuppressionAccuracy, calculatePositioningAdvantage, calculateSupportMovementTarget, createDuelPositions, interpolateRoundVisualFrame, MAPS, selectRoundMvp, simulateMatch, simulateMatchFlow, starterTeam } from "./engine";
import { roundApproachEdge } from "./tactics";
import { MAP_DATA } from "./mapData";

function nextVisibleDecisionOrRound(flow: Generator<import("./engine").MatchStep, import("./engine").MatchResult, import("./engine").RoundPlan | undefined>, plan?: import("./engine").RoundPlan) {
  let step = flow.next(plan);
  const frames: import("./engine").RoundVisualFrame[] = [];
  while (!step.done && step.value.type === "visual") {
    frames.push(step.value.frame);
    step = flow.next();
  }
  return { step, frames };
}



describe("cadência de disparo", () => {
  it("limita tiros por janela conforme a família da arma", () => {
    expect(weaponFireIntervalMs("awp")).toBeGreaterThan(weaponFireIntervalMs("ak47"));
    expect(weaponFireIntervalMs("mp9")).toBeLessThan(weaponFireIntervalMs("ak47"));
    expect(shotsWithinFiringWindow("awp")).toBeLessThan(shotsWithinFiringWindow("ak47"));
    expect(shotsWithinFiringWindow("mp9")).toBeGreaterThan(shotsWithinFiringWindow("awp"));
  });

  it("respeita janelas e limites inválidos sem permitir disparos", () => {
    expect(shotsWithinFiringWindow("ak47", 0)).toBe(0);
    expect(shotsWithinFiringWindow("ak47", 1000, 3)).toBe(3);
  });
});

describe("distribuição de zonas atingidas", () => {
  it("atribui maior probabilidade de headshot a jogadores com mais pontaria", () => {
    const lowAim = hitZoneWeights(45, "ak47");
    const highAim = hitZoneWeights(95, "ak47");
    expect(highAim[0]).toBeGreaterThan(lowAim[0]);
    expect(highAim.reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1);
  });

  it("distingue armas de precisão e limita os pesos para atributos extremos", () => {
    expect(hitZoneWeights(70, "awp")[0]).toBeGreaterThan(hitZoneWeights(70, "ak47")[0]);
    expect(hitZoneWeights(0, "ak47")[0]).toBeGreaterThanOrEqual(0.08);
    expect(hitZoneWeights(100, "ak47")[0]).toBeLessThanOrEqual(0.3);
    expect(hitZoneWeights(100, "ak47").every(weight => weight >= 0)).toBe(true);
    expect(hitZoneWeights(80, "ak47", "moving")[0]).toBeLessThan(hitZoneWeights(80, "ak47", "stationary")[0]);
    expect(hitZoneWeights(80, "ak47", "sprinting")[0]).toBeLessThan(hitZoneWeights(80, "ak47", "moving")[0]);
    expect(hitZoneWeights(80, "ak47", "crouched")[0]).toBeGreaterThan(hitZoneWeights(80, "ak47", "stationary")[0]);
  });
});

describe("precisão por alcance da arma", () => {
  it("penaliza distâncias superiores ao alcance efetivo de cada categoria", () => {
    expect(rangeAccuracyMultiplier("ak47", 40)).toBeLessThan(rangeAccuracyMultiplier("ak47", 20));
    expect(rangeAccuracyMultiplier("awp", 40)).toBeGreaterThan(rangeAccuracyMultiplier("smg", 40));
    expect(rangeAccuracyMultiplier("nova", 20)).toBeLessThan(rangeAccuracyMultiplier("nova", 8));
    expect(rangeAccuracyMultiplier("ak47", 10)).toBe(1);
  });
});

describe("recuperação de precisão entre rajadas", () => {
  it("recupera parte do recuo após uma pausa e mantém penalização residual", () => {
    const continuousFourth = burstRecoilAccuracyMultiplier("ak47", 3);
    const controlledFourth = controlledBurstAccuracyMultiplier("ak47", 3, 3, 0.35);
    expect(controlledFourth).toBeGreaterThan(continuousFourth);
    expect(controlledFourth).toBeLessThan(1);
    expect(controlledBurstAccuracyMultiplier("ak47", 0)).toBe(1);
  });

  it("permite maior recuperação com pausas mais eficazes e limita valores", () => {
    const partial = controlledBurstAccuracyMultiplier("ak47", 3, 3, 0.6);
    const stronger = controlledBurstAccuracyMultiplier("ak47", 3, 3, 0.2);
    expect(stronger).toBeGreaterThan(partial);
    expect(controlledBurstAccuracyMultiplier("ak47", -1)).toBe(1);
    expect(controlledBurstAccuracyMultiplier("ak47", 3, 0, 0)).toBeGreaterThan(0);
  });
});

describe("consistência individual na recuperação do recuo", () => {
  it("permite que jogadores mais consistentes recuperem melhor a precisão entre rajadas", () => {
    const lowConsistency = controlledBurstAccuracyMultiplier("ak47", 3, 3, 0.35, 40);
    const highConsistency = controlledBurstAccuracyMultiplier("ak47", 3, 3, 0.35, 95);
    expect(highConsistency).toBeGreaterThan(lowConsistency);
    expect(controlledBurstAccuracyMultiplier("ak47", 3, 3, 0.35, 70))
      .toBeCloseTo(controlledBurstAccuracyMultiplier("ak47", 3, 3, 0.35));
  });
});

describe("recuo acumulado em rajada", () => {
  it("reduz progressivamente a precisão e aplica limites por categoria de arma", () => {
    expect(burstRecoilAccuracyMultiplier("ak47", 5)).toBeLessThan(burstRecoilAccuracyMultiplier("ak47", 1));
    expect(burstRecoilAccuracyMultiplier("mp9", 5)).toBeGreaterThan(burstRecoilAccuracyMultiplier("ak47", 5));
    expect(burstRecoilAccuracyMultiplier("ak47", 100)).toBe(0.42);
    expect(burstRecoilAccuracyMultiplier("ak47", -1)).toBe(1);
  });
});

describe("estado de movimento derivado das táticas da ronda", () => {
  it("distingue rush, contacto, manutenção de posição e defesa a segurar ângulo", () => {
    expect(resolveFiringMovementState("T", "investigate", "rush", "rush-a")).toBe("sprinting");
    expect(resolveFiringMovementState("T", "investigate", "contact", "contact-a")).toBe("moving");
    expect(resolveFiringMovementState("T", "investigate", "hold", "hold-a")).toBe("stationary");
    expect(resolveFiringMovementState("T", "investigate")).toBe("moving");
    expect(resolveFiringMovementState("CT", "hold-angle")).toBe("stationary");
    expect(resolveFiringMovementState("CT", "rotate")).toBe("moving");
  });

  it("usa a ordem de rush mesmo quando o estado defensivo seria de investigação", () => {
    expect(resolveFiringMovementState("T", "investigate", undefined, "aggressive-push")).toBe("sprinting");
    expect(resolveFiringMovementState("T", "investigate", undefined, "slow-default")).toBe("moving");
  });
});

describe("precisão conforme movimento", () => {
  it("reduz a precisão ao correr e melhora ligeiramente ao agachar", () => {
    expect(movementAccuracyMultiplier("sprinting")).toBeLessThan(movementAccuracyMultiplier("moving"));
    expect(movementAccuracyMultiplier("moving")).toBeLessThan(movementAccuracyMultiplier("stationary"));
    expect(movementAccuracyMultiplier("crouched")).toBeGreaterThan(movementAccuracyMultiplier("stationary"));
  });
});

describe("precisão efetiva integrada no combate", () => {
  it("combina movimento, alcance, rajada e informação sensorial", () => {
    const stationary = calculateEffectiveShotAccuracy(80, 80, "ak47", "stationary", 10, 0);
    const moving = calculateEffectiveShotAccuracy(80, 80, "ak47", "moving", 10, 0);
    const sprinting = calculateEffectiveShotAccuracy(80, 80, "ak47", "sprinting", 10, 0);
    const longRange = calculateEffectiveShotAccuracy(80, 80, "ak47", "stationary", 45, 0);
    const audioOnly = calculateEffectiveShotAccuracy(80, 80, "ak47", "stationary", 10, 0, 0.28);
    expect(stationary).toBeGreaterThan(moving);
    expect(moving).toBeGreaterThan(sprinting);
    expect(stationary).toBeGreaterThan(longRange);
    expect(stationary).toBeGreaterThan(audioOnly);
  });

  it("reduz a precisão enquanto o atacante recupera mobilidade após dano", () => {
    const healthy = calculateEffectiveShotAccuracy(80, 80, "ak47", "stationary", 10, 0);
    const injured = calculateEffectiveShotAccuracy(80, 80, "ak47", "stationary", 10, 0, 1, 0, 0.72);
    expect(injured).toBeCloseTo(healthy * 0.72, 5);
    expect(calculateEffectiveShotAccuracy(80, 80, "ak47", "stationary", 10, 0, 1, 0, 1.4)).toBeCloseTo(healthy, 5);
  });

  it("mantém limites e recompensa consistência na recuperação de rajadas", () => {
    const low = calculateEffectiveShotAccuracy(50, 40, "ak47", "moving", 30, 6);
    const high = calculateEffectiveShotAccuracy(50, 95, "ak47", "moving", 30, 6);
    expect(high).toBeGreaterThan(low);
    expect(calculateEffectiveShotAccuracy(100, 100, "awp", "stationary", 0, 0)).toBeLessThanOrEqual(0.97);
    expect(calculateEffectiveShotAccuracy(0, 0, "ak47", "sprinting", 100, 20, 0)).toBe(0.02);
  });
});

describe("disparos através de smoke", () => {
  it("detecta quando a linha de tiro atravessa uma smoke ativa", () => {
    expect(shotIntersectsSmoke([0, 0], [20, 0], [{ x: 10, y: 1, radius: 2, remainingSeconds: 8 }])).toBe(true);
    expect(shotIntersectsSmoke([0, 0], [20, 0], [{ x: 10, y: 4, radius: 2, remainingSeconds: 8 }])).toBe(false);
  });

  it("ignora smokes expiradas e limita a precisão do fogo de supressão", () => {
    expect(shotIntersectsSmoke([0, 0], [20, 0], [{ x: 10, y: 0, radius: 9, remainingSeconds: 0 }])).toBe(false);
    expect(smokeSuppressionAccuracy(100)).toBeGreaterThan(smokeSuppressionAccuracy(20));
    expect(smokeSuppressionAccuracy(100)).toBeLessThanOrEqual(0.24);
  });
});

describe("coordinated team utility", () => {
  const players = starterTeam("Utility coordination").players;
  const inventory = Object.fromEntries(players.map((player, index) => [player.id, {
    weapon: "rifle", armor: "vest", utility: index === 0 ? ["smoke"] : index === 1 ? ["flash"] : index === 2 ? ["flash"] : index === 3 ? ["molotov"] : ["he"],
  }]));
  it("assigns smoke, paired flashes and damage utility to different teammates", () => {
    const plan = buildCoordinatedUtilityPlan(players, inventory, "T", "A", [70, 30]);
    expect(plan.map(item => item.kind)).toEqual(["smoke", "flash", "flash", "molotov", "he"]);
    expect(new Set(plan.map(item => item.playerId)).size).toBe(5);
    expect(plan[0].purpose).toContain("bloquear");
    expect(plan[1].delaySeconds).toBeLessThan(plan[2].delaySeconds);
    expect(plan.every(item => item.comboId === "exec-a-t")).toBe(true);
  });
  it("uses a pop-flash-first sequence for rush tactics", () => {
    const plan = buildCoordinatedUtilityPlan(players, inventory, "T", "A", [70, 30], "rush-a");
    expect(plan[0].kind).toBe("flash");
    expect(plan[1].kind).toBe("smoke");
    expect(plan[0].delaySeconds).toBeLessThan(plan[1].delaySeconds);
  });
  it("allows an individual player to use their utility without a full team combo", () => {
    const solo = { [players[0].id]: { weapon: "rifle", armor: "vest", utility: ["smoke", "flash"] } };
    const plan = buildCoordinatedUtilityPlan([players[0]], solo, "CT", "B", [40, 60]);
    expect(plan).toHaveLength(2);
    expect(plan.every(item => item.playerId === players[0].id)).toBe(true);
  });
  it("does not schedule utility a team does not own", () => {
    const empty = Object.fromEntries(players.map(player => [player.id, { weapon: null, armor: null, utility: [] }]));
    expect(buildCoordinatedUtilityPlan(players, empty, "T", "B", [50, 50])).toEqual([]);
  });
});

describe("durabilidade de armadura", () => {
  it("aplica colete ao tronco e pernas, mas não protege a cabeça sem capacete", () => {
    expect(resolveArmoredDamage(40, "chest", "kevlar", 100)).toEqual({ healthDamage: 20, armorDamage: 20 });
    expect(resolveArmoredDamage(40, "head", "kevlar", 100)).toEqual({ healthDamage: 40, armorDamage: 0 });
  });

  it("desgasta a armadura e deixa passar mais dano quando os pontos acabam", () => {
    expect(resolveArmoredDamage(60, "chest", "helmet", 10)).toEqual({ healthDamage: 50, armorDamage: 10 });
    expect(resolveArmoredDamage(60, "head", "helmet", 0)).toEqual({ healthDamage: 60, armorDamage: 0 });
  });
});

describe("shot wall clearance", () => {
  const wall = { from: [5, -5] as [number, number], to: [5, 5] as [number, number], height: 2 };

  it("blocks bullets when cover reaches the shot height", () => {
    expect(canShotReachTarget([0, 0], [10, 0], 1.6, [wall])).toBe(false);
  });

  it("allows a shot above low cover and ignores walls outside the firing line", () => {
    expect(canShotReachTarget([0, 0], [10, 0], 2.2, [wall])).toBe(true);
    expect(canShotReachTarget([0, 0], [10, 0], 1.6, [
      { from: [5, 8], to: [5, 12], height: 10 },
    ])).toBe(true);
  });

  it("treats a wall without height as fully opaque", () => {
    expect(canShotReachTarget([0, 0], [10, 0], 20, [
      { from: [5, -5], to: [5, 5] },
    ])).toBe(false);
  });
});

describe("ângulo de penetração balística", () => {
  it("consome mais energia num impacto oblíquo do que num impacto perpendicular", () => {
    const wall = { from: [5, -50] as [number, number], to: [5, 50] as [number, number], height: 2, material: "wood" as const, thickness: 1 };
    const perpendicular = resolveShotPenetration([0, 0], [10, 0], 1, "ak47", [wall]);
    const oblique = resolveShotPenetration([0, 0], [10, 9], 1, "ak47", [wall]);
    expect(perpendicular.penetrated).toBe(true);
    expect(oblique.penetrated).toBe(true);
    expect(oblique.remainingPower).toBeLessThan(perpendicular.remainingPower);
    expect(oblique.damageMultiplier).toBeLessThan(perpendicular.damageMultiplier);
  });
});

describe("grenade wall clearance", () => {
  const wall = { from: [5, -5] as [number, number], to: [5, 5] as [number, number], height: 4 };

  it("allows a high grenade arc to pass over a wall", () => {
    expect(canGrenadeClearWalls([0, 0], [10, 0], 8, [wall])).toBe(true);
  });

  it("blocks a low grenade arc at a wall", () => {
    expect(canGrenadeClearWalls([0, 0], [10, 0], 3, [wall])).toBe(false);
  });

  it("does not collide with walls the throw path does not cross", () => {
    const distantWall = { from: [5, 8] as [number, number], to: [5, 12] as [number, number], height: 20 };
    expect(canGrenadeClearWalls([0, 0], [10, 0], 2, [distantWall])).toBe(true);
  });
  it("blocks a grenade path that runs along a low collinear wall", () => {
    const alignedWall = { from: [2, 0] as [number, number], to: [8, 0] as [number, number], height: 3 };
    expect(canGrenadeClearWalls([0, 0], [10, 0], 4, [alignedWall])).toBe(false);
  });

  it("allows a high arc above a collinear wall when the whole overlap clears it", () => {
    const alignedWall = { from: [4, 0] as [number, number], to: [6, 0] as [number, number], height: 5 };
    expect(canGrenadeClearWalls([0, 0], [10, 0], 12, [alignedWall])).toBe(true);
  });

  it("detects a wall crossing exactly at the throw path endpoint", () => {
    const endpointWall = { from: [10, -2] as [number, number], to: [10, 2] as [number, number], height: 1 };
    expect(canGrenadeClearWalls([0, 0], [10, 0], 2, [endpointWall])).toBe(false);
  });
});

describe("interpolateRoundVisualFrame", () => {
  it("smoothly interpolates player coordinates and the shortest facing rotation", () => {
    const from = { round: 1, elapsedSeconds: 2, message: "move", players: [{ id: "p1", x: 10, y: 20, facing: 350 }] } as import("./engine").RoundVisualFrame;
    const to = { round: 1, elapsedSeconds: 3, message: "shot", players: [{ id: "p1", x: 30, y: 40, facing: 10 }] } as import("./engine").RoundVisualFrame;
    const middle = interpolateRoundVisualFrame(from, to, 0.5);
    expect(middle.players[0].x).toBe(20);
    expect(middle.players[0].y).toBe(30);
    expect(middle.players[0].facing).toBeCloseTo(0);
    expect(middle.elapsedSeconds).toBe(2.5);
    expect(middle.message).toBe("move");
  });

  it("preserves non-lethal impact details in the replay shot frame", () => {
    const from = { round: 1, elapsedSeconds: 10, message: "approach", players: [] } as import("./engine").RoundVisualFrame;
    const to = {
      round: 1, elapsedSeconds: 11, message: "impacto não letal", players: [],
      shot: { from: [10, 20] as [number, number], to: [30, 40] as [number, number], weapon: "ak47", attackerId: "t1", victimId: "ct1", damage: 37, wallsPenetrated: 1, throughSmoke: true, armorDamage: 18, armorRemaining: 62 },
    } as import("./engine").RoundVisualFrame;
    expect(interpolateRoundVisualFrame(from, to, 0.7).shot).toBeUndefined();
    expect(interpolateRoundVisualFrame(from, to, 0.9).shot).toMatchObject({ damage: 37, wallsPenetrated: 1, throughSmoke: true, armorDamage: 18, armorRemaining: 62, attackerId: "t1", victimId: "ct1" });
  });

  it("interpolates grenade travel, effect expansion and bomb position", () => {
    const from = {
      round: 1, elapsedSeconds: 4, message: "utility",
      players: [],
      projectiles: [{ id: "smoke-1", ownerId: "p1", kind: "smoke" as const, from: [0, 0] as [number, number], to: [100, 80] as [number, number], progress: 0.2 }],
      effects: [{ id: "he-1", kind: "he" as const, x: 10, y: 20, radius: 2, remainingSeconds: 1 }],
      bomb: { x: 5, y: 10, status: "carried" as const, carrierId: "p1" },
    } as import("./engine").RoundVisualFrame;
    const to = {
      round: 1, elapsedSeconds: 5, message: "impact",
      players: [],
      projectiles: [{ id: "smoke-1", ownerId: "p1", kind: "smoke" as const, from: [0, 0] as [number, number], to: [100, 80] as [number, number], progress: 0.8 }],
      effects: [{ id: "he-1", kind: "he" as const, x: 30, y: 40, radius: 8, remainingSeconds: 0.5 }],
      bomb: { x: 25, y: 30, status: "dropped" as const },
    } as import("./engine").RoundVisualFrame;
    const middle = interpolateRoundVisualFrame(from, to, 0.5);
    expect(middle.projectiles?.[0].progress).toBeCloseTo(0.5);
    expect(middle.effects?.[0].x).toBe(20);
    expect(middle.effects?.[0].y).toBe(30);
    expect(middle.effects?.[0].radius).toBe(5);
    expect(middle.effects?.[0].remainingSeconds).toBeCloseTo(0.75);
    expect(middle.bomb?.x).toBe(15);
    expect(middle.bomb?.y).toBe(20);
  });

  it("clamps interpolation progress and reaches the target frame", () => {
    const from = { round: 1, elapsedSeconds: 0, message: "start", players: [{ id: "p1", x: 0, y: 0, facing: 0 }] } as import("./engine").RoundVisualFrame;
    const to = { round: 1, elapsedSeconds: 1, message: "finish", players: [{ id: "p1", x: 10, y: 10, facing: 90 }] } as import("./engine").RoundVisualFrame;
    const result = interpolateRoundVisualFrame(from, to, 2);
    expect(result.players[0].x).toBe(10);
    expect(result.players[0].y).toBe(10);
    expect(result.players[0].facing).toBe(90);
    expect(result.message).toBe("finish");
  });
});

describe("simulateMatch", () => {

  it("uses normalized tactical 2D coordinates for map representation", () => {
    const [attacker, defender] = starterTeam("Tactical map").players;
    const positions = createDuelPositions("Mirage", "T", "A", attacker, defender);
    for (const position of [positions.attacker, positions.defender]) {
      expect(position.x).toBeGreaterThanOrEqual(0);
      expect(position.x).toBeLessThanOrEqual(100);
      expect(position.y).toBeGreaterThanOrEqual(0);
      expect(position.y).toBeLessThanOrEqual(100);
    }
  });

  it("turns uncertain audio contact into an actual defensive reposition", () => {
    const [attacker, defender] = starterTeam("Audio reaction").players;
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      const positions = createDuelPositions("Mirage", "CT", "A", attacker, defender);
      expect(positions.defensiveReaction).toBe("reposition");
      expect(Number.isFinite(positions.defender.x)).toBe(true);
      expect(Number.isFinite(positions.defender.y)).toBe(true);
    } finally {
      random.mockRestore();
    }
  });

  it("orients duel positions along each map's selected approach route", () => {
    const [attacker, defender] = starterTeam("Route alignment").players;
    for (const map of MAPS) {
      for (const lane of ["A", "B", "mid"] as const) {
        const positions = createDuelPositions(map, "T", lane, attacker, defender);
        for (const position of [positions.attacker, positions.defender]) {
          expect(position.x).toBeGreaterThanOrEqual(0);
          expect(position.x).toBeLessThanOrEqual(100);
          expect(position.y).toBeGreaterThanOrEqual(0);
          expect(position.y).toBeLessThanOrEqual(100);
        }
        expect(positions.attacker.lane).toBe(lane);
        expect(positions.defender.lane).toBe(lane);
        if (!positions.positioningError) {
          const toDefender = (Math.atan2(positions.defender.y - positions.attacker.y, positions.defender.x - positions.attacker.x) * 180 / Math.PI + 360) % 360;
          const toAttacker = (Math.atan2(positions.attacker.y - positions.defender.y, positions.attacker.x - positions.defender.x) * 180 / Math.PI + 360) % 360;
          const difference = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
          expect(difference(positions.attacker.facing, toDefender)).toBeLessThan(1);
          expect(difference(positions.defender.facing, toAttacker)).toBeLessThan(1);
        }
      }
    }
  });

  it("treats an active smoke as visual obstruction for the attacker only", () => {
    const [attacker, defender] = starterTeam("Smoke-aware duel").players;
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      const clear = createDuelPositions("Mirage", "CT", "A", attacker, defender);
      const smoke = {
        x: (clear.attacker.x + clear.defender.x) / 2,
        y: (clear.attacker.y + clear.defender.y) / 2,
        radius: 5,
        remainingSeconds: 10,
      };
      const obscured = createDuelPositions("Mirage", "CT", "A", attacker, defender, 1, 1, [], [smoke]);
      expect(clear.attackerPerception.channel).toBe("visual");
      expect(obscured.attackerPerception.channel).toBe("audio");
      expect(obscured.perception.channel).toBe("visual");
    } finally {
      random.mockRestore();
    }
  });

  it("uses tactical wall geometry to downgrade a visual duel to uncertain audio", () => {
    const [attacker, defender] = starterTeam("Wall-aware duel").players;
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      const clear = createDuelPositions("Mirage", "CT", "A", attacker, defender);
      const dx = clear.defender.x - clear.attacker.x;
      const dy = clear.defender.y - clear.attacker.y;
      const length = Math.hypot(dx, dy) || 1;
      const midX = (clear.attacker.x + clear.defender.x) / 2;
      const midY = (clear.attacker.y + clear.defender.y) / 2;
      const wall = {
        from: [midX - (dy / length) * 8, midY + (dx / length) * 8] as [number, number],
        to: [midX + (dy / length) * 8, midY - (dx / length) * 8] as [number, number],
      };
      const blocked = createDuelPositions("Mirage", "CT", "A", attacker, defender, 1, 1, [wall]);
      expect(clear.perception.channel).toBe("visual");
      expect(blocked.perception.channel).toBe("audio");
      expect(clear.attackerPerception.channel).toBe("visual");
      expect(blocked.attackerPerception.channel).toBe("audio");
      expect(blocked.perception.confidence).toBeLessThan(clear.perception.confidence);
      expect(blocked.attackerPerception.confidence).toBeLessThan(clear.attackerPerception.confidence);
    } finally {
      random.mockRestore();
    }
  });
  it("assigns map-specific support positions for all teammates during a duel", () => {
    for (const map of MAPS) {
      for (const side of ["T", "CT"] as const) {
        for (const lane of ["A", "B", "mid"] as const) {
          const targets = Array.from({ length: 5 }, (_, index) => calculateSupportMovementTarget(map, side, lane, index));
          for (const [x, y] of targets) {
            expect(x).toBeGreaterThanOrEqual(1);
            expect(x).toBeLessThanOrEqual(99);
            expect(y).toBeGreaterThanOrEqual(1);
            expect(y).toBeLessThanOrEqual(99);
          }
          expect(new Set(targets.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)).size).toBeGreaterThan(1);
        }
      }
    }
  });

  it("resolves rotate support toward the nearest bombsite", () => {
    for (const map of MAPS) {
      const a = MAP_DATA[map].sites.A;
      const b = MAP_DATA[map].sites.B;
      const targetFromA = calculateSupportMovementTarget(map, "CT", "rotate", 0, [a[0], a[1]]);
      const targetFromB = calculateSupportMovementTarget(map, "CT", "rotate", 1, [b[0], b[1]]);
      expect(Math.hypot(targetFromA[0] - a[0], targetFromA[1] - a[1])).toBeLessThan(3);
      expect(Math.hypot(targetFromB[0] - b[0], targetFromB[1] - b[1])).toBeLessThan(3);
    }
  });

  it("detects an opponent behind the defender from individual facing angles", () => {
    const attacker = { x: 10, y: 0, facing: 0, lane: "A" as const };
    const defender = { x: -10, y: 0, facing: 180, lane: "A" as const };
    const result = calculatePositioningAdvantage(attacker, defender);
    expect(result.isBehind).toBe(true);
    expect(result.surprise).toBeGreaterThan(0);
    expect(result.distance).toBe(20);
  });

  it("does not grant a backstab advantage when the defender faces the attacker", () => {
    const attacker = { x: 10, y: 0, facing: 0, lane: "mid" as const };
    const defender = { x: 0, y: 0, facing: 0, lane: "mid" as const };
    expect(calculatePositioningAdvantage(attacker, defender).isBehind).toBe(false);
  });



  it("reduces bullet damage through penetrable materials and stops shots at resistant walls", () => {
    const from: [number, number] = [0, 0];
    const to: [number, number] = [10, 0];
    const wood = [{ from: [5, -2] as [number, number], to: [5, 2] as [number, number], height: 2, material: "wood" as const, thickness: 1 }];
    const concrete = [{ ...wood[0], material: "concrete" as const, thickness: 2 }];
    const rifle = resolveShotPenetration(from, to, 1.5, "ak47", wood);
    const stopped = resolveShotPenetration(from, to, 1.5, "glock", concrete);
    expect(rifle.penetrated).toBe(true);
    expect(rifle.wallsPenetrated).toBe(1);
    expect(rifle.damageMultiplier).toBeLessThan(1);
    expect(rifle.damageMultiplier).toBeGreaterThan(0.35);
    expect(stopped.penetrated).toBe(false);
    expect(stopped.damageMultiplier).toBe(0);
  });

  it("blocks penetration when a crossed wall has unknown height", () => {
    const unknownHeightWall = [{
      from: [5, -2] as [number, number],
      to: [5, 2] as [number, number],
      material: "wood" as const,
      thickness: 0.25,
    }];
    const result = resolveShotPenetration([0, 0], [10, 0], 1.5, "awp", unknownHeightWall);
    expect(result).toEqual({
      penetrated: false,
      damageMultiplier: 0,
      wallsPenetrated: 0,
      remainingPower: 0,
    });
  });

  it("does not charge penetration energy for cover below the shot height", () => {
    const lowWall = [{
      from: [5, -2] as [number, number],
      to: [5, 2] as [number, number],
      height: 1,
      material: "concrete" as const,
      thickness: 10,
    }];
    expect(resolveShotPenetration([0, 0], [10, 0], 1.5, "glock", lowWall))
      .toMatchObject({ penetrated: true, damageMultiplier: 1, wallsPenetrated: 0 });
  });

  it("recognises the weapon IDs actually used by the buy menu", () => {
    const wall = [{ from: [5, -2] as [number, number], to: [5, 2] as [number, number], height: 2, material: "wood" as const }];
    const from: [number, number] = [0, 0];
    const to: [number, number] = [10, 0];
    const baseline = resolveShotPenetration(from, to, 1.5, "glock", wall);
    for (const id of ["ak47", "m4", "awp", "galil", "famas", "smg", "deagle"]) {
      expect(resolveShotPenetration(from, to, 1.5, id, wall).damageMultiplier).toBeGreaterThan(baseline.damageMultiplier);
    }
    expect(resolveShotPenetration(from, to, 1.5, "awp", wall).damageMultiplier)
      .toBeGreaterThan(resolveShotPenetration(from, to, 1.5, "smg", wall).damageMultiplier);
  });

  it("accumulates energy loss across multiple penetrated surfaces", () => {
    const walls = [2, 5].map(x => ({ from: [x, -2] as [number, number], to: [x, 2] as [number, number], height: 2, material: "wood" as const }));
    const result = resolveShotPenetration([0, 0], [10, 0], 1.5, "ak47", walls);
    expect(result.penetrated).toBe(true);
    expect(result.wallsPenetrated).toBe(2);
    expect(result.damageMultiplier).toBeLessThan(resolveShotPenetration([0, 0], [10, 0], 1.5, "ak47", [walls[0]]).damageMultiplier);
  });

  it("models weapon-specific damage, hit locations and protective equipment", () => {
    expect(calculateShotDamage("ak47", "head")).toBe(111);
    expect(calculateShotDamage("awp", "chest")).toBe(115);
    expect(calculateShotDamage("deagle", "legs")).toBe(45);
    expect(calculateShotDamage("ak47", "chest", "kevlar")).toBe(14);
    expect(calculateShotDamage("ak47", "head", "kevlar")).toBe(111);
    expect(calculateShotDamage("ak47", "head", "helmet")).toBe(56);
    expect(calculateShotDamage("awp", "chest", "helmet")).toBe(58);
  });

  it("varies miss probability with weapon handling and player skill", () => {
    expect(calculateShotAccuracy(90, 90, "m4")).toBeGreaterThan(calculateShotAccuracy(50, 50, "m4"));
    expect(calculateShotAccuracy(70, 70, "awp")).toBeLessThan(calculateShotAccuracy(70, 70, "smg"));
    expect(calculateShotAccuracy(100, 100, "awp")).toBeLessThanOrEqual(0.92);
  });


  it("models lethal close-range C4 damage and armor mitigation", () => {
    expect(calculateBombDamage(0, false)).toBe(500);
    expect(calculateBombDamage(0, true)).toBe(250);
    expect(calculateBombDamage(1000, false)).toBe(68);
    expect(calculateBombDamage(1000, true)).toBe(34);
  });


  it("awards weapon kill bonuses to players on both teams, including the losing team", () => {
    const home = starterTeam("Home bonus").players;
    const away = starterTeam("Away bonus").players;
    const bonuses = calculateKillBonuses([...home, ...away], { [home[0].id]: 2, [away[0].id]: 1 }, { [home[0].id]: "awp", [away[0].id]: "smg" });
    expect(bonuses[home[0].id]).toBe(200);
    expect(bonuses[away[0].id]).toBe(600);
    expect(bonuses[home[1].id]).toBe(0);
  });


  it("selects round MVP from current-round impact, not cumulative career assists", () => {
    const players = starterTeam("MVP").players;
    const [igl, entry, awper] = players;
    const selected = selectRoundMvp(players, { [igl.id]: 0, [entry.id]: 1, [awper.id]: 0 }, { [igl.id]: 0, [entry.id]: 0, [awper.id]: 1 }, [igl.id, entry.id, awper.id]);
    expect(selected.id).toBe(entry.id);
  });


  it("assigns nationality metadata to generated starting-roster players", () => {
    const roster = starterTeam("Regional Test").players;
    expect(roster).toHaveLength(5);
    expect(roster.map(player => player.nationality)).toEqual(["PT", "ES", "FR", "DE", "DK"]);
  });

  it("simulates a valid MR12 match and records all rounds", () => {
    const home = starterTeam("Home");
    const away = starterTeam("Away");
    const result = simulateMatch(home, away, "Mirage");

    expect(result.rounds.length).toBeGreaterThanOrEqual(13);
    expect(result.rounds.length).toBeLessThanOrEqual(300);
    expect(result.score[0] + result.score[1]).toBe(result.rounds.length);
    expect(result.map).toBe("Mirage");
    expect(["home", "away"]).toContain(result.winner);
    expect(Object.keys(result.playerStats)).toHaveLength(10);
    expect(Object.keys(result.finalEconomy.home)).toHaveLength(5);
    expect(Object.keys(result.finalEconomy.away)).toHaveLength(5);
    expect(Object.keys(result.finalInventory.home)).toHaveLength(5);
    expect(Object.keys(result.finalInventory.away)).toHaveLength(5);
    expect(result.rounds.every(round => round.homeSurvivors >= 0 && round.homeSurvivors <= 5 && round.awaySurvivors >= 0 && round.awaySurvivors <= 5)).toBe(true);
    expect(result.rounds.every(round => round.homeSpent >= 0 && round.awaySpent >= 0)).toBe(true);
    expect(result.rounds.every(round => round.homeBank >= 0 && round.awayBank >= 0)).toBe(true);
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

  it("accepts an explicit eco strategy and returns a complete economy ledger", () => {
    const result = simulateMatch(starterTeam("Home"), starterTeam("Away"), "Nuke", "eco");
    expect(result.map).toBe("Nuke");
    expect(result.rounds.length).toBeGreaterThan(0);
    expect(result.finalEconomy.home).toBeDefined();
  });

  it("runs full eco without purchasing any equipment in any round", () => {
    const result = simulateMatch(starterTeam("Home"), starterTeam("Away"), "Mirage", "full-eco");
    expect(result.rounds.length).toBeGreaterThan(0);
    expect(result.rounds.every(round => round.homeSpent === 0)).toBe(true);
  });

  it("applies an individual full-eco plan to only the selected round", () => {
    const result = simulateMatch(starterTeam("Home"), starterTeam("Away"), "Mirage", "full", {}, undefined, { 1: { buyStrategy: "full-eco" } });
    expect(result.rounds[0].homeSpent).toBe(0);
    expect(result.rounds[0].tacticalPlan).toContain("Compra full-eco");
    expect(result.rounds.slice(1).some(round => round.homeSpent > 0)).toBe(true);
  });


  it("pauses before each round and accepts the strategy chosen live", () => {
    const flow = simulateMatchFlow(starterTeam("Home"), starterTeam("Away"), "Mirage", "full");
    const prompt = flow.next();
    expect(prompt.done).toBe(false);
    expect(prompt.value).toMatchObject({ type: "choose", phase: "start", round: 1 });
    const { step: midRound, frames: openingFrames } = nextVisibleDecisionOrRound(flow, { buyStrategy: "full-eco", approach: "rush-a" });
    expect(openingFrames.length).toBeGreaterThan(0);
    expect(openingFrames[0].players).toHaveLength(10);
    expect(openingFrames[0].players.every(player => player.x >= 0 && player.x <= 100 && player.y >= 0 && player.y <= 100)).toBe(true);
    expect(midRound.done).toBe(false);
    expect(midRound.value).toMatchObject({ type: "choose", phase: "mid", round: 1, context: { bombStatus: "not-planted" } });
    if (!midRound.done && midRound.value.type === "choose" && midRound.value.phase === "mid") {
      expect(["contact", "utility", "information"]).toContain(midRound.value.context?.event);
      expect(["A", "B", "mid"]).toContain(midRound.value.context?.location);
      expect(midRound.value.context?.timeRemainingSeconds).toBeGreaterThan(0);
      expect(midRound.value.context?.friendlyAliveEstimate).toBeGreaterThanOrEqual(4);
      expect(midRound.value.context?.friendlyAliveEstimate).toBeLessThanOrEqual(5);
      expect(midRound.value.context?.enemiesSpotted).toBeGreaterThanOrEqual(0);
      expect(midRound.value.context?.enemiesSpotted).toBeLessThanOrEqual(3);
      expect(midRound.value.context?.utilityChargesRemaining).toBeGreaterThanOrEqual(0);
      expect(midRound.value.context?.utilityChargesRemaining).toBeLessThanOrEqual(5);
    }
    let firstRound = nextVisibleDecisionOrRound(flow, { midRoundApproach: "rotate-b" }).step;
    if (!firstRound.done && firstRound.value.type === "choose" && firstRound.value.phase === "afterplant") {
      firstRound = nextVisibleDecisionOrRound(flow, { postPlantAction: "retake" }).step;
    }
    if (!firstRound.done && firstRound.value.type === "choose" && firstRound.value.phase === "round-end") {
      firstRound = nextVisibleDecisionOrRound(flow, { endRoundAction: "save-equipment" }).step;
    }
    expect(firstRound.done).toBe(false);
    expect(firstRound.value).toMatchObject({ type: "round", log: { round: 1, homeSpent: 0 } });
    const roundLog = "type" in firstRound.value && firstRound.value.type === "round" ? firstRound.value.log : undefined;
    expect(roundLog?.tacticalPlan).toContain("Meio: Rodar para o site B");
    expect(roundLog?.midRoundContext?.bombStatus).toBe("not-planted");
    const nextPrompt = nextVisibleDecisionOrRound(flow).step;
    expect(nextPrompt.done).toBe(false);
    expect(nextPrompt.value).toMatchObject({ type: "choose", phase: "start", round: 2 });
  });

  it("emits live 2D movement, grenade flight and utility-effect frames between coach decisions", () => {
    const flow = simulateMatchFlow(starterTeam("Replay Home"), starterTeam("Replay Away"), "Mirage", "full");
    const start = flow.next();
    expect(start.done).toBe(false);
    expect(start.value).toMatchObject({ type: "choose", phase: "start" });
    const opening = nextVisibleDecisionOrRound(flow, { approach: "rush-a", buyStrategy: "full" });
    expect(opening.step.done).toBe(false);
    expect(opening.step.value).toMatchObject({ type: "choose", phase: "mid" });
    expect(opening.frames.length).toBeGreaterThanOrEqual(5);
    expect(opening.frames.every(frame => frame.players.length === 10)).toBe(true);
    expect(opening.frames.every(frame => frame.players.every(player => Number.isFinite(player.facing) && player.facing >= 0 && player.facing < 360))).toBe(true);
    expect(opening.frames.some(frame => frame.players.some(player => Math.abs(player.facing) > 0.01))).toBe(true);
    const continuation = nextVisibleDecisionOrRound(flow, { midRoundApproach: "rotate-b" });
    expect(continuation.frames.some(frame => (frame.projectiles?.length ?? 0) > 0)).toBe(true);
    expect(continuation.frames.some(frame => (frame.effects?.length ?? 0) > 0)).toBe(true);
    expect(continuation.frames.some(frame => frame.message.toLowerCase().includes("decisão do treinador"))).toBe(true);
  });

  it("animates player approach before each duel instead of teleporting to combat positions", () => {
    let observed = false;
    for (let attempt = 0; attempt < 30 && !observed; attempt++) {
      const flow = simulateMatchFlow(starterTeam("Continuous movement home " + attempt), starterTeam("Continuous movement away " + attempt), "Mirage", "full-eco");
      flow.next();
      const opening = nextVisibleDecisionOrRound(flow, { approach: "rush-a" });
      if (opening.step.done || opening.step.value.type !== "choose" || opening.step.value.phase !== "mid") continue;
      const afterMid = nextVisibleDecisionOrRound(flow, { midRoundApproach: "late-a" });
      if (afterMid.step.done) continue;
      let decision = afterMid.step;
      if (decision.value.type === "choose" && decision.value.phase === "afterplant") {
        const combat = nextVisibleDecisionOrRound(flow, { postPlantAction: "retake" });
        const approachFrames = combat.frames.filter(frame => frame.message.includes("aproximam-se do confronto"));
        if (approachFrames.length >= 2) {
          const first = approachFrames[0];
          const second = approachFrames[1];
          expect(first.players).toHaveLength(10);
          expect(second.players).toHaveLength(10);
          expect(first.elapsedSeconds).toBeLessThan(second.elapsedSeconds);
          expect(first.players.some((player, index) => Math.hypot(player.x - second.players[index].x, player.y - second.players[index].y) > 0.01)).toBe(true);
          const shotFrame = combat.frames.find(frame => frame.shot);
          expect(shotFrame).toBeDefined();
          if (shotFrame?.shot) {
            const attacker = shotFrame.players.find(player => player.id === shotFrame.shot?.attackerId);
            const victim = shotFrame.players.find(player => player.id === shotFrame.shot?.victimId);
            expect(attacker).toBeDefined();
            expect(victim).toBeDefined();
            expect(Math.hypot((attacker?.x ?? 0) - shotFrame.shot.from[0], (attacker?.y ?? 0) - shotFrame.shot.from[1])).toBeLessThan(0.001);
            expect(Math.hypot((victim?.x ?? 0) - shotFrame.shot.to[0], (victim?.y ?? 0) - shotFrame.shot.to[1])).toBeLessThan(0.001);
          }
          observed = true;
        }
      }
    }
    expect(observed).toBe(true);
  });

  it("keeps every visual frame in strictly increasing round time", () => {
    let observed = false;
    for (let attempt = 0; attempt < 30 && !observed; attempt++) {
      const flow = simulateMatchFlow(
        starterTeam("Timeline home " + attempt),
        starterTeam("Timeline away " + attempt),
        "Mirage",
        "full-eco",
      );
      const elapsed: number[] = [];
      let step = flow.next();
      while (!step.done && step.value.type !== "round") {
        if (step.value.type === "visual") {
          elapsed.push(step.value.frame.elapsedSeconds);
          step = flow.next();
          continue;
        }
        const plan: import("./engine").RoundPlan =
          step.value.phase === "start" ? { approach: "rush-a" } :
          step.value.phase === "mid" ? { midRoundApproach: "late-a" } :
          step.value.phase === "afterplant" ? { postPlantAction: "retake" } :
          step.value.phase === "failed-entry" ? { failedEntryAction: "recover-bomb" } :
          { endRoundAction: "save-equipment" };
        step = flow.next(plan);
      }
      if (elapsed.length > 0) {
        expect(elapsed.every((time, index) => index === 0 || time > elapsed[index - 1])).toBe(true);
        observed = true;
      }
    }
    expect(observed).toBe(true);
  });

  it("animates CT retake and save movement after the post-plant decision", () => {
    let observed = false;
    for (let attempt = 0; attempt < 30 && !observed; attempt++) {
      const flow = simulateMatchFlow(starterTeam("Postplant replay home " + attempt), starterTeam("Postplant replay away " + attempt), "Mirage", "full-eco");
      flow.next();
      const opening = nextVisibleDecisionOrRound(flow, { approach: "rush-a" });
      if (opening.step.done || opening.step.value.type !== "choose" || opening.step.value.phase !== "mid") continue;
      const afterMid = nextVisibleDecisionOrRound(flow, { midRoundApproach: "late-a" });
      if (afterMid.step.done || afterMid.step.value.type !== "choose" || afterMid.step.value.phase !== "afterplant") continue;
      const lastPlantFrame = afterMid.frames[afterMid.frames.length - 1];
      const before = lastPlantFrame?.players.filter(player => player.side === "CT") ?? [];
      const afterChoice = nextVisibleDecisionOrRound(flow, { postPlantAction: "retake" });
      expect(afterChoice.frames.some(frame => frame.message.includes("CT iniciam a rotação para retake"))).toBe(true);
      const retakeFrame = afterChoice.frames.find(frame => frame.message.includes("CT iniciam a rotação para retake"));
      expect(retakeFrame?.players.filter(player => player.side === "CT")).toHaveLength(5);
      if (before.length === 5 && retakeFrame) {
        expect(retakeFrame.players.filter(player => player.side === "CT").some((player, index) => Math.hypot(player.x - before[index].x, player.y - before[index].y) > 0.1)).toBe(true);
      }
      observed = true;
    }
    expect(observed).toBe(true);
  });

  it("offers Retake or Save only after a CT-side plant and records the post-plant choice", () => {
    let observed = false;
    for (let attempt = 0; attempt < 20 && !observed; attempt++) {
      const flow = simulateMatchFlow(starterTeam("Postplant Home " + attempt), starterTeam("Postplant Away " + attempt), "Mirage", "full-eco");
      let step = flow.next();
      while (!step.done) {
        if (step.value.type === "choose" && step.value.phase === "afterplant") {
          observed = true;
          expect(step.value.side).toBe("CT");
          expect(step.value.context).toMatchObject({ bombStatus: "planted", bombTimerSeconds: 40 });
          step = nextVisibleDecisionOrRound(flow, { postPlantAction: "save" }).step;
          expect(step.done).toBe(false);
          expect(step.value).toMatchObject({ type: "choose", phase: "round-end" });
          step = flow.next({ endRoundAction: "save-equipment" });
          expect(step.done).toBe(false);
          expect(step.value).toMatchObject({ type: "round", log: { tacticalPlan: expect.stringContaining("Pós-plant CT: Save") } });
          break;
        }
        step = flow.next({});
      }
    }
    expect(observed).toBe(true);
  });

  it("offers T-side failed-entry recovery only without a plant and matches choices to bomb possession", () => {
    let observed = false;
    for (let attempt = 0; attempt < 30 && !observed; attempt++) {
      const flow = simulateMatchFlow(starterTeam("Failed entry Home " + attempt), starterTeam("Failed entry Away " + attempt), "Mirage", "full-eco");
      let step = flow.next();
      while (!step.done) {
        if (step.value.type === "choose" && step.value.phase === "failed-entry") {
          observed = true;
          expect(step.value.side).toBe("T");
          expect(step.value.context.bombStatus).toBe("not-planted");
          expect(["T-carrier", "contested", "CT-controlled"]).toContain(step.value.context.bombLocation);
          expect(step.value.context.bombPossession).toBe(step.value.context.bombLocation === "T-carrier");
          const choice = step.value.context.bombPossession ? "fake-rotation" : "fight-for-bomb";
          step = nextVisibleDecisionOrRound(flow, { failedEntryAction: choice }).step;
          expect(step.done).toBe(false);
          expect(step.value).toMatchObject({ type: "choose", phase: "round-end" });
          step = flow.next({ endRoundAction: "save-equipment" });
          expect(step.done).toBe(false);
          expect(step.value).toMatchObject({ type: "round", log: { tacticalPlan: expect.stringContaining("Sem plant:") } });
          break;
        }
        step = flow.next({});
      }
    }
    expect(observed).toBe(true);
  });


  it("pauses at round end and records weapon recovery or equipment preservation", () => {
    let observed = false;
    for (let attempt = 0; attempt < 20 && !observed; attempt++) {
      const flow = simulateMatchFlow(starterTeam(`Round-end Home ${attempt}`), starterTeam(`Round-end Away ${attempt}`), "Mirage", "full-eco");
      let step = flow.next();
      while (!step.done) {
        if (step.value.type === "choose" && step.value.phase === "round-end") {
          observed = true;
          expect(step.value.context.homeSurvivors).toBeGreaterThanOrEqual(0);
          expect(step.value.context.awaySurvivors).toBeGreaterThanOrEqual(0);
          step = flow.next({ endRoundAction: "hunt-weapons" });
          expect(step.done).toBe(false);
          expect(step.value).toMatchObject({ type: "round", log: { endRound: { action: "hunt-weapons" } } });
          break;
        }
        step = flow.next({});
      }
    }
    expect(observed).toBe(true);
  });

  it("only offers CT exit interception when T are retreating before a planted bomb explodes", () => {
    let observed = false;
    for (let attempt = 0; attempt < 60 && !observed; attempt++) {
      const flow = simulateMatchFlow(starterTeam(`Exit CT ${attempt}`), starterTeam(`Exit T ${attempt}`), "Mirage", "full-eco");
      let step = flow.next();
      while (!step.done) {
        if (step.value.type === "choose" && step.value.phase === "round-end" && step.value.side === "CT") {
          if (step.value.context.homeSurvivors === 0) {
            expect(step.value.context.canInterceptExit).toBe(false);
          }
          if (step.value.context.canInterceptExit) {
            observed = true;
            step = flow.next({ endRoundAction: "intercept-exit" });
            expect(step.done).toBe(false);
            expect(step.value).toMatchObject({ type: "round", log: { endRound: { action: "intercept-exit" } } });
            if (!step.done && step.value.type === "round") {
              expect(step.value.log.endRound?.exitKills).toBeGreaterThanOrEqual(0);
              expect(step.value.log.endRound?.exitKills).toBeLessThanOrEqual(1);
            }
            break;
          }
        }
        step = flow.next({});
      }
    }
    expect(observed).toBe(true);
  });

  it("records bomb site, C4 timer, defuse timing and explosion damage", () => {
    const results = Array.from({ length: 8 }, (_, index) =>
      simulateMatch(starterTeam(`Home bomb ${index}`), starterTeam(`Away bomb ${index}`), "Mirage")
    );
    const bombRounds = results.flatMap(result => result.rounds).filter(round => round.bomb);
    expect(bombRounds.length).toBeGreaterThan(0);
    for (const round of bombRounds) {
      expect(["A", "B"]).toContain(round.bomb?.site);
      expect(round.bomb?.timerSeconds).toBe(40);
      expect(round.bomb?.plantSeconds).toBe(3.2);
      if (round.bomb?.outcome === "exploded") {
        expect(Object.values(round.bomb.damageByPlayer).some(damage => damage > 0)).toBe(true);
      } else {
        expect([5, 10]).toContain(round.bomb?.defuseSeconds);
        expect(Object.keys(round.bomb?.damageByPlayer ?? {})).toHaveLength(0);
      }
    }
    const totalBombDamage = results.flatMap(result => Object.values(result.playerStats))
      .reduce((sum, stats) => sum + (stats.bombDamage ?? 0), 0);
    expect(totalBombDamage).toBeGreaterThan(0);
  });

  it("applies the selected map route to the individual round and records its call", () => {
    const result = simulateMatch(starterTeam("Home"), starterTeam("Away"), "Mirage", "full", {}, undefined, {
      1: { approach: "mid-control" },
    });
    expect(result.rounds[0].tacticalPlan).toContain("Garantir domínio do meio");
  });

  it("uses map-specific tactical fit and supports CT mid control", () => {
    const players = starterTeam("Home").players;
    expect(roundApproachEdge("rush-mid", "Dust II", "T", players)).toBeGreaterThan(roundApproachEdge("rush-mid", "Nuke", "T", players));
    expect(roundApproachEdge("mid-control", "Mirage", "CT", players)).toBeGreaterThan(0);
    expect(roundApproachEdge("stack-a", "Mirage", "T", players)).toBe(0);
  });

  it("reduces the value of a repeated call as the opponent reads the pattern", () => {
    const players = starterTeam("Home").players;
    expect(roundApproachEdge("rush-mid", "Dust II", "T", players, 2))
      .toBeLessThan(roundApproachEdge("rush-mid", "Dust II", "T", players, 0));
  });

  it("records the expanded defensive and late-round calls in the round report", () => {
    const defensive = simulateMatch(starterTeam("Home"), starterTeam("Away"), "Inferno", "full", {}, undefined, {
      1: { approach: "crossfire-a" },
    });
    const lateExecute = simulateMatch(starterTeam("Home"), starterTeam("Away"), "Mirage", "full", {}, undefined, {
      1: { approach: "late-a" },
    });
    expect(defensive.rounds[0].tacticalPlan).toContain("Crossfire A");
    expect(lateExecute.rounds[0].tacticalPlan).toContain("Execução tardia A");
  });

  it("reports when the opponent starts reading a repeated approach", () => {
    const result = simulateMatch(starterTeam("Home"), starterTeam("Away"), "Mirage", "full", {}, undefined, {
      1: { approach: "stack-a" },
      2: { approach: "stack-a" },
    });
    expect(result.rounds[0].tacticalPlan).not.toContain("Adversário a adaptar-se");
    expect(result.rounds[1].tacticalPlan).toContain("Adversário a adaptar-se");
  });

  it("models eliminations on both teams and derives survivors from actual deaths", () => {
    const result = simulateMatch(starterTeam("Home"), starterTeam("Away"), "Mirage");
    const totalKills = Object.values(result.playerStats).reduce((sum, player) => sum + player.kills, 0);
    const totalDeaths = Object.values(result.playerStats).reduce((sum, player) => sum + player.deaths, 0);
    const bombEliminations = result.rounds.reduce((sum, round) => sum + (round.bomb?.eliminatedPlayers?.length ?? 0), 0);
    expect(totalKills + bombEliminations).toBe(totalDeaths);
    expect(result.rounds.every(round => {
      const winnerSurvivors = round.winner === "home" ? round.homeSurvivors : round.awaySurvivors;
      const loserSurvivors = round.winner === "home" ? round.awaySurvivors : round.homeSurvivors;
      return winnerSurvivors >= 0 && winnerSurvivors <= 5 && loserSurvivors >= 0 && loserSurvivors <= 5;
    })).toBe(true);
  });

  it("never leaves a professional map tied after overtime", () => {
    for (let index = 0; index < 20; index++) {
      const result = simulateMatch(starterTeam(`Home ${index}`), starterTeam(`Away ${index}`), "Inferno");
      expect(result.winner).not.toBe("draw");
      expect(result.score[0]).not.toBe(result.score[1]);
      if (result.overtimeCount > 0) {
        expect(result.score[0] + result.score[1]).toBeGreaterThanOrEqual(25);
      }
    }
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

  it("carries each team's money through halftime while resetting equipment", () => {
    const result = simulateMatch(starterTeam("Home"), starterTeam("Away"), "Mirage", "full-eco");
    const halftime = result.rounds[11];
    const secondHalf = result.rounds[12];
    expect(halftime.round).toBe(12);
    expect(secondHalf.round).toBe(13);
    expect(halftime.homeBank).toBe(80000);
    expect(secondHalf.homeBank).toBe(80000);
    expect(halftime.awayBank).toBeGreaterThanOrEqual(0);
    expect(secondHalf.awayBank).toBeGreaterThanOrEqual(0);
  });
});

describe("vida persistente durante a ronda", () => {
  it("acumula dano de confrontos sucessivos sem restaurar os 100 HP", () => {
    const first = applyHealthDamage(100, 34);
    expect(first).toEqual({ health: 66, lethal: false });
    const second = applyHealthDamage(first.health, 42);
    expect(second).toEqual({ health: 24, lethal: false });
    const third = applyHealthDamage(second.health, 30);
    expect(third).toEqual({ health: 0, lethal: true });
  });

  it("ignora dano negativo e limita a vida ao intervalo válido", () => {
    expect(applyHealthDamage(55, -20)).toEqual({ health: 55, lethal: false });
    expect(applyHealthDamage(140, 10)).toEqual({ health: 90, lethal: false });
    expect(applyHealthDamage(-10, 0)).toEqual({ health: 0, lethal: true });
  });
});

describe("recuperação de mobilidade após dano", () => {
  it("mantém a penalização durante a janela de recuperação e restaura-a depois", () => {
    const injured = { multiplier: 0.72, untilTick: 40 };
    expect(activeMobilityMultiplier(injured, 20)).toBe(0.72);
    expect(activeMobilityMultiplier(injured, 40)).toBe(0.72);
    expect(activeMobilityMultiplier(injured, 41)).toBe(1);
  });

  it("reintegra a mobilidade recuperada na precisão dos disparos", () => {
    const injured = { multiplier: 0.72, untilTick: 40 };
    const accuracyAtImpact = (tick: number) => calculateEffectiveShotAccuracy(
      80, 80, "ak47", "stationary", 10, 0, 1, 0,
      activeMobilityMultiplier(injured, tick),
    );
    const healthyAccuracy = calculateEffectiveShotAccuracy(80, 80, "ak47", "stationary", 10, 0);
    expect(accuracyAtImpact(20)).toBeCloseTo(healthyAccuracy * 0.72, 5);
    expect(accuracyAtImpact(40)).toBeCloseTo(healthyAccuracy * 0.72, 5);
    expect(accuracyAtImpact(41)).toBeCloseTo(healthyAccuracy, 5);
  });

  it("limita multiplicadores de mobilidade a valores válidos", () => {
    expect(activeMobilityMultiplier({ multiplier: 1.4, untilTick: 10 }, 10)).toBe(1);
    expect(activeMobilityMultiplier({ multiplier: -0.5, untilTick: 10 }, 10)).toBe(0);
  });

  it("mede a recuperação em segundos simulados, não em quantidade de disparos", () => {
    const afterImpact = applyMobilityImpact({ multiplier: 1, untilTick: -1 }, 40, 90);
    expect(activeMobilityMultiplier(afterImpact, 92)).toBeCloseTo(0.888, 3);
    expect(activeMobilityMultiplier(afterImpact, 126)).toBeCloseTo(0.888, 3);
    expect(activeMobilityMultiplier(afterImpact, 127)).toBe(1);
  });

  it("acumula impactos e prolonga a recuperação sem recuperar de estados expirados", () => {
    const firstImpact = applyMobilityImpact({ multiplier: 1, untilTick: -1 }, 30, 10);
    expect(firstImpact.multiplier).toBeCloseTo(0.916, 3);
    expect(firstImpact.untilTick).toBe(46);

    const secondImpact = applyMobilityImpact(firstImpact, 60, 20);
    expect(secondImpact.multiplier).toBeCloseTo(0.832, 3);
    expect(secondImpact.untilTick).toBe(56);

    const recovered = applyMobilityImpact(secondImpact, 40, 60);
    expect(recovered.multiplier).toBeCloseTo(0.888, 3);
    expect(recovered.untilTick).toBe(96);
  });

  it("ignora impactos ligeiros e não cria uma janela negativa", () => {
    const state = { multiplier: 0.9, untilTick: 30 };
    expect(applyMobilityImpact(state, 7, 10)).toBe(state);
    const noRecoveryWindow = applyMobilityImpact({ multiplier: 1, untilTick: -1 }, 20, 10, -5);
    expect(noRecoveryWindow.multiplier).toBeCloseTo(0.944, 5);
    expect(noRecoveryWindow.untilTick).toBe(10);
  });
});

describe("ordens táticas adicionais", () => {
  it("reconhece rotação de site e save como decisões de ronda", () => {
    const team = starterTeam("Tactical");
    expect(roundApproachEdge("rotate-a", "Mirage", "CT", team.players)).toBeGreaterThan(0);
    expect(roundApproachEdge("rotate-b", "Mirage", "T", team.players)).toBeGreaterThan(0);
    expect(roundApproachEdge("save", "Mirage", "CT", team.players)).toBeGreaterThan(0);
    expect(roundApproachEdge("save", "Mirage", "T", team.players)).toBeGreaterThan(0);
  });

  it("mantém retake disponível apenas para o lado CT", () => {
    const team = starterTeam("Retake");
    expect(roundApproachEdge("retake", "Mirage", "CT", team.players)).toBe(0);
    expect(roundApproachEdge("retake", "Mirage", "T", team.players, 0, "post-plant")).toBe(0);
    expect(roundApproachEdge("retake", "Mirage", "CT", team.players, 0, "post-plant")).toBeGreaterThan(0);
  });
});
