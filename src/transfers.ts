import { MAPS, simulateMatch, starterTeam, type Player, type Team } from "./engine";

export type Contract = { playerId: string; salary: number; years: number; signingBonus: number; monthsRemaining: number; potential: number };
export type ContractStatus = "expired" | "expiring" | "active";
export function getContractStatus(contract: Pick<Contract, "monthsRemaining">): ContractStatus {
  if (!Number.isInteger(contract.monthsRemaining) || contract.monthsRemaining <= 0) return "expired";
  return contract.monthsRemaining <= 3 ? "expiring" : "active";
}
export function contractTimeLabel(monthsRemaining: number): string {
  if (!Number.isInteger(monthsRemaining)) return "Prazo inválido";
  if (monthsRemaining < 0) {
    const elapsed = Math.abs(monthsRemaining);
    return `Expirado há ${elapsed} ${elapsed === 1 ? "mês" : "meses"}`;
  }
  if (monthsRemaining === 0) return "Expira este mês";
  return `${monthsRemaining} ${monthsRemaining === 1 ? "mês restante" : "meses restantes"}`;
}
export type Region = "Iberia" | "South America" | "Nordics" | "Central Europe" | "Eastern Europe";
export type MarketPlayer = Player & { freeAgent?: boolean; alumniId?: string; academyGraduate?: boolean; value: number; askingSalary: number; contractYears: number; potential: number; age?: number; nationality?: string; personality?: string; generated?: boolean; region?: Region; affiliationTeam?: string | null; discoveryMode?: "Ranked" | "FACEIT" };
export const REGIONS: Region[] = ["Iberia","South America","Nordics","Central Europe","Eastern Europe"];
export type RegionalInternationalResult = { region: Region; rating: number; wins: number; draws: number; losses: number; points: number; slots: number; influenceChange: number };
export type RegionalClubRecord = { matches: number; wins: number; draws: number; losses: number; points: number };
export type InternationalClubRecord = RegionalClubRecord & { teamName: string; region: Region };
export type InternationalQualifiedClub = InternationalClubRecord & { seed: number; regionalSlot: number };
export type InternationalTournamentRound = "Ronda de 12" | "Quartos de final" | "Semifinais" | "Final";
export type InternationalTournamentFixture = { id: string; round: InternationalTournamentRound; homeTeam: string; awayTeam: string; status: "scheduled" | "completed"; winner?: string; score?: [number, number]; mapScores?: { map: string; score: [number, number] }[] };
export type InternationalTournament = { season: number; qualifiedClubs: InternationalQualifiedClub[]; openingFixtures: InternationalTournamentFixture[]; byes: string[]; completedFixtures?: InternationalTournamentFixture[]; champion?: string; prizeAwards?: { teamName: string; amount: number }[] };
export type ChampionRecord = { teamName: string; season: number; region?: Region };
export function buildInternationalTournament(season: number, clubRecords: Record<string, InternationalClubRecord> | undefined, regionalResults: RegionalInternationalResult[] | undefined): InternationalTournament {
  if (!Number.isInteger(season) || season < 1) throw new Error("Época do torneio inválida.");
  const slots = Object.fromEntries((regionalResults ?? []).map(result => [result.region, result.slots])) as Partial<Record<Region, number>>;
  const qualifiedClubs: InternationalQualifiedClub[] = [];
  for (const region of REGIONS) {
    const regionalClubs = Object.values(clubRecords ?? {}).filter(club => club.region === region && club.matches > 0)
      .sort((a, b) => b.points - a.points || b.wins - a.wins || (b.wins / b.matches) - (a.wins / a.matches) || a.teamName.localeCompare(b.teamName))
      .slice(0, Math.max(0, Math.min(12, slots[region] ?? 0)));
    regionalClubs.forEach((club, index) => qualifiedClubs.push({ ...club, seed: 0, regionalSlot: index + 1 }));
  }
  qualifiedClubs.sort((a, b) => b.points - a.points || b.wins - a.wins || (b.wins / b.matches) - (a.wins / a.matches) || a.teamName.localeCompare(b.teamName));
  qualifiedClubs.forEach((club, index) => { club.seed = index + 1; });
  const openingFixtures: InternationalTournamentFixture[] = [];
  const byes: string[] = [];
  if (qualifiedClubs.length > 8) {
    byes.push(...qualifiedClubs.slice(0, qualifiedClubs.length - 8).map(club => club.teamName));
    const contenders = qualifiedClubs.slice(-8);
    for (let i = 0; i < contenders.length / 2; i++) openingFixtures.push({ id: `s${season}-r12-${i + 1}`, round: "Ronda de 12", homeTeam: contenders[i].teamName, awayTeam: contenders[contenders.length - 1 - i].teamName, status: "scheduled" });
  } else {
    for (let i = 0; i + 1 < qualifiedClubs.length; i += 2) openingFixtures.push({ id: `s${season}-r12-${i / 2 + 1}`, round: "Ronda de 12", homeTeam: qualifiedClubs[i].teamName, awayTeam: qualifiedClubs[i + 1].teamName, status: "scheduled" });
    if (qualifiedClubs.length % 2) byes.push(qualifiedClubs[qualifiedClubs.length - 1].teamName);
  }
  return { season, qualifiedClubs, openingFixtures, byes };
}

