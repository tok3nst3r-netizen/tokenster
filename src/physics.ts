/**
 * Núcleo determinístico de movimento inspirado nos parâmetros competitivos do CS2.
 * Um passo corresponde a um tick de 1/64 s. A geometria real do mapa é fornecida
 * separadamente por callbacks de colisão/altura; sem esses dados não há colisão de paredes.
 */
export type MovementState = {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  grounded: boolean;
  mobilityMultiplier?: number;
  mobilityUntilTick?: number;
};
export type MobilityImpactCause = "bullet" | "grenade" | "fall";
export type MovementInput = {
  currentTick?: number;
  forward?: number; // -1..1
  side?: number; // -1..1
  yawDegrees?: number;
  jump?: boolean;
  walk?: boolean;
  crouch?: boolean;
};
export type MovementParams = {
  tickRate: number;
  accelerate: number;
  airAccelerate: number;
  friction: number;
  stopSpeed: number;
  gravity: number;
  jumpImpulse: number;
  walkMultiplier: number;
  crouchMultiplier: number;
  baseSpeed: number;
};
export type MovementHull = { radius: number; height: number };
export const CS2_PLAYER_HULL: Readonly<MovementHull> = Object.freeze({ radius: 16, height: 72 });
export type MovementEnvironment = {
  groundHeight?: (x: number, y: number, fromZ: number, toZ: number) => number | undefined;
  isBlocked?: (from: Pick<MovementState, "x" | "y" | "z">, to: Pick<MovementState, "x" | "y" | "z">) => boolean;
};
export const CS2_COMPETITIVE_MOVEMENT: Readonly<MovementParams> = Object.freeze({
  tickRate: 64,
  accelerate: 5.5,
  airAccelerate: 12,
  friction: 5.2,
  stopSpeed: 80,
  gravity: 800,
  jumpImpulse: 301.99,
  walkMultiplier: 0.52,
  crouchMultiplier: 0.34,
  baseSpeed: 215,
});
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const length2D = (x: number, y: number) => Math.hypot(x, y);

/** Avança exatamente um tick; não usa aleatoriedade, para permitir replay e testes. */
export function stepMovement(
  state: MovementState,
  input: MovementInput,
  weaponMaxSpeed = CS2_COMPETITIVE_MOVEMENT.baseSpeed,
  params: MovementParams = CS2_COMPETITIVE_MOVEMENT,
  environment: MovementEnvironment = {},
): MovementState {
  const dt = 1 / params.tickRate;
  let { x, y, z, vx, vy, vz, grounded } = state;
  const yaw = (input.yawDegrees ?? 0) * Math.PI / 180;
  let forward = clamp(input.forward ?? 0, -1, 1);
  let side = clamp(input.side ?? 0, -1, 1);
  const wishLength = length2D(forward, side);
  if (wishLength > 1) { forward /= wishLength; side /= wishLength; }
  const wishX = Math.cos(yaw) * forward - Math.sin(yaw) * side;
  const wishY = Math.sin(yaw) * forward + Math.cos(yaw) * side;
  let maxSpeed = Math.max(0, weaponMaxSpeed);
  const mobilityActive = (state.mobilityUntilTick ?? -1) >= (input.currentTick ?? 0);
  if (mobilityActive) maxSpeed *= clamp(state.mobilityMultiplier ?? 1, 0.35, 1);
  if (input.walk) maxSpeed *= params.walkMultiplier;
  if (input.crouch) maxSpeed *= params.crouchMultiplier;

  if (grounded) {
    const speed = length2D(vx, vy);
    if (speed > 0) {
      const control = Math.max(speed, params.stopSpeed);
      const newSpeed = Math.max(0, speed - control * params.friction * dt);
      const scale = newSpeed / speed;
      vx *= scale; vy *= scale;
    }
  }

  const wishSpeed = maxSpeed * Math.min(1, wishLength);
  const currentSpeed = vx * wishX + vy * wishY;
  const addSpeed = wishSpeed - currentSpeed;
  if (addSpeed > 0 && wishLength > 0) {
    const acceleration = (grounded ? params.accelerate : params.airAccelerate) * dt * wishSpeed;
    const applied = Math.min(addSpeed, acceleration);
    vx += applied * wishX;
    vy += applied * wishY;
  }
  const horizontalSpeed = length2D(vx, vy);
  if (horizontalSpeed > maxSpeed && grounded) {
    const scale = maxSpeed / horizontalSpeed;
    vx *= scale; vy *= scale;
  }

  if (input.jump && grounded) {
    vz = params.jumpImpulse;
    grounded = false;
  }
  if (!grounded) vz -= params.gravity * dt;

  const from = { x, y, z };
  const next = { x: x + vx * dt, y: y + vy * dt, z: z + vz * dt };
  if (environment.isBlocked?.(from, next)) {
    // Resolve separadamente os eixos horizontais: ao raspar numa parede,
    // o jogador perde a componente bloqueada mas pode continuar a deslizar.
    const moveX = { x: next.x, y, z: next.z };
    const moveY = { x, y: next.y, z: next.z };
    const blockedX = environment.isBlocked(from, moveX);
    const blockedY = environment.isBlocked(from, moveY);
    if (blockedX && blockedY) {
      next.x = x; next.y = y; vx = 0; vy = 0;
    } else if (blockedX) {
      next.x = x; vx = 0;
    } else if (blockedY) {
      next.y = y; vy = 0;
    } else {
      // A colisão diagonal pode ser apenas a combinação dos dois eixos;
      // conserva o eixo com maior deslocamento possível e bloqueia o outro.
      if (Math.abs(vx) >= Math.abs(vy)) { next.y = y; vy = 0; }
      else { next.x = x; vx = 0; }
    }
  }

  const floor = environment.groundHeight?.(next.x, next.y, z, next.z);
  let nextState: MovementState = { ...next, vx, vy, vz, grounded };
  const canStepOntoSurface = grounded && floor !== undefined && Math.abs(floor - z) <= 18;
  if (floor !== undefined && (canStepOntoSurface || (next.z <= floor && vz <= 0))) {
    const fallDamage = canStepOntoSurface ? 0 : calculateFallDamage(-vz);
    nextState = { ...next, z: floor, vx, vy, vz: 0, grounded: true };
    if (fallDamage > 0) {
      nextState = applyMobilityImpact(nextState, "fall", fallDamage, input.currentTick ?? 0);
    }
  }
  return nextState;
}


