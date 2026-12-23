import { tacticalEdge, roundApproachEdge, ROUND_APPROACH_LABELS, DEFAULT_TACTICS, type MatchTactics, type RoundApproach } from "./tactics";
import { START_MONEY, awardRoundMoney, planTeamBuy, planManualTeamBuy, weaponKillReward, type BuyStrategy } from "./economy";
import { applyCarriedEquipment, countRecoverableEnemyWeapons, emptyInventory, resolveRoundInventory, type PlayerInventory } from "./inventory";
import { MAP_DATA, getNukeFloor } from "./mapData";
import { evaluateEnemyPerception, chooseDefensiveReaction, type DefensiveReaction, type PerceptionObstacle, type PerceptionResult } from "./perception";
import { intersectSegments2D, segmentBlockedByObstacles, type TacticalObstacle } from "./geometry";

export type Side = "CT" | "T";
export type Player = {
  id: string;
  name: string;
  role: "IGL" | "AWPer" | "Entry" | "Support" | "Lurker";
  aim: number;
  gamesense: number;
  utility: number;
  consistency: number;
  age?: number;
  potential?: number;
  nationality?: string;
};
export type Team = { name: string; players: Player[]; rating: number };
export type PrimaryRoundAction = "rush" | "contact" | "fake" | "hold" | "info-push";
export type PostPlantAction = "retake" | "save" | "defend-site";
export type FailedEntryAction = "invade-other-site" | "fake-rotation" | "recover-bomb" | "fight-for-bomb" | "save";
export type RoundEndAction = "hunt-weapons" | "save-equipment" | "intercept-exit";
export type RoundPlan = { endRoundAction?: RoundEndAction; attack?: import("./tactics").SideTactic; defence?: import("./tactics").SideTactic; buyStrategy?: BuyStrategy; primaryAction?: PrimaryRoundAction; midRoundPrimaryAction?: PrimaryRoundAction; postPlantAction?: PostPlantAction; postPlantApproach?: RoundApproach; failedEntryAction?: FailedEntryAction; failedEntryApproach?: RoundApproach; approach?: RoundApproach; midRoundApproach?: RoundApproach };
function primaryActionEdge(action: PrimaryRoundAction | undefined, side: Side): number {
  if (!action) return 0;
  const edge: Record<PrimaryRoundAction, number> = {
    rush: side === "T" ? 0.006 : 0,
    contact: side === "T" ? 0.008 : 0,
    fake: side === "T" ? 0.007 : 0,
    hold: side === "CT" ? 0.006 : 0,
    "info-push": side === "CT" ? 0.005 : 0,
  };
  return edge[action];
}
export type MidRoundContext = { event: "contact" | "utility" | "information"; location: "A" | "B" | "mid"; timeRemainingSeconds: number; bombStatus: "not-planted"; friendlyAliveEstimate: number; enemiesSpotted: number; utilityChargesRemaining: number };
export type PostPlantContext = { bombStatus: "planted"; site: "A" | "B"; bombTimerSeconds: 40; ctAliveEstimate: number; tAliveEstimate: number; defuseKitAvailable: boolean };
export type FailedEntryContext = { bombStatus: "not-planted"; bombPossession: boolean; bombLocation: "T-carrier" | "contested" | "CT-controlled"; timeRemainingSeconds: number; siteAttempted: "A" | "B"; tAliveEstimate: number; ctAliveEstimate: number };
export type RoundEndContext = { roundWinner: "home" | "away"; bombPlanted: boolean; bombOutcome?: "exploded" | "defused"; homeSurvivors: number; awaySurvivors: number; recoverableEnemyWeapons: number; canInterceptExit: boolean };

export type TacticalMapPlayer = { id: string; name: string; side: Side; x: number; y: number; facing: number; alive: boolean; carryingBomb?: boolean; weapon?: string | null; armor?: string | null; utility?: string[] };
export type TacticalProjectile = { id: string; ownerId: string; kind: "smoke" | "flash" | "he" | "molotov" | "incendiary"; from: [number, number]; to: [number, number]; progress: number; arcHeight?: number };

export type CoordinatedUtilityThrow = { playerId: string; utilityId: string; kind: TacticalProjectile["kind"]; target: [number, number]; delaySeconds: number; purpose: string; comboId: string };

/** Planeia combinações de utilitários, privilegiando lançadores diferentes e funções adequadas. */
export function buildCoordinatedUtilityPlan(players: Player[], inventories: Record<string, PlayerInventory>, side: Side, site: "A" | "B", sitePoint: [number, number], approach: RoundApproach = "default"): CoordinatedUtilityThrow[] {
  const defaultPriority: Array<{ kind: TacticalProjectile["kind"]; purpose: string; delay: number }> = [
    { kind: "smoke", purpose: "bloquear linhas de visão para a entrada", delay: 0 },
    { kind: "flash", purpose: "flash de preparação para o entry", delay: 0.65 },
    { kind: "flash", purpose: "segunda flash para a entrada sincronizada", delay: 1.25 },
    { kind: "molotov", purpose: "limpar posição defensiva", delay: 1.8 },
    { kind: "incendiary", purpose: "negar espaço e atrasar rotação", delay: 1.8 },
    { kind: "he", purpose: "dano de preparação antes do contacto", delay: 2.2 },
  ];
  const rush = approach.startsWith("rush") || approach === "aggressive-push";
  const contact = approach.startsWith("contact") || approach === "slow-default";
  const retake = approach === "retake" || approach === "fast-retake";
  const priority = rush
    ? [defaultPriority[1], defaultPriority[0], defaultPriority[2], defaultPriority[3], defaultPriority[5]]
    : contact
      ? [defaultPriority[0], defaultPriority[3], defaultPriority[5], defaultPriority[1], defaultPriority[2]]
      : retake
        ? [defaultPriority[0], defaultPriority[1], defaultPriority[2], defaultPriority[3], defaultPriority[5]]
        : approach.startsWith("fake")
          ? [defaultPriority[0], defaultPriority[1], defaultPriority[3], defaultPriority[2], defaultPriority[5]]
          : defaultPriority;
  const orderedPriority = priority.map((item, index) => ({ ...item, delay: index * 0.65 }));
  const kindOf = (id: string): TacticalProjectile["kind"] | undefined => /smoke/i.test(id) ? "smoke" : /flash/i.test(id) ? "flash" : /molotov/i.test(id) ? "molotov" : /incendiary|fire/i.test(id) ? "incendiary" : /(^|[_-])he($|[_-])|grenade/i.test(id) ? "he" : undefined;
  const remaining = players.map(player => ({ player, items: [...(inventories[player.id]?.utility ?? [])].filter(item => item !== "kit") }));
  const used = new Set<string>();
  const result: CoordinatedUtilityThrow[] = [];
  for (const wanted of orderedPriority) {
    const candidates = remaining.flatMap(entry => entry.items.map((item,index)=>({ ...entry,item,index,kind:kindOf(item) })).filter(item=>item.kind===wanted.kind));
    if (!candidates.length) continue;
    const roleScore = (p: Player) => wanted.kind === "smoke" ? (p.role==="Support"?30:p.role==="IGL"?15:0) : wanted.kind==="flash" ? (p.role==="Entry"?30:p.role==="Support"?20:0) : (p.role==="Support"?20:p.role==="Lurker"?10:0);
    candidates.sort((a,b)=>(roleScore(b.player)+b.player.utility*.15+(used.has(b.player.id)?-100:0))-(roleScore(a.player)+a.player.utility*.15+(used.has(a.player.id)?-100:0)));
    const selected=candidates[0];
    const holder=remaining.find(entry=>entry.player.id===selected.player.id)!;
    holder.items.splice(selected.index,1);
    used.add(selected.player.id);
    const offset=result.length, sideOffset=side==="T"?1:-1;
    result.push({ playerId:selected.player.id, utilityId:selected.item, kind:wanted.kind,
      target:[clamp(sitePoint[0]+sideOffset*(wanted.kind==="smoke"?5:wanted.kind==="flash"?-3:2),2,98),clamp(sitePoint[1]+(offset-2)*2.5,2,98)],
      delaySeconds:wanted.delay,purpose:wanted.purpose,comboId:`exec-${site.toLowerCase()}-${side.toLowerCase()}` });
  }
  return result;
}

/** Obstáculo 2D com altura física em unidades de jogo, usado para validar lançamentos por cima de paredes. */
export type WallMaterial = "wood" | "drywall" | "glass" | "metal" | "concrete" | "stone";
export type TacticalWall = TacticalObstacle & { height?: number; material?: WallMaterial; thickness?: number };
export type ShotPenetrationResult = { penetrated: boolean; damageMultiplier: number; wallsPenetrated: number; remainingPower: number };

/** Resolve penetração sequencial: cada superfície consome energia conforme material e espessura. */
export function resolveShotPenetration(
  from: [number, number], to: [number, number], shotHeight: number, weaponId: string, walls: TacticalWall[],
): ShotPenetrationResult {
  // IDs alinhados com BUY_ITEMS/equipamento da carreira (ex.: "smg", "galil", "famas").
  // Valores são coeficientes heurísticos de penetração, não dados balísticos oficiais do CS2.
  const id = weaponId.toLowerCase().replace(/[^a-z0-9]/g, "");
  const weaponPower = /awp|ssg08|scar20|g3sg1/.test(id) ? 3.8
    : /ak47|m4|m4a1|aug|sg553|galil|famas|rifle/.test(id) ? 2.5
      : /smg|mp9|mac10|mp7|ump|p90|bizon/.test(id) ? 1.65
        : /deagle|revolver/.test(id) ? 1.45
          : /nova|xm1014|mag7|sawedoff/.test(id) ? 0.65 : 1.0;
  const resistance: Record<WallMaterial, number> = {
    glass: 0.12, wood: 0.28, drywall: 0.42, metal: 0.95, stone: 1.25, concrete: 1.55,
  };
  const crossings = walls.flatMap(wall => {
    const hit = intersectSegments2D(from, to, wall.from, wall.to);
    if (!hit || (wall.height !== undefined && wall.height < shotHeight)) return [];
    const shotX = to[0] - from[0];
    const shotY = to[1] - from[1];
    const wallX = wall.to[0] - wall.from[0];
    const wallY = wall.to[1] - wall.from[1];
    const shotLength = Math.hypot(shotX, shotY);
    const wallLength = Math.hypot(wallX, wallY);
    // |cross| mede o seno do ângulo entre trajetória e parede:
    // 1 = impacto perpendicular; próximo de 0 = raspão quase paralelo.
    const incidence = shotLength > 0 && wallLength > 0
      ? Math.abs(shotX * wallY - shotY * wallX) / (shotLength * wallLength)
      : 1;
    return [{ wall, t: hit.kind === "point" ? hit.t : (hit.startT + hit.endT) / 2, incidence }];
  }).sort((a, b) => a.t - b.t);
  // Unknown wall height is not safe to treat as a thin, penetrable surface.
  // Keep the result conservative until sourced geometry provides its dimensions.
  if (crossings.some(({ wall }) => wall.height === undefined)) {
    return { penetrated: false, damageMultiplier: 0, wallsPenetrated: 0, remainingPower: 0 };
  }
  let remainingPower = weaponPower;
  let wallsPenetrated = 0;
  for (const { wall, incidence } of crossings) {
    const material = wall.material ?? "concrete";
    // Ângulo rasante aumenta a espessura efetiva atravessada. O limite evita
    // divisões extremas; é uma aproximação 2D até existir geometria 3D calibrada.
    const angleFactor = 1 / Math.max(0.15, incidence);
    const cost = resistance[material] * Math.max(0.25, wall.thickness ?? 1) * angleFactor;
    if (remainingPower <= cost) return { penetrated: false, damageMultiplier: 0, wallsPenetrated, remainingPower: 0 };
    remainingPower -= cost;
    wallsPenetrated++;
  }
  const damageMultiplier = crossings.length === 0 ? 1 : clamp(0.35 + 0.65 * remainingPower / weaponPower, 0.2, 0.95);
  return { penetrated: true, damageMultiplier, wallsPenetrated, remainingPower };
}

/**
 * Verifica se o arco de uma granada ultrapassa todos os segmentos de parede atravessados.
 * arcHeight representa a altura máxima do arco; a altura no ponto de cruzamento segue uma parábola.
 */