export function resolveInternationalFixture(tournament: InternationalTournament, fixtureId: string, winnerTeam: string): InternationalTournament {
  const fixture = tournament.openingFixtures.find(item => item.id === fixtureId);
  if (!fixture || fixture.status !== "scheduled") throw new Error("Confronto inexistente ou já concluído.");
  if (winnerTeam !== fixture.homeTeam && winnerTeam !== fixture.awayTeam) throw new Error("O vencedor tem de ser uma das equipas do confronto.");
  const completed = { ...fixture, status: "completed" as const, winner: winnerTeam };
  const remaining = tournament.openingFixtures.filter(item => item.id !== fixtureId);
  const completedFixtures = [...(tournament.completedFixtures ?? []), completed];
  if (remaining.length) return { ...tournament, openingFixtures: remaining, completedFixtures };
  const seed = new Map(tournament.qualifiedClubs.map(club => [club.teamName, club.seed]));
  const advancing = [...tournament.byes, ...completedFixtures.filter(item => item.round === fixture.round).map(item => item.winner!).filter(Boolean)]
    .sort((a, b) => (seed.get(a) ?? 99) - (seed.get(b) ?? 99));
  if (advancing.length === 1) return { ...tournament, openingFixtures: [], byes: [], completedFixtures, champion: advancing[0] };
  const round: InternationalTournamentRound = advancing.length <= 2 ? "Final" : advancing.length <= 4 ? "Semifinais" : advancing.length <= 8 ? "Quartos de final" : "Ronda de 12";
  const nextFixtures: InternationalTournamentFixture[] = [];
  const nextByes: string[] = [];
  const pairedCount = advancing.length % 2 ? advancing.length - 1 : advancing.length;
  for (let index = 0; index < pairedCount / 2; index++) {
    nextFixtures.push({ id: `s${tournament.season}-${round.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${completedFixtures.length + index + 1}`, round, homeTeam: advancing[index], awayTeam: advancing[pairedCount - 1 - index], status: "scheduled" });
  }
  if (advancing.length % 2) nextByes.push(advancing[Math.floor(advancing.length / 2)]);
  return { ...tournament, openingFixtures: nextFixtures, byes: nextByes, completedFixtures };
}

