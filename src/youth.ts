import type { Player, Team } from "./engine";
import { regionalInfluenceLevel, type MarketPlayer, type TransferState } from "./transfers";
import { ageDevelopmentMultiplier } from "./development";

export type TrainingFocus = "aim" | "gamesense" | "utility" | "consistency";
export type AcademyTournamentTier = "local" | "regional" | "international";
export type YouthPlayer = Player & {
  age: number;
  potential: number;
  scouting: number;
  focus: TrainingFocus;
  developmentRate: number;
  developmentProgress?: number;
  discoveryMode: "Ranked" | "FACEIT";
  affiliationTeam: string | null;
  scoutingAffiliationTeam?: string | null;
  region: string;
  generated?: boolean;
  nationality?: string;
  careerStatus?: "free-agent" | "contracted";
  professionalTeam?: string | null;
  professionalSalary?: number;
  professionalContractYears?: number;
  careerHistory?: string[];
  professionalOffers?: { team: string; salary: number; years: number }[];
};
export type AcademyState = {
  prospects: YouthPlayer[];
  members: YouthPlayer[];
  alumni: YouthPlayer[];
  capacity: number;
  intakeSeason: number;
  coach: { name: string; salary: number; trainingBonus: number } | null;
  reputation: number;
  eventsPlayed: number;
  tournamentWins: number;
  league: AcademyLeague;
};
export type AcademyLeagueStanding = { id: string; name: string; rating: number; played: number; wins: number; losses: number; points: number; };
export type AcademyLeague = { round: number; standings: AcademyLeagueStanding[]; results: { round: number; opponent: string; won: boolean; score: string }[]; champion: string | null; };
const names = ["Kovu","Mika","Sol","Raze","Nori","Jett","Kira","Talon","Aero","Zed","Mako","Lux"];
const roles: Player["role"][] = ["Entry","Lurker","Support","AWPer","IGL"];
const leagueNames = ["Atlantic Academy","Nexus Youth","Iron Wolves","Nova Five","Vertex Academy","Redline Juniors"];
const scoutingClubs = ["Nexus Academy","Iron Wolves Youth","Nova Juniors","Vertex Academy","Redline Academy"];
export function createAcademyLeague(): AcademyLeague {
  return { round: 0, champion: null, results: [], standings: leagueNames.map((name, i) => ({ id: i === 0 ? "academy-home" : `academy-rival-${i}`, name, rating: 61 + i * 2, played: 0, wins: 0, losses: 0, points: 0 })) };
}
const clamp = (value: number) => Math.max(40, Math.min(99, value));
export function createInitialAcademy(season = 1): AcademyState {
  return {
    capacity: 8, intakeSeason: season, coach: null, reputation: 0, eventsPlayed: 0, tournamentWins: 0, league: createAcademyLeague(),
    prospects: names.slice(0, 5).map((name, i) => {
      const base = 54 + ((i * 7 + season * 3) % 13);
      return {
        id: `youth-${season}-${i + 1}`, name, role: roles[(i + season - 1) % roles.length],
        age: 9 + ((i * 3 + season * 2) % 8), aim: base + (i % 2) * 3, gamesense: base - 2 + (i % 3),
        utility: base - 4 + ((i + 1) % 4), consistency: base - 1 + (i % 4),
        potential: [78, 82, 85, 89, 96][(i + season - 1) % 5], scouting: 15,
        focus: "aim", developmentRate: 1 + (i % 3) * 0.25,
        discoveryMode: (i + season) % 3 === 0 ? "FACEIT" : "Ranked",
        affiliationTeam: (i + season) % 4 === 0 ? scoutingClubs[(i + season) % scoutingClubs.length] : null,
        region: ["Iberia","South America","Nordics","Central Europe","Eastern Europe"][(i + season) % 5],
        nationality: ["PT","BR","DK","DE","PL"][(i + season) % 5],
      };
    }),
    members: [],
    alumni: [],
  };
}

