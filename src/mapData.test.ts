import { describe, expect, it } from "vitest";
import { MAP_DATA } from "./mapData";

describe("cartografia tática 2D por mapa", () => {
  it("provides an independent background and calibrated callouts for every playable map", () => {
    const profiles = Object.values(MAP_DATA);
    expect(profiles).toHaveLength(7);
    expect(new Set(profiles.map(profile => profile.image)).size).toBe(7);
    for (const profile of profiles) {
      expect(profile.image).toMatch(/^\/maps\/de_[a-z0-9]+\.webp$/);
      for (const lane of ["A", "B", "mid"] as const) {
        expect(profile.routes[lane].length).toBeGreaterThanOrEqual(2);
        expect(profile.routes[lane][0]).toEqual(profile.attackSpawns.T);
        expect(profile.routes[lane][profile.routes[lane].length - 1]).toEqual(lane === "mid" ? profile.mid : profile.sites[lane]);
        for (const [x, y] of profile.routes[lane]) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(100); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(100); }
      }
      expect(profile.fit).toBeGreaterThan(0);
      expect(profile.fit).toBeLessThanOrEqual(1);
      expect(["high", "mid", "low"]).toContain(profile.confidence);
      for (const [x, y] of [...Object.values(profile.sites), profile.mid, ...Object.values(profile.attackSpawns)]) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(100);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(100);
      }
    }
  });

  it("does not reuse the same generic site or spawn layout across maps", () => {
    const ancient = MAP_DATA.Ancient;
    const mirage = MAP_DATA.Mirage;
    expect(ancient.sites.A).not.toEqual(mirage.sites.A);
    expect(ancient.sites.B).not.toEqual(mirage.sites.B);
    expect(ancient.attackSpawns.T).not.toEqual(mirage.attackSpawns.T);
  });
});


describe("pisos táticos do Nuke", () => {
  it("classifies known upper, main and lower callouts independently", async () => {
    const { getNukeFloor } = await import("./mapData");
    expect(getNukeFloor(47.3, 52.1)).toBe("upper");
    expect(getNukeFloor(57.8, 52.8)).toBe("main");
    expect(getNukeFloor(57.9, 51.4)).toBe("lower");
  });
});
