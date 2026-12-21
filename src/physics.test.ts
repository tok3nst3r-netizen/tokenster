import { describe, expect, it } from "vitest";
import { applyMobilityImpact, calculateFallDamage, CS2_COMPETITIVE_MOVEMENT, CS2_PLAYER_HULL, createMapMovementEnvironment, getActiveMapObjects, movementSpeed, stepMovement, traceProjectile, traceVisibility, type MovementState } from "./physics";

const still: MovementState = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true };

describe("CS2 fixed-tick movement foundation", () => {
  it("uses a 64 Hz simulation step and accelerates deterministically", () => {
    expect(CS2_COMPETITIVE_MOVEMENT.tickRate).toBe(64);
    const one = stepMovement(still, { forward: 1 });
    const two = stepMovement(one, { forward: 1 });
    expect(two.x).toBeGreaterThan(one.x);
    expect(two.vx).toBeGreaterThan(one.vx);
  });

  it("applies walk and crouch speed multipliers", () => {
    const run = stepMovement(still, { forward: 1 });
    const walk = stepMovement(still, { forward: 1, walk: true });
    const crouch = stepMovement(still, { forward: 1, crouch: true });
    expect(walk.vx).toBeCloseTo(run.vx * CS2_COMPETITIVE_MOVEMENT.walkMultiplier);
    expect(crouch.vx).toBeCloseTo(run.vx * CS2_COMPETITIVE_MOVEMENT.crouchMultiplier);
  });

  it("jumps, applies gravity and lands on the map floor", () => {
    const first = stepMovement(still, { jump: true }, 215, undefined, { groundHeight: () => 0 });
    expect(first.grounded).toBe(false);
    expect(first.vz).toBeGreaterThan(0);
    let state = first;
    for (let i = 0; i < 100; i++) state = stepMovement(state, {}, 215, undefined, { groundHeight: () => 0 });
    expect(state.grounded).toBe(true);
    expect(state.z).toBe(0);
    expect(state.vz).toBe(0);
  });

  it("keeps a grounded player attached to a gently rising ramp", () => {
    const rampEnvironment = {
      groundHeight: (x: number) => x * 0.1,
    };
    const onRamp = stepMovement(
      { ...still, vx: 100, grounded: true },
      { forward: 1 },
      215,
      undefined,
      rampEnvironment,
    );
    expect(onRamp.grounded).toBe(true);
    expect(onRamp.z).toBeGreaterThan(0);
    expect(onRamp.z).toBeCloseTo(onRamp.x * 0.1);
  });

  it("respects map collision callback and cancels blocked horizontal movement", () => {
    const next = stepMovement(still, { forward: 1 }, 215, undefined, { isBlocked: () => true });
    expect(next.x).toBe(0);
    expect(next.y).toBe(0);
    expect(next.vx).toBe(0);
  });

  it("reports 3D speed including vertical movement", () => {
    expect(movementSpeed({ ...still, vx: 3, vy: 4, vz: 12 })).toBe(13);
  });
});


describe("map geometry and visibility", () => {
  const geometry = {
    id: "test-map",
    walls: [{ start: { x: 5, y: -5, z: 0 }, end: { x: 5, y: 5, z: 0 }, bottom: 0, top: 100 }],
    floorHeight: () => 0,
  };

  it("blocks sight when a vertical wall intersects the ray at player height", () => {
    expect(traceVisibility({ x: 0, y: 0, z: 64 }, { x: 10, y: 0, z: 64 }, geometry).blockedBy).toBe("wall");
  });

  it("allows sight above a wall when the ray clears its top", () => {
    expect(traceVisibility({ x: 0, y: 0, z: 120 }, { x: 10, y: 0, z: 120 }, geometry).visible).toBe(true);
  });

  it("blocks sight through active smoke and ignores expired smoke", () => {
    const smoke = { center: { x: 5, y: 0, z: 64 }, radius: 3, bottom: 0, top: 120, expiresAtTick: 100 };
    const from = { x: 0, y: 0, z: 64 }, to = { x: 10, y: 0, z: 64 };
    expect(traceVisibility(from, to, { walls: [] }, [smoke], 10).blockedBy).toBe("smoke");
    expect(traceVisibility(from, to, { walls: [] }, [smoke], 100).visible).toBe(true);
  });

  it("blocks movement when the player's hull would overlap a wall before the center reaches it", () => {
    const thinWall = {
      id: "hull-wall",
      walls: [{ start: { x: 100, y: -100, z: 0 }, end: { x: 100, y: 100, z: 0 }, bottom: 0, top: 100 }],
      floorHeight: () => 0,
    };
    const env = createMapMovementEnvironment(thinWall);
    expect(CS2_PLAYER_HULL.radius).toBeGreaterThan(0);
    expect(env.isBlocked?.(
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
    )).toBe(false);
    expect(env.isBlocked?.(
      { x: 0, y: 0, z: 0 },
      { x: 84, y: 0, z: 0 },
    )).toBe(true);
    expect(env.isBlocked?.(
      { x: 0, y: 0, z: 110 },
      { x: 84, y: 0, z: 110 },
    )).toBe(false);
  });

  it("prevents a player crossing a wall supplied by map geometry", () => {
    const env = createMapMovementEnvironment(geometry, undefined, { radius: 0, height: 72 });
    const state = { ...still, x: 4, vx: 1000, grounded: false };
    const moved = stepMovement(state, { forward: 1 }, 215, undefined, env);
    expect(moved.x).toBe(4);
    expect(moved.vx).toBe(0);
  });
});