export type YouthDiscoveryMode = "Ranked" | "FACEIT";
export function discoverYouthProspect(academy: AcademyState, mode: YouthDiscoveryMode, regionalInfluence: Record<string, number> = {}): { academy: AcademyState; prospect: YouthPlayer; performance: number } {
  if (academy.prospects.length >= 12) throw new Error("A lista de prospeção está cheia. Recruta ou liberta um prospecto antes de procurar mais talentos.");
  const seed = academy.intakeSeason * 97 + academy.eventsPlayed * 31 + academy.prospects.length * 13 + (mode === "FACEIT" ? 41 : 7);
  const roll = (offset: number) => { const value = Math.sin(seed * 12.9898 + offset * 78.233) * 43758.5453; return value - Math.floor(value); };
  const names = ["Alex","Noah","Luka","Tiago","Milan","Elias","Rui","Dani","Niko","Sam","Ivo","Leon"];
  const surnames = ["Costa","Silva","Novak","Petrov","Moreau","Lind","Kovac","Santos","Berg","Ivanov","Rossi","Meyer"];
  const regions = ["Iberia","South America","Nordics","Central Europe","Eastern Europe"];
  const nationalities: Record<string,string[]> = {"Iberia":["PT","ES"],"South America":["BR"],"Nordics":["DK","SE","FI"],"Central Europe":["FR","DE","IT"],"Eastern Europe":["PL","UA","RO"]};
  const weights = regions.map(region => 1 + regionalInfluenceLevel(regionalInfluence, region as import("./transfers").Region) / 10);
  let regionRoll = roll(3) * weights.reduce((sum, weight) => sum + weight, 0);
  let region = regions[0];
  for (let index = 0; index < regions.length; index++) { regionRoll -= weights[index]; if (regionRoll <= 0) { region = regions[index]; break; } }
  const regionalBonus = Math.min(10, Math.floor(regionalInfluenceLevel(regionalInfluence, region as import("./transfers").Region) / 3));
  const age = 9 + Math.floor(roll(1) * 8);
  const performance = Math.min(100, Math.round(48 + roll(2) * 50 + (mode === "FACEIT" ? 4 : 0) + regionalBonus));
  const linked = roll(4) > 0.62;
  const prospect: YouthPlayer = {
    id: `scout-${mode.toLowerCase()}-s${academy.intakeSeason}-e${academy.eventsPlayed + 1}-${academy.prospects.length + 1}`,
    name: `${names[Math.floor(roll(5) * names.length)]} ${surnames[Math.floor(roll(6) * surnames.length)]}`,
    role: roles[Math.floor(roll(7) * roles.length)], age,
    aim: clamp(48 + performance * .35 + roll(8) * 8), gamesense: clamp(45 + performance * .34 + roll(9) * 9),
    utility: clamp(43 + performance * .32 + roll(10) * 10), consistency: clamp(46 + performance * .3 + roll(11) * 8),
    potential: Math.min(99, 70 + Math.floor(Math.pow(roll(15), 1.85) * 29) + Math.floor(performance / 45)), scouting: 10,
    focus: "aim", developmentRate: 1 + roll(12) * .5, discoveryMode: mode,
    affiliationTeam: linked ? scoutingClubs[Math.floor(roll(13) * scoutingClubs.length)] : null,
    region,
    nationality: nationalities[region][Math.floor(roll(14) * nationalities[region].length)],
  };
  return { academy: { ...academy, prospects: [...academy.prospects, prospect], eventsPlayed: academy.eventsPlayed + 1 }, prospect, performance };
}

export function scoutYouthPlayer(academy: AcademyState, id: string): AcademyState {
  const prospect = academy.prospects.find(player => player.id === id);
  if (!prospect) throw new Error("Prospecto não encontrado.");
  return { ...academy, prospects: academy.prospects.map(player => player.id === id ? { ...player, scouting: Math.min(100, player.scouting + 25) } : player) };
}
export function youthRecruitmentFee(prospect: YouthPlayer): number {
  return prospect.affiliationTeam ? 5_000 + prospect.potential * 250 : 5_000;
}