/** Aplica uma breve penalização de mobilidade após sofrer dano.
 * A duração é medida em ticks de 64 Hz; impactos sucessivos renovam o efeito
 * e mantêm a penalização mais forte enquanto estiver ativa.
 */
export function applyMobilityImpact(
  state: MovementState,
  cause: MobilityImpactCause,
  damage: number,
  currentTick: number,
): MovementState {
  const severity = clamp(Math.max(0, damage) / 100, 0, 1);
  if (severity < 0.08) return state;
  const baseDuration = cause === "grenade" ? 48 : cause === "fall" ? 42 : 36;
  const durationTicks = Math.round(baseDuration * (0.65 + severity * 0.55));
  const multiplier = clamp(1 - severity * (cause === "fall" ? 0.34 : 0.28), 0.62, 0.96);
  const stillActive = (state.mobilityUntilTick ?? -1) >= currentTick;
  return {
    ...state,
    mobilityMultiplier: stillActive
      ? Math.min(state.mobilityMultiplier ?? 1, multiplier)
      : multiplier,
    mobilityUntilTick: Math.max(state.mobilityUntilTick ?? -1, currentTick + durationTicks),
  };
}

/** Dano de queda simplificado a partir da velocidade vertical no impacto (unidades/s). */
export function calculateFallDamage(impactSpeed: number): number {
  if (!Number.isFinite(impactSpeed)) return 0;
  const excessSpeed = Math.max(0, impactSpeed - 580);
  return Math.round(clamp((excessSpeed * excessSpeed) / 1800, 0, 100));
}

/** Reduz o controlo aéreo da simulação a um valor explícito, sem inventar colisões. */
export function movementSpeed(state: MovementState): number {
  return Math.hypot(state.vx, state.vy, state.vz);
}


export type Vec3 = { x: number; y: number; z: number };
export type MapWall = { start: Vec3; end: Vec3; bottom: number; top: number; material?: "concrete" | "metal" | "wood" | "glass" };
export type SmokeVolume = { center: Vec3; radius: number; bottom: number; top: number; expiresAtTick: number };
export type MapTacticalAnchors = {
  siteA: Vec3;
  siteB: Vec3;
  mid: Vec3;
  /** Approximate attack/defence spawn anchors exported in Source 2 world units. */
  attackSpawn: Vec3;
  defendSpawn: Vec3;
};
export type MapCollisionGeometry = {
  id: string;
  /** Geometry coordinates must be Source 2 world units; do not normalize to 0..100. */
  coordinateSystem?: "source2-world-units";
  walls: MapWall[];
  objects?: MapObject[];
  /** Tactical landmarks extracted from the same map build as the collision mesh. */
  tacticalAnchors?: MapTacticalAnchors;
  floorHeight: (x: number, y: number, fromZ?: number, toZ?: number) => number | undefined;
};
export type VisibilityResult = { visible: boolean; blockedBy: "wall" | "smoke" | null; distance: number };