describe("map props, cover and projectile interaction", () => {
  const crate = {
    id: "crate-a", kind: "crate" as const,
    min: { x: 4, y: -1, z: 0 }, max: { x: 6, y: 1, z: 80 },
    material: "wood" as const, blocksMovement: true, blocksVision: true,
    bulletResistance: 0.2, destructible: true, health: 100,
  };

  it("blocks movement and line of sight behind a solid crate", () => {
    const geometry = { id: "cover-test", walls: [], objects: [crate], floorHeight: () => 0 };
    const env = createMapMovementEnvironment(geometry, undefined, { radius: 0, height: 0 });
    const moved = stepMovement({ ...still, x: 3.9, vx: 1000, grounded: true }, { forward: 1 }, 215, undefined, { ...env, groundHeight: () => 0 });
    expect(moved.x).toBe(3.9);
    expect(traceVisibility({ x: 0, y: 0, z: 40 }, { x: 10, y: 0, z: 40 }, geometry).visible).toBe(false);
  });

  it("slides along a crate instead of stopping all horizontal movement", () => {
    const geometry = { id: "slide-test", walls: [], objects: [crate], floorHeight: () => 0 };
    const env = createMapMovementEnvironment(geometry, undefined, { radius: 0, height: 72 });
    const moved = stepMovement(
      { ...still, x: 3.9, y: 0, vx: 80, vy: 100, grounded: true },
      { forward: 1, side: 1, yawDegrees: 0 },
      215,
      undefined,
      { ...env, groundHeight: () => 0 },
    );
    expect(moved.x).toBe(3.9);
    expect(moved.y).toBeGreaterThan(0);
    expect(moved.vx).toBe(0);
    expect(moved.vy).toBeGreaterThan(0);
  });

  it("lets players pass through cover after its durability reaches zero", () => {
    const geometry = { id: "destroyed-cover", walls: [], objects: [crate], floorHeight: () => 0 };
    const health = new Map([[crate.id, 0]]);
    const env = createMapMovementEnvironment(geometry, health, { radius: 0, height: 0 });
    const moved = stepMovement(
      { ...still, x: 3.9, vx: 1000, grounded: true },
      { forward: 1 },
      215,
      undefined,
      { ...env, groundHeight: () => 0 },
    );
    expect(moved.x).toBeGreaterThan(3.9);
  });

  it("restores line of sight after cover is destroyed", () => {
    const geometry = { id: "destroyed-sight", walls: [], objects: [crate], floorHeight: () => 0 };
    const health = new Map([[crate.id, 0]]);
    expect(traceVisibility(
      { x: 0, y: 0, z: 40 },
      { x: 10, y: 0, z: 40 },
      geometry,
      [],
      0,
      health,
    ).visible).toBe(true);
  });

  it("allows a projectile to penetrate a low-resistance wooden object with reduced damage", () => {
    const result = traceProjectile({ x: 0, y: 0, z: 40 }, { x: 10, y: 0, z: 40 }, [crate], 100);
    expect(result.penetrated).toBe(true);
    expect(result.blocked).toBe(false);
    expect(result.damageMultiplier).toBeGreaterThan(0);
    expect(result.damageMultiplier).toBeLessThan(1);
    expect(result.impacts[0].objectId).toBe("crate-a");
    expect(result.impacts[0].objectDamage).toBeGreaterThan(0);
  });

  it("stops a projectile at a high-resistance concrete barrier", () => {
    const barrier = { ...crate, id: "concrete", material: "concrete" as const, bulletResistance: 0.9 };
    const result = traceProjectile({ x: 0, y: 0, z: 40 }, { x: 10, y: 0, z: 40 }, [barrier], 100);
    expect(result.blocked).toBe(true);
    expect(result.penetrated).toBe(false);
    expect(result.damageMultiplier).toBe(0);
    expect(result.remainingDamage).toBe(0);
  });

 
  it("orders multiple props by distance and compounds their damage reduction", () => {
    const nearer = { ...crate, id: "near", min: { x: 2, y: -1, z: 0 }, max: { x: 3, y: 1, z: 80 } };
    const farther = { ...crate, id: "far", min: { x: 7, y: -1, z: 0 }, max: { x: 8, y: 1, z: 80 } };
    const result = traceProjectile({ x: 0, y: 0, z: 40 }, { x: 10, y: 0, z: 40 }, [farther, nearer], 100);
    expect(result.impacts.map(hit => hit.objectId)).toEqual(["near", "far"]);
    expect(result.impacts[1].damageBefore).toBeLessThan(result.impacts[0].damageBefore);
    expect(result.remainingDamage).toBeLessThan(100);
  });

  it("removes destroyed cover from subsequent map interactions", () => {
    const objects = [crate, { ...crate, id: "solid", destructible: false }];
    const health = new Map([["crate-a", 0], ["solid", Number.POSITIVE_INFINITY]]);
    const active = getActiveMapObjects(objects, health);
    expect(active.map(object => object.id)).toEqual(["solid"]);
    expect(getActiveMapObjects([crate]).map(object => object.id)).toEqual(["crate-a"]);
  });

  it("does not apply object damage when the prop is indestructible", () => {
    const solid = { ...crate, destructible: false };
    const result = traceProjectile({ x: 0, y: 0, z: 40 }, { x: 10, y: 0, z: 40 }, [solid], 100);
    expect(result.impacts[0].objectDamage).toBe(0);
  });

  it("ignores props that do not block movement or vision", () => {
    const decor = { ...crate, blocksMovement: false, blocksVision: false };
    const geometry = { id: "decor-test", walls: [], objects: [decor], floorHeight: () => 0 };
    expect(traceVisibility({ x: 0, y: 0, z: 40 }, { x: 10, y: 0, z: 40 }, geometry).visible).toBe(true);
    expect(createMapMovementEnvironment(geometry, undefined, { radius: 0, height: 0 }).isBlocked?.({ x: 0, y: 0, z: 40 }, { x: 10, y: 0, z: 40 })).toBe(false);
  });
});