export function signYouthPlayer(academy: AcademyState, id: string, teamName = "Atlantic Five"): AcademyState {
  const prospect = academy.prospects.find(player => player.id === id);
  if (!prospect) throw new Error("Prospecto não encontrado.");
  if (prospect.scouting < 65) throw new Error("É necessário concluir pelo menos 65% do scouting.");
  if (academy.members.length >= academy.capacity) throw new Error("A academia está cheia. Liberta espaço antes de contratar.");
  return { ...academy, prospects: academy.prospects.filter(player => player.id !== id), members: [...academy.members, { ...prospect, focus: "aim", scoutingAffiliationTeam: prospect.affiliationTeam, affiliationTeam: `${teamName} Academy` }] };
}
export function setYouthTrainingFocus(academy: AcademyState, id: string, focus: TrainingFocus): AcademyState {
  if (!academy.members.some(player => player.id === id)) throw new Error("Jogador da academia não encontrado.");
  return { ...academy, members: academy.members.map(player => player.id === id ? { ...player, focus } : player) };
}
function createGraduateOffers(player: YouthPlayer): YouthPlayer {
  return { ...player, careerStatus: "free-agent", professionalTeam: null, professionalSalary: 0, professionalContractYears: 0, careerHistory: ["Graduado da academia"], professionalOffers: [] };
}
export function addUnplacedProspectsToFreeAgentMarket(state: TransferState, prospects: YouthPlayer[]): TransferState {
  const seenIds = new Set(state.market.flatMap(player => [player.id, player.alumniId].filter((id): id is string => Boolean(id))));
  const uniqueProspects = prospects.filter(player => {
    if (seenIds.has(player.id)) return false;
    seenIds.add(player.id);
    return true;
  });
  const freeAgents: MarketPlayer[] = uniqueProspects.map(player => {
    const stats = { aim: player.aim, gamesense: player.gamesense, utility: player.utility, consistency: player.consistency };
    const overall = Math.round(player.aim * .34 + player.gamesense * .28 + player.utility * .16 + player.consistency * .22);
    const askingSalary = Math.round((overall * 115 + 1_500 + Math.max(0, player.potential - overall) * 65) / 100) * 100;
    return { id: player.id, name: player.name, role: player.role, ...stats, age: player.age, nationality: player.nationality, region: player.region as MarketPlayer["region"], affiliationTeam: player.affiliationTeam ?? null, discoveryMode: player.discoveryMode, academyGraduate: true, generated: true, freeAgent: true, value: 0, askingSalary, contractYears: 1, potential: player.potential };
  });
  const combined = [...state.market, ...freeAgents];
  const protectedPlayers = combined.filter(player => player.alumniId || player.academyGraduate);
  const regularMarket = combined.filter(player => !player.alumniId && !player.academyGraduate).slice(-Math.max(0, 30 - protectedPlayers.length));
  return { ...state, market: [...regularMarket, ...protectedPlayers] };
}

export function addGraduatesToFreeAgentMarket(state: TransferState, graduates: YouthPlayer[]): TransferState {
  const seenIds = new Set(state.market.flatMap(player => [player.id, player.alumniId].filter((id): id is string => Boolean(id))));
  const uniqueGraduates = graduates.filter(player => {
    if (seenIds.has(player.id)) return false;
    seenIds.add(player.id);
    return true;
  });
  const freeAgents: MarketPlayer[] = uniqueGraduates.map(player => {
    const stats = { aim: player.aim, gamesense: player.gamesense, utility: player.utility, consistency: player.consistency };
    const overall = Math.round(player.aim * .34 + player.gamesense * .28 + player.utility * .16 + player.consistency * .22);
    const askingSalary = Math.round((overall * 115 + 1_500 + Math.max(0, player.potential - overall) * 65) / 100) * 100;
    return { id: player.id, alumniId: player.id, name: player.name, role: player.role, ...stats, age: player.age, nationality: player.nationality, region: player.region as MarketPlayer["region"], affiliationTeam: player.affiliationTeam ?? null, discoveryMode: player.discoveryMode, generated: true, freeAgent: true, value: 0, askingSalary, contractYears: 1, potential: player.potential };
  });
  const combined = [...state.market, ...freeAgents];
  // Academy graduates and alumni are career assets: neither may be evicted by the regular market cap.
  const protectedPlayers = combined.filter(player => player.alumniId || player.academyGraduate);
  const regularMarket = combined.filter(player => !player.alumniId && !player.academyGraduate).slice(-Math.max(0, 30 - protectedPlayers.length));
  return { ...state, market: [...regularMarket, ...protectedPlayers] };
}
export function markAlumniAsContracted(academy: AcademyState, alumniId: string, club: string, salary: number, years: number): AcademyState {
  return { ...academy, alumni: (academy.alumni ?? []).map(player => player.id === alumniId ? { ...player, careerStatus: "contracted" as const, professionalTeam: club, professionalSalary: salary, professionalContractYears: years, professionalOffers: [], careerHistory: [...(player.careerHistory ?? ["Graduado da academia"]), `Assinou por ${club} — contrato de ${years} anos`] } : player) };
}
export function acceptAlumniOffer(academy: AcademyState, alumniId: string, offerIndex: number): AcademyState {
  const alumni = academy.alumni ?? [];
  const player = alumni.find(member => member.id === alumniId);
  if (!player) throw new Error("Jogador alumni não encontrado.");
  if (player.professionalTeam) throw new Error("Este jogador já tem contrato profissional.");
  const offer = player.professionalOffers?.[offerIndex];
  if (!offer) throw new Error("Proposta profissional indisponível.");
  const updated = { ...player, careerStatus: "contracted" as const, professionalTeam: offer.team, professionalSalary: offer.salary, professionalContractYears: offer.years, professionalOffers: [], careerHistory: [...(player.careerHistory ?? ["Graduado da academia"]), `Assinou por ${offer.team} — contrato de ${offer.years} anos`] };
  return { ...academy, alumni: alumni.map(member => member.id === alumniId ? updated : member) };
}

