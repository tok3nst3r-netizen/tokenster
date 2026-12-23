import { MAPS, simulateMatch, starterTeam } from "./engine";

export type CircuitRegion = "Iberia" | "South America" | "Nordics" | "Central Europe" | "Eastern Europe";
export const CIRCUIT_REGIONS: CircuitRegion[] = ["Iberia","South America","Nordics","Central Europe","Eastern Europe"];
export type CircuitClubRecord = { teamName: string; region: CircuitRegion; matches: number; wins: number; draws: number; losses: number; points: number; rating?: number };
export type CircuitClock = { season: number; month: number };

export type CircuitEventTier = "regional" | "international" | "major";
export type CircuitEvent = {
  id: string;
  month: number;
  name: string;
  tier: CircuitEventTier;
  region?: CircuitRegion;
  format: string;
  qualification: string;
  points: number;
  startDate?: string; endDate?: string; location?: string; prizePool?: number; teamCount?: number; eventStatus?: "upcoming" | "completed" | "postponed";
};

export const ANNUAL_CIRCUIT_EVENTS: CircuitEvent[] = [
  { id:"blast-bounty-winter", month:1, name:"BLAST Bounty Winter 2026", tier:"international", format:"LAN · 8 equipas", qualification:"Convites e qualificação do evento", points:180, startDate:"2026-01-22", endDate:"2026-01-25", location:"Malta", prizePool:772500, teamCount:8, eventStatus:"completed" },
  { id:"iem-krakow", month:1, name:"IEM Kraków 2026", tier:"international", format:"Fase de grupos + playoffs", qualification:"Convites por ranking e qualificadores", points:260, startDate:"2026-01-28", endDate:"2026-02-08", location:"Kraków, Polónia", prizePool:1250000, teamCount:24, eventStatus:"completed" },
  { id:"pgl-cluj-napoca", month:2, name:"PGL Cluj-Napoca 2026", tier:"international", format:"16 equipas · grupos + playoffs", qualification:"Convites e qualificadores", points:220, startDate:"2026-02-14", endDate:"2026-02-22", location:"Cluj-Napoca, Roménia", prizePool:1250000, teamCount:16, eventStatus:"completed" },
  { id:"esl-pro-league-s23", month:3, name:"ESL Pro League Season 23", tier:"international", format:"Liga + playoffs", qualification:"Convites ESL e qualificadores", points:220, startDate:"2026-03-01", endDate:"2026-03-15", location:"Estocolmo, Suécia", prizePool:1000000, teamCount:24, eventStatus:"completed" },
  { id:"blast-open-spring", month:3, name:"BLAST Open Spring 2026", tier:"international", format:"16 equipas · grupos + playoffs", qualification:"Convites VRS e qualificadores", points:220, startDate:"2026-03-16", endDate:"2026-03-29", location:"Roterdão, Países Baixos", prizePool:1100000, teamCount:16, eventStatus:"completed" },
  { id:"pgl-bucharest", month:4, name:"PGL Bucharest 2026", tier:"international", format:"16 equipas", qualification:"Ranking VRS e qualificadores regionais", points:180, startDate:"2026-04-03", endDate:"2026-04-13", location:"Bucareste, Roménia", prizePool:1250000, teamCount:16, eventStatus:"completed" },
  { id:"iem-rio", month:4, name:"IEM Rio 2026", tier:"international", format:"16 equipas · grupos + playoffs", qualification:"Convites ESL e qualificadores", points:220, startDate:"2026-04-13", endDate:"2026-04-19", location:"Rio de Janeiro, Brasil", prizePool:1000000, teamCount:16, eventStatus:"completed" },
  { id:"fissure-playground-3", month:4, name:"FISSURE Playground #3", tier:"international", format:"16 equipas", qualification:"Convites e qualificadores", points:160, startDate:"2026-04-20", endDate:"2026-04-26", location:"Shenzhen, China", prizePool:1000000, teamCount:16, eventStatus:"completed" },
  { id:"blast-rivals-spring", month:4, name:"BLAST Rivals Spring 2026", tier:"international", format:"8 equipas", qualification:"Convites por ranking", points:180, startDate:"2026-04-27", endDate:"2026-05-03", location:"Fort Worth, EUA", prizePool:1000000, teamCount:8, eventStatus:"completed" },
  { id:"pgl-astana", month:5, name:"PGL Astana 2026", tier:"international", format:"16 equipas", qualification:"Convites e qualificadores", points:200, startDate:"2026-05-07", endDate:"2026-05-17", location:"Astana, Cazaquistão", prizePool:1600000, teamCount:16, eventStatus:"completed" },
  { id:"iem-atlanta", month:5, name:"IEM Atlanta 2026", tier:"international", format:"16 equipas", qualification:"Convites ESL e qualificadores", points:200, startDate:"2026-05-11", endDate:"2026-05-17", location:"Atlanta, EUA", prizePool:1000000, teamCount:16, eventStatus:"completed" },
  { id:"cs-asia-championships", month:5, name:"CS Asia Championships 2026", tier:"international", format:"16 equipas", qualification:"Convites e qualificadores regionais", points:180, startDate:"2026-05-19", endDate:"2026-05-24", location:"Xangai, China", prizePool:1000000, teamCount:16, eventStatus:"completed" },
  { id:"iem-cologne-major", month:6, name:"IEM Cologne Major 2026", tier:"major", format:"32 equipas · 3 fases Swiss + playoffs", qualification:"Convites baseados no VRS", points:500, startDate:"2026-06-02", endDate:"2026-06-21", location:"Colónia, Alemanha", prizePool:1250000, teamCount:32, eventStatus:"completed" },
  { id:"blast-bounty-summer", month:7, name:"BLAST Bounty Summer 2026", tier:"international", format:"8 equipas · eliminação", qualification:"Convites e qualificação", points:180, startDate:"2026-07-30", endDate:"2026-08-02", location:"Malta", prizePool:1150000, teamCount:8, eventStatus:"completed" },
  { id:"esports-world-cup", month:8, name:"Esports World Cup 2026", tier:"major", format:"32 equipas", qualification:"Convites e qualificadores", points:420, startDate:"2026-08-12", endDate:"2026-08-23", location:"Riade, Arábia Saudita", prizePool:2000000, teamCount:32, eventStatus:"completed" },
  { id:"blast-open-fall", month:8, name:"BLAST Open Fall 2026", tier:"international", format:"16 equipas · grupos + playoffs", qualification:"Convites VRS e qualificadores", points:220, startDate:"2026-08-26", endDate:"2026-09-06", location:"Porto, Portugal", prizePool:1100000, teamCount:16, eventStatus:"completed" },
  { id:"fissure-playground-4", month:9, name:"FISSURE Playground #4", tier:"international", format:"Evento adiado/cancelado na agenda consultada", qualification:"Não aplicável enquanto não houver nova data confirmada", points:0, startDate:"2026-07-13", endDate:"2026-07-19", location:"Por confirmar", prizePool:800000, teamCount:16, eventStatus:"postponed" },
  { id:"starladder-starseries-fall", month:9, name:"StarLadder StarSeries Fall 2026", tier:"international", format:"8 equipas", qualification:"Convites por ranking", points:140, startDate:"2026-09-17", endDate:"2026-09-20", location:"Barcelona, Espanha", prizePool:500000, teamCount:8, eventStatus:"completed" },
  { id:"esl-pro-league-s24", month:10, name:"ESL Pro League Season 24", tier:"international", format:"16 equipas", qualification:"Convites ESL e qualificadores", points:220, startDate:"2026-10-03", endDate:"2026-10-11", location:"Katowice, Polónia", prizePool:1000000, teamCount:16, eventStatus:"completed" },
  { id:"thunderpick-world-championship", month:10, name:"Thunderpick World Championship 2026", tier:"international", format:"8 equipas", qualification:"Ranking e qualificadores", points:140, startDate:"2026-10-14", endDate:"2026-10-18", location:"Malta", prizePool:500000, teamCount:8, eventStatus:"completed" },
  { id:"pgl-masters-bucharest", month:10, name:"PGL Masters Bucharest 2026", tier:"international", format:"16 equipas", qualification:"12 vagas VRS + 4 vagas de qualificadores", points:180, startDate:"2026-10-24", endDate:"2026-10-31", location:"Bucareste, Roménia", prizePool:625000, teamCount:16, eventStatus:"completed" },
  { id:"iem-beijing", month:11, name:"IEM Beijing 2026", tier:"international", format:"16 equipas", qualification:"Convites ESL e qualificadores", points:200, startDate:"2026-11-02", endDate:"2026-11-08", location:"Pequim, China", prizePool:300000, teamCount:16, eventStatus:"completed" },
  { id:"blast-rivals-fall", month:11, name:"BLAST Rivals Fall 2026", tier:"international", format:"8 equipas", qualification:"Convites com base no ranking VRS", points:160, startDate:"2026-11-11", endDate:"2026-11-15", location:"Hong Kong", prizePool:350000, teamCount:8, eventStatus:"completed" },
  { id:"pgl-major-singapore", month:11, name:"PGL Major Singapore 2026", tier:"major", format:"32 equipas · 3 fases Swiss + playoffs", qualification:"Convites baseados no VRS", points:600, startDate:"2026-11-24", endDate:"2026-12-13", location:"Singapura", prizePool:1250000, teamCount:32, eventStatus:"completed" },

  // Regional and development events: lower prize pools, lower ranking weight and an accessible route into the wider circuit.
  { id:"cct-sa-series-1", month:4, name:"CCT South America Series 1 2026", tier:"regional", region:"South America", format:"Online · 16 equipas", qualification:"VRS regional + qualificadores abertos", points:35, startDate:"2026-04-28", endDate:"2026-05-11", location:"América do Sul · Online", prizePool:15000, teamCount:16, eventStatus:"completed" },
  { id:"cct-sa-series-2", month:5, name:"CCT South America Series 2 2026", tier:"regional", region:"South America", format:"Online · 16 equipas", qualification:"VRS regional + qualificadores abertos", points:35, startDate:"2026-05-12", endDate:"2026-05-25", location:"América do Sul · Online", prizePool:15000, teamCount:16, eventStatus:"completed" },
  { id:"cct-sa-series-7", month:10, name:"CCT South America Series 7 2026", tier:"regional", region:"South America", format:"Online · 16 equipas", qualification:"Ranking regional e qualificadores", points:35, startDate:"2026-10-13", endDate:"2026-10-26", location:"América do Sul · Online", prizePool:15000, teamCount:16, eventStatus:"completed" },
  { id:"cct-sa-challengers-4", month:11, name:"CCT South America Challengers 4 2026", tier:"regional", region:"South America", format:"Online · 16 equipas", qualification:"Qualificadores abertos; porta de entrada para o circuito", points:12, startDate:"2026-11-14", endDate:"2026-11-23", location:"América do Sul · Online", prizePool:2500, teamCount:16, eventStatus:"completed" },
  { id:"cct-eu-challengers-12", month:12, name:"CCT Europe Contenders #12 2026", tier:"regional", region:"Central Europe", format:"Online · 16 equipas", qualification:"Qualificadores abertos e ranking VRS", points:14, startDate:"2026-12-13", endDate:"2026-12-21", location:"Europa · Online", prizePool:2500, teamCount:16, eventStatus:"completed" },
  { id:"elisa-open-suomi-13", month:4, name:"Elisa Open Suomi Season 13", tier:"regional", region:"Nordics", format:"Liga regional · 8 equipas", qualification:"Qualificação nacional aberta", points:10, startDate:"2026-04-26", endDate:"2026-05-31", location:"Finlândia", prizePool:5800, teamCount:8, eventStatus:"completed" },
  { id:"elisa-open-suomi-14", month:11, name:"Elisa Open Suomi Season 14", tier:"regional", region:"Nordics", format:"Liga regional · 8 equipas", qualification:"Qualificação nacional aberta", points:10, startDate:"2026-11-02", endDate:"2026-11-29", location:"Finlândia", prizePool:5600, teamCount:8, eventStatus:"completed" },
  { id:"united21-season-45", month:2, name:"United21 Season 45", tier:"regional", region:"Central Europe", format:"Online · 16 equipas", qualification:"Convites por ranking e qualificadores", points:16, startDate:"2026-02-18", endDate:"2026-03-07", location:"Europa · Online", prizePool:10000, teamCount:16, eventStatus:"completed" },
  { id:"leonbet-masters-s1", month:9, name:"Leon.bet Masters Season 1", tier:"regional", region:"Iberia", format:"LAN · 16 equipas", qualification:"Qualificação ibérica e convites regionais", points:22, startDate:"2026-09-24", endDate:"2026-09-27", location:"Vila Nova de Gaia, Portugal", prizePool:34000, teamCount:15, eventStatus:"completed" },
];

