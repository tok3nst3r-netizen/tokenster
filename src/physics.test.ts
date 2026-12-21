import { describe, expect, it } from "vitest";
import { CS2_COMPETITIVE_MOVEMENT, movementSpeed, stepMovement, type MovementState } from "./physics";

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

  it("blocks sight when a vertical wall intersects the ray at player height", async () => {
    const { traceVisibility } = await import("./physics");
    expect(traceVisibility({ x: 0, y: 0, z: 64 }, { x: 10, y: 0, z: 64 }, geometry).blockedBy).toBe("wall");
  });

  it("allows sight above a wall when the ray clears its top", async () => {
    const { traceVisibility } = await import("./physics");
    expect(traceVisibility({ x: 0, y: 0, z: 120 }, { x: 10, y: 0, z: 120 }, geometry).visible).toBe(true);
  });

  it("blocks sight through active smoke and ignores expired smoke", async () => {
    const { traceVisibility } = await import("./physics");
    const smoke = { center: { x: 5, y: 0, z: 64 }, radius: 3, bottom: 0, top: 120, expiresAtTick: 100 };
    const from = { x: 0, y: 0, z: 64 }, to = { x: 10, y: 0, z: 64 };
    expect(traceVisibility(from, to, { walls: [] }, [smoke], 10).blockedBy).toBe("smoke");
    expect(traceVisibility(from, to, { walls: [] }, [smoke], 100).visible).toBe(true);
  });

  it("connects map wall geometry to movement collision", () => {
    const { createMapMovementEnvironment } = require("./physics") as typeof import("./physics");
    const env = createMapMovementEnvironment(geometry);
    const moved = stepMovement(still, { forward: 1 }, 215, undefined, env);
    expect(moved.x).toBeGreaterThan(0);
  });
});