export function regionalInternationalSlots(influence: Record<string, number> | undefined): Record<Region, number> {
  const ranked = [...REGIONS].sort((a,b) => regionalInfluenceLevel(influence,b)-regionalInfluenceLevel(influence,a) || REGIONS.indexOf(a) - REGIONS.indexOf(b));
  const slots = Object.fromEntries(REGIONS.map(region => [region,2])) as Record<Region,number>;
  [1,1,0,0,0].forEach((extra,index) => { if (extra) slots[ranked[index]] += extra; });
  return slots;
}
export function simulateRegionalInternationalSeason(
  influence: Record<string,number> | undefined,
  season: number,
  actualRecords?: Partial<Record<Region, RegionalClubRecord>>,
): { influence: Record<string,number>; results: RegionalInternationalResult[] } {
  if (!Number.isInteger(season) || season < 1) throw new Error("Época internacional inválida.");
  const current = Object.fromEntries(REGIONS.map(region => [region,regionalInfluenceLevel(influence,region)]));
  const hasActualResults = REGIONS.some(region => (actualRecords?.[region]?.matches ?? 0) > 0);
  const performances = REGIONS.map((region,index) => {
    const record = actualRecords?.[region];
    if (hasActualResults) {
      const matches = record?.matches ?? 0;
      const wins = record?.wins ?? 0;
      const draws = record?.draws ?? 0;
      const losses = record?.losses ?? 0;
      const points = record?.points ?? 0;
      const winRate = matches ? (wins + draws * 0.5) / matches : 0;
      const rating = Math.round(48 + current[region] * 1.15 + (matches ? (winRate - 0.5) * 24 : 0));
      return { region, rating, wins, draws, losses, points };
    }
    const seed = Math.sin(season*91.7 + index*37.1) * 43758.5453;
    const variation = (seed-Math.floor(seed))*12-6;
    const rating = Math.round(48 + current[region]*1.15 + variation);
    const wins = Math.max(0,Math.min(10,Math.round((rating-43)/5.5)));
    const draws = Math.max(0,Math.min(10-wins,Math.round((55-rating)/12)));
    const losses = 10-wins-draws;
    return { region,rating,wins,draws,losses,points:wins*3+draws };
  }).sort((a,b)=>b.points-a.points || b.rating-a.rating || a.region.localeCompare(b.region));
  const nextInfluence = { ...current };
  for (const performance of performances) {
    const matches = performance.wins + performance.draws + performance.losses;
    if (hasActualResults && matches === 0) continue;
    const performanceRate = matches ? (performance.wins + performance.draws * 0.5) / matches : 0;
    const change = performanceRate >= 0.7 ? 3 : performanceRate >= 0.55 ? 1 : performanceRate >= 0.3 ? 0 : -2;
    nextInfluence[performance.region] = Math.max(0,Math.min(30,nextInfluence[performance.region]+change));
  }
  const nextSlots = regionalInternationalSlots(nextInfluence);
  const results = performances.map(performance => ({
    ...performance,
    slots: nextSlots[performance.region],
    influenceChange: nextInfluence[performance.region] - current[performance.region],
  }));
  return { influence: nextInfluence, results };
}
export function regionalInfluenceLevel(influence: Record<string, number> | undefined, region: string): number {
  if (!REGIONS.includes(region as Region)) return 0;
  const value = influence?.[region] ?? 0;
  return Number.isFinite(value) ? Math.max(0, Math.min(30, Math.floor(value))) : 0;
}
export function regionForNationality(nationality: string): Region { if (["PT","ES"].includes(nationality)) return "Iberia"; if (nationality === "BR") return "South America"; if (["DK","SE","FI"].includes(nationality)) return "Nordics"; if (["DE","FR","IT"].includes(nationality)) return "Central Europe"; return "Eastern Europe"; }
function dominantRegion(nationalities: string[]): Region | null {
  if (!nationalities.length) return null;
  const counts = nationalities.reduce<Partial<Record<Region, number>>>((acc, nationality) => {
    const region = regionForNationality(nationality);
    acc[region] = (acc[region] ?? 0) + 1;
    return acc;
  }, {});
  return [...REGIONS].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0) || REGIONS.indexOf(a) - REGIONS.indexOf(b))[0] ?? null;
}
export function awardRegionalInfluence(state: TransferState, nationalities: string[], amount = 3): TransferState {
  if (!Number.isInteger(amount) || amount < 1 || amount > 30) throw new Error("A influência regional atribuída tem de ser um valor inteiro entre 1 e 30.");
  if (!nationalities.length) return state;
  const region = dominantRegion(nationalities);
  if (!region) return state;
  return {...state, regionalInfluence:{...state.regionalInfluence,[region]:Math.min(30,regionalInfluenceLevel(state.regionalInfluence, region)+amount)}};
}
export type ClubFinance = { transferBudget: number; wageBudget: number; monthlyWages: number; operatingCash: number };
export type TransferState = { team: Team; finance: ClubFinance; contracts: Record<string, Contract>; market: MarketPlayer[]; championHistory?: ChampionRecord[]; regionalInfluence: Record<string, number>; regionalClubRecords?: Partial<Record<Region, RegionalClubRecord>>; regionalSeasonClubRecords?: Partial<Record<Region, RegionalClubRecord>>; regionalSeasonResults?: RegionalInternationalResult[]; internationalClubRecords?: Record<string, InternationalClubRecord>; internationalSeasonClubRecords?: Record<string, InternationalClubRecord>; internationalTournament?: InternationalTournament; regionalSeason?: number; circuitCompetitions?: Record<string, import('./circuit').CircuitCompetition> };
export type TransferResult = { state: TransferState; outgoing: Player; incoming: MarketPlayer; fee: number; monthlyWages: number };

function internationalSimulationTeam(club: InternationalQualifiedClub): Team {
  const team = starterTeam(club.teamName);
  const winRate = club.matches > 0 ? club.wins / club.matches : 0.5;
  const form = Math.max(-8, Math.min(8, (winRate - 0.5) * 16));
  const experience = Math.min(5, Math.log2(club.matches + 1));
  const players = team.players.map((player, index) => {
    const roleAdjustment = index === 0 ? 1 : index === 2 ? 2 : 0;
    const adjustment = form + experience * 0.35 + roleAdjustment;
    return {
      ...player,
      aim: Math.max(45, Math.min(99, player.aim + adjustment)),
      gamesense: Math.max(45, Math.min(99, player.gamesense + form * 0.65 + experience)),
      utility: Math.max(45, Math.min(99, player.utility + form * 0.4 + experience * 0.7)),
      consistency: Math.max(45, Math.min(99, player.consistency + form * 0.55 + experience * 0.5)),
    };
  });
  return { ...team, rating: Math.max(40, Math.min(99, 65 + form + experience)), players };
}

