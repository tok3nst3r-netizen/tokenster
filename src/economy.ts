import type { Player, Side } from "./engine";

export type BuyStrategy = "balanced" | "full" | "force" | "eco" | "full-eco" | "manual";
export type BuyItem = { id: string; label: string; price: number; power: number; kind: "weapon" | "armor" | "utility" | "kit" };
export type PlayerBuy = { playerId: string; playerName: string; purchases: BuyItem[]; spent: number; weaponPower: number; armor: number };
export type TeamBuy = { players: PlayerBuy[]; spent: number; averagePower: number };

export const BUY_ITEMS: BuyItem[] = [
  { id: "ak47", label: "AK-47", price: 2700, power: 94, kind: "weapon" },
  { id: "m4", label: "M4A4 / M4A1-S", price: 2900, power: 92, kind: "weapon" },
  { id: "awp", label: "AWP", price: 4750, power: 100, kind: "weapon" },
  { id: "galil", label: "Galil AR", price: 1800, power: 78, kind: "weapon" },
  { id: "famas", label: "FAMAS", price: 1950, power: 77, kind: "weapon" },
  { id: "smg", label: "MP9 / MAC-10", price: 1250, power: 65, kind: "weapon" },
  { id: "deagle", label: "Desert Eagle", price: 700, power: 58, kind: "weapon" },
  { id: "kevlar", label: "Colete", price: 650, power: 8, kind: "armor" },
  { id: "helmet", label: "Colete + capacete", price: 1000, power: 14, kind: "armor" },
  { id: "kit", label: "Kit de desativação", price: 400, power: 5, kind: "kit" },
  { id: "smoke", label: "Granada de fumo", price: 300, power: 5, kind: "utility" },
  { id: "flash", label: "Flashbang", price: 200, power: 4, kind: "utility" },
  { id: "he", label: "Granada HE", price: 300, power: 4, kind: "utility" },
  { id: "fire", label: "Molotov / incendiária", price: 400, power: 5, kind: "utility" },
];

export const LOSS_BONUS = [1400, 1900, 2400, 2900, 3400] as const;
export const MONEY_CAP = 16000;
export const START_MONEY = 800;

export function lossBonus(lossStreak: number): number {
  return LOSS_BONUS[Math.max(0, Math.min(4, Math.floor(lossStreak)))];
}

export function weaponKillReward(weaponId: string): number {
  if (weaponId === "awp") return 100;
  if (weaponId === "smg") return 600;
  if (weaponId === "deagle") return 300;
  return 300;
}

function purchase(items: BuyItem[], itemId: string, cash: number): number {
  const item = BUY_ITEMS.find(item => item.id === itemId);
  if (!item || cash < item.price) return cash;
  items.push(item);
  return cash - item.price;
}

export function planPlayerBuy(
  player: Player,
  cash: number,
  side: Side,
  strategy: BuyStrategy,
): PlayerBuy {
  const purchases: BuyItem[] = [];
  let remaining = Math.min(MONEY_CAP, Math.max(0, cash));
  const isCT = side === "CT";
  const add = (id: string) => { remaining = purchase(purchases, id, remaining); };

  if (strategy === "full-eco") {
    // Full eco: não comprar qualquer equipamento nesta ronda.
  } else if (strategy === "eco") {
    if (remaining >= 700) add("deagle");
    else if (remaining >= 650) add("kevlar");
  } else {
    if (strategy === "full") {
      add("helmet");
      add(isCT ? "m4" : "ak47");
      if (isCT) add("kit");
      add("smoke");
      add("flash");
      add("flash");
      add(isCT ? "fire" : "fire");
    } else {
      if (remaining >= 1000) add("helmet");
      else if (remaining >= 650) add("kevlar");
      if (player.role === "AWPer" && remaining >= 4750) add("awp");
      else if (remaining >= (isCT ? 2900 : 2700)) add(isCT ? "m4" : "ak47");
      else if (remaining >= (isCT ? 1950 : 1800)) add(isCT ? "famas" : "galil");
      else if (remaining >= 1250) add("smg");
      else if (remaining >= 700) add("deagle");
      if (isCT && remaining >= 400) add("kit");
      if (remaining >= 300) add("smoke");
      if (remaining >= 200) add("flash");
      if (remaining >= 300) add("he");
    }
    if (strategy === "force" && remaining >= 700) add("deagle");
  }

  const weapon = purchases.find(item => item.kind === "weapon");
  const armor = purchases.find(item => item.kind === "armor")?.power ?? 0;
  const utilityPower = purchases.filter(item => item.kind === "utility" || item.kind === "kit").reduce((n, item) => n + item.power, 0);
  return {
    playerId: player.id,
    playerName: player.name,
    purchases,
    spent: purchases.reduce((n, item) => n + item.price, 0),
    weaponPower: (weapon?.power ?? 30) + armor + utilityPower,
    armor,
  };
}