function cross2D(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx;
}
function pointSegmentDistance2D(point: Vec3, start: Vec3, end: Vec3): number {
  const dx = end.x - start.x, dy = end.y - start.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSq, 0, 1);
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}
function segmentDistance2D(a: Vec3, b: Vec3, c: Vec3, d: Vec3): number {
  if (segmentsIntersect2D(a, b, c, d)) return 0;
  return Math.min(
    pointSegmentDistance2D(a, c, d), pointSegmentDistance2D(b, c, d),
    pointSegmentDistance2D(c, a, b), pointSegmentDistance2D(d, a, b),
  );
}
function segmentsIntersect2D(a: Vec3, b: Vec3, c: Vec3, d: Vec3): boolean {
  const rx = b.x - a.x, ry = b.y - a.y;
  const sx = d.x - c.x, sy = d.y - c.y;
  const denominator = cross2D(rx, ry, sx, sy);
  if (Math.abs(denominator) < 1e-9) return false;
  const qpx = c.x - a.x, qpy = c.y - a.y;
  const t = cross2D(qpx, qpy, sx, sy) / denominator;
  const u = cross2D(qpx, qpy, rx, ry) / denominator;
  return t > 0.0001 && t < 0.9999 && u >= 0 && u <= 1;
}

/** Testa linha de visão 3D contra paredes verticais fornecidas pela geometria do mapa. */
export function traceVisibility(
  from: Vec3,
  to: Vec3,
  geometry: Pick<MapCollisionGeometry, "walls"> & Partial<Pick<MapCollisionGeometry, "objects">>,
  smokes: SmokeVolume[] = [],
  currentTick = 0,
  objectHealthById?: ReadonlyMap<string, number>,
): VisibilityResult {
  const distance = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  for (const wall of geometry.walls) {
    if (segmentsIntersect2D(from, to, wall.start, wall.end)) {
      const dx = to.x - from.x, dy = to.y - from.y;
      const sx = wall.end.x - wall.start.x, sy = wall.end.y - wall.start.y;
      const denominator = cross2D(dx, dy, sx, sy);
      const t = Math.abs(denominator) < 1e-9 ? 0 : cross2D(wall.start.x - from.x, wall.start.y - from.y, sx, sy) / denominator;
      const rayZ = from.z + (to.z - from.z) * t;
      if (rayZ >= wall.bottom && rayZ <= wall.top) return { visible: false, blockedBy: "wall", distance };
    }
  }
  for (const object of getActiveMapObjects(geometry.objects ?? [], objectHealthById)) {
    if (object.blocksVision && segmentIntersectsAabb(from, to, object.min, object.max)) {
      return { visible: false, blockedBy: "wall", distance };
    }
  }
  for (const smoke of smokes) {
    if (smoke.expiresAtTick <= currentTick) continue;
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const lengthSq = dx * dx + dy * dy + dz * dz;
    const t = lengthSq === 0 ? 0 : clamp(((smoke.center.x - from.x) * dx + (smoke.center.y - from.y) * dy + (smoke.center.z - from.z) * dz) / lengthSq, 0, 1);
    const px = from.x + t * dx, py = from.y + t * dy, pz = from.z + t * dz;
    const insideCylinder = Math.hypot(px - smoke.center.x, py - smoke.center.y) <= smoke.radius && pz >= smoke.bottom && pz <= smoke.top;
    if (insideCylinder) return { visible: false, blockedBy: "smoke", distance };
  }
  return { visible: true, blockedBy: null, distance };
}

/** Adapta a geometria do mapa à colisão do volume do jogador, não apenas ao seu ponto central.
 * O casco circular é aproximado por distância a segmentos; caixas usam AABB expandida.
 * Estes valores são parâmetros de referência e devem ser calibrados contra a build do CS2.
 */
export function createMapMovementEnvironment(
  geometry: MapCollisionGeometry,
  objectHealthById?: ReadonlyMap<string, number>,
  hull: MovementHull = CS2_PLAYER_HULL,
): MovementEnvironment {
  const activeObjects = () => getActiveMapObjects(geometry.objects ?? [], objectHealthById);
  return {
    groundHeight: geometry.floorHeight,
    isBlocked: (from, to) => geometry.walls.some(wall =>
      segmentDistance2D(from, to, wall.start, wall.end) <= Math.max(0, hull.radius) &&
      Math.max(from.z, to.z) < wall.top &&
      Math.min(from.z, to.z) + Math.max(0, hull.height) > wall.bottom
    ) || activeObjects().some(object => object.blocksMovement && segmentIntersectsAabb(
      from, to,
      { x: object.min.x - hull.radius, y: object.min.y - hull.radius, z: object.min.z - hull.height },
      { x: object.max.x + hull.radius, y: object.max.y + hull.radius, z: object.max.z },
    )),
  };
}