export function simulateInternationalTournamentMatch(state: TransferState, fixtureId: string): TransferState {
  const tournament = state.internationalTournament;
  if (!tournament) throw new Error("Não existe um torneio internacional ativo.");
  const fixture = tournament.openingFixtures.find(item => item.id === fixtureId);
  if (!fixture || fixture.status !== "scheduled") throw new Error("Confronto inexistente ou já concluído.");
  const homeClub = tournament.qualifiedClubs.find(club => club.teamName === fixture.homeTeam);
  const awayClub = tournament.qualifiedClubs.find(club => club.teamName === fixture.awayTeam);
  if (!homeClub || !awayClub) throw new Error("Não foi possível encontrar os dados desportivos das equipas.");
  const home = internationalSimulationTeam(homeClub);
  const away = internationalSimulationTeam(awayClub);
  const mapOffset = (tournament.completedFixtures?.length ?? 0) % MAPS.length;
  const mapScores: { map: string; score: [number, number] }[] = [];
  let homeMaps = 0;
  let awayMaps = 0;
  for (let mapIndex = 0; mapIndex < 3 && homeMaps < 2 && awayMaps < 2; mapIndex++) {
    const map = MAPS[(mapOffset + mapIndex + fixture.id.length) % MAPS.length];
    const result = simulateMatch(home, away, map);
    if (result.winner === "home") homeMaps++;
    else if (result.winner === "away") awayMaps++;
    mapScores.push({ map, score: result.score });
  }
  // O motor pode terminar um mapa empatado após o limite de overtime; a série continua para decidir o vencedor.
  if (homeMaps === awayMaps) {
    const deciding = simulateMatch(home, away, MAPS[(mapOffset + 3 + fixture.id.length) % MAPS.length]);
    if (deciding.winner === "home") homeMaps++;
    else if (deciding.winner === "away") awayMaps++;
    mapScores.push({ map: deciding.map, score: deciding.score });
  }
  const winnerTeam = homeMaps > awayMaps ? fixture.homeTeam : fixture.awayTeam;
  const resolved = resolveInternationalFixture(tournament, fixtureId, winnerTeam);
  const completedFixtures = (resolved.completedFixtures ?? []).map(item => item.id === fixtureId
    ? { ...item, score: [homeMaps, awayMaps] as [number, number], mapScores }
    : item);
  const updated = { ...state, internationalTournament: { ...resolved, completedFixtures } };
  return awardInternationalTournamentChampion(updated, fixtureId);
}

function awardInternationalTournamentChampion(state: TransferState, fixtureId: string): TransferState {
  const tournament = state.internationalTournament!;
  if (!tournament.champion || tournament.prizeAwards?.length) return state;
  const finalFixture = tournament.completedFixtures?.find(fixture => fixture.id === fixtureId);
  if (!finalFixture) return state;
  const runnerUp = finalFixture.homeTeam === tournament.champion ? finalFixture.awayTeam : finalFixture.homeTeam;
  const championRegion = tournament.qualifiedClubs.find(club => club.teamName === tournament.champion)?.region;
  const regionalInfluence = championRegion
    ? { ...state.regionalInfluence, [championRegion]: Math.min(30, regionalInfluenceLevel(state.regionalInfluence, championRegion) + 3) }
    : state.regionalInfluence;
  return {
    ...state,
    regionalInfluence,
    championHistory: [...(state.championHistory ?? []), { teamName: tournament.champion, season: tournament.season, region: championRegion }],
    finance: { ...state.finance, transferBudget: state.finance.transferBudget + 750000, operatingCash: state.finance.operatingCash + 250000 },
    internationalTournament: { ...tournament, prizeAwards: [{ teamName: tournament.champion, amount: 750000 }, { teamName: runnerUp, amount: 250000 }] },
  };
}