export function advanceAcademyMonth(academy: AcademyState, seasonEnd = false): { academy: AcademyState; developed: string[]; unplacedProspects: YouthPlayer[] } {
  const agedProspects = academy.prospects.map(player => ({ ...player, age: seasonEnd ? player.age + 1 : player.age, scouting: Math.min(100, player.scouting + 10) }));
  // Deduplicate legacy/corrupt saves without evicting valid unsigned prospects.
  const uniqueProspects = [...new Map(agedProspects.map(player => [player.id, player])).values()];
  const unplacedProspects = uniqueProspects.filter(player => player.age > 16);
  const prospects = uniqueProspects.filter(player => player.age <= 16);
  const developed: string[] = [];
  const members = academy.members.map(player => {
    const focus = player.focus;
    const ageFactor = ageDevelopmentMultiplier(player.age);
    const coachFactor = academy.coach ? 1 + Math.max(0, academy.coach.trainingBonus) / 100 : 1;
    const progress = (player.developmentProgress ?? 0) + player.developmentRate * ageFactor * coachFactor * .72;
    const gain = Math.floor(progress);
    const focusWeight = { aim: .34, gamesense: .28, utility: .16, consistency: .22 }[focus];
    const currentOverall = player.aim * .34 + player.gamesense * .28 + player.utility * .16 + player.consistency * .22;
    const focusCeiling = Math.min(99, player[focus] + Math.max(0, (player.potential - currentOverall) / focusWeight));
    const shouldGrow = player[focus] < focusCeiling && gain > 0;
    if (!shouldGrow) return { ...player, developmentProgress: player[focus] < focusCeiling ? progress : 0 };
    developed.push(player.id);
    return { ...player, [focus]: Math.min(focusCeiling, clamp(player[focus] + gain)), developmentProgress: progress - gain };
  });
  const intake = seasonEnd ? createInitialAcademy(academy.intakeSeason + 1) : null;
  const agedMembers = seasonEnd ? members.map(player => ({ ...player, age: player.age + 1 })) : members;
  const graduates = seasonEnd ? agedMembers.filter(player => player.age > 21) : [];
  const nextMembers = seasonEnd ? agedMembers.filter(player => player.age <= 21) : agedMembers;
  const availableIntakeSlots = Math.max(0, 12 - prospects.length);
  return { academy: { ...academy, intakeSeason: intake?.intakeSeason ?? academy.intakeSeason, prospects: intake ? [...prospects, ...intake.prospects.slice(0, availableIntakeSlots)] : prospects, members: nextMembers, alumni: [...(academy.alumni ?? []), ...graduates.map(createGraduateOffers)], league: seasonEnd ? createAcademyLeague() : academy.league }, developed, unplacedProspects };
}
export function promoteYouthPlayer(academy: AcademyState, state: TransferState, youthId: string, outgoingId: string, salary: number): { academy: AcademyState; state: TransferState } {
  const youth = academy.members.find(player => player.id === youthId);
  const outgoing = state.team.players.find(player => player.id === outgoingId);
  if (!youth || !outgoing) throw new Error("Jogador da academia ou titular não encontrado.");
  if (youth.age < 16) throw new Error("O jogador só pode ser promovido à equipa principal a partir dos 16 anos.");
  if (!Number.isInteger(salary) || salary < 1) throw new Error("Salário inválido.");
  const oldSalary = state.contracts[outgoingId]?.salary ?? 0;
  const monthlyWages = state.finance.monthlyWages - oldSalary + salary;
  if (monthlyWages > state.finance.wageBudget) throw new Error("O orçamento salarial mensal seria ultrapassado.");
  const player: Player = { id: youth.id, name: youth.name, role: youth.role, aim: youth.aim, gamesense: youth.gamesense, utility: youth.utility, consistency: youth.consistency, age: youth.age, potential: youth.potential, nationality: youth.nationality };
  const contracts = { ...state.contracts };
  delete contracts[outgoingId];
  contracts[player.id] = { playerId: player.id, salary, years: 3, signingBonus: 0, monthsRemaining: 36, potential: youth.potential };
  const team: Team = { ...state.team, players: state.team.players.map(member => member.id === outgoingId ? player : member) };
  return {
    academy: { ...academy, members: academy.members.filter(member => member.id !== youthId) },
    state: { ...state, team, contracts, finance: { ...state.finance, monthlyWages } },
  };
}