export type MapMaterial = "concrete" | "metal" | "wood" | "glass" | "plastic" | "stone";
export type MapObject = {
  id: string;
  kind: "crate" | "container" | "barrel" | "door" | "furniture" | "cover" | "other";
  min: Vec3;
  max: Vec3;
  material: MapMaterial;
  blocksMovement: boolean;
  blocksVision: boolean;
  bulletResistance: number;
  destructible: boolean;
  health?: number;
};
/** Devolve apenas objetos que ainda existem fisicamente no mapa.
 * A mesma lista deve alimentar balística, colisão e visibilidade para que
 * coberturas destruídas deixem de bloquear as interações seguintes.
 */
export function getActiveMapObjects(
  objects: MapObject[],
  healthById?: ReadonlyMap<string, number>,
): MapObject[] {
  return objects.filter(object => {
    const health = healthById?.get(object.id) ?? object.health ?? (object.destructible ? 100 : Number.POSITIVE_INFINITY);
    return health > 0;
  });
}

export type ProjectileImpact = {
  objectId: string;
  material: MapMaterial;
  entryDistance: number;
  thickness: number;
  damageBefore: number;
  damageAfter: number;
  penetrated: boolean;
  objectDamage: number;
};
export type ProjectileTrace = {
  blocked: boolean;
  objectId: string | null;
  material: MapMaterial | null;
  damageMultiplier: number;
  penetrated: boolean;
  remainingDamage: number;
  impacts: ProjectileImpact[];
};
function segmentAabbInterval(from: Vec3, to: Vec3, min: Vec3, max: Vec3): [number, number] | null {
  let entry = 0, exit = 1;
  for (const axis of ["x", "y", "z"] as const) {
    const delta = to[axis] - from[axis];
    if (Math.abs(delta) < 1e-9) {
      if (from[axis] < min[axis] || from[axis] > max[axis]) return null;
      continue;
    }
    let a = (min[axis] - from[axis]) / delta;
    let b = (max[axis] - from[axis]) / delta;
    if (a > b) [a, b] = [b, a];
    entry = Math.max(entry, a);
    exit = Math.min(exit, b);
    if (entry > exit) return null;
  }
  return exit >= 0 && entry <= 1 ? [Math.max(0, entry), Math.min(1, exit)] : null;
}
function segmentIntersectsAabb(from: Vec3, to: Vec3, min: Vec3, max: Vec3): boolean {
  return segmentAabbInterval(from, to, min, max) !== null;
}

/** Calcula o primeiro objeto atingido por um raio e a perda de dano por material.
 * É uma fundação para penetração; não substitui os modificadores oficiais de cada arma.
 */
export function traceProjectile(from: Vec3, to: Vec3, objects: MapObject[], initialDamage = 100): ProjectileTrace {
  const distance = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  const hits = objects.flatMap(object => {
    const interval = segmentAabbInterval(from, to, object.min, object.max);
    return interval ? [{ object, entry: interval[0], exit: interval[1] }] : [];
  }).sort((a, b) => a.entry - b.entry);
  let remainingDamage = Math.max(0, initialDamage);
  const impacts: ProjectileImpact[] = [];
  for (const hit of hits) {
    const thickness = Math.max(0, (hit.exit - hit.entry) * distance);
    const resistance = clamp(hit.object.bulletResistance, 0, 1);
    // Material resistance accumulates with the distance travelled inside the object.
    const effectiveResistance = 1 - Math.pow(1 - resistance, Math.max(0.25, thickness / 4));
    const damageBefore = remainingDamage;
    const penetrated = effectiveResistance < 0.35 && remainingDamage > 1;
    remainingDamage = penetrated ? remainingDamage * (1 - effectiveResistance) : 0;
    impacts.push({
      objectId: hit.object.id,
      material: hit.object.material,
      entryDistance: hit.entry * distance,
      thickness,
      damageBefore,
      damageAfter: remainingDamage,
      penetrated,
      objectDamage: hit.object.destructible ? Math.min(hit.object.health ?? 100, damageBefore * 0.35) : 0,
    });
    if (!penetrated || remainingDamage < 1) {
      return {
        blocked: true, objectId: hit.object.id, material: hit.object.material,
        damageMultiplier: initialDamage > 0 ? remainingDamage / initialDamage : 0,
        penetrated: false, remainingDamage: 0, impacts,
      };
    }
  }
  const first = impacts[0];
  return {
    blocked: false,
    objectId: first?.objectId ?? null,
    material: first?.material ?? null,
    damageMultiplier: initialDamage > 0 ? remainingDamage / initialDamage : 0,
    penetrated: impacts.length > 0,
    remainingDamage,
    impacts,
  };
}
