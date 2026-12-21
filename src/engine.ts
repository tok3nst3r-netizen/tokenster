import { tacticalEdge, roundApproachEdge, ROUND_APPROACH_LABELS, DEFAULT_TACTICS, type MatchTactics, type RoundApproach } from "./tactics";
import { START_MONEY, awardRoundMoney, planTeamBuy, planManualTeamBuy, weaponKillReward, type BuyStrategy } from "./economy";
import { applyCarriedEquipment, countRecoverableEnemyWeapons, emptyInventory, resolveRoundInventory, type PlayerInventory } from "./inventory";
import { applyMobilityImpact, createMapMovementEnvironment, getActiveMapObjects, stepMovement, traceProjectile, traceVisibility, type MapCollisionGeometry, type MapObject, type MovementState, type SmokeVolume } from "./physics";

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

export type MatchStep = { type: "choose"; phase: "start"; round: number; side: Side; score: [number, number] } | { type: "choose"; phase: "mid"; round: number; side: Side; score: [number, number]; context: MidRoundContext } | { type: "choose"; phase: "afterplant"; round: number; side: Side; score: [number, number]; context: PostPlantContext } | { type: "choose"; phase: "failed-entry"; round: number; side: "T"; score: [number, number]; context: FailedEntryContext } | { type: "choose"; phase: "round-end"; round: number; side: Side; score: [number, number]; context: RoundEndContext } | { type: "round"; log: RoundLog };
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
type MapGeometry = { sites: { A: [number, number]; B: [number, number] }; mid: [number, number]; attackSpawns: Record<Side, [number, number]>; defendSpawns: Record<Side, [number, number]> };
const MAP_GEOMETRY: Record<string, MapGeometry> = {
  Ancient: { sites: { A: [82, 24], B: [82, 76] }, mid: [50, 50], attackSpawns: { T: [8, 50], CT: [92, 50] }, defendSpawns: { T: [8, 50], CT: [68, 50] } },
  Anubis: { sites: { A: [78, 20], B: [78, 80] }, mid: [48, 50], attackSpawns: { T: [8, 50], CT: [92, 50] }, defendSpawns: { T: [8, 50], CT: [66, 50] } },
  Cache: { sites: { A: [80, 22], B: [80, 78] }, mid: [48, 50], attackSpawns: { T: [8, 50], CT: [92, 50] }, defendSpawns: { T: [8, 50], CT: [66, 50] } },
  "Dust II": { sites: { A: [84, 18], B: [84, 82] }, mid: [48, 50], attackSpawns: { T: [8, 50], CT: [92, 50] }, defendSpawns: { T: [8, 50], CT: [66, 50] } },
  Inferno: { sites: { A: [82, 20], B: [82, 80] }, mid: [48, 50], attackSpawns: { T: [8, 50], CT: [92, 50] }, defendSpawns: { T: [8, 50], CT: [66, 50] } },
  Mirage: { sites: { A: [82, 20], B: [82, 80] }, mid: [48, 50], attackSpawns: { T: [8, 50], CT: [92, 50] }, defendSpawns: { T: [8, 50], CT: [66, 50] } },
  Nuke: { sites: { A: [80, 22], B: [80, 78] }, mid: [48, 50], attackSpawns: { T: [8, 50], CT: [92, 50] }, defendSpawns: { T: [8, 50], CT: [66, 50] } },
};
const distance2D = (a: TacticalPosition, b: TacticalPosition) => Math.hypot(a.x - b.x, a.y - b.y);
const bearingDegrees = (from: TacticalPosition, to: TacticalPosition) => (Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI + 360) % 360;
const angleDifference = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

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
export function createDuelPositions(map: string, side: Side, lane: "A" | "B" | "mid", attacker: Player, defender: Player, attackerMobility = 1, defenderMobility = 1, movementGeometry?: MapCollisionGeometry): { attacker: TacticalPosition; defender: TacticalPosition; positioningError: boolean } {
  const anchors = movementGeometry?.coordinateSystem === "source2-world-units" ? movementGeometry.tacticalAnchors : undefined;
  const legacy = MAP_GEOMETRY[map] ?? MAP_GEOMETRY.Mirage;
  const anchor = anchors ? anchors[lane === "A" ? "siteA" : lane === "B" ? "siteB" : "mid"] : undefined;
  const baseX = anchor?.x ?? (lane === "mid" ? legacy.mid[0] : legacy.sites[lane][0]);
  const baseY = anchor?.y ?? (lane === "mid" ? legacy.mid[1] : legacy.sites[lane][1]);
  // Source 2 geometry uses world units; the old 0..100 layout is retained only as a tactical fallback.
  const spread = anchor ? 160 : 8;
  const attackSign = side === "T" ? -1 : 1;
  const attack: TacticalPosition = { x: baseX + attackSign * spread + (Math.random() - 0.5) * spread * 0.35 * attackerMobility, y: baseY + (Math.random() - 0.5) * spread * 0.5 * attackerMobility, facing: side === "T" ? 0 : 180, lane };
  const defence: TacticalPosition = { x: baseX - attackSign * spread + (Math.random() - 0.5) * spread * 0.25 * defenderMobility, y: baseY + (Math.random() - 0.5) * spread * 0.5 * defenderMobility, facing: side === "T" ? 180 : 0, lane };
  // Falhas de leitura/rotação são mais comuns com game sense e consistência baixos.
  const positioningErrorChance = clamp(0.28 - defender.gamesense * 0.0015 - defender.consistency * 0.0007 + attacker.gamesense * 0.0006, 0.04, 0.35);
  const positioningError = Math.random() < positioningErrorChance;
  if (positioningError) {
    defence.facing = (defence.facing + (Math.random() < 0.5 ? 90 : -90) + 360) % 360;
    defence.x += (Math.random() - 0.5) * 18 * defenderMobility;
    defence.y += (Math.random() - 0.5) * 18 * defenderMobility;
  }
  // Lurkers podem chegar por um corredor lateral, procurando o ângulo cego.
  if (attacker.role === "Lurker" && Math.random() < 0.42) {
    attack.x += (side === "T" ? 12 : -12) * attackerMobility;
    attack.y += (Math.random() < 0.5 ? -18 : 18) * attackerMobility;
  }
  return { attacker: attack, defender: defence, positioningError };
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

/** Probabilidade por disparo, influenciada pela pontaria, consistência e arma. */
export function calculateShotAccuracy(aim: number, consistency: number, weaponId: string): number {
  const base = WEAPON_DAMAGE[weaponId]?.accuracy ?? WEAPON_DAMAGE.glock.accuracy;
  return clamp(base + (aim - 70) * 0.0022 + (consistency - 70) * 0.0012, 0.18, 0.92);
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
export function* simulateMatchFlow(home: Team, away: Team, map = MAPS[0], homeStrategy: BuyStrategy = "balanced", manualLoadout: Record<string, string> = {}, tactics: MatchTactics = DEFAULT_TACTICS, mapObjects: MapObject[] = [], movementGeometry?: MapCollisionGeometry, mapSmokes: SmokeVolume[] = []): Generator<MatchStep, MatchResult, RoundPlan | undefined> {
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
  const mobilityStates = new Map<string, MovementState>(allPlayers.map(player => [player.id, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true }]));
  let overtimeCount = 0;
  let homeLossStreak = 1;
  let awayLossStreak = 1;
  const approachHistory: Partial<Record<RoundApproach, number>> = {};
  // Durabilidade persistente: coberturas danificadas continuam danificadas nas rondas seguintes.
  const mapObjectCatalog = [...new Map([...mapObjects, ...(movementGeometry?.objects ?? [])].map(object => [object.id, object])).values()];
  const objectHealth = new Map(mapObjectCatalog.map(object => [object.id, object.health ?? (object.destructible ? 100 : Number.POSITIVE_INFINITY)]));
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
      mobilityStates.set(player.id, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true });
    }
    const awaySide: Side = homeSide === "CT" ? "T" : "CT";
    const startPlan = (yield { type: "choose", phase: "start", round: roundNo, side: homeSide, score: [...score] }) ?? {};
    const plannedLocation = startPlan.approach === "rush-a" || startPlan.approach === "contact-a" || startPlan.approach === "late-a" ? "A"
      : startPlan.approach === "rush-b" || startPlan.approach === "contact-b" || startPlan.approach === "late-b" ? "B"
      : startPlan.approach === "mid-control" || startPlan.approach === "rush-mid" || startPlan.approach === "lurker-mid" ? "mid"
      : choose(["A", "B", "mid"] as const, [0.4, 0.4, 0.2]);
    const midRoundContext: MidRoundContext = {
      event: choose(["contact", "utility", "information"] as const, [0.48, 0.3, 0.22]),
      location: plannedLocation,
      timeRemainingSeconds: choose([48, 54, 61, 68, 74, 82], [1, 1, 2, 2, 2, 1]),
      bombStatus: "not-planted",
      friendlyAliveEstimate: choose([4, 5], [0.28, 0.72]),
      enemiesSpotted: choose([0, 1, 2, 3], [0.12, 0.42, 0.32, 0.14]),
      utilityChargesRemaining: choose([0, 1, 2, 3, 4, 5], [0.06, 0.16, 0.24, 0.28, 0.18, 0.08]),
    };
    const midPlan = (yield { type: "choose", phase: "mid", round: roundNo, side: homeSide, score: [...score], context: midRoundContext }) ?? {};
    const roundPlan: RoundPlan = { ...startPlan, ...midPlan, approach: startPlan.approach, midRoundApproach: midPlan.midRoundApproach };
    const activeStrategy = roundPlan.buyStrategy ?? homeStrategy;
    const activeTactics = { attack: roundPlan.attack ?? tactics.attack, defence: roundPlan.defence ?? tactics.defence };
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
    homeCash = Object.fromEntries(home.players.map(p => [p.id, Math.max(0, homeCash[p.id] - (homeBuy.players.find(b => b.playerId === p.id)?.spent ?? 0))]));
    awayCash = Object.fromEntries(away.players.map(p => [p.id, Math.max(0, awayCash[p.id] - (awayBuy.players.find(b => b.playerId === p.id)?.spent ?? 0))]));
    const bombPlanted = Math.random() < 0.32;
    const bombSite = choose(["A", "B"] as const, [1, 1]);
    const ctInventoryBeforePlant = homeSide === "CT" ? homeInventory : awayInventory;
    const defuseKitAvailable = Object.values(ctInventoryBeforePlant).some(inventory => inventory.utility.includes("kit"));
    const bombPossession = homeSide === "T" && !bombPlanted ? Math.random() < 0.58 : false;
    const failedBombLocation: FailedEntryContext["bombLocation"] = bombPossession ? "T-carrier" : choose(["contested", "CT-controlled"] as const, [0.62, 0.38]);
    const afterPlantPlan: RoundPlan = bombPlanted
      ? (yield { type: "choose", phase: "afterplant", round: roundNo, side: homeSide, score: [...score], context: { bombStatus: "planted", site: bombSite, bombTimerSeconds: 40, ctAliveEstimate: choose([2, 3, 4, 5], [0.12, 0.28, 0.38, 0.22]), tAliveEstimate: choose([1, 2, 3, 4, 5], [0.08, 0.2, 0.34, 0.26, 0.12]), defuseKitAvailable } }) ?? {}
      : homeSide === "T" ? (yield { type: "choose", phase: "failed-entry", round: roundNo, side: "T", score: [...score], context: { bombStatus: "not-planted", bombPossession, bombLocation: failedBombLocation, timeRemainingSeconds: choose([12, 18, 24, 31, 38], [1, 2, 3, 2, 1]), siteAttempted: bombSite, tAliveEstimate: choose([1, 2, 3, 4, 5], [0.08, 0.2, 0.34, 0.26, 0.12]), ctAliveEstimate: choose([2, 3, 4, 5], [0.12, 0.28, 0.38, 0.22]) } }) ?? {} : {};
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
    // A durabilidade é partilhada pela partida e atualizada em cada impacto.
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
      const mobilityFactor = (state: MovementState) => (state.mobilityUntilTick ?? -1) >= simulationTick ? state.mobilityMultiplier ?? 1 : 1;
      const attackerState = mobilityStates.get(killer.id)!;
      const defenderState = mobilityStates.get(victim.id)!;
      const positions = createDuelPositions(map, attackerSide, duelLane, killer, victim, mobilityFactor(attackerState), mobilityFactor(defenderState), movementGeometry);
      // Pequena janela de movimento real a 64 Hz antes do primeiro disparo:
      // o atacante fecha distância e o defensor pode fazer strafe enquanto mantém o ângulo.
      let attackerMotion: MovementState = { ...attackerState, x: positions.attacker.x, y: positions.attacker.y, z: 0, grounded: true };
      let defenderMotion: MovementState = { ...defenderState, x: positions.defender.x, y: positions.defender.y, z: 0, grounded: true };
      const attackerYaw = Math.atan2(defenderMotion.y - attackerMotion.y, defenderMotion.x - attackerMotion.x) * 180 / Math.PI;
      const defenderYaw = attackerYaw + 180;
      const defenderStrafe = Math.random() < 0.5 ? -1 : 1;
      const movementEnvironment = movementGeometry ? createMapMovementEnvironment(movementGeometry, objectHealth) : undefined;
      for (let tick = 0; tick < 8; tick++) {
        simulationTick++;
        attackerMotion = stepMovement(attackerMotion, { forward: 1, currentTick: simulationTick, yawDegrees: attackerYaw }, 215, undefined, movementEnvironment);
        defenderMotion = stepMovement(defenderMotion, { side: defenderStrafe, currentTick: simulationTick, yawDegrees: defenderYaw }, 215, undefined, movementEnvironment);
      }
      mobilityStates.set(killer.id, attackerMotion);
      mobilityStates.set(victim.id, defenderMotion);
      positions.attacker.x = attackerMotion.x;
      positions.attacker.y = attackerMotion.y;
      positions.defender.x = defenderMotion.x;
      positions.defender.y = defenderMotion.y;
      const positioning = calculatePositioningAdvantage(positions.attacker, positions.defender);
      if (positions.positioningError) stats[victim.id].positionalErrors++;
      const surpriseAccuracyBonus = positioning.surprise * 0.18 + (positions.positioningError ? 0.07 : 0);

      const armorId = victimInventory?.armor ?? null;
      let health = 100;
      let lethal = false;
      // Uma troca pode incluir vários disparos falhados e impactos não letais.
      for (let shot = 0; shot < 12 && !lethal; shot++) {
        stats[killer.id].shotsFired++;
        if (Math.random() > clamp(calculateShotAccuracy(killer.aim, killer.consistency, weaponId) + surpriseAccuracyBonus, 0.18, 0.97)) continue;
        const zone = choose(["head", "chest", "stomach", "legs"] as const, [0.16, 0.48, 0.22, 0.14]);
        const rawDamage = calculateShotDamage(weaponId, zone, armorId);
        if (movementGeometry) {
          const sight = traceVisibility(
            { x: positions.attacker.x, y: positions.attacker.y, z: 40 },
            { x: positions.defender.x, y: positions.defender.y, z: zone === "head" ? 64 : zone === "legs" ? 18 : 40 },
            movementGeometry, mapSmokes, simulationTick, objectHealth,
          );
          if (!sight.visible) continue;
        }
        const liveObjects = getActiveMapObjects(mapObjectCatalog, objectHealth);
        const projectile = traceProjectile(
          { x: positions.attacker.x, y: positions.attacker.y, z: 40 },
          { x: positions.defender.x, y: positions.defender.y, z: zone === "head" ? 64 : zone === "legs" ? 18 : 40 },
          liveObjects,
          rawDamage,
        );
        for (const impact of projectile.impacts) {
          const object = mapObjectCatalog.find(candidate => candidate.id === impact.objectId);
          if (object?.destructible && Number.isFinite(objectHealth.get(object.id))) {
            objectHealth.set(object.id, Math.max(0, (objectHealth.get(object.id) ?? 0) - impact.objectDamage));
          }
        }
        // Um objeto que bloqueia a bala impede o dano no jogador; a penetração
        // transmite apenas o dano restante depois de atravessar cada cobertura.
        if (projectile.blocked) continue;
        const damage = Math.max(0, Math.round(projectile.remainingDamage));
        if (damage <= 0) continue;
        stats[killer.id].shotsHit++;
        if (zone === "head") stats[killer.id].headshots++;
        health -= damage;
        simulationTick++;
        mobilityStates.set(victim.id, applyMobilityImpact(mobilityStates.get(victim.id)!, "bullet", damage, simulationTick));
        stats[killer.id].damageDealt += damage;
        lethal = health <= 0;
      }
      if (!lethal) return;
      stats[killer.id].kills++;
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

export function simulateMatch(home: Team, away: Team, map = MAPS[0], homeStrategy: BuyStrategy = "balanced", manualLoadout: Record<string, string> = {}, tactics: MatchTactics = DEFAULT_TACTICS, roundPlans: Record<number, RoundPlan> = {}, mapObjects: MapObject[] = [], movementGeometry?: MapCollisionGeometry, mapSmokes: SmokeVolume[] = []): MatchResult {
  const flow = simulateMatchFlow(home, away, map, homeStrategy, manualLoadout, tactics, mapObjects, movementGeometry, mapSmokes);
  let step = flow.next();
  while (!step.done) {
    step = step.value.type === "choose" ? flow.next(roundPlans[step.value.round] ?? {}) : flow.next();
  }
  return step.value;
}