export function signAcademyAlumni(academy: AcademyState, state: TransferState, alumniId: string, outgoingId: string, salary: number): { academy: AcademyState; state: TransferState } {
  const graduate = (academy.alumni ?? []).find(player => player.id === alumniId);
  if (!graduate) throw new Error("Jogador alumni não encontrado.");
  if (graduate.professionalTeam) throw new Error("O jogador tem contrato noutro clube e não está disponível.");
  if (state.team.players.some(player => player.id === graduate.id)) throw new Error("Este jogador já pertence à equipa principal.");
  const temporaryAcademy = { ...academy, members: [...academy.members, graduate] };
  const signed = promoteYouthPlayer(temporaryAcademy, state, alumniId, outgoingId, salary);
  return { academy: { ...academy, members: signed.academy.members }, state: signed.state };
}

export function hireAcademyCoach(academy: AcademyState): AcademyState {
  if (academy.coach) throw new Error("A academia já tem um treinador.");
  return { ...academy, coach: { name: "Rui «Tactical» Mendes", salary: 4_000, trainingBonus: 1 } };
}
export type AcademyTournamentResult = { academy: AcademyState; won: boolean; rating: number; prize: number; eventName: string; entryFee: number; developmentBonus: number };
const ACADEMY_EVENT_CONFIG: Record<AcademyTournamentTier, { name: string; entryFee: number; prize: number; difficulty: number; development: number }> = {
  local: { name: "Academy Local Cup", entryFee: 1000, prize: 4500, difficulty: 60, development: .18 },
  regional: { name: "Academy Regional Series", entryFee: 3000, prize: 12000, difficulty: 68, development: .32 },
  international: { name: "Academy International Masters", entryFee: 6000, prize: 28000, difficulty: 77, development: .48 },
};

/** Academy events grant persistent training progress in addition to reputation and prize money. */
function awardAcademyEventDevelopment(members: YouthPlayer[], tier: AcademyTournamentTier, won: boolean, opponentRating: number): { members: YouthPlayer[]; averageProgress: number } {
  const config = ACADEMY_EVENT_CONFIG[tier];
  const difficultyFactor = Math.max(.75, Math.min(1.35, .9 + (opponentRating - 65) / 100));
  const progressGain = config.development * difficultyFactor * (won ? 1.5 : 1);
  let totalProgress = 0;
  let eligiblePlayers = 0;
  const updated = members.map(player => {
    const focus = player.focus;
    const currentOverall = player.aim * .34 + player.gamesense * .28 + player.utility * .16 + player.consistency * .22;
    const focusWeight = { aim: .34, gamesense: .28, utility: .16, consistency: .22 }[focus];
    const focusCeiling = Math.min(99, player[focus] + Math.max(0, (player.potential - currentOverall) / focusWeight));
    if (player[focus] >= focusCeiling) return player;
    const playerGain = progressGain * player.developmentRate * ageDevelopmentMultiplier(player.age);
    totalProgress += playerGain;
    eligiblePlayers += 1;
    const accumulated = (player.developmentProgress ?? 0) + playerGain;
    const points = Math.min(Math.floor(accumulated), Math.max(0, Math.floor(focusCeiling - player[focus])));
    return { ...player, [focus]: Math.min(focusCeiling, player[focus] + points), developmentProgress: points ? accumulated - points : accumulated };
  });
  return { members: updated, averageProgress: eligiblePlayers ? Math.round(totalProgress / eligiblePlayers * 100) : 0 };
}

export function academyDevelopmentPercent(player: YouthPlayer): number {
  const currentOverall = player.aim * .34 + player.gamesense * .28 + player.utility * .16 + player.consistency * .22;
  if (currentOverall >= player.potential) return 100;
  return Math.max(0, Math.min(99, Math.round(((player.developmentProgress ?? 0) % 1) * 100)));
}

