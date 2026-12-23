import { describe, expect, it } from "vitest";
import { getMapCollisionWalls, getMapCollisionWallsFromDataset, getMapGeometryStatus, PLAYABLE_MAP_IDS, validateMapGeometryDataset, type MapGeometryDataset } from "./mapGeometry";

const sample: MapGeometryDataset = {
  map: "Mirage",
  source: "traced collision export: test fixture",
  sourceLicense: "MIT",
  coordinateSpace: "normalized-0-100",
  status: "partial",
  walls: [{
    from: [10, 20], to: [30, 20], height: 3.5,
    material: "concrete", thickness: 1.2,
  }],
};

describe("map collision geometry import contract", () => {
  it("accepts sourced, bounded wall segments with physical properties", () => {
    expect(validateMapGeometryDataset(sample)).toEqual({ valid: true, errors: [] });
  });

  it("rejects sparse wall arrays instead of silently skipping missing entries", () => {
    const sparseWalls = new Array(2) as MapGeometryDataset["walls"];
    sparseWalls[1] = sample.walls[0];
    const result = validateMapGeometryDataset({ ...sample, walls: sparseWalls });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Wall 0: missing wall entry.");
    expect(getMapCollisionWallsFromDataset("Mirage", {
      ...sample, walls: sparseWalls,
    })).toEqual([]);
  });

  it("rejects malformed external payloads without throwing", () => {
    expect(validateMapGeometryDataset(null).valid).toBe(false);
    expect(validateMapGeometryDataset({ ...sample, walls: undefined }).valid).toBe(false);
    expect(validateMapGeometryDataset({
      ...sample,
      walls: [{ from: [10], to: [20, 20], height: 2, material: "concrete", thickness: 1 }],
    }).valid).toBe(false);
    expect(() => getMapCollisionWallsFromDataset(
      "Mirage",
      { ...sample, source: null } as unknown as MapGeometryDataset,
    )).not.toThrow();
    expect(getMapCollisionWallsFromDataset(
      "Mirage",
      { ...sample, source: null } as unknown as MapGeometryDataset,
    )).toEqual([]);
  });

  it("rejects incomplete provenance and invalid physical dimensions", () => {
    const invalid: MapGeometryDataset = {
      ...sample, source: "", sourceLicense: "",
      walls: [{ ...sample.walls[0], to: [130, 20], height: 0, thickness: -1 }],
    };
    const result = validateMapGeometryDataset(invalid);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(4);
  });

  it("passes only validated collision walls to the match engine", () => {
    expect(getMapCollisionWalls("Mirage")).toEqual([]);
    expect(getMapCollisionWalls("not-a-map")).toEqual([]);
  });

  it("converts valid sourced geometry and returns independent wall coordinates", () => {
    const walls = getMapCollisionWallsFromDataset("Mirage", sample);
    expect(walls).toEqual(sample.walls);
    expect(walls).not.toBe(sample.walls);
    expect(walls[0].from).not.toBe(sample.walls[0].from);
    walls[0].from[0] = 99;
    expect(sample.walls[0].from[0]).toBe(10);
  });

  it("rejects geometry assigned to a different map or invalid geometry", () => {
    expect(getMapCollisionWallsFromDataset("Nuke", sample)).toEqual([]);
    expect(getMapCollisionWallsFromDataset("Mirage", {
      ...sample, sourceLicense: "", 
    })).toEqual([]);
  });

  it("does not claim real map collision coverage without imported source data", () => {
    for (const map of PLAYABLE_MAP_IDS) {
      expect(getMapGeometryStatus(map)).toEqual({
        available: false, status: "unavailable", wallCount: 0,
      });
    }
  });
});
