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

export function validateMapGeometryDataset(dataset: MapGeometryDataset): MapGeometryValidation {
  const errors: string[] = [];
  if (!PLAYABLE_MAP_IDS.includes(dataset.map)) errors.push("Unknown playable map.");
  if (!dataset.source.trim()) errors.push("A traceable source is required.");
  if (!dataset.sourceLicense.trim()) errors.push("Source license must be declared.");
  if (dataset.coordinateSpace !== "normalized-0-100") errors.push("Unsupported coordinate space.");
  if (dataset.status === "complete" && dataset.walls.length === 0) {
    errors.push("A complete dataset must contain collision segments.");
  }
  dataset.walls.forEach((wall, index) => {
    const values = [...wall.from, ...wall.to, wall.height, wall.thickness];
    if (!values.every(Number.isFinite)) errors.push(`Wall ${index}: coordinates, height and thickness must be finite.`);
    if ([...wall.from, ...wall.to].some(value => value < 0 || value > 100)) {
      errors.push(`Wall ${index}: coordinates must be within 0..100.`);
    }
    if (wall.from[0] === wall.to[0] && wall.from[1] === wall.to[1]) {
      errors.push(`Wall ${index}: zero-length segments are not valid walls.`);
    }
    if (wall.height <= 0) errors.push(`Wall ${index}: height must be positive.`);
    if (wall.thickness <= 0) errors.push(`Wall ${index}: thickness must be positive.`);
    if (!MATERIALS.includes(wall.material)) errors.push(`Wall ${index}: unsupported material.`);
  });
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