export function recordRegionalClubMatch(
  state: TransferState,
  homeNationalities: string[],
  awayNationalities: string[],
  winner: "home" | "away" | "draw",
  competition: "regional" | "international",
  homeTeamName = "Equipa da casa",
  awayTeamName = "Equipa visitante",
): TransferState {
  const homeRegion = dominantRegion(homeNationalities);
  const awayRegion = dominantRegion(awayNationalities);
  if (!homeRegion || !awayRegion) return state;
  if (competition === "regional") {
    if (winner === "home") return awardRegionalInfluence(state, homeNationalities, 1);
    if (winner === "away") return awardRegionalInfluence(state, awayNationalities, 1);
    return state;
  }
  const updateClubRecords = (source: Record<string, InternationalClubRecord> = {}) => {
    const records = { ...source };
    const add = (name: string, region: Region, result: "win" | "loss" | "draw") => {
      const key = name.trim().toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100) || "clube-sem-nome";
      const current = records[key] ?? { teamName: name.trim() || "Clube sem nome", region, matches: 0, wins: 0, draws: 0, losses: 0, points: 0 };
      const next = { ...current, teamName: name.trim() || current.teamName, region, matches: current.matches + 1 };
      if (result === "win") { next.wins += 1; next.points += 3; }
      else if (result === "draw") { next.draws += 1; next.points += 1; }
      else next.losses += 1;
      records[key] = next;
    };
    add(homeTeamName, homeRegion, winner === "home" ? "win" : winner === "draw" ? "draw" : "loss");
    add(awayTeamName, awayRegion, winner === "away" ? "win" : winner === "draw" ? "draw" : "loss");
    return records;
  };
  const internationalClubRecords = updateClubRecords(state.internationalClubRecords);
  const internationalSeasonClubRecords = updateClubRecords(state.internationalSeasonClubRecords);
  if (homeRegion === awayRegion) return { ...state, internationalClubRecords, internationalSeasonClubRecords };
  const updateRecords = (source: Partial<Record<Region, RegionalClubRecord>> = {}) => {
    const records: Partial<Record<Region, RegionalClubRecord>> = { ...source };
    const homeRecord = { ...(records[homeRegion] ?? { matches: 0, wins: 0, draws: 0, losses: 0, points: 0 }), matches: (records[homeRegion]?.matches ?? 0) + 1 };
    const awayRecord = { ...(records[awayRegion] ?? { matches: 0, wins: 0, draws: 0, losses: 0, points: 0 }), matches: (records[awayRegion]?.matches ?? 0) + 1 };
    if (winner === "home") { homeRecord.wins += 1; homeRecord.points += 3; awayRecord.losses += 1; }
    else if (winner === "away") { awayRecord.wins += 1; awayRecord.points += 3; homeRecord.losses += 1; }
    else { homeRecord.draws += 1; homeRecord.points += 1; awayRecord.draws += 1; awayRecord.points += 1; }
    records[homeRegion] = homeRecord;
    records[awayRegion] = awayRecord;
    return records;
  };
  const records = updateRecords(state.regionalClubRecords);
  const seasonRecords = updateRecords(state.regionalSeasonClubRecords);
  const influence = { ...(state.regionalInfluence ?? {}) };
  const change = (region: Region, amount: number) => {
    influence[region] = Math.max(0, Math.min(30, regionalInfluenceLevel(influence, region) + amount));
  };
  if (winner === "home") { change(homeRegion, 3); change(awayRegion, -1); }
  else if (winner === "away") { change(awayRegion, 3); change(homeRegion, -1); }
  else { change(homeRegion, 1); change(awayRegion, 1); }
  return { ...state, regionalClubRecords: records, regionalSeasonClubRecords: seasonRecords, internationalClubRecords, internationalSeasonClubRecords, regionalInfluence: influence };
}


function assertValidFinance(finance: ClubFinance): void {
  if (!finance || ![finance.transferBudget, finance.wageBudget, finance.monthlyWages, finance.operatingCash].every(value => Number.isFinite(value) && value >= 0)) {
    throw new Error("Os dados financeiros do clube são inválidos.");
  }
}

function assertValidContracts(state: TransferState): void {
  const playerIds = state.team.players.map(player => player.id);
  if (playerIds.length !== 5 || new Set(playerIds).size !== 5) {
    throw new Error("O plantel tem de manter cinco titulares únicos.");
  }
  const contractIds = Object.keys(state.contracts ?? {});
  if (contractIds.length !== playerIds.length || playerIds.some(id => !contractIds.includes(id)) || contractIds.some(id => !playerIds.includes(id))) {
    throw new Error("Os contratos não correspondem ao plantel atual.");
  }
  for (const id of playerIds) {
    const contract = state.contracts[id];
    if (!contract || contract.playerId !== id ||
      !Number.isInteger(contract.salary) || contract.salary < 0 ||
      !Number.isInteger(contract.years) || contract.years < 1 || contract.years > 5 ||
      !Number.isInteger(contract.signingBonus) || contract.signingBonus < 0 ||
      !Number.isInteger(contract.monthsRemaining) || contract.monthsRemaining < 0 ||
      !Number.isFinite(contract.potential) || contract.potential < 0 || contract.potential > 100) {
      throw new Error("Os dados dos contratos do plantel são inválidos.");
    }
  }
}

