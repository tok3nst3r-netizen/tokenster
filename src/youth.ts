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
};
const names = ["Kovu","Mika","Sol","Raze","Nori","Jett","Kira","Talon","Aero","Zed","Mako","Lux"];
const roles: Player["role"][] = ["Entry","Lurker","Support","AWPer","IGL"];
const clamp = (value: number) => Math.max(40, Math.min(99, value));
export function createInitialAcademy(season = 1): AcademyState {
  return {
    capacity: 8, intakeSeason: season,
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
    const gain = Math.floor(chance);
    const fractionalGain = chance - gain;
    const shouldGrow = player[focus] < player.potential && (gain > 0 || fractionalGain >= 0.25);
    if (!shouldGrow) return player;
    developed.push(player.id);
    return { ...player, [focus]: clamp(player[focus] + Math.max(1, gain)) };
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
