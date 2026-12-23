import type { TacticalWall, WallMaterial } from "./engine";

export const PLAYABLE_MAP_IDS = [
  "Ancient", "Anubis", "Cache", "Dust II", "Inferno", "Mirage", "Nuke",
] as const;
export type PlayableMapId = typeof PLAYABLE_MAP_IDS[number];

/**
 * Collision data must be traced from an identified map asset/export.
 * Coordinates use the same normalized 0..100 tactical plane as mapData.ts.
 * This schema deliberately does not invent wall segments where source data is absent.
 */
export type MapGeometryDataset = {
  map: PlayableMapId;
  source: string;
  sourceLicense: string;
  coordinateSpace: "normalized-0-100";
  status: "partial" | "complete";
  walls: Array<{
    from: [number, number];
    to: [number, number];
    height: number;
    material: WallMaterial;
    thickness: number;
  }>;
};

export type MapGeometryValidation = {
  valid: boolean;
  errors: string[];
};

const MATERIALS: readonly WallMaterial[] = [
  "wood", "drywall", "glass", "metal", "concrete", "stone",
];

export function validateMapGeometryDataset(dataset: unknown): MapGeometryValidation {
  const errors: string[] = [];
  if (!dataset || typeof dataset !== "object" || Array.isArray(dataset)) {
    return { valid: false, errors: ["Geometry dataset must be an object."] };
  }

  const candidate = dataset as Partial<MapGeometryDataset>;
  if (typeof candidate.map !== "string" ||
      !PLAYABLE_MAP_IDS.includes(candidate.map as PlayableMapId)) {
    errors.push("Unknown playable map.");
  }
  if (typeof candidate.source !== "string" || !candidate.source.trim()) {
    errors.push("A traceable source is required.");
  }
  if (typeof candidate.sourceLicense !== "string" || !candidate.sourceLicense.trim()) {
    errors.push("Source license must be declared.");
  }
  if (candidate.coordinateSpace !== "normalized-0-100") {
    errors.push("Unsupported coordinate space.");
  }
  if (candidate.status !== "partial" && candidate.status !== "complete") {
    errors.push("Dataset status must be partial or complete.");
  }
  if (!Array.isArray(candidate.walls)) {
    errors.push("Walls must be supplied as an array.");
    return { valid: false, errors };
  }
  if (candidate.status === "complete" && candidate.walls.length === 0) {
    errors.push("A complete dataset must contain collision segments.");
  }

  for (let index = 0; index < candidate.walls.length; index++) {
    // Array holes are malformed imports too; Array.forEach would silently skip them.
    if (!(index in candidate.walls)) {
      errors.push(`Wall ${index}: missing wall entry.`);
      continue;
    }
    const entry: unknown = candidate.walls[index];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push(`Wall ${index}: wall entry must be an object.`);
      continue;
    }
    const wall = entry as MapGeometryDataset["walls"][number];
    if (!Array.isArray(wall.from) || wall.from.length !== 2 ||
        !Array.isArray(wall.to) || wall.to.length !== 2) {
      errors.push(`Wall ${index}: endpoints must each contain two coordinates.`);
      continue;
    }
    const values: unknown[] = [...wall.from, ...wall.to, wall.height, wall.thickness];
    if (!values.every(value => typeof value === "number" && Number.isFinite(value))) {
      errors.push(`Wall ${index}: coordinates, height and thickness must be finite numbers.`);
      continue;
    }
    if ([...wall.from, ...wall.to].some(value => value < 0 || value > 100)) {
      errors.push(`Wall ${index}: coordinates must be within 0..100.`);
    }
    if (wall.from[0] === wall.to[0] && wall.from[1] === wall.to[1]) {
      errors.push(`Wall ${index}: zero-length segments are not valid walls.`);
    }
    if (wall.height <= 0) errors.push(`Wall ${index}: height must be positive.`);
    if (wall.thickness <= 0) errors.push(`Wall ${index}: thickness must be positive.`);
    if (!MATERIALS.includes(wall.material)) errors.push(`Wall ${index}: unsupported material.`);
  }
  return { valid: errors.length === 0, errors };
}

/** Converts a supplied dataset only when its map identity and provenance validate. */
export function getMapCollisionWallsFromDataset(
  map: string,
  dataset?: MapGeometryDataset,
): TacticalWall[] {
  if (!dataset || !PLAYABLE_MAP_IDS.includes(map as PlayableMapId)) return [];
  if (dataset.map !== map || !validateMapGeometryDataset(dataset).valid) return [];
  return dataset.walls.map(wall => ({
    from: [...wall.from] as [number, number],
    to: [...wall.to] as [number, number],
    height: wall.height,
    material: wall.material,
    thickness: wall.thickness,
  }));
}

/** Returns only validated, sourced collision walls for the selected map. */
export function getMapCollisionWalls(map: string): TacticalWall[] {
  if (!PLAYABLE_MAP_IDS.includes(map as PlayableMapId)) return [];
  return getMapCollisionWallsFromDataset(map, MAP_GEOMETRY[map as PlayableMapId]);
}

/** No per-map collision mesh is marked available until its source has been validated. */
export const MAP_GEOMETRY: Partial<Record<PlayableMapId, MapGeometryDataset>> = {};

export function getMapGeometryStatus(map: PlayableMapId): {
  available: boolean;
  status: "unavailable" | "partial" | "complete";
  wallCount: number;
} {
  const dataset = MAP_GEOMETRY[map];
  if (!dataset) return { available: false, status: "unavailable", wallCount: 0 };
  const validation = validateMapGeometryDataset(dataset);
  if (!validation.valid) return { available: false, status: "unavailable", wallCount: 0 };
  return { available: true, status: dataset.status, wallCount: dataset.walls.length };
}
