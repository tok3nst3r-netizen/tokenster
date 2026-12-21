/**
 * Núcleo determinístico de movimento inspirado nos parâmetros competitivos do CS2.
 * Um passo corresponde a um tick de 1/64 s. A geometria real do mapa é fornecida
 * separadamente por callbacks de colisão/altura; sem esses dados não há colisão de paredes.
 */
export type MovementState = {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  grounded: boolean;
};
export type MovementInput = {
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
export type MovementEnvironment = {
  groundHeight?: (x: number, y: number) => number | undefined;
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
  if (environment.isBlocked?.(from, next)) { next.x = x; next.y = y; vx = 0; vy = 0; }

  const floor = environment.groundHeight?.(next.x, next.y);
  if (floor !== undefined && next.z <= floor && vz <= 0) {
    next.z = floor; vz = 0; grounded = true;
  }
  return { ...next, vx, vy, vz, grounded };
}

/** Reduz o controlo aéreo da simulação a um valor explícito, sem inventar colisões. */
export function movementSpeed(state: MovementState): number {
  return Math.hypot(state.vx, state.vy, state.vz);
}
