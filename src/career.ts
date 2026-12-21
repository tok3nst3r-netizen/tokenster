import type { MatchResult, Team } from "./engine";
import type { BuyStrategy } from "./economy";
import type { CareerClock, TransferState } from "./transfers";
import { DEFAULT_TACTICS, type MatchTactics } from "./tactics";
import { createInitialAcademy, type AcademyState } from "./youth";
import type { PlayerDevelopmentLedger } from "./development";

export type CareerSave = {
  schema: 2;
  academy: AcademyState;
  development?: PlayerDevelopmentLedger;
  tactics?: MatchTactics;
  conversationHistory?: Record<string, string>;
  savedAt: string;
  home: Team;
  transferState: TransferState;
  history: MatchResult[];
  result: MatchResult | null;
  map: string;
  matchCompetition?: "regional" | "international";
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
    (value.scoutingAffiliationTeam === undefined || value.scoutingAffiliationTeam === null || typeof value.scoutingAffiliationTeam === "string") &&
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
      !Array.isArray(value.transferState.market) || !value.transferState.contracts || !Array.isArray(value.history) ||
      !value.clock || !Number.isInteger(value.clock.season) || value.clock.season < 1 || !Number.isInteger(value.clock.month) || value.clock.month < 1 || value.clock.month > 12 ||
      typeof value.map !== "string" ||
      (value.matchCompetition !== undefined && !["regional", "international"].includes(String(value.matchCompetition))) ||
      !value.manualLoadout) return null;
    if (value.home.players.length !== 5 || value.transferState.team.players.length !== 5) return null;
    const transferState = value.transferState as TransferState;
    const homeIds = value.home.players.map(player => player?.id);
    const teamIds = transferState.team.players.map(player => player?.id);
    if (homeIds.some(id => typeof id !== "string" || !id) ||
      new Set(homeIds).size !== 5 || new Set(teamIds).size !== 5 ||
      homeIds.some(id => !teamIds.includes(id)) ||
      teamIds.some(id => !homeIds.includes(id))) return null;
    const finance = transferState.finance;
    if (!isRecord(finance) || ![finance.transferBudget, finance.wageBudget, finance.monthlyWages, finance.operatingCash].every(isNonNegativeFinite)) return null;
    if (transferState.market.some(player => !isRecord(player) ||
      typeof player.id !== "string" || !player.id ||
      typeof player.name !== "string" || !player.name ||
      !["IGL", "AWPer", "Entry", "Support", "Lurker"].includes(String(player.role)) ||
      !["aim", "gamesense", "utility", "consistency", "value", "askingSalary", "contractYears", "potential"].every(key =>
        isNonNegativeFinite((player as unknown as Record<string, unknown>)[key])) ||
      ["aim", "gamesense", "utility", "consistency", "potential"].some(key => ((player as unknown as Record<string, unknown>)[key] as number) > 100) ||
      !Number.isInteger(player.contractYears) || (player.contractYears as number) < 1 || (player.contractYears as number) > 5 ||
      (player.age !== undefined && (!Number.isInteger(player.age) || (player.age as number) < 9 || (player.age as number) > 99)) ||
      (player.alumniId !== undefined && (typeof player.alumniId !== "string" || !player.alumniId)) ||
      (player.affiliationTeam !== undefined && player.affiliationTeam !== null && (typeof player.affiliationTeam !== "string" || player.affiliationTeam.length > 120)) ||
      (player.discoveryMode !== undefined && !["Ranked", "FACEIT"].includes(String(player.discoveryMode))) ||
      (player.academyGraduate !== undefined && typeof player.academyGraduate !== "boolean"))) return null;
    if (transferState.market.some((player, index) =>
      transferState.market.slice(index + 1).some(other => other.id === player.id))) return null;
    if (transferState.regionalInfluence !== undefined &&
      (!isRecord(transferState.regionalInfluence) ||
        Object.values(transferState.regionalInfluence).some(level => !isNonNegativeFinite(level) || level > 30))) return null;
    if (transferState.regionalSeason !== undefined && (!Number.isInteger(transferState.regionalSeason) || transferState.regionalSeason < 1)) return null;
    if (transferState.regionalClubRecords !== undefined) {
      const validRegions = ["Iberia", "South America", "Nordics", "Central Europe", "Eastern Europe"];
      if (!isRecord(transferState.regionalClubRecords) || Object.entries(transferState.regionalClubRecords).some(([region, raw]) => {
        if (!validRegions.includes(region) || !isRecord(raw)) return true;
        const record = raw as Record<string, unknown>;
        return !["matches", "wins", "draws", "losses", "points"].every(key => Number.isInteger(record[key]) && (record[key] as number) >= 0) ||
          (record.matches as number) > 100000 ||
          (record.wins as number) + (record.draws as number) + (record.losses as number) !== record.matches ||
          (record.points as number) !== (record.wins as number) * 3 + (record.draws as number);
      })) return null;
    }
    if (transferState.regionalSeasonClubRecords !== undefined) {
      const validRegions = ["Iberia", "South America", "Nordics", "Central Europe", "Eastern Europe"];
      if (!isRecord(transferState.regionalSeasonClubRecords) || Object.entries(transferState.regionalSeasonClubRecords).some(([region, raw]) => {
        if (!validRegions.includes(region) || !isRecord(raw)) return true;
        const record = raw as Record<string, unknown>;
        return !["matches", "wins", "draws", "losses", "points"].every(key => Number.isInteger(record[key]) && (record[key] as number) >= 0) ||
          (record.matches as number) > 100000 ||
          (record.wins as number) + (record.draws as number) + (record.losses as number) !== record.matches ||
          (record.points as number) !== (record.wins as number) * 3 + (record.draws as number);
      })) return null;
    }
    const validClubRecords = (records: unknown) => !isRecord(records) || Object.entries(records).some(([key, raw]) => {
      if (!key || key.length > 120 || !isRecord(raw) || typeof raw.teamName !== "string" || !raw.teamName.trim() || raw.teamName.length > 120 || !["Iberia", "South America", "Nordics", "Central Europe", "Eastern Europe"].includes(String(raw.region))) return true;
      return !["matches", "wins", "draws", "losses", "points"].every(field => Number.isInteger(raw[field]) && (raw[field] as number) >= 0) ||
        (raw.matches as number) > 100000 || (raw.wins as number) + (raw.draws as number) + (raw.losses as number) !== raw.matches || (raw.points as number) !== (raw.wins as number) * 3 + (raw.draws as number);
    });
    if ((transferState.internationalClubRecords !== undefined && validClubRecords(transferState.internationalClubRecords)) ||
      (transferState.internationalSeasonClubRecords !== undefined && validClubRecords(transferState.internationalSeasonClubRecords))) return null;
    if (transferState.regionalSeasonResults !== undefined) {
      const results = transferState.regionalSeasonResults;
      const validRegions = ["Iberia", "South America", "Nordics", "Central Europe", "Eastern Europe"];
      if (!Array.isArray(results) || results.length !== validRegions.length ||
        results.some(result => !isRecord(result) ||
          !validRegions.includes(String(result.region)) ||
          !["rating", "wins", "draws", "losses", "points", "slots", "influenceChange"].every(key => { const field = (result as unknown as Record<string, unknown>)[key]; return typeof field === "number" && Number.isFinite(field); }) ||
          (result.rating as number) < 0 || (result.rating as number) > 100 ||
          !Number.isInteger(result.wins) || (result.wins as number) < 0 || (result.wins as number) > 1000000000 ||
          !Number.isInteger(result.draws) || (result.draws as number) < 0 || (result.draws as number) > 1000000000 ||
          !Number.isInteger(result.losses) || (result.losses as number) < 0 || (result.losses as number) > 1000000000 ||
          (result.wins as number) + (result.draws as number) + (result.losses as number) > 1000000000 ||
          !Number.isInteger(result.slots) || (result.slots as number) < 1 || (result.slots as number) > 12 ||
          !Number.isInteger(result.influenceChange) || (result.influenceChange as number) < -30 || (result.influenceChange as number) > 30) ||
        new Set(results.map(result => isRecord(result) ? result.region : null)).size !== validRegions.length ||
        results.reduce((sum, result) => sum + (isRecord(result) && typeof result.slots === "number" ? result.slots : 0), 0) !== 12) return null;
    }
    if (transferState.internationalTournament !== undefined) {
      const tournament = transferState.internationalTournament;
      if (!isRecord(tournament) || !Number.isInteger(tournament.season) || (tournament.season as number) < 1 ||
        !Array.isArray(tournament.qualifiedClubs) || tournament.qualifiedClubs.length > 12 ||
        !Array.isArray(tournament.openingFixtures) || tournament.openingFixtures.length > 6 ||
        !Array.isArray(tournament.byes) || tournament.byes.length > 12 ||
        tournament.qualifiedClubs.some(club => !isRecord(club) || typeof club.teamName !== "string" || !club.teamName.trim() ||
          !["Iberia", "South America", "Nordics", "Central Europe", "Eastern Europe"].includes(String(club.region)) ||
          !["seed", "regionalSlot", "matches", "wins", "draws", "losses", "points"].every(key => Number.isInteger((club as Record<string, unknown>)[key]) && ((club as Record<string, unknown>)[key] as number) >= 0) ||
          (club.seed as number) < 1 || (club.seed as number) > 12 || (club.regionalSlot as number) < 1 || (club.regionalSlot as number) > 12 ||
          (club.wins as number) + (club.draws as number) + (club.losses as number) !== club.matches ||
          (club.points as number) !== (club.wins as number) * 3 + (club.draws as number)) ||
        tournament.openingFixtures.some(fixture => !isRecord(fixture) || typeof fixture.id !== "string" ||
          !["Ronda de 12", "Quartos de final", "Semifinais", "Final"].includes(String(fixture.round)) ||
          typeof fixture.homeTeam !== "string" || !fixture.homeTeam || typeof fixture.awayTeam !== "string" || !fixture.awayTeam ||
          fixture.homeTeam === fixture.awayTeam || fixture.status !== "scheduled") ||
        (tournament.completedFixtures !== undefined && (!Array.isArray(tournament.completedFixtures) || tournament.completedFixtures.length > 11 ||
          tournament.completedFixtures.some(fixture => !isRecord(fixture) || typeof fixture.id !== "string" ||
            !["Ronda de 12", "Quartos de final", "Semifinais", "Final"].includes(String(fixture.round)) ||
            typeof fixture.homeTeam !== "string" || !fixture.homeTeam || typeof fixture.awayTeam !== "string" || !fixture.awayTeam ||
            fixture.homeTeam === fixture.awayTeam || fixture.status !== "completed" || (fixture.winner !== fixture.homeTeam && fixture.winner !== fixture.awayTeam) || (fixture.score !== undefined && (!Array.isArray(fixture.score) || fixture.score.length !== 2 || fixture.score.some(value => !Number.isInteger(value) || value < 0 || value > 2))) || (fixture.mapScores !== undefined && (!Array.isArray(fixture.mapScores) || fixture.mapScores.length < 1 || fixture.mapScores.length > 4 || fixture.mapScores.some(map => !isRecord(map) || typeof map.map !== "string" || !map.map.trim() || !Array.isArray(map.score) || map.score.length !== 2 || map.score.some(value => !Number.isInteger(value) || value < 0 || value > 99))))))) ||
        (tournament.champion !== undefined && (typeof tournament.champion !== "string" || !tournament.champion.trim() || tournament.openingFixtures.length !== 0)) ||
        (tournament.prizeAwards !== undefined && (!Array.isArray(tournament.prizeAwards) || tournament.prizeAwards.length !== 2 || tournament.prizeAwards.some(award => !isRecord(award) || typeof award.teamName !== "string" || !award.teamName.trim() || !Number.isInteger(award.amount) || (award.amount as number) < 0 || (award.amount as number) > 1000000000))) ||
        tournament.byes.some(team => typeof team !== "string" || !team.trim())) return null;
    }
    if (!isRecord(transferState.contracts) || Object.entries(transferState.contracts).some(([id, raw]) =>
      !isRecord(raw) || raw.playerId !== id || !isNonNegativeFinite(raw.salary) || raw.salary < 1 ||
      !Number.isInteger(raw.years) || (raw.years as number) < 1 || (raw.years as number) > 5 ||
      !isNonNegativeFinite(raw.signingBonus) || !Number.isInteger(raw.monthsRemaining) || (raw.monthsRemaining as number) < 0 ||
      !isNonNegativeFinite(raw.potential) || (raw.potential as number) > 100)) return null;
    if (teamIds.some(id => !Object.prototype.hasOwnProperty.call(transferState.contracts, id))) return null;
    if (Object.keys(transferState.contracts).some(id => !teamIds.includes(id))) return null;
    if (typeof value.buyStrategy !== "string" || !["balanced", "full", "force", "eco", "full-eco", "manual"].includes(value.buyStrategy) ||
      !isRecord(value.manualLoadout) || Object.values(value.manualLoadout).some(item => typeof item !== "string")) return null;
    const conversationHistory = value.conversationHistory;
    if (conversationHistory !== undefined && (!isRecord(conversationHistory) || Object.entries(conversationHistory).some(([id, transcript]) => !id || id.length > 160 || typeof transcript !== "string" || transcript.length > 12000))) return null;
    const academyInput = value.academy;
    if (academyInput && (!isRecord(academyInput) ||
      (academyInput.prospects !== undefined && !Array.isArray(academyInput.prospects)) ||
      (academyInput.members !== undefined && !Array.isArray(academyInput.members)) ||
      (academyInput.alumni !== undefined && !Array.isArray(academyInput.alumni)))) return null;
    const academy = academyInput ? { ...academyInput, prospects: (academyInput.prospects ?? []).map(player => ({ ...player })), members: (academyInput.members ?? []).map(player => ({ ...player })), alumni: (academyInput.alumni ?? []).map(player => ({ ...player })), league: academyInput.league ?? createInitialAcademy(value.clock.season).league, coach: academyInput.coach ?? null, reputation: academyInput.reputation ?? 0, eventsPlayed: academyInput.eventsPlayed ?? 0, tournamentWins: academyInput.tournamentWins ?? 0 } : createInitialAcademy(value.clock.season);
    if (!Array.isArray(academy.prospects) || !Array.isArray(academy.members) || !Array.isArray(academy.alumni) ||
      !Number.isInteger(academy.capacity) || academy.capacity < 1 || academy.capacity > 100 ||
      academy.members.length > academy.capacity ||
      academy.prospects.some(player => !isValidAcademyPlayer(player, 9, 16)) ||
      academy.members.some(player => !isValidAcademyPlayer(player, 9, 21)) ||
      academy.alumni.some(player => !isValidAcademyPlayer(player, 19, 99))) return null;
    const academyIds = [...academy.prospects, ...academy.members, ...academy.alumni].map(player => player.id);
    if (new Set(academyIds).size !== academyIds.length) return null;
    return { ...value, schema: 2, academy, matchCompetition: value.matchCompetition ?? "regional", tactics: value.tactics ?? DEFAULT_TACTICS, conversationHistory: conversationHistory ?? {} } as CareerSave;
  } catch {
    return null;
  }
}
