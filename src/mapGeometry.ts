import type { MapCollisionGeometry, MapObject, MapTacticalAnchors, MapWall } from "./physics";

export type SerializedFloorPlane = { a: { x: number; y: number; z: number }; b: { x: number; y: number; z: number }; c: { x: number; y: number; z: number } };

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
  /** Optional triangular walkable surfaces for ramps and sloped connectors. */
  floorPlanes?: SerializedFloorPlane[];
  /** Explicit human QA gate: geometry is not certified merely because JSON parses. */
  validation: {
    collision: "passed" | "pending";
    visibility: "passed" | "pending";
    movement: "passed" | "pending";
    landmarks: "passed" | "pending";
    comparedToGameBuild: string;
    reviewer: string;
  };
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
  if (!data.validation || !["collision", "visibility", "movement", "landmarks"].every(
    key => data.validation[key as keyof typeof data.validation] === "passed"
  )) errors.push("Mapa não certificado: colisões, visibilidade, movimento e pontos táticos têm de passar validação no jogo.");
  if (!data.validation?.comparedToGameBuild?.trim() || data.validation.comparedToGameBuild !== data.sourceBuild) {
    errors.push("A validação tem de corresponder à mesma build do CS2 da exportação.");
  }
  if (!data.validation?.reviewer?.trim()) errors.push("Identificação do responsável pela validação em falta.");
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
  for (const [index, plane] of (data.floorPlanes ?? []).entries()) {
    if (!isVec3(plane.a) || !isVec3(plane.b) || !isVec3(plane.c)) {
      errors.push(`Plano de piso ${index} inválido.`);
      continue;
    }
    const area2 = (plane.b.x - plane.a.x) * (plane.c.y - plane.a.y) -
      (plane.c.x - plane.a.x) * (plane.b.y - plane.a.y);
    if (Math.abs(area2) < 1e-6) errors.push(`Plano de piso ${index} degenerado.`);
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
      const heights = data.floorRegions
        .filter(region => x >= region.minX && x <= region.maxX && y >= region.minY && y <= region.maxY)
        .map(region => region.height);
      // Triangular planes represent ramps and other sloped walkable surfaces.
      for (const plane of data.floorPlanes ?? []) {
        const denominator = (plane.b.y - plane.c.y) * (plane.a.x - plane.c.x) +
          (plane.c.x - plane.b.x) * (plane.a.y - plane.c.y);
        const wa = ((plane.b.y - plane.c.y) * (x - plane.c.x) +
          (plane.c.x - plane.b.x) * (y - plane.c.y)) / denominator;
        const wb = ((plane.c.y - plane.a.y) * (x - plane.c.x) +
          (plane.a.x - plane.c.x) * (y - plane.c.y)) / denominator;
        const wc = 1 - wa - wb;
        if (wa >= -1e-6 && wb >= -1e-6 && wc >= -1e-6) {
          heights.push(wa * plane.a.z + wb * plane.b.z + wc * plane.c.z);
        }
      }
      if (!heights.length) return undefined;
      // Preserve the legacy two-coordinate query for map inspection tools.
      if (fromZ === undefined || toZ === undefined) return Math.max(...heights);
      const crossed = heights.filter(height => fromZ >= height && toZ <= height);
      if (crossed.length) return Math.max(...crossed);
      // A grounded player may move onto a nearby ramp or stair tread.
      const nearbyStep = heights
        .filter(height => Math.abs(height - fromZ) <= 18)
        .sort((a, b) => Math.abs(a - fromZ) - Math.abs(b - fromZ))[0];
      if (nearbyStep !== undefined) return nearbyStep;
      const below = heights.filter(height => height <= fromZ);
      return below.length ? Math.max(...below) : undefined;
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


/** Calibração explícita entre coordenadas Source 2 e a imagem 2D apresentada ao utilizador.
 * A projeção nunca altera o estado físico: Z e o identificador do piso permanecem no snapshot.
 */
export type Map2DProjection = {
  worldBounds: { minX: number; maxX: number; minY: number; maxY: number };
  imageSize: { width: number; height: number };
  /** Identificador lógico do piso visível; pisos sobrepostos usam mapas/camadas distintos. */
  floorId: string;
};
export type ProjectedMapPosition = { x: number; y: number; z: number; floorId: string };

export function validateMap2DProjection(projection: Map2DProjection): string[] {
  const errors: string[] = [];
  const b = projection?.worldBounds;
  const s = projection?.imageSize;
  if (!b || ![b.minX, b.maxX, b.minY, b.maxY].every(Number.isFinite) || b.minX >= b.maxX || b.minY >= b.maxY) {
    errors.push("Limites mundiais da projeção 2D inválidos.");
  }
  if (!s || ![s.width, s.height].every(value => Number.isFinite(value) && value > 0)) {
    errors.push("Dimensões da imagem do mapa inválidas.");
  }
  if (!projection?.floorId?.trim()) errors.push("A camada 2D tem de identificar o piso.");
  return errors;
}

/** Projeta XY para píxeis; Y é invertido porque a origem da imagem fica no canto superior esquerdo. */
export function projectWorldToMap(position: { x: number; y: number; z: number }, projection: Map2DProjection): ProjectedMapPosition {
  const errors = validateMap2DProjection(projection);
  if (errors.length) throw new Error(errors.join(" "));
  if (![position.x, position.y, position.z].every(Number.isFinite)) throw new Error("Posição Source 2 inválida.");
  const { worldBounds: b, imageSize: s } = projection;
  return {
    x: ((position.x - b.minX) / (b.maxX - b.minX)) * s.width,
    y: (1 - (position.y - b.minY) / (b.maxY - b.minY)) * s.height,
    z: position.z,
    floorId: projection.floorId,
  };
}

/** Operação inversa para interações no mapa; exige Z explícito para não confundir pisos. */
export function unprojectMapToWorld(position: { x: number; y: number; z: number }, projection: Map2DProjection): { x: number; y: number; z: number; floorId: string } {
  const errors = validateMap2DProjection(projection);
  if (errors.length) throw new Error(errors.join(" "));
  if (![position.x, position.y, position.z].every(Number.isFinite)) throw new Error("Posição no mapa 2D inválida.");
  const { worldBounds: b, imageSize: s } = projection;
  return {
    x: b.minX + (position.x / s.width) * (b.maxX - b.minX),
    y: b.minY + (1 - position.y / s.height) * (b.maxY - b.minY),
    z: position.z,
    floorId: projection.floorId,
  };
}
