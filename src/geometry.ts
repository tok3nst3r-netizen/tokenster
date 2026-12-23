/** Interseção robusta entre segmentos 2D, partilhada por LOS e colisões de projéteis. */
export type SegmentIntersection2D =
  | { kind: "point"; t: number; u: number }
  | { kind: "overlap"; startT: number; endT: number };

const EPSILON = 1e-8;
const cross = (a: [number, number], b: [number, number]) => a[0] * b[1] - a[1] * b[0];
const dot = (a: [number, number], b: [number, number]) => a[0] * b[0] + a[1] * b[1];

/**
 * Devolve os parâmetros de interseção dos segmentos A->B e C->D.
 * Inclui contacto nos extremos e sobreposição colinear; null significa sem contacto.
 */
export function intersectSegments2D(
  a: [number, number], b: [number, number], c: [number, number], d: [number, number],
): SegmentIntersection2D | null {
  const r: [number, number] = [b[0] - a[0], b[1] - a[1]];
  const s: [number, number] = [d[0] - c[0], d[1] - c[1]];
  const q: [number, number] = [c[0] - a[0], c[1] - a[1]];
  const rr = dot(r, r);
  const ss = dot(s, s);

  if (rr <= EPSILON * EPSILON) {
    if (ss <= EPSILON * EPSILON) {
      return Math.hypot(a[0] - c[0], a[1] - c[1]) <= EPSILON
        ? { kind: "point", t: 0, u: 0 } : null;
    }
    if (Math.abs(cross(q, s)) > EPSILON) return null;
    const u = dot([a[0] - c[0], a[1] - c[1]], s) / ss;
    return u >= -EPSILON && u <= 1 + EPSILON
      ? { kind: "point", t: 0, u: Math.max(0, Math.min(1, u)) } : null;
  }

  const rCrossS = cross(r, s);
  const qCrossR = cross(q, r);
  if (Math.abs(rCrossS) <= EPSILON) {
    if (Math.abs(qCrossR) > EPSILON) return null;
    const t0 = dot(q, r) / rr;
    const qd: [number, number] = [d[0] - a[0], d[1] - a[1]];
    const t1 = dot(qd, r) / rr;
    const startT = Math.max(0, Math.min(t0, t1));
    const endT = Math.min(1, Math.max(t0, t1));
    if (startT > endT + EPSILON) return null;
    if (Math.abs(startT - endT) <= EPSILON) {
      const t = Math.max(0, Math.min(1, (startT + endT) / 2));
      const point: [number, number] = [a[0] + r[0] * t, a[1] + r[1] * t];
      const u = ss <= EPSILON * EPSILON ? 0 : dot([point[0] - c[0], point[1] - c[1]], s) / ss;
      return { kind: "point", t, u: Math.max(0, Math.min(1, u)) };
    }
    return { kind: "overlap", startT, endT };
  }

  const t = cross(q, s) / rCrossS;
  const u = cross(q, r) / rCrossS;
  if (t < -EPSILON || t > 1 + EPSILON || u < -EPSILON || u > 1 + EPSILON) return null;
  return { kind: "point", t: Math.max(0, Math.min(1, t)), u: Math.max(0, Math.min(1, u)) };
}

/** Segmento de obstáculo partilhado por visão, balística e trajetórias de utilitários. */
export type TacticalObstacle = {
  from: [number, number];
  to: [number, number];
  /** Altura da estrutura; omitida significa obstáculo opaco à linha de visão. */
  height?: number;
};

/**
 * Testa uma linha horizontal a uma altura constante contra obstáculos 2D.
 * Sem rayHeight, qualquer obstáculo cruzado bloqueia a linha (modelo de visão).
 * Com rayHeight, só bloqueia se a estrutura alcançar essa altura (modelo balístico simplificado).
 */
export function segmentBlockedByObstacles(
  from: [number, number],
  to: [number, number],
  obstacles: TacticalObstacle[],
  rayHeight?: number,
): boolean {
  return obstacles.some(obstacle => {
    if (!intersectSegments2D(from, to, obstacle.from, obstacle.to)) return false;
    return rayHeight === undefined || obstacle.height === undefined || obstacle.height >= rayHeight;
  });
}