export function canGrenadeClearWalls(from: [number, number], to: [number, number], arcHeight: number, walls: TacticalWall[]): boolean {
  const heightAt = (travel: number) => Math.max(0, 4 * Math.max(0, arcHeight) * travel * (1 - travel));
  for (const wall of walls) {
    const intersection = intersectSegments2D(from, to, wall.from, wall.to);
    if (!intersection) continue;
    const lowestCrossingHeight = intersection.kind === "point"
      ? heightAt(intersection.t)
      // A parábola é côncava; a menor altura num intervalo ocorre num dos extremos.
      : Math.min(heightAt(intersection.startT), heightAt(intersection.endT));
    if (lowestCrossingHeight <= Math.max(0, wall.height ?? Number.POSITIVE_INFINITY)) return false;
  }
  return true;
}
/** Bloqueio de tiro por cobertura: altura constante simplificada em relação ao plano 2D. */
export function canShotReachTarget(
  from: [number, number], to: [number, number], shotHeight: number, walls: TacticalWall[],
): boolean {
  return !segmentBlockedByObstacles(from, to, walls, Math.max(0, shotHeight));
}

export type TacticalEffect = { id: string; kind: "smoke" | "flash" | "he" | "molotov" | "incendiary"; x: number; y: number; radius: number; remainingSeconds: number };

/** Verifica se o segmento do disparo atravessa o volume circular de uma smoke ativa. */
export function shotIntersectsSmoke(
  from: [number, number], to: [number, number], smokes: Pick<TacticalEffect, "x" | "y" | "radius" | "remainingSeconds">[],
): boolean {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const lengthSquared = dx * dx + dy * dy;
  return smokes.some(smoke => {
    if (smoke.remainingSeconds <= 0 || smoke.radius <= 0) return false;
    const t = lengthSquared === 0 ? 0 : clamp(((smoke.x - from[0]) * dx + (smoke.y - from[1]) * dy) / lengthSquared, 0, 1);
    const closestX = from[0] + dx * t;
    const closestY = from[1] + dy * t;
    return Math.hypot(smoke.x - closestX, smoke.y - closestY) <= smoke.radius;
  });
}

/** Fogo de supressão através de smoke: a leitura tática melhora a precisão, sem a tornar normal. */
export function smokeSuppressionAccuracy(gamesense: number): number {
  return clamp(0.08 + clamp(gamesense, 0, 100) * 0.0016, 0.08, 0.24);
}
export type RoundVoiceEvent = { category: "enemy-spotted" | "enemy-heard" | "enemy-down" | "flash" | "smoke" | "grenade" | "bomb-planted" | "bomb-defused" | "rotate" | "retreat" | "hold-angle" | "round-win" | "round-loss"; speakerId: string; team: Side };
export type RoundVisualFrame = { round: number; elapsedSeconds: number; message: string; voiceEvent?: RoundVoiceEvent; players: TacticalMapPlayer[]; projectiles?: TacticalProjectile[]; effects?: TacticalEffect[]; shot?: { from: [number, number]; to: [number, number]; weapon: string; attackerId: string; victimId: string; damage?: number; wallsPenetrated?: number; throughSmoke?: boolean; armorDamage?: number; armorRemaining?: number }; bomb?: { x: number; y: number; status: "carried" | "dropped" | "planted" | "defused" | "exploded"; carrierId?: string; site?: "A" | "B" } };

/** Interpolates consecutive simulation snapshots for smooth 2D replay rendering. */
export function interpolateRoundVisualFrame(from: RoundVisualFrame, to: RoundVisualFrame, progress: number): RoundVisualFrame {
  const t = Math.max(0, Math.min(1, progress));
  const lerp = (start: number, end: number) => start + (end - start) * t;
  const previousPlayers = new Map(from.players.map(player => [player.id, player]));
  const players = to.players.map(player => {
    const previous = previousPlayers.get(player.id);
    if (!previous) return player;
    const turn = ((player.facing - previous.facing + 540) % 360) - 180;
    return {
      ...(t < 1 ? previous : player),
      x: lerp(previous.x, player.x),
      y: lerp(previous.y, player.y),
      facing: ((previous.facing + turn * t) % 360 + 360) % 360,
    };
  });
  const previousProjectiles = new Map((from.projectiles ?? []).map(projectile => [projectile.id, projectile]));
  const projectiles = (to.projectiles ?? []).map(projectile => {
    const previous = previousProjectiles.get(projectile.id);
    return previous ? { ...projectile, progress: lerp(previous.progress, projectile.progress) } : projectile;
  });
  const previousEffects = new Map((from.effects ?? []).map(effect => [effect.id, effect]));
  const effects = (to.effects ?? []).map(effect => {
    const previous = previousEffects.get(effect.id);
    return previous ? { ...effect, x: lerp(previous.x, effect.x), y: lerp(previous.y, effect.y), radius: lerp(previous.radius, effect.radius), remainingSeconds: lerp(previous.remainingSeconds, effect.remainingSeconds) } : effect;
  });
  const bomb = from.bomb && to.bomb
    ? { ...to.bomb, x: lerp(from.bomb.x, to.bomb.x), y: lerp(from.bomb.y, to.bomb.y) }
    : t < 1 ? from.bomb : to.bomb;
  return {
    ...to,
    elapsedSeconds: lerp(from.elapsedSeconds, to.elapsedSeconds),
    message: t < 1 ? from.message : to.message,
    players,
    projectiles,
    effects,
    bomb,
    shot: t >= 0.8 ? to.shot : undefined,
  };
}

export type MatchStep = { type: "choose"; phase: "start"; round: number; side: Side; score: [number, number] } | { type: "choose"; phase: "mid"; round: number; side: Side; score: [number, number]; context: MidRoundContext } | { type: "choose"; phase: "afterplant"; round: number; side: Side; score: [number, number]; context: PostPlantContext } | { type: "choose"; phase: "failed-entry"; round: number; side: "T"; score: [number, number]; context: FailedEntryContext } | { type: "choose"; phase: "round-end"; round: number; side: Side; score: [number, number]; context: RoundEndContext } | { type: "visual"; frame: RoundVisualFrame } | { type: "round"; log: RoundLog };
export type RoundLog = {
  round: number;
  winner: "home" | "away";
  score: [number, number];
  side: Side;
  method: string;
  mvp: string;
  homeSpent: number;
  awaySpent: number;
  homeBank: number;
  awayBank: number;
  homeSurvivors: number;
  awaySurvivors: number;
  weaponDrops: string[];
  tacticalPlan: string;
  midRoundContext?: MidRoundContext;
  bomb?: { site: "A" | "B"; timerSeconds: 40; plantSeconds: 3.2; outcome: "exploded" | "defused"; defuseSeconds?: 5 | 10; damageByPlayer: Record<string, number>; eliminatedPlayers?: string[] };
  endRound?: { action: RoundEndAction; salvagedWeapons: string[]; exitKills: number };
};
export type MatchCompetition = "regional" | "international";
export type MatchResult = {
  competition?: MatchCompetition;
  home: Team;
  away: Team;
  score: [number, number];
  winner: "home" | "away" | "draw";
  rounds: RoundLog[];
  overtimeCount: number;
  map: string;
  durationMinutes: number;
  playerStats: Record<string, { kills: number; deaths: number; assists: number; rating: number; bombDamage?: number; shotsFired: number; shotsHit: number; damageDealt: number; headshots: number; positionalErrors: number; backstabKills: number }>;
  finalEconomy: { home: Record<string, number>; away: Record<string, number> };
  finalInventory: { home: Record<string, PlayerInventory>; away: Record<string, PlayerInventory> };
};

export const MAPS = ["Ancient", "Anubis", "Cache", "Dust II", "Inferno", "Mirage", "Nuke"];

/** Recompensa individual por eliminações: aplica-se a todos os jogadores, ganhem ou percam a ronda. */
/** Dano C4 aproximado por distância; armadura reduz a perda de vida para metade. */
export function calculateBombDamage(distanceMeters: number, hasArmor: boolean): number {
  const distance = clamp(distanceMeters, 0, 2500);
  const rawDamage = Math.round(500 * Math.exp(-distance / 500));
  return Math.round(rawDamage * (hasArmor ? 0.5 : 1));
}

export type TacticalPosition = { x: number; y: number; facing: number; lane: "A" | "B" | "mid" | "rotate" };
// Os pontos de referência e spawns vêm da cartografia 2D versionada em mapData.ts.
const distance2D = (a: TacticalPosition, b: TacticalPosition) => Math.hypot(a.x - b.x, a.y - b.y);
const bearingDegrees = (from: TacticalPosition, to: TacticalPosition) => (Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI + 360) % 360;
const angleDifference = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** Mantém a orientação visual alinhada com o último deslocamento no radar 2D. */
function updateFacingFromMovement(player: TacticalMapPlayer, previousX: number, previousY: number): void {
  const dx = player.x - previousX;
  const dy = player.y - previousY;
  if (Math.hypot(dx, dy) > 0.02) player.facing = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
}

/** Calcula pontos de apoio por jogador para que a equipa continue a reagir durante os duelos. */
export function calculateSupportMovementTarget(map: string, side: Side, lane: "A" | "B" | "mid" | "rotate", playerIndex: number, currentPosition?: [number, number]): [number, number] {
  const profile = MAP_DATA[map] ?? MAP_DATA.Mirage;
  const resolvedLane: "A" | "B" | "mid" = lane === "rotate"
    ? currentPosition
      ? (Math.hypot(currentPosition[0] - profile.sites.A[0], currentPosition[1] - profile.sites.A[1]) <= Math.hypot(currentPosition[0] - profile.sites.B[0], currentPosition[1] - profile.sites.B[1]) ? "A" : "B")
      : "mid"
    : lane;
  const anchor = side === "T"
    ? profile.routes[resolvedLane][profile.routes[resolvedLane].length - 1] ?? profile.sites[resolvedLane === "mid" ? "A" : resolvedLane]
    : resolvedLane === "mid" ? profile.mid : profile.sites[resolvedLane];
  const slot = ((playerIndex % 5) - 2);
  const spreadX = side === "T" ? -slot * 1.15 : slot * 1.15;
  const spreadY = side === "T" ? Math.abs(slot) * 0.65 : -Math.abs(slot) * 0.65;
  return [clamp(anchor[0] + spreadX, 1, 99), clamp(anchor[1] + spreadY, 1, 99)];
}

/** Mede surpresa de flanco e exposição com base na geometria e orientação dos jogadores. */
export function calculatePositioningAdvantage(attacker: TacticalPosition, defender: TacticalPosition): { distance: number; behindAngle: number; isBehind: boolean; surprise: number } {
  const distance = distance2D(attacker, defender);
  const approachAngle = bearingDegrees(defender, attacker);
  const behindAngle = angleDifference(approachAngle, defender.facing);
  const isBehind = behindAngle >= 125;
  const surprise = isBehind ? clamp((behindAngle - 125) / 55, 0, 1) : 0;
  return { distance, behindAngle, isBehind, surprise };
}