export function getCircuitCalendar(clock: CircuitClock): Array<CircuitEvent & { status: "past" | "current" | "upcoming" }> {
  return ANNUAL_CIRCUIT_EVENTS.map(event => ({
    ...event,
    status: (event.month < clock.month ? "past" : event.month === clock.month ? "current" : "upcoming") as "past" | "current" | "upcoming",
  })).sort((a, b) => a.month - b.month || (a.startDate ?? "").localeCompare(b.startDate ?? "") || a.name.localeCompare(b.name));
}

export function circuitQualificationRules(): string[] {
  return [
    "Coeficiente regional: 2 vagas base por região; as 2 vagas adicionais são atribuídas às regiões mais fortes.",
    "Ranking de clubes: 3 pontos por vitória, 1 por empate e 0 por derrota em jogos internacionais oficiais.",
    "Desempates implementados: pontos, vitórias, taxa de vitórias e nome do clube; a diferença de mapas e o confronto direto ficam reservados para a próxima camada estatística.",
    "Formato internacional: os melhores cabeças de série recebem bye quando há mais de 8 equipas; restantes disputam a ronda preliminar até à final.",
    "Eventos regionais de desenvolvimento têm pontuação e prémios inferiores, qualificadores abertos e prioridade para equipas abaixo do topo do ranking regional.",
    "Os resultados em eventos regionais ajudam a subir no ranking e podem desbloquear convites ou qualificadores de eventos internacionais; não garantem convites diretos para Majors.",
  ];
}