export function competeAcademyTournament(academy: AcademyState, tier: AcademyTournamentTier = "regional"): AcademyTournamentResult {
  if (academy.members.length < 5) throw new Error("São necessários cinco jogadores na academia para competir.");
  const config = ACADEMY_EVENT_CONFIG[tier];
  const rating = Math.round(academy.members.reduce((sum, player) => sum + player.aim * .34 + player.gamesense * .28 + player.utility * .16 + player.consistency * .22, 0) / 5 + (academy.coach?.trainingBonus ?? 0) * 2);
  const eventNumber = academy.eventsPlayed + 1;
  const difficulty = config.difficulty + (eventNumber % 4) * 2 + Math.min(academy.reputation, tier === "international" ? 16 : 10);
  const won = rating >= difficulty;
  const prize = won ? config.prize + Math.max(0, rating - difficulty) * (tier === "international" ? 1200 : 500) : Math.round(config.prize * .12);
  const training = awardAcademyEventDevelopment(academy.members, tier, won, difficulty);
  return {
    academy: { ...academy, members: training.members, reputation: Math.max(0, academy.reputation + (won ? tier === "international" ? 7 : 4 : 1)), eventsPlayed: eventNumber, tournamentWins: academy.tournamentWins + (won ? 1 : 0) },
    won, rating, prize, entryFee: config.entryFee, developmentBonus: training.averageProgress,
    eventName: `${config.name} #${eventNumber}`,
  };
}

export type AcademyLeagueMatch = { academy: AcademyState; opponent: string; won: boolean; score: string; round: number };
export function playAcademyLeagueMatch(academy: AcademyState): AcademyLeagueMatch {
  if (academy.members.length < 5) throw new Error("São necessários cinco jogadores para disputar a liga.");
  if (academy.league.round >= 5) throw new Error("A fase regular já terminou. Disputa os playoffs.");
  const own = academy.league.standings.find(team => team.id === "academy-home");
  const opponent = academy.league.standings.find(team => team.id === `academy-rival-${academy.league.round + 1}`);
  if (!own || !opponent) throw new Error("Calendário da liga inválido.");
  const rating = Math.round(academy.members.reduce((sum,p) => sum + p.aim*.34 + p.gamesense*.28 + p.utility*.16 + p.consistency*.22,0)/5 + (academy.coach?.trainingBonus ?? 0)*2);
  const form = ((academy.league.round * 7 + academy.reputation * 3 + academy.eventsPlayed) % 9) - 4;
  const won = rating + form >= opponent.rating;
  const score = won ? "13:9" : "9:13";
  const standings = academy.league.standings.map(team => team.id === own.id ? {...team, played:team.played+1,wins:team.wins+(won?1:0),losses:team.losses+(won?0:1),points:team.points+(won?3:0)} : team.id === opponent.id ? {...team,played:team.played+1,wins:team.wins+(won?0:1),losses:team.losses+(won?1:0),points:team.points+(won?0:3)} : team);
  standings.sort((a,b) => b.points-a.points || b.wins-a.wins || b.rating-a.rating);
  const round = academy.league.round + 1;
  const league = {...academy.league,round,standings,results:[...academy.league.results,{round,opponent:opponent.name,won,score}]};
  return {academy:{...academy,league},opponent:opponent.name,won,score,round};
}
export function playAcademyPlayoff(academy: AcademyState): { academy: AcademyState; champion: string; won: boolean } {
  if (academy.league.round < 5) throw new Error("Conclui primeiro a fase regular.");
  if (academy.league.champion) throw new Error("Os playoffs desta época já foram disputados.");
  if (academy.members.length < 5) throw new Error("São necessários cinco jogadores para disputar os playoffs.");
  const own = academy.league.standings.find(team => team.id === "academy-home");
  const ownRank = academy.league.standings.findIndex(team => team.id === "academy-home");
  const rival = academy.league.standings.find(team => team.id !== "academy-home");
  if (!own || !rival) throw new Error("Classificação inválida.");
  if (ownRank > 1) throw new Error("A academia não se qualificou para a final. É necessário terminar nos dois primeiros lugares.");
  const rating = academy.members.reduce((sum,p) => sum + p.aim*.34 + p.gamesense*.28 + p.utility*.16 + p.consistency*.22,0)/5 + (academy.coach?.trainingBonus ?? 0)*2;
  const won = rating + (academy.reputation % 7) >= rival.rating + 2;
  const champion = won ? own.name : rival.name;
  return {academy:{...academy,league:{...academy.league,champion}},champion,won};
}