const prospects: Array<[string, Player["role"], number, number, number, number, number]> = [
  ["Nyx","AWPer",91,78,59,76,20],["Kestrel","Entry",88,73,62,72,19],["Morrow","IGL",72,91,83,84,24],
  ["Vanta","Lurker",86,87,68,79,22],["Sable","Support",75,82,94,86,23],["Rift","Entry",92,70,57,68,18],
  ["Echo","AWPer",87,82,65,81,25],["Fable","IGL",77,89,86,88,26],["Onyx","Lurker",89,84,72,75,21],
  ["Drift","Support",79,85,91,82,20],["Cipher","Entry",90,76,64,80,23],["Astra","AWPer",93,75,61,73,19],
  ["Flint","Lurker",84,89,70,87,27],["Rune","Support",78,88,93,90,28],["Blitz","Entry",94,72,55,70,18],
];

export function playerOverall(player: Pick<Player,"aim"|"gamesense"|"utility"|"consistency">): number {
  return Math.round(player.aim * .34 + player.gamesense * .28 + player.utility * .16 + player.consistency * .22);
}

export function estimatePlayerValue(player: Pick<Player,"aim"|"gamesense"|"utility"|"consistency">, age = 22, potential = playerOverall(player) + 8): number {
  const overall = playerOverall(player);
  const ageFactor = age <= 20 ? 1.28 : age <= 23 ? 1.15 : age <= 26 ? 1 : .82;
  const potentialPremium = Math.max(0, potential - overall) * 1_500;
  return Math.round((18_000 + Math.max(0, overall - 65) ** 2 * 1_250 + potentialPremium) * ageFactor / 1_000) * 1_000;
}

export function createTransferMarket(): MarketPlayer[] {
  return prospects.map(([name, role, aim, gamesense, utility, consistency, age], index) => {
    const player: MarketPlayer = {
      id: `market-${index + 1}`, name, role, aim, gamesense, utility, consistency, age,
      potential: Math.min(99, playerOverall({ aim, gamesense, utility, consistency }) + (age <= 21 ? 9 : age <= 24 ? 5 : 2)),
      value: estimatePlayerValue({ aim, gamesense, utility, consistency }, age, Math.min(99, playerOverall({ aim, gamesense, utility, consistency }) + (age <= 21 ? 9 : age <= 24 ? 5 : 2))),
      askingSalary: Math.round((playerOverall({ aim, gamesense, utility, consistency }) * 115 + 1_500 + Math.max(0, Math.min(99, playerOverall({ aim, gamesense, utility, consistency }) + (age <= 21 ? 9 : age <= 24 ? 5 : 2)) - playerOverall({ aim, gamesense, utility, consistency })) * 65) / 100) * 100,
      contractYears: 2 + index % 3,
    };
    return player;
  });
}

export function createInitialTransferState(team: Team): TransferState {
  const contracts = Object.fromEntries(team.players.map((player, index) => {
    const salary = Math.round((playerOverall(player) * 105 + 1_200) / 100) * 100;
    return [player.id, { playerId: player.id, salary, years: 2 + index % 2, signingBonus: 0, monthsRemaining: (2 + index % 2) * 12, potential: player.potential ?? Math.min(99, playerOverall(player) + 5) } satisfies Contract];
  }));
  return {
    team,
    finance: { transferBudget: 325_000, wageBudget: 90_000, monthlyWages: Object.values(contracts).reduce((sum, contract) => sum + contract.salary, 0), operatingCash: 1_250_000 },
    contracts,
    market: createTransferMarket(),
    regionalInfluence: Object.fromEntries(REGIONS.map(region => [region, 0])),
  };
}

export function negotiateTransfer(
  state: TransferState,
  marketPlayerId: string,
  outgoingPlayerId: string,
  offeredSalary: number,
  contractYears: number,
): TransferResult {
  assertValidFinance(state.finance);
  assertValidContracts(state);
  const incoming = state.market.find(player => player.id === marketPlayerId);
  const outgoing = state.team.players.find(player => player.id === outgoingPlayerId);
  if (!incoming || !outgoing) throw new Error("Jogador ou alvo de transferência não encontrado.");
  if (state.team.players.length !== 5) throw new Error("O plantel tem de manter cinco titulares.");
  if (!Number.isInteger(offeredSalary) || offeredSalary < incoming.askingSalary) throw new Error("A proposta salarial está abaixo das exigências do jogador.");
  if (!Number.isInteger(contractYears) || contractYears < 1 || contractYears > 5) throw new Error("A duração do contrato tem de ser entre 1 e 5 anos.");
  const fee = incoming.freeAgent ? 0 : incoming.value;
  if (fee > state.finance.transferBudget) throw new Error("Orçamento de transferências insuficiente.");
  const currentOutgoingSalary = state.contracts[outgoing.id]?.salary ?? 0;
  const monthlyWages = state.finance.monthlyWages - currentOutgoingSalary + offeredSalary;
  if (monthlyWages > state.finance.wageBudget) throw new Error("O orçamento salarial mensal seria ultrapassado.");
  const player: Player = { id: incoming.id, name: incoming.name, role: incoming.role, aim: incoming.aim, gamesense: incoming.gamesense, utility: incoming.utility, consistency: incoming.consistency, age: incoming.age, potential: incoming.potential, nationality: incoming.nationality };
  const contracts = { ...state.contracts };
  delete contracts[outgoing.id];
  contracts[player.id] = { playerId: player.id, salary: offeredSalary, years: contractYears, signingBonus: 0, monthsRemaining: contractYears * 12, potential: incoming.potential };
  const next: TransferState = {
    team: { ...state.team, players: state.team.players.map(member => member.id === outgoing.id ? player : member) },
    finance: { ...state.finance, transferBudget: state.finance.transferBudget - fee, monthlyWages },
    contracts,
    market: state.market.filter(member => member.id !== incoming.id),
    regionalInfluence: state.regionalInfluence ?? Object.fromEntries(REGIONS.map(region => [region, 0])),
  };
  return { state: next, outgoing, incoming, fee, monthlyWages };
}

