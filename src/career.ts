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
    const academy = value.academy ? { ...value.academy, prospects: (value.academy.prospects ?? []).map(player => ({ ...player, age: Math.max(9, Math.min(16, player.age ?? 16)) })), members: (value.academy.members ?? []).map(player => ({ ...player, age: Math.max(9, player.age ?? 9) })), alumni: (value.academy.alumni ?? []).map(player => ({ ...player, age: Math.max(19, player.age ?? 19) })), league: value.academy.league ?? createInitialAcademy(value.clock.season).league, coach: value.academy.coach ?? null, reputation: value.academy.reputation ?? 0, eventsPlayed: value.academy.eventsPlayed ?? 0, tournamentWins: value.academy.tournamentWins ?? 0 } : createInitialAcademy(value.clock.season);
    if (!Array.isArray(academy.prospects) || !Array.isArray(academy.members) ||
      !Number.isInteger(academy.capacity) || academy.capacity < 1 ||
      academy.members.length > academy.capacity) return null;
    return { ...value, schema: 2, academy, tactics: value.tactics ?? DEFAULT_TACTICS } as CareerSave;
  } catch {
    return null;
  }
}
