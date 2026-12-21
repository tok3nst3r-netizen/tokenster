import type { MapCollisionGeometry, MapObject, MapTacticalAnchors, MapWall } from "./physics";

export type SerializedMapGeometry = {
  schemaVersion: 1;
  mapName: string;
  source: "source2viewer";
  sourceBuild: string;
  sourceHash: string;
  coordinateSystem: "source2-world-units";
  walls: MapWall[];
  objects: MapObject[];
  tacticalAnchors: MapTacticalAnchors;
  floorRegions: Array<{ minX: number; maxX: number; minY: number; maxY: number; height: number }>;
};

const finite = (value: number) => Number.isFinite(value);
const isVec3 = (value: unknown): value is { x: number; y: number; z: number } => {
  if (!value || typeof value !== "object") return false;
  const point = value as Record<string, unknown>;
  return finite(Number(point.x)) && finite(Number(point.y)) && finite(Number(point.z));
};

/** Validates an exported Source 2 map dataset before it can enter the match simulation. */
export function validateSerializedMapGeometry(data: SerializedMapGeometry): string[] {
  const errors: string[] = [];
  if (data.schemaVersion !== 1) errors.push("Versão de geometria não suportada.");
  if (!data.mapName.trim()) errors.push("Nome do mapa em falta.");
  if (data.source !== "source2viewer") errors.push("A origem tem de ser Source 2 Viewer.");
  if (!data.sourceBuild.trim()) errors.push("Build do CS2 não identificada.");
  if (!data.sourceHash.trim()) errors.push("Hash da exportação em falta.");
  if (data.coordinateSystem !== "source2-world-units") errors.push("As coordenadas têm de estar em unidades do mundo Source 2.");
  if (!Array.isArray(data.walls) || !Array.isArray(data.objects) || !Array.isArray(data.floorRegions)) errors.push("Geometria de paredes, objetos ou pisos inválida.");
  if (!data.tacticalAnchors || !["siteA", "siteB", "mid", "attackSpawn", "defendSpawn"].every(key => isVec3(data.tacticalAnchors[key as keyof MapTacticalAnchors]))) {
    errors.push("Faltam pontos de referência táticos extraídos do mapa.");
  }
  for (const [index, wall] of (data.walls ?? []).entries()) {
    if (!isVec3(wall.start) || !isVec3(wall.end) || !finite(wall.bottom) || !finite(wall.top) || wall.top <= wall.bottom) {
      errors.push(`Parede ${index} inválida.`);
    }
  }
  for (const [index, object] of (data.objects ?? []).entries()) {
    if (!object.id || !isVec3(object.min) || !isVec3(object.max) ||
      object.min.x >= object.max.x || object.min.y >= object.max.y || object.min.z >= object.max.z) {
      errors.push(`Objeto ${index} inválido.`);
    }
  }
  for (const [index, floor] of (data.floorRegions ?? []).entries()) {
    if (![floor.minX, floor.maxX, floor.minY, floor.maxY, floor.height].every(finite) ||
      floor.minX >= floor.maxX || floor.minY >= floor.maxY) errors.push(`Região de piso ${index} inválida.`);
  }
  return errors;
}

/** Converts the portable JSON export into the runtime geometry callbacks used by physics. */
export function hydrateMapGeometry(data: SerializedMapGeometry): MapCollisionGeometry {
  const errors = validateSerializedMapGeometry(data);
  if (errors.length) throw new Error(`Geometria de mapa rejeitada: ${errors.join(" ")}`);
  return {
    id: data.mapName,
    coordinateSystem: "source2-world-units",
    walls: data.walls,
    objects: data.objects,
    tacticalAnchors: data.tacticalAnchors,
    floorHeight: (x, y, fromZ, toZ) => {
      const floors = data.floorRegions.filter(region =>
        x >= region.minX && x <= region.maxX && y >= region.minY && y <= region.maxY
      );
      if (!floors.length) return undefined;
      // Preserve the legacy two-coordinate query for map inspection tools.
      if (fromZ === undefined || toZ === undefined) return Math.max(...floors.map(region => region.height));
      // Prefer the highest floor crossed during this tick; otherwise keep the
      // highest floor at or below the player's current height.
      const crossed = floors.filter(region => fromZ >= region.height && toZ <= region.height);
      if (crossed.length) return Math.max(...crossed.map(region => region.height));
      const below = floors.filter(region => region.height <= fromZ);
      return below.length ? Math.max(...below.map(region => region.height)) : undefined;
    },
  };
}

/** Parses a JSON geometry export without silently scaling or guessing its coordinates. */
export function parseMapGeometryJson(json: string): MapCollisionGeometry {
  let parsed: SerializedMapGeometry;
  try {
    parsed = JSON.parse(json) as SerializedMapGeometry;
  } catch {
    throw new Error("O ficheiro de geometria não contém JSON válido.");
  }
  return hydrateMapGeometry(parsed);
}