/** Cria posições individuais aproximadas em corredores do mapa; não substitui navegação por colisões. */
export function createDuelPositions(map: string, side: Side, lane: "A" | "B" | "mid", attacker: Player, defender: Player, attackerMobility = 1, defenderMobility = 1, obstacles: PerceptionObstacle[] = [], smokes: Pick<TacticalEffect, "x" | "y" | "radius" | "remainingSeconds">[] = []): { attacker: TacticalPosition; defender: TacticalPosition; positioningError: boolean; defensiveReaction: DefensiveReaction; perception: PerceptionResult; attackerPerception: PerceptionResult } {
  const legacy = MAP_DATA[map] ?? MAP_DATA.Mirage;
  const route = legacy.routes[lane];
  const routeEnd = route[route.length - 1] ?? (lane === "mid" ? legacy.mid : legacy.sites[lane]);
  const routeBeforeEnd = route[route.length - 2] ?? legacy.attackSpawns.T;
  const dx = routeEnd[0] - routeBeforeEnd[0];
  const dy = routeEnd[1] - routeBeforeEnd[1];
  const routeLength = Math.hypot(dx, dy) || 1;
  const directionX = dx / routeLength;
  const directionY = dy / routeLength;
  const perpendicularX = -directionY;
  const perpendicularY = directionX;
  // O duelo ocorre no último corredor da rota da equipa atacante, não num ponto genérico do site.
  const spread = 5.5;
  const attackSign = side === "T" ? -1 : 1;
  const attackNoise = (Math.random() - 0.5) * 2.2 * attackerMobility;
  const defenceNoise = (Math.random() - 0.5) * 1.8 * defenderMobility;
  const attack: TacticalPosition = {
    x: routeEnd[0] + directionX * attackSign * spread + perpendicularX * attackNoise,
    y: routeEnd[1] + directionY * attackSign * spread + perpendicularY * attackNoise,
    facing: 0,
    lane,
  };
  const defence: TacticalPosition = {
    x: routeEnd[0] - directionX * attackSign * spread + perpendicularX * defenceNoise,
    y: routeEnd[1] - directionY * attackSign * spread + perpendicularY * defenceNoise,
    facing: 0,
    lane,
  };
  attack.facing = bearingDegrees(attack, defence);
  const expectedEnemyBearing = bearingDegrees(defence, attack);
  defence.facing = (expectedEnemyBearing + (Math.random() - 0.5) * 130 + 360) % 360;
  const perception = evaluateEnemyPerception({
    observer: { x: defence.x, y: defence.y, facing: defence.facing, visionRange: 24, hearingRange: 38, awareness: defender.gamesense, reaction: defender.consistency, ...(map === "Nuke" ? { level: getNukeFloor(defence.x, defence.y) } : {}) },
    enemy: { x: attack.x, y: attack.y, moving: true, sprinting: side === "T", noise: side === "T" ? 0.8 : 0.45, ...(map === "Nuke" ? { level: getNukeFloor(attack.x, attack.y) } : {}) },
    obstacles,
  });
  const reaction = chooseDefensiveReaction({ perception, teammatesAlive: 4, enemiesEstimated: perception.detected ? 1 : 0, bombThreat: false, utilityThreat: false, hasCover: true, assignedToSite: true });
  if (perception.detected) {
    const bearingRadians = perception.bearing * Math.PI / 180;
    const movement = clamp(1.2 + (1 - perception.confidence) * 3.2, 1.2, 3.8) * defenderMobility;
    if (reaction === "hold-angle") {
      defence.facing = perception.bearing;
    } else if (reaction === "reposition") {
      const lateral = defender.gamesense >= attacker.gamesense ? 1 : -1;
      defence.x += -Math.sin(bearingRadians) * movement * lateral;
      defence.y += Math.cos(bearingRadians) * movement * lateral;
      defence.facing = perception.bearing;
    } else if (reaction === "retreat") {
      defence.x -= Math.cos(bearingRadians) * movement;
      defence.y -= Math.sin(bearingRadians) * movement;
      defence.facing = perception.bearing;
    } else if (reaction === "investigate") {
      const estimatedBearing = bearingDegrees(defence, { x: perception.estimatedPosition[0], y: perception.estimatedPosition[1], facing: 0, lane });
      defence.x += Math.cos(estimatedBearing * Math.PI / 180) * movement * 0.65;
      defence.y += Math.sin(estimatedBearing * Math.PI / 180) * movement * 0.65;
      defence.facing = estimatedBearing;
    } else {
      const defenderSide: Side = side === "T" ? "CT" : "T";
      const target = calculateSupportMovementTarget(map, defenderSide, "rotate", 0, [defence.x, defence.y]);
      const targetBearing = bearingDegrees(defence, { x: target[0], y: target[1], facing: 0, lane });
      defence.x += Math.cos(targetBearing * Math.PI / 180) * movement;
      defence.y += Math.sin(targetBearing * Math.PI / 180) * movement;
      defence.facing = targetBearing;
    }
  }
  // Falhas de leitura/rotação são mais comuns com game sense e consistência baixos.
  const positioningErrorChance = clamp(0.28 - defender.gamesense * 0.0015 - defender.consistency * 0.0007 + attacker.gamesense * 0.0006, 0.04, 0.35);
  const positioningError = Math.random() < positioningErrorChance;
  if (positioningError) {
    defence.facing = (defence.facing + (Math.random() < 0.5 ? 90 : -90) + 360) % 360;
    defence.x += (Math.random() - 0.5) * 12 * defenderMobility;
    defence.y += (Math.random() - 0.5) * 12 * defenderMobility;
  }
  // Lurkers podem procurar um ângulo lateral no corredor, sem abandonar a rota do mapa.
  if (attacker.role === "Lurker" && Math.random() < 0.42) {
    attack.x += perpendicularX * (side === "T" ? 7 : -7) * attackerMobility;
    attack.y += perpendicularY * (side === "T" ? 7 : -7) * attackerMobility;
  }
  for (const position of [attack, defence]) {
    position.x = clamp(position.x, 0, 100);
    position.y = clamp(position.y, 0, 100);
  }
  const smokeObscured = shotIntersectsSmoke([attack.x, attack.y], [defence.x, defence.y], smokes);
  // O atacante também precisa de informação sensorial própria; não recebe automaticamente
  // a informação do defensor. Obstáculos e pisos verticais são avaliados nos dois sentidos.
  const attackerPerception = evaluateEnemyPerception({
    observer: {
      x: attack.x, y: attack.y, facing: attack.facing,
      visionRange: 24, hearingRange: 38,
      awareness: attacker.gamesense, reaction: attacker.consistency,
      ...(map === "Nuke" ? { level: getNukeFloor(attack.x, attack.y) } : {}),
    },
    enemy: {
      x: defence.x, y: defence.y, moving: true, sprinting: side !== "T",
      noise: side === "CT" ? 0.8 : 0.45,
      ...(map === "Nuke" ? { level: getNukeFloor(defence.x, defence.y) } : {}),
    },
    obstacles,
    smokeObscured,
  });
  return { attacker: attack, defender: defence, positioningError, defensiveReaction: reaction, perception, attackerPerception };
}

export type HitZone = "head" | "chest" | "stomach" | "legs";
type WeaponDamageProfile = { head: number; chest: number; stomach: number; legs: number; accuracy: number };
const WEAPON_DAMAGE: Record<string, WeaponDamageProfile> = {
  ak47: { head: 111, chest: 27, stomach: 34, legs: 27, accuracy: 0.69 },
  m4: { head: 92, chest: 23, stomach: 29, legs: 23, accuracy: 0.72 },
  awp: { head: 448, chest: 115, stomach: 143, legs: 85, accuracy: 0.61 },
  galil: { head: 92, chest: 23, stomach: 29, legs: 23, accuracy: 0.65 },
  famas: { head: 84, chest: 21, stomach: 26, legs: 21, accuracy: 0.67 },
  smg: { head: 104, chest: 26, stomach: 32, legs: 19, accuracy: 0.76 },
  deagle: { head: 185, chest: 53, stomach: 66, legs: 45, accuracy: 0.58 },
  glock: { head: 76, chest: 19, stomach: 24, legs: 19, accuracy: 0.66 },
  usp: { head: 140, chest: 35, stomach: 43, legs: 26, accuracy: 0.68 },
};

/** Dano por impacto: valores aproximados inspirados nos perfis de dano do CS2. */
export function calculateShotDamage(weaponId: string, zone: HitZone, armorId: string | null = null): number {
  const profile = WEAPON_DAMAGE[weaponId] ?? WEAPON_DAMAGE.glock;
  const raw = profile[zone];
  const protectedZone = zone !== "head" || armorId === "helmet";
  return Math.max(1, Math.round(raw * (armorId && protectedZone ? 0.5 : 1)));
}

/** Aplica absorção e desgaste do colete/capacete ao longo da ronda. */
export function resolveArmoredDamage(baseDamage: number, zone: HitZone, armorId: string | null, armorPoints: number): { healthDamage: number; armorDamage: number } {
  const protectsZone = armorId === "helmet" || armorId === "kevlar" && zone !== "head";
  if (!protectsZone || armorPoints <= 0) return { healthDamage: Math.max(0, Math.round(baseDamage)), armorDamage: 0 };
  const absorbed = Math.min(Math.max(0, armorPoints), Math.max(0, baseDamage) * 0.5);
  return { healthDamage: Math.max(0, Math.round(baseDamage - absorbed)), armorDamage: absorbed };
}

/** Penalização de precisão por estado de movimento; coeficientes aproximados, não dados oficiais de tick do CS2. */
export type FiringMovementState = "stationary" | "crouched" | "moving" | "sprinting";

export type TemporaryMobilityState = { multiplier: number; untilTick: number };

/** Aplica dano à vida persistente do jogador durante a ronda, sem permitir valores negativos. */
export function applyHealthDamage(currentHealth: number, damage: number): { health: number; lethal: boolean } {
  const health = clamp(currentHealth, 0, 100);
  const remaining = Math.max(0, health - Math.max(0, damage));
  return { health: remaining, lethal: remaining <= 0 };
}
/** Devolve a mobilidade temporária apenas enquanto a janela de recuperação está ativa. */
export function activeMobilityMultiplier(state: TemporaryMobilityState, currentTick: number): number {
  return state.untilTick >= currentTick ? clamp(state.multiplier, 0, 1) : 1;
}
/** Atualiza a penalização temporária após um impacto, renovando a recuperação sem acumular estados expirados. */
export function applyMobilityImpact(
  state: TemporaryMobilityState,
  damage: number,
  currentTick: number,
  recoveryTicks = 36,
): TemporaryMobilityState {
  const severity = clamp(Math.max(0, damage) / 100, 0, 1);
  if (severity < 0.08) return state;
  return {
    multiplier: Math.min(
      activeMobilityMultiplier(state, currentTick),
      clamp(1 - severity * 0.28, 0.62, 0.96),
    ),
    untilTick: Math.max(state.untilTick, currentTick + Math.max(0, recoveryTicks)),
  };
}
/** Infere o estado de disparo a partir da ação escolhida e da reação defensiva.
 * Sem ordem explícita, não presume que todos os atacantes T estejam sempre a correr.
 */
export function resolveFiringMovementState(
  side: Side,
  defensiveReaction: DefensiveReaction,
  primaryAction?: PrimaryRoundAction,
  approach?: RoundApproach,
): FiringMovementState {
  if (side === "CT") return defensiveReaction === "hold-angle" ? "stationary" : "moving";
  if (
    primaryAction === "rush" ||
    approach === "rush-mid" || approach === "rush-a" || approach === "rush-b" ||
    approach === "aggressive-push" || approach === "fast-retake"
  ) return "sprinting";
  if (
    primaryAction === "hold" ||
    approach === "hold-a" || approach === "hold-b" ||
    approach === "crossfire-a" || approach === "crossfire-b"
  ) return "stationary";
  return "moving";
}

export function movementAccuracyMultiplier(state: FiringMovementState): number {
  const multipliers: Record<FiringMovementState, number> = {
    stationary: 1,
    crouched: 1.06,
    moving: 0.8,
    sprinting: 0.58,
  };
  return multipliers[state];
}

function weaponRecoilStep(weaponId: string): number {
  const id = weaponId.toLowerCase();
  return /awp|ssg08|scar20|g3sg1/.test(id) ? 0.045
    : /mp9|mac10|mp7|ump|p90|bizon|smg/.test(id) ? 0.032
      : /deagle|revolver|glock|usp/.test(id) ? 0.075
        : /nova|xm1014|mag7|sawedoff/.test(id) ? 0.04 : 0.055;
}

/** Penalização acumulada sem pausa entre disparos; aproximação genérica de spray. */
export function burstRecoilAccuracyMultiplier(weaponId: string, consecutiveShotIndex: number): number {
  return clamp(1 - Math.max(0, consecutiveShotIndex) * weaponRecoilStep(weaponId), 0.42, 1);
}

/** Precisão em rajadas curtas: parte do recuo é recuperada entre rajadas.
 * recoveryRetention representa a fração de recuo que permanece após a pausa.
 * Não reproduz padrões oficiais nem tempos exatos de recuperação do CS2.
 */