describe("temporary mobility impairment after damage", () => {
  it.each(["bullet", "grenade", "fall"] as const)("reduces movement briefly after %s damage", cause => {
    const hit = applyMobilityImpact(still, cause, 55, 100);
    expect(hit.mobilityMultiplier).toBeLessThan(1);
    expect(hit.mobilityUntilTick).toBeGreaterThan(100);
    const impaired = stepMovement(hit, { forward: 1, currentTick: 100 });
    const recovered = stepMovement(hit, { forward: 1, currentTick: (hit.mobilityUntilTick ?? 100) + 1 });
    const normal = stepMovement(still, { forward: 1, currentTick: 100 });
    expect(impaired.vx).toBeLessThan(normal.vx);
    expect(recovered.vx).toBeCloseTo(normal.vx);
  });

  it("calculates fall damage and applies mobility loss on a hard landing", () => {
    expect(calculateFallDamage(400)).toBe(0);
    expect(calculateFallDamage(580)).toBe(0);
    expect(calculateFallDamage(900)).toBeGreaterThan(0);
    expect(calculateFallDamage(Number.NaN)).toBe(0);
    expect(calculateFallDamage(Number.POSITIVE_INFINITY)).toBe(0);
    expect(calculateFallDamage(10000)).toBe(100);
    const falling: MovementState = { ...still, z: 1, vz: -900, grounded: false };
    const landed = stepMovement(falling, { currentTick: 250 }, 215, undefined, { groundHeight: () => 0 });
    expect(landed.grounded).toBe(true);
    expect(landed.mobilityMultiplier).toBeLessThan(1);
    expect(landed.mobilityUntilTick).toBeGreaterThan(250);
  });

  it("does not impair mobility for negligible damage", () => {
    expect(applyMobilityImpact(still, "bullet", 5, 10)).toEqual(still);
  });

  it("keeps the stronger impairment when impacts overlap", () => {
    const first = applyMobilityImpact(still, "bullet", 25, 10);
    const second = applyMobilityImpact(first, "fall", 80, 15);
    expect(second.mobilityMultiplier).toBeLessThan(first.mobilityMultiplier ?? 1);
    expect(second.mobilityUntilTick).toBeGreaterThan(first.mobilityUntilTick ?? 0);
  });
});
