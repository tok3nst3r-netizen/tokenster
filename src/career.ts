import type { MatchResult, Team } from "./engine";
import type { BuyStrategy } from "./economy";
import type { CareerClock, TransferState } from "./transfers";
import { DEFAULT_TACTICS, type MatchTactics } from "./tactics";

export type CareerSave = {
  schema: 1;\n  tactics?: MatchTactics;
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
  return JSON.stringify({ ...save, schema: 1 });
}

export function parseCareer(raw: string | null): CareerSave | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<CareerSave>;
    if (value.schema !== 1 || !value.home || !Array.isArray(value.home.players) ||
      !value.transferState || !Array.isArray(value.transferState.team?.players) ||
      !value.transferState.contracts || !Array.isArray(value.history) ||
      !value.clock || !Number.isInteger(value.clock.season) || !Number.isInteger(value.clock.month) ||
      typeof value.map !== "string" || !value.manualLoadout) return null;
    if (value.home.players.length !== 5 || value.transferState.team.players.length !== 5) return null;
    return { ...value, tactics: value.tactics ?? DEFAULT_TACTICS } as CareerSave;
  } catch {
    return null;
  }
}
