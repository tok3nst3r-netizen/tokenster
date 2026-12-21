import { describe, expect, it } from "vitest";
import { hydrateMapGeometry, validateSerializedMapGeometry, type SerializedMapGeometry } from "./mapGeometry";

const sample: SerializedMapGeometry = {
  schemaVersion: 1,
  mapName: "Mirage",
  source: "source2viewer",
  sourceBuild: "CS2 build test",
  sourceHash: "sha256:test-map-export",
  coordinateSystem: "source2-world-units",
  walls: [{ start: { x: 10, y: 0, z: 0 }, end: { x: 10, y: 20, z: 0 }, bottom: 0, top: 128 }],
  objects: [{
    id: "crate", kind: "crate", min: { x: 20, y: 20, z: 0 }, max: { x: 40, y: 40, z: 80 },
    material: "wood", blocksMovement: true, blocksVision: true, bulletResistance: 0.2, destructible: true, health: 100,
  }],
  tacticalAnchors: {
    siteA: { x: 100, y: 100, z: 0 }, siteB: { x: 900, y: 900, z: 0 }, mid: { x: 500, y: 500, z: 0 },
    attackSpawn: { x: 0, y: 500, z: 0 }, defendSpawn: { x: 1000, y: 500, z: 0 },
  },
  floorRegions: [{ minX: 0, maxX: 1000, minY: 0, maxY: 1000, height: 12 }],
};

describe("Source 2 map geometry import", () => {
  it("accepts a tagged Source 2 world-unit export", () => {
    expect(validateSerializedMapGeometry(sample)).toEqual([]);
  });

  it("hydrates floors, walls, props and tactical landmarks without rescaling", () => {
    const geometry = hydrateMapGeometry(sample);
    expect(geometry.coordinateSystem).toBe("source2-world-units");
    expect(geometry.floorHeight(500, 500)).toBe(12);
    expect(geometry.floorHeight(1500, 500)).toBeUndefined();
    expect(geometry.tacticalAnchors?.siteA).toEqual({ x: 100, y: 100, z: 0 });
    expect(geometry.objects?.[0].max.x).toBe(40);
  });

  it("selects the correct floor on stacked levels and detects the crossed floor", () => {
    const stacked = {
      ...sample,
      floorRegions: [
        ...sample.floorRegions,
        { minX: 0, maxX: 1000, minY: 0, maxY: 1000, height: 100 },
      ],
    };
    const geometry = hydrateMapGeometry(stacked);
    expect(geometry.floorHeight(500, 500, 50, 40)).toBe(12);
    expect(geometry.floorHeight(500, 500, 150, 90)).toBe(100);
    expect(geometry.floorHeight(500, 500, 150, 10)).toBe(100);
    expect(geometry.floorHeight(1500, 500, 150, 90)).toBeUndefined();
  });

  it("interpolates height across triangular ramp surfaces", () => {
    const ramp = {
      ...sample,
      floorPlanes: [{
        a: { x: 0, y: 0, z: 0 },
        b: { x: 100, y: 0, z: 100 },
        c: { x: 0, y: 100, z: 0 },
      }],
    };
    const geometry = hydrateMapGeometry(ramp);
    expect(geometry.floorHeight(25, 25)).toBeCloseTo(25);
    expect(geometry.floorHeight(75, 10)).toBeCloseTo(75);
    expect(geometry.floorHeight(150, 10)).toBe(12);
  });

  it("rejects degenerate ramp triangles", () => {
    const invalid = {
      ...sample,
      floorPlanes: [{
        a: { x: 0, y: 0, z: 0 },
        b: { x: 10, y: 10, z: 10 },
        c: { x: 20, y: 20, z: 20 },
      }],
    };
    expect(validateSerializedMapGeometry(invalid)).toContain("Plano de piso 0 degenerado.");
  });

  it("rejects normalized or incomplete geometry rather than guessing", () => {
    expect(() => hydrateMapGeometry({ ...sample, coordinateSystem: "normalized-0-100" } as unknown as SerializedMapGeometry))
      .toThrow("unidades do mundo Source 2");
    expect(() => hydrateMapGeometry({ ...sample, tacticalAnchors: undefined } as unknown as SerializedMapGeometry))
      .toThrow("pontos de referência táticos");
  });
});