export function controlledBurstAccuracyMultiplier(
  weaponId: string,
  shotIndex: number,
  burstSize = 3,
  recoveryRetention = 0.35,
  consistency = 70,
): number {
  if (shotIndex < 0) return 1;
  const size = Math.max(1, Math.floor(burstSize));
  // Consistência elevada reduz o recuo residual após a pausa entre rajadas.
  const consistencyAdjustedRetention = clamp(recoveryRetention - (clamp(consistency, 0, 100) - 70) * 0.003, 0.18, 0.58);
  const retention = clamp(consistencyAdjustedRetention, 0, 1);
  const step = weaponRecoilStep(weaponId);
  const burstNumber = Math.floor(shotIndex / size);
  const positionInBurst = shotIndex % size;
  const retainedRecoil = retention === 1
    ? step * size * burstNumber
    : step * size * retention * (1 - Math.pow(retention, burstNumber)) / (1 - retention);
  return clamp(1 - retainedRecoil - positionInBurst * step, 0.42, 1);
}

/** Probabilidade final de acerto por disparo, reunindo atributos, movimento, alcance, rajada e informação sensorial. Coeficientes heurísticos, não balística oficial do CS2. */
export function calculateEffectiveShotAccuracy(
  aim: number,
  consistency: number,
  weaponId: string,
  movement: FiringMovementState,
  distance: number,
  shotIndex: number,
  sensoryAccuracyFactor = 1,
  surpriseAccuracyBonus = 0,
  attackerMobilityFactor = 1,
): number {
  const baseAccuracy = calculateShotAccuracy(aim, consistency, weaponId);
  const movementFactor = movementAccuracyMultiplier(movement);
  const rangeFactor = rangeAccuracyMultiplier(weaponId, distance);
  const burstFactor = controlledBurstAccuracyMultiplier(weaponId, shotIndex, 3, 0.35, consistency);
  return clamp(
    (baseAccuracy * movementFactor * rangeFactor * burstFactor + surpriseAccuracyBonus)
      * clamp(sensoryAccuracyFactor, 0, 1)
      * clamp(attackerMobilityFactor, 0, 1),
    0.02,
    0.97,
  );
}

/** Intervalo aproximado entre disparos por família de arma (ms); abstração leve, não cadência oficial por arma. */
export function weaponFireIntervalMs(weaponId: string): number {
  const id = weaponId.toLowerCase();
  return /awp|ssg08|scar20|g3sg1/.test(id) ? 950
    : /nova|xm1014|mag7|sawedoff/.test(id) ? 650
      : /deagle|revolver/.test(id) ? 380
        : /glock|usp|p250|five.?seven|tec.?9|cz75/.test(id) ? 180
          : /mp9|mac10|mp7|ump|p90|bizon|smg/.test(id) ? 95 : 105;
}

/** Número máximo de tiros que cabem na janela do duelo, respeitando a cadência estimada. */
export function shotsWithinFiringWindow(weaponId: string, windowMs = 1100, maxShots = 12): number {
  if (windowMs <= 0 || maxShots <= 0) return 0;
  return Math.min(maxShots, Math.floor(windowMs / weaponFireIntervalMs(weaponId)) + 1);
}

/** Penalização de precisão por distância, com alcances efetivos aproximados por categoria. */
export function rangeAccuracyMultiplier(weaponId: string, distance: number): number {
  const id = weaponId.toLowerCase();
  const effectiveRange = /awp|ssg08|scar20|g3sg1/.test(id) ? 48
    : /ak47|m4|aug|sg553|galil|famas|rifle/.test(id) ? 30
      : /mp9|mac10|mp7|ump|p90|bizon|smg/.test(id) ? 18
        : /nova|xm1014|mag7|sawedoff/.test(id) ? 10 : 20;
  const excess = Math.max(0, distance - effectiveRange);
  return clamp(1 - excess / (effectiveRange * 1.8), 0.35, 1);
}

/** Probabilidade por disparo, influenciada pela pontaria, consistência e arma. */
export function calculateShotAccuracy(aim: number, consistency: number, weaponId: string): number {
  const base = WEAPON_DAMAGE[weaponId]?.accuracy ?? WEAPON_DAMAGE.glock.accuracy;
  return clamp(base + (aim - 70) * 0.0022 + (consistency - 70) * 0.0012, 0.18, 0.92);
}

/** Distribui as zonas atingidas conforme a pontaria; coeficientes heurísticos, não estatísticas oficiais do CS2. */
export function hitZoneWeights(
  aim: number,
  weaponId: string,
  movement: FiringMovementState = "stationary",
): [number, number, number, number] {
  const id = weaponId.toLowerCase();
  const precisionWeaponBonus = /awp|ssg08|scar20|g3sg1/.test(id) ? 0.035 : 0;
  // Movimento e spray desviam a distribuição dos impactos da cabeça para o tronco.
  // O efeito é separado da probabilidade total de acertar o alvo.
  const headshotMovementFactor: Record<FiringMovementState, number> = {
    stationary: 1,
    crouched: 1.08,
    moving: 0.82,
    sprinting: 0.62,
  };
  const headshotChance = clamp(
    (0.12 + (clamp(aim, 0, 100) - 70) * 0.002 + precisionWeaponBonus) * headshotMovementFactor[movement],
    0.08,
    0.3,
  );
  const remaining = 1 - headshotChance;
  return [headshotChance, remaining * (48 / 84), remaining * (22 / 84), remaining * (14 / 84)];
}

export function calculateKillBonuses(players: Player[], roundKills: Record<string, number>, roundWeapons: Record<string, string | null>): Record<string, number> {
  return Object.fromEntries(players.map(player => [player.id, (roundKills[player.id] ?? 0) * weaponKillReward(roundWeapons[player.id] ?? "")]));
}

export const starterTeam = (name: string): Team => ({
  name,
  rating: 72,
  players: [
    ["Afonso", "IGL", 70, 82, 78, 76, "PT", 24, 90],
    ["Razor", "Entry", 86, 68, 61, 77, "ES", 20, 96],
    ["Nox", "AWPer", 89, 73, 55, 70, "FR", 22, 94],
    ["Mika", "Support", 68, 76, 91, 81, "DE", 23, 91],
    ["Ghost", "Lurker", 81, 84, 66, 73, "DK", 25, 88],
  ].map(([playerName, role, aim, gamesense, utility, consistency, nationality, age, potential], i) => ({
    id: `${name.toLowerCase().replace(/\W/g, "")}-${i}`,
    name: String(playerName),
    role: role as Player["role"],
    aim: Number(aim),
    gamesense: Number(gamesense),
    utility: Number(utility),
    consistency: Number(consistency),
    age: Number(age),
    potential: Number(potential),
    nationality: String(nationality),
  })),
});

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);

function teamStrength(team: Team): number {
  return average(team.players.map(p => p.aim * 0.34 + p.gamesense * 0.28 + p.utility * 0.16 + p.consistency * 0.22));
}

function choose<T>(items: T[], weights: number[]): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

/** Seleciona o MVP apenas com o impacto desta ronda, sem contaminar com estatísticas anteriores. */
export function selectRoundMvp(players: Player[], roundKills: Record<string, number>, roundAssists: Record<string, number>, aliveIds: string[]): Player {
  if (!players.length) throw new Error("Não é possível escolher MVP sem jogadores.");
  const alive = new Set(aliveIds);
  return players.reduce((best, player) => {
    const contribution = (roundKills[player.id] ?? 0) * 3 + (roundAssists[player.id] ?? 0) * 1.5 + (alive.has(player.id) ? 1 : 0);
    const bestContribution = (roundKills[best.id] ?? 0) * 3 + (roundAssists[best.id] ?? 0) * 1.5 + (alive.has(best.id) ? 1 : 0);
    return contribution > bestContribution ? player : best;
  }, players[0]);
}

