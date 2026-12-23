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
};

export const ANNUAL_CIRCUIT_EVENTS: CircuitEvent[] = [
  ...CIRCUIT_REGIONS.map(region => ({ id: `s1-${region.toLowerCase().replace(/[^a-z]+/g,"-")}`, month: 2, name: `${region} League · Split 1`, tier: "regional" as const, region, format: "Liga regional · BO1 + playoffs BO3", qualification: "Inscrição aberta; classificação por pontos e desempates", points: 100 })),
  { id: "spring-masters", month: 5, name: "Spring Masters", tier: "international", format: "12 equipas · grupos + playoff BO3", qualification: "Vagas por coeficiente regional e ranking de clubes", points: 250 },
  { id: "summer-major", month: 7, name: "Summer Major", tier: "major", format: "16 equipas · Swiss BO1/BO3 + playoff BO3", qualification: "Campeões regionais, ranking anual e qualificadores de última oportunidade", points: 500 },
  ...CIRCUIT_REGIONS.map(region => ({ id: `s2-${region.toLowerCase().replace(/[^a-z]+/g,"-")}`, month: 9, name: `${region} League · Split 2`, tier: "regional" as const, region, format: "Liga regional · BO1 + playoffs BO3", qualification: "Ranking regional atualizado após o Split 1", points: 100 })),
  { id: "world-finals", month: 12, name: "World Finals", tier: "major", format: "12 equipas · playoff de eliminação dupla BO3", qualification: "12 vagas distribuídas pelo coeficiente regional; melhores clubes elegíveis de cada região", points: 750 },
];

export function getCircuitCalendar(clock: CircuitClock): Array<CircuitEvent & { status: "past" | "current" | "upcoming" }> {
  return ANNUAL_CIRCUIT_EVENTS.map(event => ({
    ...event,
    status: event.month < clock.month ? "past" : event.month === clock.month ? "current" : "upcoming",
  }));
}

export function circuitQualificationRules(): string[] {
  return [
    "Coeficiente regional: 2 vagas base por região; as 2 vagas adicionais são atribuídas às regiões mais fortes.",
    "Ranking de clubes: 3 pontos por vitória, 1 por empate e 0 por derrota em jogos internacionais oficiais.",
    "Desempates implementados: pontos, vitórias, taxa de vitórias e nome do clube; a diferença de mapas e o confronto direto ficam reservados para a próxima camada estatística.",
    "Formato internacional: os melhores cabeças de série recebem bye quando há mais de 8 equipas; restantes disputam a ronda preliminar até à final.",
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
  const cap = event.tier === "major" ? 16 : event.tier === "international" ? 12 : 8;
  const participants = ranked.slice(0, cap);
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
  const homeStrength = (home.rating ?? 65) + home.wins * 0.18 + (home.points / Math.max(1, home.matches)) * 0.4;
  const awayStrength = (away.rating ?? 65) + away.wins * 0.18 + (away.points / Math.max(1, away.matches)) * 0.4;
  const seed = fixture.id.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  let homeMaps = 0, awayMaps = 0;
  for (let map = 0; map < 3 && homeMaps < 2 && awayMaps < 2; map++) {
    const homeChance = 0.5 + Math.max(-0.18, Math.min(0.18, (homeStrength - awayStrength) / 180));
    const roll = ((seed * (map + 17) * 7919) % 1000) / 1000;
    if (roll < homeChance) homeMaps++; else awayMaps++;
  }
  if (homeMaps === awayMaps) {
    if (homeStrength === awayStrength) (seed % 2 ? homeMaps++ : awayMaps++);
    else homeStrength > awayStrength ? homeMaps++ : awayMaps++;
  }
  const winner = homeMaps > awayMaps ? fixture.homeTeam : fixture.awayTeam;
  const completed = { ...fixture, status: "completed" as const, winner, score: [homeMaps, awayMaps] as [number, number] };
  const remaining = competition.fixtures.filter(item => item.id !== fixtureId);
  const completedFixtures = [...competition.completedFixtures, completed];
  if (remaining.length) return { ...competition, fixtures: remaining, completedFixtures };
  const advancing = [...completedFixtures.filter(item => item.round === fixture.round).map(item => item.winner!).filter(Boolean)];
  if (advancing.length === 1) {
    return { ...competition, fixtures: [], completedFixtures, champion: advancing[0], pointsAwarded: { [advancing[0]]: eventPoints(competition.eventId) } };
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

function eventPoints(eventId: string): number {
  const event = ANNUAL_CIRCUIT_EVENTS.find(item => item.id === eventId);
  return event?.points ?? 0;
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