export function rankCircuitClubs(records: Record<string, CircuitClubRecord> | undefined): CircuitClubRecord[] {
  return Object.values(records ?? {}).slice().sort((a, b) =>
    b.points - a.points ||
    b.wins - a.wins ||
    (b.wins / Math.max(1, b.matches)) - (a.wins / Math.max(1, a.matches)) ||
    a.teamName.localeCompare(b.teamName),
  );
}


export type CircuitFixture = {
  id: string;
  round: number;
  homeTeam: string;
  awayTeam: string;
  status: "scheduled" | "completed";
  winner?: string;
  score?: [number, number];
  mapScores?: { map: string; score: [number, number] }[];
};
export type CircuitCompetition = {
  eventId: string;
  season: number;
  participants: CircuitClubRecord[];
  fixtures: CircuitFixture[];
  completedFixtures: CircuitFixture[];
  champion?: string;
  pointsAwarded: Record<string, number>;
};

export function buildCircuitCompetition(
  event: CircuitEvent,
  season: number,
  records: Record<string, CircuitClubRecord> | undefined,
): CircuitCompetition {
  if (!Number.isInteger(season) || season < 1) throw new Error("Época do circuito inválida.");
  const ranked = rankCircuitClubs(records).filter(club => club.matches > 0 && (!event.region || club.region === event.region));
  const cap = event.tier === "major" ? 16 : event.tier === "international" ? 12 : 16;
  // Development events prioritize the lower half of the regional table so elite clubs do not monopolize entry.
  const eligible = event.tier === "regional" && ranked.length > 8 ? ranked.slice(Math.floor(ranked.length / 2)) : ranked;
  const participants = eligible.slice(0, cap);
  const fixtures: CircuitFixture[] = [];
  for (let i = 0; i < Math.floor(participants.length / 2); i++) {
    fixtures.push({ id: `${event.id}-s${season}-r1-${i + 1}`, round: 1, homeTeam: participants[i].teamName, awayTeam: participants[participants.length - 1 - i].teamName, status: "scheduled" });
  }
  const byeClub = participants.length % 2 ? participants[Math.floor(participants.length / 2)] : undefined;
  const completedFixtures: CircuitFixture[] = byeClub ? [{ id: `${event.id}-s${season}-r1-bye`, round: 1, homeTeam: byeClub.teamName, awayTeam: byeClub.teamName, status: "completed", winner: byeClub.teamName, score: [0, 0] }] : [];
  return { eventId: event.id, season, participants, fixtures, completedFixtures, pointsAwarded: {}, ...(participants.length === 1 ? { champion: participants[0].teamName, pointsAwarded: { [participants[0].teamName]: event.points } } : {}) };
}

