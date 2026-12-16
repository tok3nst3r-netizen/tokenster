import type { MatchResult, Team } from "./engine";
import type { BuyStrategy } from "./economy";
import type { CareerClock, TransferState } from "./transfers";
import { DEFAULT_TACTICS, type MatchTactics } from "./tactics";
import { createInitialAcademy, type AcademyState } from "./youth";

export type CareerSave = {
  schema: 2;
  academy: AcademyState;
  tactics?: MatchTactics;
  savedAt: string;
  home: Team;
  transferState: TransferState;
  history: MatchResult[];
  result: MatchResult | null;
  map: string;
  buyStrategy: BuyStrategy;
  manualLoadout: Record<string, string>;
  clock: CareerClock;
};

export const CAREER_SAVE_KEY = "cs2-manager-career-v1";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isNonNegativeFinite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const isValidAcademyPlayer = (value: unknown, minAge: number, maxAge: number): value is Record<string, unknown> => {
  if (!isRecord(value)) return false;
  const roles = ["IGL", "AWPer", "Entry", "Support", "Lurker"];
  return typeof value.id === "string" && value.id.length > 0 &&
    typeof value.name === "string" && value.name.length > 0 &&
    roles.includes(String(value.role)) &&
    ["aim", "gamesense", "utility", "consistency", "potential", "scouting"].every(key =>
      typeof value[key] === "number" && Number.isFinite(value[key]) && value[key] >= 0 && value[key] <= 100) &&
    typeof value.age === "number" && Number.isInteger(value.age) && value.age >= minAge && value.age <= maxAge &&
    ["aim", "gamesense", "utility", "consistency"].includes(String(value.focus)) &&
    typeof value.developmentRate === "number" && Number.isFinite(value.developmentRate) && value.developmentRate >= 1 && value.developmentRate <= 10 &&
    (value.discoveryMode === "Ranked" || value.discoveryMode === "FACEIT") &&
    (value.affiliationTeam === null || typeof value.affiliationTeam === "string") &&
    typeof value.region === "string";
};

export function serializeCareer(save: CareerSave): string {
  return JSON.stringify({ ...save, schema: 2, academy: save.academy ?? createInitialAcademy(save.clock.season) });
}

export function parseCareer(raw: string | null): CareerSave | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Omit<Partial<CareerSave>, "schema"> & { schema?: number };
    if ((value.schema !== 1 && value.schema !== 2) || !value.home || !Array.isArray(value.home.players) ||
      !value.transferState || !Array.isArray(value.transferState.team?.players) ||
      !value.transferState.contracts || !Array.isArray(value.history) ||
      !value.clock || !Number.isInteger(value.clock.season) || value.clock.season < 1 || !Number.isInteger(value.clock.month) || value.clock.month < 1 || value.clock.month > 12 ||
      typeof value.map !== "string" || !value.manualLoadout) return null;
    if (value.home.players.length !== 5 || value.transferState.team.players.length !== 5) return null;
    const finance = value.transferState.finance;
    if (!isRecord(finance) || ![finance.transferBudget, finance.wageBudget, finance.monthlyWages, finance.operatingCash].every(isNonNegativeFinite)) return null;
    if (!isRecord(value.transferState.contracts) || Object.entries(value.transferState.contracts).some(([id, raw]) =>
      !isRecord(raw) || raw.playerId !== id || !isNonNegativeFinite(raw.salary) ||
      !Number.isInteger(raw.years) || (raw.years as number) < 1 || (raw.years as number) > 5 ||
      !isNonNegativeFinite(raw.signingBonus) || !Number.isInteger(raw.monthsRemaining) ||
      !isNonNegativeFinite(raw.potential) || (raw.potential as number) > 100)) return null;
    if (typeof value.buyStrategy !== "string" || !["balanced", "full", "force", "eco", "manual"].includes(value.buyStrategy) ||
      !isRecord(value.manualLoadout) || Object.values(value.manualLoadout).some(item => typeof item !== "string")) return null;
    const academyInput = value.academy;
    if (academyInput && (!isRecord(academyInput) ||
      (academyInput.prospects !== undefined && !Array.isArray(academyInput.prospects)) ||
      (academyInput.members !== undefined && !Array.isArray(academyInput.members)) ||
      (academyInput.alumni !== undefined && !Array.isArray(academyInput.alumni)))) return null;
    const academy = academyInput ? { ...academyInput, prospects: (academyInput.prospects ?? []).map(player => ({ ...player, age: Math.max(9, Math.min(16, player.age ?? 16)) })), members: (academyInput.members ?? []).map(player => ({ ...player, age: Math.max(9, player.age ?? 9) })), alumni: (academyInput.alumni ?? []).map(player => ({ ...player, age: Math.max(19, player.age ?? 19) })), league: academyInput.league ?? createInitialAcademy(value.clock.season).league, coach: academyInput.coach ?? null, reputation: academyInput.reputation ?? 0, eventsPlayed: academyInput.eventsPlayed ?? 0, tournamentWins: academyInput.tournamentWins ?? 0 } : createInitialAcademy(value.clock.season);
    if (!Array.isArray(academy.prospects) || !Array.isArray(academy.members) || !Array.isArray(academy.alumni) ||
      !Number.isInteger(academy.capacity) || academy.capacity < 1 || academy.capacity > 100 ||
      academy.members.length > academy.capacity ||
      academy.prospects.some(player => !isValidAcademyPlayer(player, 9, 16)) ||
      academy.members.some(player => !isValidAcademyPlayer(player, 9, 21)) ||
      academy.alumni.some(player => !isValidAcademyPlayer(player, 19, 99))) return null;
    const academyIds = [...academy.prospects, ...academy.members, ...academy.alumni].map(player => player.id);
    if (new Set(academyIds).size !== academyIds.length) return null;
    return { ...value, schema: 2, academy, tactics: value.tactics ?? DEFAULT_TACTICS } as CareerSave;
  } catch {
    return null;
  }
}
