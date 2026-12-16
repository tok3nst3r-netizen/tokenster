import type { Player, Team } from "./engine";
import type { TransferState } from "./transfers";

export type TrainingFocus = "aim" | "gamesense" | "utility" | "consistency";
export type YouthPlayer = Player & {
  age: number;
  potential: number;
  scouting: number;
  focus: TrainingFocus;
  developmentRate: number;
};
export type AcademyState = {
  prospects: YouthPlayer[];
  members: YouthPlayer[];
  capacity: number;
  intakeSeason: number;
  coach: { name: string; salary: number; trainingBonus: number } | null;
  reputation: number;
  eventsPlayed: number;
  tournamentWins: number;
};
const names = ["Kovu","Mika","Sol","Raze","Nori","Jett","Kira","Talon","Aero","Zed","Mako","Lux"];
const roles: Player["role"][] = ["Entry","Lurker","Support","AWPer","IGL"];
const clamp = (value: number) => Math.max(40, Math.min(99, value));
export function createInitialAcademy(season = 1): AcademyState {
  return {
    capacity: 8, intakeSeason: season, coach: null, reputation: 0, eventsPlayed: 0, tournamentWins: 0,
    prospects: names.slice(0, 5).map((name, i) => {
      const base = 54 + ((i * 7 + season * 3) % 13);
      return {
        id: `youth-${season}-${i + 1}`, name, role: roles[(i + season - 1) % roles.length],
        age: 16 + (i % 3), aim: base + (i % 2) * 3, gamesense: base - 2 + (i % 3),
        utility: base - 4 + ((i + 1) % 4), consistency: base - 1 + (i % 4),
        potential: Math.min(98, 76 + ((i * 5 + season * 2) % 19)), scouting: 15,
        focus: "aim", developmentRate: 1 + (i % 3) * 0.25,
      };
    }),
    members: [],
  };
}
export function scoutYouthPlayer(academy: AcademyState, id: string): AcademyState {
  const prospect = academy.prospects.find(player => player.id === id);
  if (!prospect) throw new Error("Prospecto não encontrado.");
  return { ...academy, prospects: academy.prospects.map(player => player.id === id ? { ...player, scouting: Math.min(100, player.scouting + 25) } : player) };
}
export function signYouthPlayer(academy: AcademyState, id: string): AcademyState {
  const prospect = academy.prospects.find(player => player.id === id);
  if (!prospect) throw new Error("Prospecto não encontrado.");
  if (prospect.scouting < 65) throw new Error("É necessário concluir pelo menos 65% do scouting.");
  if (academy.members.length >= academy.capacity) throw new Error("A academia está cheia. Liberta espaço antes de contratar.");
  return { ...academy, prospects: academy.prospects.filter(player => player.id !== id), members: [...academy.members, { ...prospect, focus: "aim" }] };
}
export function setYouthTrainingFocus(academy: AcademyState, id: string, focus: TrainingFocus): AcademyState {
  if (!academy.members.some(player => player.id === id)) throw new Error("Jogador da academia não encontrado.");
  return { ...academy, members: academy.members.map(player => player.id === id ? { ...player, focus } : player) };
}
export function advanceAcademyMonth(academy: AcademyState, seasonEnd = false): { academy: AcademyState; developed: string[] } {
  const prospects = academy.prospects.map(player => ({ ...player, scouting: Math.min(100, player.scouting + 10) }));
  const developed: string[] = [];
  const members = academy.members.map(player => {
    const focus = player.focus;
    const chance = player.developmentRate;
    const gain = chance >= 1.5 || academy.coach ? 2 : 1;
    const shouldGrow = player[focus] < player.potential;
    if (!shouldGrow) return player;
    developed.push(player.id);
    return { ...player, [focus]: Math.min(player.potential, clamp(player[focus] + gain)) };
  });
  const intake = seasonEnd ? createInitialAcademy(academy.intakeSeason + 1) : null;
  const nextMembers = seasonEnd ? members.map(player => ({ ...player, age: player.age + 1 })) : members;
  return { academy: { ...academy, intakeSeason: intake?.intakeSeason ?? academy.intakeSeason, prospects: intake ? [...prospects, ...intake.prospects] : prospects, members: nextMembers }, developed };
}
export function promoteYouthPlayer(academy: AcademyState, state: TransferState, youthId: string, outgoingId: string, salary: number): { academy: AcademyState; state: TransferState } {
  const youth = academy.members.find(player => player.id === youthId);
  const outgoing = state.team.players.find(player => player.id === outgoingId);
  if (!youth || !outgoing) throw new Error("Jogador da academia ou titular não encontrado.");
  if (!Number.isInteger(salary) || salary < 1) throw new Error("Salário inválido.");
  const oldSalary = state.contracts[outgoingId]?.salary ?? 0;
  const monthlyWages = state.finance.monthlyWages - oldSalary + salary;
  if (monthlyWages > state.finance.wageBudget) throw new Error("O orçamento salarial mensal seria ultrapassado.");
  const player: Player = { id: youth.id, name: youth.name, role: youth.role, aim: youth.aim, gamesense: youth.gamesense, utility: youth.utility, consistency: youth.consistency };
  const contracts = { ...state.contracts };
  delete contracts[outgoingId];
  contracts[player.id] = { playerId: player.id, salary, years: 3, signingBonus: 0, monthsRemaining: 36, potential: youth.potential };
  const team: Team = { ...state.team, players: state.team.players.map(member => member.id === outgoingId ? player : member) };
  return {
    academy: { ...academy, members: academy.members.filter(member => member.id !== youthId) },
    state: { ...state, team, contracts, finance: { ...state.finance, monthlyWages } },
  };
}

export function hireAcademyCoach(academy: AcademyState): AcademyState {
  if (academy.coach) throw new Error("A academia já tem um treinador.");
  return { ...academy, coach: { name: "Rui «Tactical» Mendes", salary: 4_000, trainingBonus: 1 } };
}
export type AcademyTournamentResult = { academy: AcademyState; won: boolean; rating: number; prize: number; eventName: string };
export function competeAcademyTournament(academy: AcademyState): AcademyTournamentResult {
  if (academy.members.length < 5) throw new Error("São necessários cinco jogadores na academia para competir.");
  const rating = Math.round(academy.members.reduce((sum, player) => sum + player.aim * .34 + player.gamesense * .28 + player.utility * .16 + player.consistency * .22, 0) / 5 + (academy.coach?.trainingBonus ?? 0) * 2);
  const eventNumber = academy.eventsPlayed + 1;
  const difficulty = 65 + (eventNumber % 4) * 3 + Math.min(academy.reputation, 12);
  const won = rating >= difficulty;
  const prize = won ? 18_000 + Math.max(0, rating - difficulty) * 1_000 : 3_000;
  const members = academy.members.map(player => {
    const focus = player.focus;
    const gain = won && player[focus] < player.potential ? 1 : 0;
    return gain ? { ...player, [focus]: Math.min(player.potential, player[focus] + gain) } : player;
  });
  return {
    academy: { ...academy, members, reputation: Math.max(0, academy.reputation + (won ? 4 : 1)), eventsPlayed: eventNumber, tournamentWins: academy.tournamentWins + (won ? 1 : 0) },
    won, rating, prize, eventName: `Academy Open #${eventNumber}`,
  };
}