export function simulateCircuitFixture(competition: CircuitCompetition, fixtureId: string): CircuitCompetition {
  const fixture = competition.fixtures.find(item => item.id === fixtureId);
  if (!fixture || fixture.status !== "scheduled") throw new Error("Confronto inexistente ou já concluído.");
  const home = competition.participants.find(club => club.teamName === fixture.homeTeam);
  const away = competition.participants.find(club => club.teamName === fixture.awayTeam);
  if (!home || !away) throw new Error("Dados das equipas em falta.");
  const makeSimulationTeam = (club: CircuitClubRecord) => {
    const team = starterTeam(club.teamName);
    const winRate = club.matches ? (club.wins + club.draws * 0.5) / club.matches : 0.5;
    const rating = club.rating ?? Math.max(50, Math.min(95, 62 + winRate * 18 + club.points / Math.max(1, club.matches) * 1.5));
    const adjustment = (rating - 72) * 0.55 + (winRate - 0.5) * 8;
    return { ...team, rating, players: team.players.map(player => ({
      ...player,
      aim: Math.max(45, Math.min(99, Math.round(player.aim + adjustment))),
      gamesense: Math.max(45, Math.min(99, Math.round(player.gamesense + adjustment * 0.8))),
      utility: Math.max(45, Math.min(99, Math.round(player.utility + adjustment * 0.7))),
      consistency: Math.max(45, Math.min(99, Math.round(player.consistency + adjustment * 0.65))),
    })) };
  };
  const homeTeam = makeSimulationTeam(home);
  const awayTeam = makeSimulationTeam(away);
  const seed = fixture.id.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const mapScores: { map: string; score: [number, number] }[] = [];
  let homeMaps = 0, awayMaps = 0;
  for (let map = 0; map < 3 && homeMaps < 2 && awayMaps < 2; map++) {
    const result = simulateMatch(homeTeam, awayTeam, MAPS[(seed + map * 3) % MAPS.length]);
    mapScores.push({ map: result.map, score: result.score });
    if (result.winner === "home") homeMaps++; else awayMaps++;
  }
  const winner = homeMaps > awayMaps ? fixture.homeTeam : fixture.awayTeam;
  const completed = { ...fixture, status: "completed" as const, winner, score: [homeMaps, awayMaps] as [number, number], mapScores };
  const remaining = competition.fixtures.filter(item => item.id !== fixtureId);
  const completedFixtures = [...competition.completedFixtures, completed];
  if (remaining.length) return { ...competition, fixtures: remaining, completedFixtures };
  const advancing = [...completedFixtures.filter(item => item.round === fixture.round).map(item => item.winner!).filter(Boolean)];
  if (advancing.length === 1) {
    const winner = advancing[0];
    const event = ANNUAL_CIRCUIT_EVENTS.find(item => item.id === competition.eventId);
    const base = event?.points ?? 100;
    const lastRound = Math.max(1, ...completedFixtures.map(item => item.round));
    const pointsAwarded: Record<string, number> = { [winner]: base };
    for (const fixtureResult of completedFixtures) {
      if (!fixtureResult.winner || fixtureResult.homeTeam === fixtureResult.awayTeam) continue;
      const loser = fixtureResult.homeTeam === fixtureResult.winner ? fixtureResult.awayTeam : fixtureResult.homeTeam;
      const roundsFromFinal = lastRound - fixtureResult.round;
      const multiplier = roundsFromFinal === 0 ? 0.60 : roundsFromFinal === 1 ? 0.35 : roundsFromFinal === 2 ? 0.20 : 0.08;
      pointsAwarded[loser] = Math.max(pointsAwarded[loser] ?? 0, Math.round(base * multiplier));
    }
    return { ...competition, fixtures: [], completedFixtures, champion: winner, pointsAwarded };
  }
  const nextRound = fixture.round + 1;
  const nextFixtures: CircuitFixture[] = [];
  for (let i = 0; i + 1 < advancing.length; i += 2) {
    nextFixtures.push({ id: `${competition.eventId}-s${competition.season}-r${nextRound}-${i / 2 + 1}`, round: nextRound, homeTeam: advancing[i], awayTeam: advancing[advancing.length - 1 - i], status: "scheduled" });
  }
  let nextCompletedFixtures = completedFixtures;
  if (advancing.length % 2) {
    const bye = advancing[Math.floor(advancing.length / 2)];
    nextCompletedFixtures = [...completedFixtures, { id: `${competition.eventId}-s${competition.season}-r${nextRound}-bye`, round: nextRound, homeTeam: bye, awayTeam: bye, status: "completed", winner: bye, score: [0,0] }];
  }
  return { ...competition, fixtures: nextFixtures, completedFixtures: nextCompletedFixtures };
}



export function applyCircuitPoints(
  records: Record<string, CircuitClubRecord> | undefined,
  competitions: Record<string, CircuitCompetition> | undefined,
  season?: number,
): Record<string, CircuitClubRecord> {
  const result = Object.fromEntries(Object.entries(records ?? {}).map(([key, club]) => [key, { ...club }])) as Record<string, CircuitClubRecord>;
  for (const competition of Object.values(competitions ?? {})) {
    if (season !== undefined && competition.season !== season) continue;
    for (const [teamName, points] of Object.entries(competition.pointsAwarded)) {
      const key = Object.keys(result).find(candidate => result[candidate].teamName === teamName);
      if (key) result[key] = { ...result[key], points: result[key].points + points };
    }
  }
  return result;
}