/** Simula um mapa MR12 com economia, eliminações, sobreviventes e overtime MR3. */
export function* simulateMatchFlow(home: Team, away: Team, map = MAPS[0], homeStrategy: BuyStrategy = "balanced", manualLoadout: Record<string, string> = {}, tactics: MatchTactics = DEFAULT_TACTICS, mapGeometry: TacticalWall[] = []): Generator<MatchStep, MatchResult, RoundPlan | undefined> {
  if (home.players.length !== 5 || away.players.length !== 5) {
    throw new Error("Cada equipa tem de apresentar cinco jogadores.");
  }
  const score: [number, number] = [0, 0];
  const rounds: RoundLog[] = [];
  const allPlayers = [...home.players, ...away.players];
  const stats: MatchResult["playerStats"] = Object.fromEntries(
    allPlayers.map(p => [p.id, { kills: 0, deaths: 0, assists: 0, rating: 1, bombDamage: 0, shotsFired: 0, shotsHit: 0, damageDealt: 0, headshots: 0, positionalErrors: 0, backstabKills: 0 }]),
  );
  const strengths = [teamStrength(home), teamStrength(away)];
  const baseDiff = (strengths[0] - strengths[1]) * 0.018 + (home.rating - away.rating) * 0.006;
  let roundNo = 0;
  let simulationTick = 0;
  const mobilityStates = new Map<string, { multiplier: number; untilTick: number }>(allPlayers.map(player => [player.id, { multiplier: 1, untilTick: -1 }]));
  let overtimeCount = 0;
  let homeLossStreak = 1;
  let awayLossStreak = 1;
  const approachHistory: Partial<Record<RoundApproach, number>> = {};
  let homeCash: Record<string, number> = Object.fromEntries(home.players.map(p => [p.id, START_MONEY]));
  let awayCash: Record<string, number> = Object.fromEntries(away.players.map(p => [p.id, START_MONEY]));
  let homeInventory: Record<string, PlayerInventory> = Object.fromEntries(home.players.map(p => [p.id, emptyInventory()]));
  let awayInventory: Record<string, PlayerInventory> = Object.fromEntries(away.players.map(p => [p.id, emptyInventory()]));
  const applyBuysToInventory = (buys: ReturnType<typeof planTeamBuy>["players"], inventory: Record<string, PlayerInventory>) => {
    for (const buy of buys) {
      const current = inventory[buy.playerId] ?? emptyInventory();
      for (const item of buy.purchases) {
        if (item.kind === "weapon") current.weapon = item.id;
        else if (item.kind === "armor") current.armor = item.id;
        else if (item.kind === "utility" || item.kind === "kit") current.utility.push(item.id);
      }
      inventory[buy.playerId] = current;
    }
  };

  function* playRound(homeSide: Side): Generator<MatchStep, void, RoundPlan | undefined> {
    roundNo++;
    // Cada ronda começa com jogadores restaurados; efeitos de mobilidade não atravessam o reset de ronda.
    for (const player of allPlayers) {
      mobilityStates.set(player.id, { multiplier: 1, untilTick: -1 });
    }
    const awaySide: Side = homeSide === "CT" ? "T" : "CT";
    const startPlan = (yield { type: "choose", phase: "start", round: roundNo, side: homeSide, score: [...score] }) ?? {};
    const plannedLocation = startPlan.approach === "rush-a" || startPlan.approach === "contact-a" || startPlan.approach === "late-a" ? "A"
      : startPlan.approach === "rush-b" || startPlan.approach === "contact-b" || startPlan.approach === "late-b" ? "B"
      : startPlan.approach === "mid-control" || startPlan.approach === "rush-mid" || startPlan.approach === "lurker-mid" ? "mid"
      : choose(["A", "B", "mid"] as const, [0.4, 0.4, 0.2]); 
    // A compra escolhida no início fica aplicada antes de a equipa sair das bases.
    const activeStrategy = startPlan.buyStrategy ?? homeStrategy;
    const homePlan = activeStrategy === "manual"
      ? planManualTeamBuy(home.players, homeCash, homeSide, manualLoadout)
      : planTeamBuy(home.players, homeCash, homeSide, activeStrategy);
    const awayPlan = planTeamBuy(away.players, awayCash, awaySide, "balanced");
    const homeBuy = { ...homePlan, players: applyCarriedEquipment(homePlan.players, homeInventory) };
    const awayBuy = { ...awayPlan, players: applyCarriedEquipment(awayPlan.players, awayInventory) };
    homeBuy.spent = homeBuy.players.reduce((sum, buy) => sum + buy.spent, 0);
    awayBuy.spent = awayBuy.players.reduce((sum, buy) => sum + buy.spent, 0);
    homeBuy.averagePower = homeBuy.players.reduce((sum, buy) => sum + buy.weaponPower, 0) / homeBuy.players.length;
    awayBuy.averagePower = awayBuy.players.reduce((sum, buy) => sum + buy.weaponPower, 0) / awayBuy.players.length;
    applyBuysToInventory(homeBuy.players, homeInventory);
    applyBuysToInventory(awayBuy.players, awayInventory);
    const homeRoundWeapons = Object.fromEntries(home.players.map(player => [player.id, homeInventory[player.id]?.weapon ?? null]));
    const awayRoundWeapons = Object.fromEntries(away.players.map(player => [player.id, awayInventory[player.id]?.weapon ?? null]));
    homeCash = Object.fromEntries(home.players.map(player => [player.id, Math.max(0, homeCash[player.id] - (homeBuy.players.find(buy => buy.playerId === player.id)?.spent ?? 0))]));
    awayCash = Object.fromEntries(away.players.map(player => [player.id, Math.max(0, awayCash[player.id] - (awayBuy.players.find(buy => buy.playerId === player.id)?.spent ?? 0))]));

    const midRoundContext: MidRoundContext = {
      event: choose(["contact", "utility", "information"] as const, [0.48, 0.3, 0.22]),
      location: plannedLocation,
      timeRemainingSeconds: choose([68, 72, 76, 80, 84], [1, 2, 3, 2, 1]),
      bombStatus: "not-planted",
      friendlyAliveEstimate: choose([4, 5], [0.28, 0.72]),
      enemiesSpotted: choose([0, 1, 2, 3], [0.12, 0.42, 0.32, 0.14]),
      utilityChargesRemaining: Math.min(5, home.players.reduce((total, player) => total + homeInventory[player.id].utility.filter(item => item !== "kit").length, 0)),
    };
    // Reproduz os movimentos de abertura em quadros 2D partilhados pelo motor e pelo mapa.
    const mapProfile = MAP_DATA[map] ?? MAP_DATA.Mirage;
    const visualPlayers: TacticalMapPlayer[] = allPlayers.map((player, index) => {
      const isHome = home.players.some(member => member.id === player.id);
      const playerSide = isHome ? homeSide : awaySide;
      const spawn = playerSide === "T" ? mapProfile.attackSpawns.T : mapProfile.attackSpawns.CT;
      const inventory = isHome ? homeInventory[player.id] : awayInventory[player.id];
      return { id: player.id, name: player.name, side: playerSide, x: spawn[0], y: clamp(spawn[1] + (index % 5 - 2) * 5, 5, 95), facing: playerSide === "T" ? 270 : 90, alive: true, weapon: inventory?.weapon ?? null, armor: inventory?.armor ?? null, utility: [...(inventory?.utility ?? [])] };
    });
    const tSidePlayers = homeSide === "T" ? home.players : away.players;
    const bombCarrier = choose(tSidePlayers, tSidePlayers.map(player => player.role === "Support" ? 1.5 : 1));
    const visualBomb = () => {
      const carrier = visualPlayers.find(player => player.id === bombCarrier.id);
      if (!carrier) return undefined;
      return carrier.alive
        ? { x: carrier.x, y: carrier.y, status: "carried" as const, carrierId: carrier.id }
        : { x: carrier.x, y: carrier.y, status: "dropped" as const };
    };
    const openingRoute = mapProfile.routes[plannedLocation];
    const pointAlongRoute = (route: [number, number][], progress: number): [number, number] => {
      const scaled = clamp(progress, 0, 1) * (route.length - 1);
      const segment = Math.min(route.length - 2, Math.floor(scaled));
      const local = scaled - segment;
      return [
        route[segment][0] + (route[segment + 1][0] - route[segment][0]) * local,
        route[segment][1] + (route[segment + 1][1] - route[segment][1]) * local,
      ];
    };
    for (let tick = 1; tick <= 5; tick++) {
      for (const player of visualPlayers) {
        const previousX = player.x;
        const previousY = player.y;
        const index = allPlayers.findIndex(member => member.id === player.id);
        if (player.side === "T") {
          // A rota segue pontos de referência próprios do mapa, não uma linha recta genérica.
          const stagger = ((index % 5) - 2) * 0.025;
          const [routeX, routeY] = pointAlongRoute(openingRoute, clamp(tick / 5 + stagger, 0.05, 1));
          const laneOffset = (index % 5 - 2) * 0.75;
          player.x = clamp(routeX, 1, 99);
          player.y = clamp(routeY + laneOffset, 1, 99);
        } else {
          const defenders = visualPlayers.filter(member => member.side === "CT");
          const defenderIndex = defenders.findIndex(member => member.id === player.id);
          const holdLane: "A" | "B" | "mid" = defenderIndex === 4 ? "mid" : defenderIndex % 2 === 0 ? "A" : "B";
          const hold = holdLane === "mid" ? mapProfile.mid : mapProfile.sites[holdLane];
          const spread = (defenderIndex % 2 === 0 ? -1 : 1) * (1.2 + Math.floor(defenderIndex / 2));
          const progress = 0.08 + tick * 0.075;
          player.x += (hold[0] - player.x) * progress;
          player.y += (clamp(hold[1] + spread, 1, 99) - player.y) * progress;
        }
        updateFacingFromMovement(player, previousX, previousY);
      }
      yield { type: "visual", frame: { round: roundNo, elapsedSeconds: tick * 8, message: tick === 1 ? "Saída das bases e início das rotas táticas" : "Avanço por corredores e ocupação de zonas", players: visualPlayers.map(player => ({ ...player, carryingBomb: player.id === bombCarrier.id && player.alive })), bomb: visualBomb() } };
    }
    const midPlan = (yield { type: "choose", phase: "mid", round: roundNo, side: homeSide, score: [...score], context: midRoundContext }) ?? {};
    const roundPlan: RoundPlan = { ...startPlan, ...midPlan, approach: startPlan.approach, midRoundApproach: midPlan.midRoundApproach };
    const midApproach = roundPlan.midRoundApproach ?? roundPlan.approach;
    const rotationLane: "A" | "B" | "mid" = /(?:-a$|^rotate-a|^hold-a|^late-a|^fake-a|^split-a)/.test(midApproach ?? "") ? "A"
      : /(?:-b$|^rotate-b|^hold-b|^late-b|^fake-b|^split-b)/.test(midApproach ?? "") ? "B" : "mid";
    const rotationPoint = rotationLane === "mid" ? mapProfile.mid : mapProfile.sites[rotationLane];
    for (let tick = 1; tick <= 3; tick++) {
      for (const player of visualPlayers) {
        const playerIndex = allPlayers.findIndex(member => member.id === player.id);
        const previousX = player.x;
        const previousY = player.y;
        const isT = player.side === "T";
        const isFake = (midApproach ?? "").startsWith("fake");
        const shouldMove = isT || (player.side === "CT" && (midApproach ?? "").startsWith("rotate") && playerIndex % 2 === 0);
        if (!shouldMove) continue;
        const target = isT && isFake && playerIndex % 5 >= 3 ? mapProfile.sites[rotationLane === "A" ? "B" : "A"] : rotationPoint;
        const offset = (playerIndex % 5 - 2) * 2.8;
        player.x += (target[0] + (isT ? -7 : 7) - player.x) * (0.22 + tick * 0.1);
        player.y += (clamp(target[1] + offset, 3, 97) - player.y) * (0.22 + tick * 0.1);
        updateFacingFromMovement(player, previousX, previousY);
      }
      yield { type: "visual", frame: { round: roundNo, elapsedSeconds: 40 + tick * 4, message: `Execução da decisão do treinador: ${midApproach ? ROUND_APPROACH_LABELS[midApproach] ?? midApproach : "manter plano"}`, players: visualPlayers.map(player => ({ ...player, carryingBomb: player.id === bombCarrier.id && player.alive })), bomb: visualBomb() } };
    }
    const activeTactics = { attack: roundPlan.attack ?? tactics.attack, defence: roundPlan.defence ?? tactics.defence };
    const bombPlanted = Math.random() < 0.32;
    const bombSite = plannedLocation === "A" || plannedLocation === "B" ? plannedLocation : choose(["A", "B"] as const, [1, 1]);
    const ctInventoryBeforePlant = homeSide === "CT" ? homeInventory : awayInventory;
    const defuseKitAvailable = Object.values(ctInventoryBeforePlant).some(inventory => inventory.utility.includes("kit"));
    const bombPossession = !bombPlanted ? Math.random() < 0.58 : false;
    const failedBombLocation: FailedEntryContext["bombLocation"] = bombPossession ? "T-carrier" : choose(["contested", "CT-controlled"] as const, [0.62, 0.38]);
    const bombSitePoint = mapProfile.sites[bombSite];
    const selectedUtilityApproach = roundPlan.midRoundApproach ?? roundPlan.approach ?? "default";
    const utilityAssignments = [
      ...buildCoordinatedUtilityPlan(home.players, homeInventory, homeSide, bombSite, bombSitePoint, homeSide === "T" ? selectedUtilityApproach : "utility-denial"),
      ...buildCoordinatedUtilityPlan(away.players, awayInventory, awaySide, bombSite, bombSitePoint, awaySide === "T" ? selectedUtilityApproach : "utility-denial"),
    ].sort((a, b) => a.delaySeconds - b.delaySeconds);
    const activeEffects: TacticalEffect[] = [];
    const effectStartedAt = new Map<string, number>();
    const visibleEffects = (elapsedSeconds: number) => activeEffects.map(effect => ({ ...effect, remainingSeconds: Math.max(0, effect.remainingSeconds - (elapsedSeconds - (effectStartedAt.get(effect.id) ?? elapsedSeconds))) })).filter(effect => effect.remainingSeconds > 0);
    for (const [utilityIndex, assignment] of utilityAssignments.entries()) {
      const owner = visualPlayers.find(player => player.id === assignment.playerId);
      const ownerInventory = home.players.some(player => player.id === assignment.playerId) ? homeInventory : awayInventory;
      const ownerRecord = [...home.players, ...away.players].find(player => player.id === assignment.playerId);
      if (!owner || !ownerRecord) continue;
      const inventory = ownerInventory[assignment.playerId];
      const utilityPosition = inventory.utility.indexOf(assignment.utilityId);
      if (utilityPosition >= 0) inventory.utility.splice(utilityPosition, 1);
      owner.utility = [...inventory.utility];
      const target = assignment.target;
      const effectStartTime = 58 + assignment.delaySeconds + utilityIndex * 0.15;
      for (const progress of [0.25, 0.5, 0.75, 1]) {
        const elapsed = 56 + assignment.delaySeconds + utilityIndex * 0.15 + progress;
        yield { type: "visual", frame: {
          round: roundNo, elapsedSeconds: elapsed,
          message: progress < 1 ? `${ownerRecord.name} lança ${assignment.utilityId} — ${assignment.purpose}` : `${assignment.utilityId} atinge o ponto combinado`,
          voiceEvent: progress === 0.25 ? { category: assignment.kind === "flash" ? "flash" : assignment.kind === "smoke" ? "smoke" : "grenade", speakerId: assignment.playerId, team: owner.side } : undefined,
          players: visualPlayers.map(player => ({ ...player, carryingBomb: player.id === bombCarrier.id && player.alive })),
          projectiles: progress < 1 ? [{ id: `r${roundNo}-u${utilityIndex}`, ownerId: assignment.playerId, kind: assignment.kind, from: [owner.x, owner.y] as [number, number], to: target, progress, arcHeight: 11 }] : [],
          effects: visibleEffects(elapsed), bomb: visualBomb(),
        } };
      }
      const effectId = `r${roundNo}-effect-${utilityIndex}`;
      activeEffects.push({ id: effectId, kind: assignment.kind, x: target[0], y: target[1], radius: assignment.kind === "smoke" ? 9 : assignment.kind === "flash" ? 5 : 6, remainingSeconds: assignment.kind === "smoke" ? 18 : assignment.kind === "flash" ? 1.5 : 7 });
      effectStartedAt.set(effectId, effectStartTime);
      yield { type: "visual", frame: { round: roundNo, elapsedSeconds: effectStartTime, message: `${assignment.comboId}: ${assignment.utilityId} ativo — ${assignment.purpose}`, players: visualPlayers.map(player => ({ ...player, carryingBomb: player.id === bombCarrier.id && player.alive })), effects: visibleEffects(effectStartTime), bomb: visualBomb() } };
    }
    if (bombPlanted && bombCarrier) {
      const carrier = visualPlayers.find(player => player.id === bombCarrier.id)!;
      for (let tick = 1; tick <= 3; tick++) {
        const previousX = carrier.x;
        const previousY = carrier.y;
        carrier.x += (bombSitePoint[0] - carrier.x) * 0.38;
        carrier.y += (bombSitePoint[1] - carrier.y) * 0.38;
        updateFacingFromMovement(carrier, previousX, previousY);
        yield { type: "visual", frame: { round: roundNo, elapsedSeconds: 72 + tick * 2, message: `${bombCarrier.name} avança para plantar no site ${bombSite}`, players: visualPlayers.map(player => ({ ...player, carryingBomb: player.id === bombCarrier.id && player.alive })), effects: visibleEffects(72 + tick * 2), bomb: visualBomb() } };
      }
      yield { type: "visual", frame: { round: roundNo, elapsedSeconds: 80, message: `Bomba plantada no site ${bombSite}`, voiceEvent: { category: "bomb-planted", speakerId: bombCarrier.id, team: visualPlayers.find(player => player.id === bombCarrier.id)?.side ?? homeSide }, players: visualPlayers.map(player => ({ ...player, carryingBomb: false })), effects: visibleEffects(80), bomb: { x: bombSitePoint[0], y: bombSitePoint[1], status: "planted", site: bombSite } } };
    } else {
      const droppedPoint: [number, number] = failedBombLocation === "CT-controlled"
        ? [clamp(bombSitePoint[0] + 4, 3, 97), clamp(bombSitePoint[1] + 5, 3, 97)]
        : [mapProfile.mid[0], mapProfile.mid[1]];
      yield { type: "visual", frame: { round: roundNo, elapsedSeconds: 80, message: bombPossession ? "Bomba continua com o portador T" : "Bomba largada ou sob disputa", players: visualPlayers.map(player => ({ ...player, carryingBomb: bombPossession && player.id === bombCarrier.id })), effects: visibleEffects(80), bomb: bombPossession ? visualBomb() : { x: droppedPoint[0], y: droppedPoint[1], status: "dropped" } } };
    }
    const ctAliveEstimate = choose([2, 3, 4, 5], [0.12, 0.28, 0.38, 0.22]);
    const tAliveEstimate = choose([1, 2, 3, 4, 5], [0.08, 0.2, 0.34, 0.26, 0.12]);
    const afterPlantPlan: RoundPlan = bombPlanted
      ? homeSide === "CT"
        ? (yield { type: "choose", phase: "afterplant", round: roundNo, side: "CT", score: [...score], context: { bombStatus: "planted", site: bombSite, bombTimerSeconds: 40, ctAliveEstimate, tAliveEstimate, defuseKitAvailable } }) ?? {}
        : {}
      : homeSide === "T" ? (yield { type: "choose", phase: "failed-entry", round: roundNo, side: "T", score: [...score], context: { bombStatus: "not-planted", bombPossession, bombLocation: failedBombLocation, timeRemainingSeconds: choose([12, 18, 24, 31, 38], [1, 2, 3, 2, 1]), siteAttempted: bombSite, tAliveEstimate: choose([1, 2, 3, 4, 5], [0.08, 0.2, 0.34, 0.26, 0.12]), ctAliveEstimate: choose([2, 3, 4, 5], [0.12, 0.28, 0.38, 0.22]) } }) ?? {} : {};
    if (bombPlanted) {
      // A escolha pós-plant altera a movimentação visível dos CT; se o treinador controla T, a equipa CT reage pela leitura de vantagem numérica.
      const ctAction: "retake" | "save" = homeSide === "CT"
        ? (afterPlantPlan.postPlantAction === "save" ? "save" : "retake")
        : (ctAliveEstimate > tAliveEstimate || (ctAliveEstimate === tAliveEstimate && Math.random() < 0.6) ? "retake" : "save");
      const ctPlayers = visualPlayers.filter(player => player.side === "CT");
      for (let tick = 1; tick <= 3; tick++) {
        for (const [index, player] of ctPlayers.entries()) {
          const previousX = player.x;
          const previousY = player.y;
          const spread = (index - 2) * 3.2;
          const target: [number, number] = ctAction === "retake"
            ? [clamp(bombSitePoint[0] + (index % 2 ? -5 : 5), 2, 98), clamp(bombSitePoint[1] + spread, 2, 98)]
            : [clamp(mapProfile.defendSpawns.CT[0] + (index - 2) * 1.8, 2, 98), clamp(mapProfile.defendSpawns.CT[1] + spread, 2, 98)];
          const progress = 0.2 + tick * 0.16;
          player.x += (target[0] - player.x) * progress;
          player.y += (target[1] - player.y) * progress;
          updateFacingFromMovement(player, previousX, previousY);
        }
        yield { type: "visual", frame: {
          round: roundNo, elapsedSeconds: 81 + tick * 2,
          message: ctAction === "retake" ? "CT iniciam a rotação para retake" : "CT recuam para preservar equipamento (save)",
          players: visualPlayers.map(player => ({ ...player, carryingBomb: false })),
          effects: visibleEffects(81 + tick * 2),
          bomb: { x: bombSitePoint[0], y: bombSitePoint[1], status: "planted", site: bombSite },
        } };
      }
    }
    const sideEdge = homeSide === "CT" ? 0.045 : -0.045;
    const homeTactic = homeSide === "T" ? activeTactics.attack : activeTactics.defence;
    const awayTactic = awaySide === "T" ? DEFAULT_TACTICS.attack : DEFAULT_TACTICS.defence;
    const repetitionCount = roundPlan.approach && roundPlan.approach !== "default" ? approachHistory[roundPlan.approach] ?? 0 : 0;
    const midRepetitionCount = roundPlan.midRoundApproach && roundPlan.midRoundApproach !== "default" ? approachHistory[roundPlan.midRoundApproach] ?? 0 : 0;
    const contextApproach = roundPlan.midRoundApproach;
    const contextSiteFit = midRoundContext.location === "A"
      ? ["late-a", "split-a", "rotate-a", "hold-a", "crossfire-a"].includes(contextApproach ?? "")
      : midRoundContext.location === "B"
        ? ["late-b", "split-b", "rotate-b", "hold-b", "crossfire-b"].includes(contextApproach ?? "")
        : contextApproach === "mid-control" || contextApproach === "lurker-mid";
    const informationValue = midRoundContext.enemiesSpotted > 0 ? 0.002 * midRoundContext.enemiesSpotted : 0;
    const utilityValue = midRoundContext.utilityChargesRemaining > 0 ? 0.0015 * midRoundContext.utilityChargesRemaining : -0.003;
    const contextBonus = (contextSiteFit ? (midRoundContext.event === "information" ? 0.012 : 0.008) : 0)
      + informationValue + utilityValue
      - (midRoundContext.friendlyAliveEstimate <= 4 ? 0.004 : 0);
    const tacticalAdvantage = tacticalEdge(homeTactic, homeSide, map, home.players) - tacticalEdge(awayTactic, awaySide, map, away.players)
      + roundApproachEdge(roundPlan.approach, map, homeSide, home.players, repetitionCount)
      + roundApproachEdge(roundPlan.midRoundApproach, map, homeSide, home.players, midRepetitionCount) * 0.72
      + primaryActionEdge(roundPlan.primaryAction, homeSide) * 0.35
      + primaryActionEdge(roundPlan.midRoundPrimaryAction, homeSide) * 0.65
      + contextBonus;
    const economyEdge = clamp((homeLossStreak - awayLossStreak) * 0.012, -0.06, 0.06);
    const gearEdge = clamp((homeBuy.averagePower - awayBuy.averagePower) * 0.0015, -0.09, 0.09);
    const failedEntryEdge = !bombPlanted && homeSide === "T" ? (() => {
      const action = afterPlantPlan.failedEntryAction;
      if (!action) return 0;
      const possession = bombPossession;
      if (action === "save") return -0.035;
      if (possession && action === "invade-other-site") return 0.026 + (afterPlantPlan.failedEntryApproach ? roundApproachEdge(afterPlantPlan.failedEntryApproach, map, "T", home.players, 0) : 0);
      if (possession && action === "fake-rotation") return 0.018 + (afterPlantPlan.failedEntryApproach ? roundApproachEdge(afterPlantPlan.failedEntryApproach, map, "T", home.players, 0) : 0);
      if (!possession && action === "fight-for-bomb") return 0.022;
      if (!possession && action === "recover-bomb") return 0.028;
      return -0.025;
    })() : 0;
    const postPlantEdge = bombPlanted
      ? homeSide === "CT"
        ? ((afterPlantPlan.postPlantAction ?? "retake") === "retake" ? 0.055 + roundApproachEdge(afterPlantPlan.postPlantApproach ?? "retake", map, "CT", home.players, 0, "post-plant") : -0.04)
        : ((afterPlantPlan.postPlantAction ?? "defend-site") === "defend-site" ? 0.045 + roundApproachEdge(afterPlantPlan.postPlantApproach ?? "hold-a", map, "T", home.players, 0, "post-plant") : -0.02)
      : 0;
    const homeChance = clamp(0.5 + baseDiff + sideEdge + economyEdge + gearEdge + tacticalAdvantage + postPlantEdge + failedEntryEdge, 0.18, 0.82);
    const winner = (homeSide === "CT" && bombPlanted && afterPlantPlan.postPlantAction === "save") || (homeSide === "T" && !bombPlanted && afterPlantPlan.failedEntryAction === "save") ? "away" : Math.random() < homeChance ? "home" : "away";
    const winningTeam = winner === "home" ? home : away;
    const losingTeam = winner === "home" ? away : home;
    const winnerPlayers = winningTeam.players;
    const loserPlayers = losingTeam.players;
    const fragWeights = winnerPlayers.map(p => p.aim * 0.65 + p.gamesense * 0.2 + p.consistency * 0.15);
    const winnerSide: Side = winner === "home" ? homeSide : awaySide;
    const method = bombPlanted ? (winnerSide === "T" ? "Explosão da bomba" : "Desativação") : winnerSide === "T" ? "Eliminação" : choose(["Eliminação", "Tempo esgotado"], [0.82, 0.18]);
    const homePlanter = homeSide === "T" && bombPlanted ? choose(home.players, [1, 1, 1, 1, 1]) : undefined;
    const awayPlanter = awaySide === "T" && bombPlanted ? choose(away.players, [1, 1, 1, 1, 1]) : undefined;
    const roundKills: Record<string, number> = Object.fromEntries(allPlayers.map(p => [p.id, 0]));
    const roundAssists: Record<string, number> = Object.fromEntries(allPlayers.map(p => [p.id, 0]));
    const killedIds = new Set<string>();
    // A vida e a armadura persistem entre confrontos durante a mesma ronda.
    const healthByPlayer = new Map<string, number>(allPlayers.map(player => [player.id, 100]));
    const armorDurability = new Map<string, number>(allPlayers.map(player => {
      const inventory = home.players.some(member => member.id === player.id) ? homeInventory[player.id] : awayInventory[player.id];
      return [player.id, inventory?.armor ? 100 : 0] as const;
    }));
    const eliminationEvents: { killerId: string; victimId: string; attacker: TacticalPosition; defender: TacticalPosition; damage: number; wallsPenetrated: number; throughSmoke: boolean; armorDamage: number; armorRemaining: number; timeSeconds: number }[] = [];
    const nonLethalImpactEvents: { attackerId: string; victimId: string; attacker: TacticalPosition; defender: TacticalPosition; damage: number; wallsPenetrated: number; throughSmoke: boolean; armorDamage: number; armorRemaining: number; timeSeconds: number }[] = [];
    // Todos os confrontos, letais ou não, avançam a mesma linha temporal da ronda.
    let combatSequence = 0;
    // A durabilidade é partilhada pela equipa durante esta ronda e atualizada em cada impacto.
    const registerElimination = (attackingPlayers: Player[], defendingPlayers: Player[], weights: number[]) => {
      const availableAttackers = attackingPlayers
        .map((player, index) => ({ player, weight: weights[index] }))
        .filter(entry => !killedIds.has(entry.player.id));
      const availableVictims = defendingPlayers.filter(player => !killedIds.has(player.id));
      if (!availableAttackers.length || !availableVictims.length) return;
      const killer = choose(availableAttackers.map(entry => entry.player), availableAttackers.map(entry => entry.weight));
      const victim = choose(availableVictims, availableVictims.map(player => Math.max(1, player.gamesense * 0.35 + player.consistency * 0.25 + (player.role === "Entry" ? 4 : 0))));
      const attackerInventory = home.players.some(member => member.id === killer.id) ? homeInventory[killer.id] : awayInventory[killer.id];
      const victimInventory = home.players.some(member => member.id === victim.id) ? homeInventory[victim.id] : awayInventory[victim.id];
      const attackerSide: Side = home.players.some(member => member.id === killer.id) ? homeSide : awaySide;
      const weaponId = attackerInventory?.weapon ?? (attackerSide === "T" ? "glock" : "usp");
      const duelLane = choose(["A", "B", "mid"] as const, [0.4, 0.4, 0.2]);
      const mobilityFactor = (state: TemporaryMobilityState) => activeMobilityMultiplier(state, simulationTick);
      const attackerState = mobilityStates.get(killer.id)!;
      const defenderState = mobilityStates.get(victim.id)!;
      const estimatedShotTime = 89.5 + combatSequence++ * 2;
      // Um tick de mobilidade equivale a um segundo simulado; a recuperação
      // não deve depender da quantidade de balas disparadas no duelo anterior.
      simulationTick = Math.floor(estimatedShotTime);
      const activeSmokes = visibleEffects(estimatedShotTime).filter(effect => effect.kind === "smoke");
      const positions = createDuelPositions(map, attackerSide, duelLane, killer, victim, mobilityFactor(attackerState), mobilityFactor(defenderState), mapGeometry, activeSmokes);
      const smokeObscured = shotIntersectsSmoke([positions.attacker.x, positions.attacker.y], [positions.defender.x, positions.defender.y], activeSmokes);
      // A geometria fornecida afeta a perceção e a penetração balística; continua a ser um modelo 2D simplificado.
      const positioning = calculatePositioningAdvantage(positions.attacker, positions.defender);
      if (positions.positioningError) stats[victim.id].positionalErrors++;
      const surpriseAccuracyBonus = positioning.surprise * 0.18 + (positions.positioningError ? 0.07 : 0);
      const penetration = resolveShotPenetration(
        [positions.attacker.x, positions.attacker.y],
        [positions.defender.x, positions.defender.y],
        1.5,
        weaponId,
        mapGeometry,
      );
      const armorId = victimInventory?.armor ?? null;
      let health = healthByPlayer.get(victim.id) ?? 100;
      let totalDamage = 0;
      let totalArmorDamage = 0;
      let lethal = false;
      // Sem contacto visual ou auditivo não há disparo informado. Som permite apenas
      // fogo de supressão impreciso; visão mantém a precisão normal do jogador.
      // Smoke não bloqueia fisicamente balas: permite prefire/supressão com precisão baixa.
      // Paredes penetráveis também permitem wallbang quando existe leitura auditiva/tática.
      const sensoryAccuracyFactor = smokeObscured
        ? smokeSuppressionAccuracy(killer.gamesense)
        : positions.attackerPerception.channel === "visual" ? 1
          : positions.attackerPerception.channel === "audio" ? 0.28
            : penetration.wallsPenetrated > 0 ? smokeSuppressionAccuracy(killer.gamesense) : 0;
      // T a atacar em corrida perde precisão; CT a segurar ângulo beneficia de tiro estável.
      // Ferimentos continuam a ser tratados separadamente por mobilityStates.
      const attackerIsHome = home.players.some(member => member.id === killer.id);
      const firingMovement = resolveFiringMovementState(
        attackerSide,
        positions.defensiveReaction,
        attackerIsHome ? roundPlan.midRoundPrimaryAction ?? roundPlan.primaryAction : undefined,
        attackerIsHome ? roundPlan.midRoundApproach ?? roundPlan.approach : undefined,
      );
      const firingWindowShots = shotsWithinFiringWindow(weaponId);
      for (let shot = 0; shot < firingWindowShots && !lethal; shot++) {
        stats[killer.id].shotsFired++;
        if (!penetration.penetrated || sensoryAccuracyFactor === 0 ||
            Math.random() > calculateEffectiveShotAccuracy(
              killer.aim,
              killer.consistency,
              weaponId,
              firingMovement,
              positioning.distance,
              shot,
              sensoryAccuracyFactor,
              surpriseAccuracyBonus,
              mobilityFactor(attackerState),
            )) continue;
        const zone = choose(["head", "chest", "stomach", "legs"] as const, hitZoneWeights(killer.aim, weaponId, firingMovement));
        const rawDamage = Math.max(1, Math.round(calculateShotDamage(weaponId, zone, null) * penetration.damageMultiplier));
        const armored = resolveArmoredDamage(rawDamage, zone, armorId, armorDurability.get(victim.id) ?? 0);
        const damage = armored.healthDamage;
        if (damage <= 0) continue;
        if (armored.armorDamage > 0) {
          armorDurability.set(victim.id, Math.max(0, (armorDurability.get(victim.id) ?? 0) - armored.armorDamage));
          totalArmorDamage += armored.armorDamage;
        }
        stats[killer.id].shotsHit++;
        if (zone === "head") stats[killer.id].headshots++;
        health = applyHealthDamage(health, damage).health;
        healthByPlayer.set(victim.id, health);
        stats[killer.id].damageDealt += damage;
        totalDamage += damage;
        mobilityStates.set(
          victim.id,
          applyMobilityImpact(mobilityStates.get(victim.id)!, damage, simulationTick),
        );
        lethal = health <= 0;
      }
      if (!lethal) {
        if (totalDamage > 0) nonLethalImpactEvents.push({ attackerId: killer.id, victimId: victim.id, attacker: positions.attacker, defender: positions.defender, damage: totalDamage, wallsPenetrated: penetration.wallsPenetrated, throughSmoke: smokeObscured, armorDamage: totalArmorDamage, armorRemaining: armorDurability.get(victim.id) ?? 0, timeSeconds: estimatedShotTime });
        return;
      }
      stats[killer.id].kills++;
      eliminationEvents.push({ killerId: killer.id, victimId: victim.id, attacker: positions.attacker, defender: positions.defender, damage: totalDamage, wallsPenetrated: penetration.wallsPenetrated, throughSmoke: smokeObscured, armorDamage: totalArmorDamage, armorRemaining: armorDurability.get(victim.id) ?? 0, timeSeconds: estimatedShotTime });
      roundKills[killer.id]++;
      stats[victim.id].deaths++;
      killedIds.add(victim.id);
      const possibleAssisters = availableAttackers.map(entry => entry.player).filter(player => player.id !== killer.id);
      const teamUtility = average(availableAttackers.map(entry => entry.player.utility));
      if (possibleAssisters.length && Math.random() < clamp(0.35 + teamUtility / 250, 0.35, 0.72)) {
        const assister = choose(possibleAssisters, possibleAssisters.map(player => Math.max(1, player.gamesense + player.utility * 0.25)));
        stats[assister.id].assists++;
        roundAssists[assister.id]++;
      }
    };
    const winnerKills = 3 + Math.floor(Math.random() * 3);
    const loserKills = Math.floor(Math.random() * 3);
    for (let i = 0; i < winnerKills; i++) registerElimination(winnerPlayers, loserPlayers, fragWeights);
    const loserFragWeights = loserPlayers.map(player => player.aim * 0.65 + player.gamesense * 0.2 + player.consistency * 0.15);
    for (let i = 0; i < loserKills; i++) registerElimination(loserPlayers, winnerPlayers, loserFragWeights);
    // O MVP da ronda é escolhido pelo impacto realmente registado, não por uma
    // seleção aleatória anterior aos duelos.
    const mvp = selectRoundMvp(winningTeam.players, roundKills, roundAssists, winningTeam.players.filter(player => !killedIds.has(player.id)).map(player => player.id));
    const ctInventory = homeSide === "CT" ? homeInventory : awayInventory;
    const hasDefuseKit = Object.values(ctInventory).some(inventory => inventory.utility.includes("kit"));
    const bombReport: RoundLog["bomb"] = bombPlanted ? {
      site: bombSite,
      timerSeconds: 40,
      plantSeconds: 3.2,
      outcome: method === "Explosão da bomba" ? "exploded" : "defused",
      ...(method === "Desativação" ? { defuseSeconds: hasDefuseKit ? 5 as const : 10 as const } : {}),
      damageByPlayer: {},
    } : undefined;
    if (bombReport?.outcome === "exploded") {
      // A explosão pode eliminar jogadores próximos; isso altera sobreviventes e drops.
      for (const player of allPlayers) {
        if (killedIds.has(player.id)) continue;
        const playerInventory = home.players.some(member => member.id === player.id) ? homeInventory[player.id] : awayInventory[player.id];
        const distanceMeters = Math.random() * 1800;
        const damage = calculateBombDamage(distanceMeters, !!playerInventory?.armor);
        if (damage > 0) {
          bombReport.damageByPlayer[player.id] = damage;
          stats[player.id].bombDamage = (stats[player.id].bombDamage ?? 0) + damage;
        }
        if (damage >= 100) {
          killedIds.add(player.id);
          stats[player.id].deaths++;
          (bombReport.eliminatedPlayers ??= []).push(player.id);
        }
      }
    }
    const combatTimeline = [
      ...eliminationEvents.map(event => ({ type: "elimination" as const, event })),
      ...nonLethalImpactEvents.map(event => ({ type: "impact" as const, event })),
    ].sort((a, b) => a.event.timeSeconds - b.event.timeSeconds);
    for (const entry of combatTimeline) {
      if (entry.type === "elimination") {
        const duel = entry.event;
        const killer = visualPlayers.find(player => player.id === duel.killerId);
        const victim = visualPlayers.find(player => player.id === duel.victimId);
        // Guardar a origem uma única vez: cada quadro interpola a partir do mesmo ponto inicial.
        const duelMovements = [[killer, duel.attacker], [victim, duel.defender]] as const;
        const movementStarts = duelMovements.map(([player, target]) => ({
          player, targetX: clamp(target.x, 2, 98), targetY: clamp(target.y, 2, 98),
          startX: player?.x ?? 0, startY: player?.y ?? 0,
        }));
        for (let movementTick = 1; movementTick <= 2; movementTick++) {
          const progress = movementTick / 2;
          const duelPlayerIds = new Set(movementStarts.map(movement => movement.player?.id).filter(Boolean));
          for (const movement of movementStarts) {
            const { player } = movement;
            if (!player || !player.alive) continue;
            const previousX = player.x;
            const previousY = player.y;
            player.x = movement.startX + (movement.targetX - movement.startX) * progress;
            player.y = movement.startY + (movement.targetY - movement.startY) * progress;
            updateFacingFromMovement(player, previousX, previousY);
          }
          // Os restantes jogadores também ajustam posições durante o confronto.
          for (const player of visualPlayers) {
            if (!player.alive || duelPlayerIds.has(player.id)) continue;
            const playerIndex = allPlayers.findIndex(member => member.id === player.id);
            const [targetX, targetY] = calculateSupportMovementTarget(map, player.side, duel.attacker.lane, playerIndex, [player.x, player.y]);
            const previousX = player.x;
            const previousY = player.y;
            player.x += (targetX - player.x) * 0.12;
            player.y += (targetY - player.y) * 0.12;
            updateFacingFromMovement(player, previousX, previousY);
          }
          const movementTime = duel.timeSeconds - 1 + movementTick * 0.5;
          yield { type: "visual", frame: {
            round: roundNo, elapsedSeconds: movementTime,
            message: `${killer?.name ?? "Jogador"} e ${victim?.name ?? "adversário"} aproximam-se do confronto`,
            players: visualPlayers.map(player => ({ ...player, carryingBomb: player.id === bombCarrier.id && player.alive })),
            effects: visibleEffects(movementTime),
            bomb: bombPlanted ? { x: bombSitePoint[0], y: bombSitePoint[1], status: "planted", site: bombSite } : visualBomb(),
          } };
        }
        if (victim) victim.alive = false;
        const shotTime = duel.timeSeconds;
        yield { type: "visual", frame: { round: roundNo, elapsedSeconds: shotTime, message: `${killer?.name ?? "Jogador"} elimina ${victim?.name ?? "adversário"}`, voiceEvent: killer ? { category: "enemy-down", speakerId: killer.id, team: killer.side } : undefined, players: visualPlayers.map(player => ({ ...player, carryingBomb: false })), effects: visibleEffects(shotTime), shot: { from: [clamp(duel.attacker.x, 2, 98), clamp(duel.attacker.y, 2, 98)] as [number, number], to: [clamp(duel.defender.x, 2, 98), clamp(duel.defender.y, 2, 98)] as [number, number], weapon: killer?.weapon ?? "arma", attackerId: duel.killerId, victimId: duel.victimId, damage: duel.damage, wallsPenetrated: duel.wallsPenetrated, throughSmoke: duel.throughSmoke, armorDamage: duel.armorDamage, armorRemaining: duel.armorRemaining }, bomb: bombPlanted ? { x: bombSitePoint[0], y: bombSitePoint[1], status: "planted", site: bombSite } : undefined } };
      } else {
        const impact = entry.event;
        const shotTime = impact.timeSeconds;
        const attacker = visualPlayers.find(player => player.id === impact.attackerId);
        const victim = visualPlayers.find(player => player.id === impact.victimId);
        const route = [impact.throughSmoke ? "através de smoke" : "", impact.wallsPenetrated > 0 ? `através de ${impact.wallsPenetrated} parede(s)` : ""].filter(Boolean).join(" e ");
        yield { type: "visual", frame: {
          round: roundNo, elapsedSeconds: shotTime,
          message: `${attacker?.name ?? "Jogador"} acerta ${victim?.name ?? "adversário"}: ${impact.damage} de dano não letal${route ? ` (${route})` : ""}`,
          players: visualPlayers.map(player => ({ ...player, carryingBomb: player.id === bombCarrier.id && player.alive })),
          effects: visibleEffects(shotTime),
          shot: {
            from: [clamp(impact.attacker.x, 2, 98), clamp(impact.attacker.y, 2, 98)] as [number, number],
            to: [clamp(impact.defender.x, 2, 98), clamp(impact.defender.y, 2, 98)] as [number, number],
            weapon: attacker?.weapon ?? "arma", attackerId: impact.attackerId, victimId: impact.victimId,
            damage: impact.damage, wallsPenetrated: impact.wallsPenetrated, throughSmoke: impact.throughSmoke, armorDamage: impact.armorDamage, armorRemaining: impact.armorRemaining,
          },
          bomb: bombPlanted ? { x: bombSitePoint[0], y: bombSitePoint[1], status: "planted", site: bombSite } : undefined,
        } };
      }
    }
    if (bombReport?.outcome === "exploded" || bombReport?.outcome === "defused") {
      yield { type: "visual", frame: { round: roundNo, elapsedSeconds: 110, message: bombReport.outcome === "exploded" ? "A bomba explodiu" : "A bomba foi desativada", players: visualPlayers.map(player => ({ ...player })), effects: visibleEffects(110), bomb: { x: bombSitePoint[0], y: bombSitePoint[1], status: bombReport.outcome === "exploded" ? "exploded" : "defused", site: bombSite } } };
    }
    const endRoundContext: RoundEndContext = {
      roundWinner: winner,
      bombPlanted,
      ...(bombReport ? { bombOutcome: bombReport.outcome } : {}),
      homeSurvivors: home.players.filter(player => !killedIds.has(player.id)).length,
      awaySurvivors: away.players.filter(player => !killedIds.has(player.id)).length,
      recoverableEnemyWeapons: countRecoverableEnemyWeapons(
        home.players, homeInventory, home.players.filter(player => !killedIds.has(player.id)).map(player => player.id),
        away.players, awayInventory, away.players.filter(player => !killedIds.has(player.id)).map(player => player.id),
      ),
      // Só há interceção de saída se ainda existir pelo menos um CT vivo para a executar.
      canInterceptExit: homeSide === "CT" && bombPlanted && bombReport?.outcome === "exploded"
        && home.players.some(player => !killedIds.has(player.id))
        && away.players.some(player => !killedIds.has(player.id)),
    };
    const endRoundPlan = (yield { type: "choose", phase: "round-end", round: roundNo, side: homeSide, score: [...score], context: endRoundContext }) ?? {};
    let exitKills = 0;
    if (endRoundPlan.endRoundAction === "intercept-exit" && endRoundContext.canInterceptExit) {
      const before = killedIds.size;
      registerElimination(home.players, away.players, home.players.map(player => player.aim * 0.65 + player.gamesense * 0.2 + player.consistency * 0.15));
      exitKills = killedIds.size - before;
    }
    const homeAlive = home.players.filter(player => !killedIds.has(player.id)).map(player => player.id);
    const awayAlive = away.players.filter(player => !killedIds.has(player.id)).map(player => player.id);
    const homeResolution = resolveRoundInventory(home.players, homeInventory, homeAlive);
    const awayResolution = resolveRoundInventory(away.players, awayInventory, awayAlive);
    homeInventory = homeResolution.inventory;
    awayInventory = awayResolution.inventory;
    const salvagedWeapons: string[] = [];
    if (endRoundPlan.endRoundAction === "hunt-weapons") {
      const availableRecipients = home.players.filter(player => homeAlive.includes(player.id) && !homeInventory[player.id]?.weapon);
      const enemyDrops = awayResolution.droppedWeapons;
      for (const recipient of availableRecipients) {
        const recoveredWeapon = enemyDrops.shift();
        if (!recoveredWeapon) break;
        homeInventory[recipient.id] = { ...homeInventory[recipient.id], weapon: recoveredWeapon };
        salvagedWeapons.push(recoveredWeapon);
      }
    }
    // Usar eliminações efetivas (incluindo a interceção de saída) nos prémios.
    const kills = winningTeam.players.reduce((total, player) => total + roundKills[player.id], 0);
    score[winner === "home" ? 0 : 1]++;
    const homeAwards = awardRoundMoney({
      players: home.players, cash: homeCash, winner: winner === "home", side: homeSide,
      lossStreak: homeLossStreak, method, killsAgainst: winner === "home" ? kills : 0,
      planted: bombPlanted && homeSide === "T",
      planterId: homePlanter?.id,
      defuserId: method === "Desativação" && homeSide === "CT" && winner === "home" ? mvp.id : undefined,
      individualBonuses: calculateKillBonuses(home.players, roundKills, homeRoundWeapons),
    });
    const awayAwards = awardRoundMoney({
      players: away.players, cash: awayCash, winner: winner === "away", side: awaySide,
      lossStreak: awayLossStreak, method, killsAgainst: winner === "away" ? kills : 0,
      planted: bombPlanted && awaySide === "T",
      planterId: awayPlanter?.id,
      defuserId: method === "Desativação" && awaySide === "CT" && winner === "away" ? mvp.id : undefined,
      individualBonuses: calculateKillBonuses(away.players, roundKills, awayRoundWeapons),
    });
    homeCash = homeAwards.cash;
    awayCash = awayAwards.cash;
    homeLossStreak = homeAwards.nextLossStreak;
    awayLossStreak = awayAwards.nextLossStreak;
    if (roundPlan.approach && roundPlan.approach !== "default") approachHistory[roundPlan.approach] = repetitionCount + 1;
    if (roundPlan.midRoundApproach && roundPlan.midRoundApproach !== "default") approachHistory[roundPlan.midRoundApproach] = midRepetitionCount + 1;
    rounds.push({
      round: roundNo, winner, score: [...score], side: homeSide, method, mvp: mvp.name,
      homeSpent: homeBuy.spent, awaySpent: awayBuy.spent,
      homeBank: Object.values(homeCash).reduce((a, b) => a + b, 0),
      awayBank: Object.values(awayCash).reduce((a, b) => a + b, 0),
      homeSurvivors: homeAlive.length,
      awaySurvivors: awayAlive.length,
      weaponDrops: [...homeResolution.droppedWeapons, ...awayResolution.droppedWeapons],
      midRoundContext,
      ...(bombReport ? { bomb: bombReport } : {}),
      endRound: { action: endRoundPlan.endRoundAction ?? "save-equipment", salvagedWeapons, exitKills },
      tacticalPlan: [roundPlan.primaryAction ? `Primária: ${roundPlan.primaryAction}` : "", roundPlan.approach ? `Início: ${ROUND_APPROACH_LABELS[roundPlan.approach]}` : "", roundPlan.midRoundPrimaryAction ? `Primária meio: ${roundPlan.midRoundPrimaryAction}` : "", roundPlan.midRoundApproach ? `Meio: ${ROUND_APPROACH_LABELS[roundPlan.midRoundApproach]}` : "", afterPlantPlan.postPlantAction ? `Pós-plant ${homeSide}: ${afterPlantPlan.postPlantAction === "retake" ? "Retake" : afterPlantPlan.postPlantAction === "save" ? "Save" : "Defender site"}${afterPlantPlan.postPlantApproach ? ` · ${ROUND_APPROACH_LABELS[afterPlantPlan.postPlantApproach]}` : ""}` : "", afterPlantPlan.failedEntryAction ? `Sem plant: ${afterPlantPlan.failedEntryAction} (${bombPossession ? "bomba T" : "bomba contestada/CT"})` : "", repetitionCount > 0 || midRepetitionCount > 0 ? "Adversário a adaptar-se" : "", roundPlan.buyStrategy ? `Compra ${roundPlan.buyStrategy}` : "", endRoundPlan.endRoundAction ? `Fim de ronda: ${endRoundPlan.endRoundAction === "hunt-weapons" ? "caçar armas" : endRoundPlan.endRoundAction === "intercept-exit" ? "interceptar saída T" : "preservar equipamento"}` : ""].filter(Boolean).join(" · ") || "Plano base",
    });
    yield { type: "round", log: rounds[rounds.length - 1] };
  }

  for (let i = 0; i < 24 && score[0] < 13 && score[1] < 13; i++) {
    if (i === 12) {
      homeLossStreak = 1;
      awayLossStreak = 1;
      homeInventory = Object.fromEntries(home.players.map(p => [p.id, emptyInventory()]));
      awayInventory = Object.fromEntries(away.players.map(p => [p.id, emptyInventory()]));
    }
    const homeSide: Side = i < 12 ? "CT" : "T";
    yield* playRound(homeSide);
  }

  // MR3: cada equipa joga três rondas de cada lado; vence quem alcançar quatro rondas.
  // Se terminar 3-3, inicia-se outro bloco de overtime sem aceitar empates artificiais.
  while (score[0] === score[1]) {
    overtimeCount++;
    const otStart: [number, number] = [...score];
    for (let i = 0; i < 6 && score[0] - otStart[0] < 4 && score[1] - otStart[1] < 4; i++) {
      const homeSide: Side = i < 3
        ? (overtimeCount % 2 ? "CT" : "T")
        : (overtimeCount % 2 ? "T" : "CT");
      yield* playRound(homeSide);
    }
  }

  for (const p of allPlayers) {
    const s = stats[p.id];
    s.rating = Number(clamp(0.85 + (s.kills * 0.035) + (s.assists * 0.012) - (s.deaths * 0.018), 0.55, 2.2).toFixed(2));
  }
  const winner = score[0] > score[1] ? "home" : score[1] > score[0] ? "away" : "draw";
  return {
    home, away, score, winner, rounds, overtimeCount, map,
    durationMinutes: Math.round(28 + rounds.length * 2.15 + Math.random() * 12),
    playerStats: stats,
    finalEconomy: { home: homeCash, away: awayCash },
    finalInventory: { home: homeInventory, away: awayInventory },
  };
}

export function simulateMatch(home: Team, away: Team, map = MAPS[0], homeStrategy: BuyStrategy = "balanced", manualLoadout: Record<string, string> = {}, tactics: MatchTactics = DEFAULT_TACTICS, roundPlans: Record<number, RoundPlan> = {}): MatchResult {
  const flow = simulateMatchFlow(home, away, map, homeStrategy, manualLoadout, tactics);
  let step = flow.next();
  while (!step.done) {
    step = step.value.type === "choose" ? flow.next(roundPlans[step.value.round] ?? {}) : flow.next();
  }
  return step.value;
}