export type CareerClock = { season: number; month: number };
export type MonthAdvance = { state: TransferState; clock: CareerClock; wagesPaid: number; additionalMonthlyCosts: number; totalMonthlyCosts: number; developed: string[] };

const generatedNames = ["Alex","Mateo","Luca","Noah","Elias","Dario","Iker","Milan","Tomas","Nikolai","Leon","Artem","Tiago","Rafael","Jules","Oscar","Filip","Enzo","Sami","Viktor","Andrei","Kai","Hugo","Marek"];
const surnames = ["Varga","Costa","Novak","Silva","Petrov","Moreau","Lind","Kovac","Rossi","Santos","Berg","Ivanov","Ferreira","Muller","Popov","Dubois","Nielsen","Keller"];
const regionalNationalities: Record<Region,string[]> = {"Iberia":["PT","ES"],"South America":["BR"],"Nordics":["DK","SE","FI"],"Central Europe":["FR","DE","IT"],"Eastern Europe":["PL","UA","RO"]};
const personalities = ["Disciplinado","Frio sob pressão","Líder natural","Arriscado","Trabalhador","Competitivo"];
const generatedRoles: Player["role"][] = ["Entry","Lurker","Support","AWPer","IGL"];
const seeded = (seed:number) => { const x=Math.sin(seed*127.1+311.7)*43758.5453; return x-Math.floor(x); };
export function generateYouthClass(season:number,count=8,regionalInfluence:Record<string,number> = {}): MarketPlayer[] {
  if (!Number.isInteger(season)||season<1||!Number.isInteger(count)||count<1||count>30) throw new Error("Geração de jogadores inválida.");
  return Array.from({length:count},(_,i)=>{ const seed=season*101+i*17; const weights=REGIONS.map(region=>1+regionalInfluenceLevel(regionalInfluence, region)/10); let roll=seeded(seed+10)*weights.reduce((a,b)=>a+b,0); let region:Region=REGIONS[0]; for(let ri=0;ri<REGIONS.length;ri++){roll-=weights[ri];if(roll<=0){region=REGIONS[ri];break;}} const bonus=Math.min(8,Math.floor(regionalInfluenceLevel(regionalInfluence, region)/4)); const pick=(list:string[],offset=0)=>list[Math.floor(seeded(seed+offset)*list.length)]; const age=16+Math.floor(seeded(seed+1)*8); const base=Math.min(90,52+season*1.2+Math.floor(seeded(seed+2)*20)+bonus); const aim=Math.min(96,base+Math.floor(seeded(seed+3)*12)); const gamesense=Math.min(96,base-3+Math.floor(seeded(seed+4)*15)); const utility=Math.min(96,base-5+Math.floor(seeded(seed+5)*17)); const consistency=Math.min(96,base-2+Math.floor(seeded(seed+6)*14)); const stats={aim,gamesense,utility,consistency}; const overall=playerOverall(stats); const role=generatedRoles[Math.floor(seeded(seed+7)*generatedRoles.length)]; const id=`regen-s${season}-${i+1}`; return {id,name:`${pick(generatedNames,8)} ${pick(surnames,9)}`,role,...stats,age,nationality:pick(regionalNationalities[region],10),region,personality:pick(personalities,11),generated:true,value:estimatePlayerValue(stats,age),askingSalary:Math.round((overall*115+1500)/100)*100,contractYears:2+Math.floor(seeded(seed+12)*3),potential:Math.min(99,overall+(age<=19?12:age<=22?8:4)+Math.floor(bonus/2))}; });
}


