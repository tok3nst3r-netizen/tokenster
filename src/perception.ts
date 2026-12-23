export type SensoryObserver = { x: number; y: number; facing: number; visionRange: number; hearingRange: number; awareness: number; reaction: number; level?: string };
export type SensoryEnemy = { x: number; y: number; moving: boolean; sprinting?: boolean; noise?: number; firing?: boolean; usingUtility?: boolean; level?: string };
export type PerceptionResult = { detected: boolean; channel: "visual" | "audio" | "none"; confidence: number; distance: number; bearing: number; estimatedPosition: [number, number] };
export type DefensiveReaction = "hold-angle" | "reposition" | "retreat" | "rotate" | "investigate";
/** Segmento de obstáculo no plano tático 2D; pode representar paredes e estruturas sólidas. */
export type PerceptionObstacle = { from: [number, number]; to: [number, number] };

import { intersectSegments2D } from "./geometry";


/** Interseção inclusiva: tocar uma parede também interrompe a linha de visão. */
export function segmentsBlockLineOfSight(
  sightFrom: [number, number], sightTo: [number, number], obstacle: PerceptionObstacle,
): boolean {
  // A mesma primitiva é reutilizada pelo cálculo de colisões de granadas.
  return intersectSegments2D(sightFrom, sightTo, obstacle.from, obstacle.to) !== null;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const angleDelta = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** Avalia visão e som sem conceder informação perfeita à equipa defensora. A LOS é recebida como entrada; no duelo atual é uma aproximação, não um raycast completo do mapa. */
export function evaluateEnemyPerception(input: {
  observer: SensoryObserver;
  enemy: SensoryEnemy;
  /** Override legado opcional; se omitido, a LOS é calculada a partir dos obstáculos. */
  lineOfSight?: boolean;
  obstacles?: PerceptionObstacle[];
  smokeObscured?: boolean;
}): PerceptionResult {
  const { observer, enemy } = input;
  const dx = enemy.x - observer.x;
  const dy = enemy.y - observer.y;
  const distance = Math.hypot(dx, dy);
  const bearing = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
  const inFov = angleDelta(bearing, observer.facing) <= 58;
  const sameLevel = observer.level === undefined || enemy.level === undefined || observer.level === enemy.level;
  const lineOfSight = sameLevel && (input.lineOfSight ?? !(input.obstacles ?? []).some(obstacle =>
    segmentsBlockLineOfSight([observer.x, observer.y], [enemy.x, enemy.y], obstacle)));
  const visual = lineOfSight && !input.smokeObscured && inFov && distance <= observer.visionRange;
  const noise = clamp(enemy.noise ?? 0, 0, 1)
    + (enemy.moving ? 0.12 : 0)
    + (enemy.sprinting ? 0.3 : 0)
    + (enemy.firing ? 0.65 : 0)
    + (enemy.usingUtility ? 0.35 : 0);
  const audible = distance <= observer.hearingRange && noise >= 0.28;
  const confidence = visual
    ? clamp(0.58 + observer.awareness * 0.003 + observer.reaction * 0.0015 - distance / Math.max(1, observer.visionRange) * 0.18, 0.35, 0.99)
    : audible
      ? clamp(0.18 + noise * 0.34 + observer.awareness * 0.002 - distance / Math.max(1, observer.hearingRange) * 0.16, 0.12, 0.78)
      : 0;
  // Informação auditiva é uma estimativa, não a posição exata do adversário.
  const uncertainty = visual ? 0 : (1 - confidence) * 9;
  return {
    detected: visual || audible,
    channel: visual ? "visual" : audible ? "audio" : "none",
    confidence,
    distance,
    bearing,
    estimatedPosition: [enemy.x + (visual ? 0 : Math.cos(bearing * Math.PI / 180) * uncertainty), enemy.y + (visual ? 0 : Math.sin(bearing * Math.PI / 180) * uncertainty)],
  };
}

/** Decide entre segurar um ângulo, recolocar-se, recuar ou rodar conforme a informação disponível. */
export function chooseDefensiveReaction(input: {
  perception: PerceptionResult;
  teammatesAlive: number;
  enemiesEstimated: number;
  bombThreat: boolean;
  utilityThreat: boolean;
  hasCover: boolean;
  assignedToSite: boolean;
}): DefensiveReaction {
  const { perception } = input;
  if (!perception.detected) return input.bombThreat ? "reposition" : "hold-angle";
  if (input.utilityThreat && !input.hasCover) return "retreat";
  if (input.enemiesEstimated > input.teammatesAlive + 1) return input.hasCover ? "retreat" : "rotate";
  if (perception.channel === "audio" && perception.confidence < 0.42) return "investigate";
  if (input.bombThreat && !input.assignedToSite) return "rotate";
  if (perception.confidence >= 0.58 && input.hasCover) return "hold-angle";
  return "reposition";
}

/** Partilha informação com atraso e precisão dependentes da comunicação/IGL. */
export function shareTeamIntel(perception: PerceptionResult, communication: number): { delaySeconds: number; confidence: number; estimatedPosition: [number, number] } {
  const skill = clamp(communication, 0, 100) / 100;
  const delaySeconds = perception.detected ? 0.25 + (1 - skill) * 1.8 : 99;
  const confidence = perception.confidence * (0.55 + skill * 0.4);
  return { delaySeconds, confidence, estimatedPosition: perception.estimatedPosition };
}
