import { describe, expect, it } from "vitest";
import { getMapCollisionWalls, getMapGeometryStatus, PLAYABLE_MAP_IDS, validateMapGeometryDataset, type MapGeometryDataset } from "./mapGeometry";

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

  it("rejects incomplete provenance and invalid physical dimensions", () => {
    const invalid: MapGeometryDataset = {
      ...sample, source: "", sourceLicense: "",
      walls: [{ ...sample.walls[0], to: [130, 20], height: 0, thickness: -1 }],
    };
    const result = validateMapGeometryDataset(invalid);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(4);
  });

  it("passes only validated collision walls to the match engine", () => {\n    expect(getMapCollisionWalls("Mirage")).toEqual([]);\n    expect(getMapCollisionWalls("not-a-map")).toEqual([]);\n  });\n\n  it("does not claim real map collision coverage without imported source data", () => {
    for (const map of PLAYABLE_MAP_IDS) {
      expect(getMapGeometryStatus(map)).toEqual({
        available: false, status: "unavailable", wallCount: 0,
      });
    }
  });
});