export function renewContract(state: TransferState, playerId: string, offeredSalary: number, years: number): TransferState {
  assertValidFinance(state.finance);
  assertValidContracts(state);
  const player = state.team.players.find(member => member.id === playerId);
  const current = state.contracts[playerId];
  if (!player || !current) throw new Error("Jogador ou contrato não encontrado.");
  if (!Number.isInteger(offeredSalary) || offeredSalary < Math.round(current.salary * 0.9)) throw new Error("A proposta salarial é demasiado baixa para renovar.");
  if (!Number.isInteger(years) || years < 1 || years > 5) throw new Error("A renovação tem de ser entre 1 e 5 anos.");
  const monthlyWages = state.finance.monthlyWages - current.salary + offeredSalary;
  if (monthlyWages > state.finance.wageBudget) throw new Error("A massa salarial ultrapassa o orçamento mensal.");
  const signingBonus = Math.round(offeredSalary * 1.5);
  if (signingBonus > state.finance.transferBudget) throw new Error("Orçamento insuficiente para o prémio de assinatura.");
  return {
    ...state,
    finance: { ...state.finance, monthlyWages, transferBudget: state.finance.transferBudget - signingBonus },
    contracts: { ...state.contracts, [playerId]: { ...current, salary: offeredSalary, years, monthsRemaining: years * 12, signingBonus } },
  };
}

export function advanceCareerMonth(state: TransferState, clock: CareerClock, additionalMonthlyCosts = 0): MonthAdvance {
  assertValidFinance(state.finance);
  assertValidContracts(state);
  if (!Number.isInteger(clock.season) || clock.season < 1 || !Number.isInteger(clock.month) || clock.month < 1 || clock.month > 12) {
    throw new Error("Calendário de carreira inválido.");
  }
  if (!Number.isInteger(additionalMonthlyCosts) || additionalMonthlyCosts < 0) throw new Error("Custos mensais adicionais inválidos.");
  const wagesPaid = state.finance.monthlyWages;
  const totalMonthlyCosts = wagesPaid + additionalMonthlyCosts;
  if (state.finance.operatingCash < totalMonthlyCosts) throw new Error("Saldo operacional insuficiente para pagar salários e custos fixos deste mês.");
  const contracts = Object.fromEntries(Object.entries(state.contracts).map(([id, contract]) => [
    id, { ...contract, monthsRemaining: Math.max(0, contract.monthsRemaining - 1) },
  ]));
  const nextClock = clock.month === 12 ? { season: clock.season + 1, month: 1 } : { season: clock.season, month: clock.month + 1 };
  let players = state.team.players;
  const developed: string[] = [];
  if (clock.month === 12) {
    players = state.team.players.map(player => {
      const potential = contracts[player.id]?.potential ?? playerOverall(player);
      if (playerOverall(player) >= potential) return player;
      const attributes: Array<"aim" | "gamesense" | "utility" | "consistency"> = ["aim", "gamesense", "utility", "consistency"];
      const weakest = attributes.sort((a, b) => player[a] - player[b])[0];
      developed.push(player.id);
      return { ...player, [weakest]: Math.min(99, player[weakest] + 1) };
    });
  }
  const team = { ...state.team, players };
  const regionalSeason = clock.month === 12 ? simulateRegionalInternationalSeason(state.regionalInfluence ?? {}, nextClock.season, state.regionalSeasonClubRecords) : null;
  const updatedInfluence = regionalSeason?.influence ?? state.regionalInfluence ?? Object.fromEntries(REGIONS.map(region => [region, 0]));
  const internationalTournament = clock.month === 12 ? buildInternationalTournament(nextClock.season, state.internationalSeasonClubRecords, regionalSeason?.results) : state.internationalTournament;
  const market = clock.month === 12 ? (() => {
    const aged = state.market.map(player => ({ ...player, age: (player.age ?? 22) + 1 }));
    const alumni = aged.filter(player => player.alumniId);
    const regular = aged.filter(player => !player.alumniId && (player.age ?? 23) <= 30);
    const refreshed = [...regular, ...generateYouthClass(nextClock.season, 8, updatedInfluence)];
    const regularSlots = Math.max(0, 30 - alumni.length);
    const retainedRegular = regularSlots === 0 ? [] : refreshed.slice(-regularSlots);
    return [...retainedRegular, ...alumni];
  })() : state.market;
  return {
    state: {
      ...state,
      team,
      market,
      finance: { ...state.finance, operatingCash: state.finance.operatingCash - totalMonthlyCosts },
      contracts,
      regionalInfluence: updatedInfluence,
      ...(regionalSeason ? { regionalSeasonResults: regionalSeason.results, regionalSeason: nextClock.season, regionalSeasonClubRecords: {}, internationalSeasonClubRecords: {}, internationalTournament } : {}),
    },
    clock: nextClock,
    wagesPaid,
    additionalMonthlyCosts,
    totalMonthlyCosts,
    developed,
  };
}
