import type { Player, Team } from "./engine";

export type Contract = { playerId: string; salary: number; years: number; signingBonus: number };
export type MarketPlayer = Player & { value: number; askingSalary: number; contractYears: number; potential: number };
export type ClubFinance = { transferBudget: number; wageBudget: number; monthlyWages: number };
export type TransferState = { team: Team; finance: ClubFinance; contracts: Record<string, Contract>; market: MarketPlayer[] };
export type TransferResult = { state: TransferState; outgoing: Player; incoming: MarketPlayer; fee: number; monthlyWages: number };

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

export function estimatePlayerValue(player: Pick<Player,"aim"|"gamesense"|"utility"|"consistency">, age = 22): number {
  const overall = playerOverall(player);
  const ageFactor = age <= 20 ? 1.28 : age <= 23 ? 1.15 : age <= 26 ? 1 : .82;
  return Math.round((18_000 + Math.max(0, overall - 65) ** 2 * 1_250) * ageFactor / 1_000) * 1_000;
}

export function createTransferMarket(): MarketPlayer[] {
  return prospects.map(([name, role, aim, gamesense, utility, consistency, age], index) => {
    const player: MarketPlayer = {
      id: `market-${index + 1}`, name, role, aim, gamesense, utility, consistency,
      value: estimatePlayerValue({ aim, gamesense, utility, consistency }, age),
      askingSalary: Math.round((playerOverall({ aim, gamesense, utility, consistency }) * 115 + 1_500) / 100) * 100,
      contractYears: 2 + index % 3, potential: Math.min(99, playerOverall({ aim, gamesense, utility, consistency }) + (age <= 21 ? 9 : age <= 24 ? 5 : 2)),
    };
    return player;
  });
}

export function createInitialTransferState(team: Team): TransferState {
  const contracts = Object.fromEntries(team.players.map((player, index) => {
    const salary = Math.round((playerOverall(player) * 105 + 1_200) / 100) * 100;
    return [player.id, { playerId: player.id, salary, years: 2 + index % 2, signingBonus: 0 } satisfies Contract];
  }));
  return {
    team,
    finance: { transferBudget: 325_000, wageBudget: 90_000, monthlyWages: Object.values(contracts).reduce((sum, contract) => sum + contract.salary, 0) },
    contracts,
    market: createTransferMarket(),
  };
}

export function negotiateTransfer(
  state: TransferState,
  marketPlayerId: string,
  outgoingPlayerId: string,
  offeredSalary: number,
  contractYears: number,
): TransferResult {
  const incoming = state.market.find(player => player.id === marketPlayerId);
  const outgoing = state.team.players.find(player => player.id === outgoingPlayerId);
  if (!incoming || !outgoing) throw new Error("Jogador ou alvo de transferência não encontrado.");
  if (state.team.players.length !== 5) throw new Error("O plantel tem de manter cinco titulares.");
  if (!Number.isInteger(offeredSalary) || offeredSalary < incoming.askingSalary) throw new Error("A proposta salarial está abaixo das exigências do jogador.");
  if (!Number.isInteger(contractYears) || contractYears < 1 || contractYears > 5) throw new Error("A duração do contrato tem de ser entre 1 e 5 anos.");
  const fee = incoming.value;
  if (fee > state.finance.transferBudget) throw new Error("Orçamento de transferências insuficiente.");
  const currentOutgoingSalary = state.contracts[outgoing.id]?.salary ?? 0;
  const monthlyWages = state.finance.monthlyWages - currentOutgoingSalary + offeredSalary;
  if (monthlyWages > state.finance.wageBudget) throw new Error("O orçamento salarial mensal seria ultrapassado.");
  const player: Player = { id: incoming.id, name: incoming.name, role: incoming.role, aim: incoming.aim, gamesense: incoming.gamesense, utility: incoming.utility, consistency: incoming.consistency };
  const contracts = { ...state.contracts };
  delete contracts[outgoing.id];
  contracts[player.id] = { playerId: player.id, salary: offeredSalary, years: contractYears, signingBonus: 0 };
  const next: TransferState = {
    team: { ...state.team, players: state.team.players.map(member => member.id === outgoing.id ? player : member) },
    finance: { ...state.finance, transferBudget: state.finance.transferBudget - fee, monthlyWages },
    contracts,
    market: state.market.filter(member => member.id !== incoming.id),
  };
  return { state: next, outgoing, incoming, fee, monthlyWages };
}