export function planManualPlayerBuy(player: Player, cash: number, side: Side, preferredWeapon: string): PlayerBuy {
  const purchases: BuyItem[] = [];
  let remaining = Math.min(MONEY_CAP, Math.max(0, cash));
  const isCT = side === "CT";
  const allowed: Record<string, boolean> = {
    ak47: !isCT, m4: isCT, awp: true, galil: !isCT, famas: isCT,
    smg: true, deagle: true,
  };
  const preferred = allowed[preferredWeapon] ? preferredWeapon : (isCT ? "m4" : "ak47");
  const add = (id: string) => { remaining = purchase(purchases, id, remaining); };
  add(preferred);
  if (remaining >= 1000) add("helmet");
  else if (remaining >= 650) add("kevlar");
  if (isCT && remaining >= 400) add("kit");
  if (remaining >= 300) add("smoke");
  if (remaining >= 200) add("flash");
  if (remaining >= 300) add("he");
  const weapon = purchases.find(item => item.kind === "weapon");
  const armor = purchases.find(item => item.kind === "armor")?.power ?? 0;
  const utilityPower = purchases.filter(item => item.kind === "utility" || item.kind === "kit").reduce((n, item) => n + item.power, 0);
  return {
    playerId: player.id, playerName: player.name, purchases,
    spent: purchases.reduce((n, item) => n + item.price, 0),
    weaponPower: (weapon?.power ?? 30) + armor + utilityPower, armor,
  };
}

export function planManualTeamBuy(
  players: Player[], cash: Record<string, number>, side: Side, loadout: Record<string, string>,
): TeamBuy {
  const buys = players.map(player => planManualPlayerBuy(player, cash[player.id] ?? START_MONEY, side, loadout[player.id] ?? "ak47"));
  return {
    players: buys,
    spent: buys.reduce((n, buy) => n + buy.spent, 0),
    averagePower: buys.reduce((n, buy) => n + buy.weaponPower, 0) / Math.max(1, buys.length),
  };
}

export function planTeamBuy(players: Player[], cash: Record<string, number>, side: Side, strategy: BuyStrategy): TeamBuy {
  const buys = players.map(player => planPlayerBuy(player, cash[player.id] ?? START_MONEY, side, strategy));
  return {
    players: buys,
    spent: buys.reduce((n, buy) => n + buy.spent, 0),
    averagePower: buys.reduce((n, buy) => n + buy.weaponPower, 0) / Math.max(1, buys.length),
  };
}

export function awardRoundMoney(args: {
  players: Player[];
  cash: Record<string, number>;
  winner: boolean;
  side: Side;
  lossStreak: number;
  method: string;
  killsAgainst?: number;
  planted?: boolean;
  planterId?: string;
  defuserId?: string;
  individualBonuses?: Record<string, number>;
}): { cash: Record<string, number>; nextLossStreak: number; awards: Record<string, number> } {
  const nextCash = { ...args.cash };
  const awards: Record<string, number> = {};
  const lossAward = lossBonus(args.lossStreak);
  for (const player of args.players) {
    let amount = args.winner
      ? (args.method === "Explosão da bomba" || args.method === "Desativação" ? 3500 : 3250)
      : lossAward;
    if (args.winner && args.side === "CT") amount += (args.killsAgainst ?? 0) * 50;
    if (!args.winner && args.side === "T" && args.planted) amount += 600;
    if (player.id === args.planterId || player.id === args.defuserId) amount += 300;
    amount += args.individualBonuses?.[player.id] ?? 0;
    awards[player.id] = amount;
    nextCash[player.id] = Math.min(MONEY_CAP, (nextCash[player.id] ?? START_MONEY) + amount);
  }
  return {
    cash: nextCash,
    nextLossStreak: args.winner ? Math.max(0, args.lossStreak - 1) : Math.min(4, args.lossStreak + 1),
    awards,
  };
}
