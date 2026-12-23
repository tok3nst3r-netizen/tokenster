import { describe, expect, it } from "vitest";
import { intersectSegments2D } from "./geometry";

describe("shared 2D segment geometry", () => {
  it("finds a proper crossing and returns both segment parameters", () => {
    expect(intersectSegments2D([0, 0], [10, 0], [5, -2], [5, 2]))
      .toEqual({ kind: "point", t: 0.5, u: 0.5 });
  });

  it("includes endpoint contact and collinear overlap", () => {
    expect(intersectSegments2D([0, 0], [10, 0], [10, 0], [10, 4]))
      .toMatchObject({ kind: "point", t: 1 });
    expect(intersectSegments2D([0, 0], [10, 0], [4, 0], [8, 0]))
      .toEqual({ kind: "overlap", startT: 0.4, endT: 0.8 });
  });

  it("rejects parallel separated segments and handles a degenerate point", () => {
    expect(intersectSegments2D([0, 0], [10, 0], [0, 1], [10, 1])).toBeNull();
    expect(intersectSegments2D([5, 0], [5, 0], [0, 0], [10, 0]))
      .toMatchObject({ kind: "point", t: 0 });
  });
});
