import type { CareerClock, InternationalClubRecord, Region } from "./transfers";
import { REGIONS } from "./transfers";

export type CircuitEventTier = "regional" | "international" | "major";
export type CircuitEvent = {
  id: string;
  month: number;
  name: string;
  tier: CircuitEventTier;
  region?: Region;
  format: string;
  qualification: string;
  points: number;
};

export const ANNUAL_CIRCUIT_EVENTS: CircuitEvent[] = [
  ...REGIONS.map(region => ({ id: `s1-${region.toLowerCase().replace(/[^a-z]+/g,"-")}`, month: 2, name: `${region} League · Split 1`, tier: "regional" as const, region, format: "Liga regional · BO1 + playoffs BO3", qualification: "Inscrição aberta; classificação por pontos e desempates", points: 100 })),
  { id: "spring-masters", month: 5, name: "Spring Masters", tier: "international", format: "12 equipas · grupos + playoff BO3", qualification: "Vagas por coeficiente regional e ranking de clubes", points: 250 },
  { id: "summer-major", month: 7, name: "Summer Major", tier: "major", format: "16 equipas · Swiss BO1/BO3 + playoff BO3", qualification: "Campeões regionais, ranking anual e qualificadores de última oportunidade", points: 500 },
  ...REGIONS.map(region => ({ id: `s2-${region.toLowerCase().replace(/[^a-z]+/g,"-")}`, month: 9, name: `${region} League · Split 2`, tier: "regional" as const, region, format: "Liga regional · BO1 + playoffs BO3", qualification: "Ranking regional atualizado após o Split 1", points: 100 })),
  { id: "world-finals", month: 12, name: "World Finals", tier: "major", format: "12 equipas · playoff de eliminação dupla BO3", qualification: "12 vagas distribuídas pelo coeficiente regional; melhores clubes elegíveis de cada região", points: 750 },
];

export function getCircuitCalendar(clock: CareerClock): Array<CircuitEvent & { status: "completed" | "current" | "upcoming" }> {
  return ANNUAL_CIRCUIT_EVENTS.map(event => ({
    ...event,
    status: event.month < clock.month ? "completed" : event.month === clock.month ? "current" : "upcoming",
  }));
}

export function circuitQualificationRules(): string[] {
  return [
    "Coeficiente regional: 2 vagas base por região; as 2 vagas adicionais são atribuídas às regiões mais fortes.",
    "Ranking de clubes: 3 pontos por vitória, 1 por empate e 0 por derrota em jogos internacionais oficiais.",
    "Desempates: pontos, vitórias, diferença de mapas, confronto direto e rating competitivo.",
    "Convites: reservados a campeões de Major e vencedores de eventos internacionais; a vaga passa ao próximo clube elegível se já estiver apurado.",
    "Qualificador de última oportunidade: disputa as vagas remanescentes entre equipas ainda não apuradas.",
    "Inscrição e elegibilidade: plantel registado de 5 jogadores; alterações ao plantel ficam bloqueadas durante os playoffs.",
  ];
}

export function rankCircuitClubs(records: Record<string, InternationalClubRecord> | undefined): InternationalClubRecord[] {
  return Object.values(records ?? {}).slice().sort((a, b) =>
    b.points - a.points ||
    b.wins - a.wins ||
    (b.wins / Math.max(1, b.matches)) - (a.wins / Math.max(1, a.matches)) ||
    a.teamName.localeCompare(b.teamName),
  );
}
