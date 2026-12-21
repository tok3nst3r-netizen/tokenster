import type { Player } from "./engine";
import { BUY_ITEMS, type PlayerBuy } from "./economy";

export type PlayerInventory = {
  weapon: string | null;
  armor: string | null;
  utility: string[];
};

export type InventoryResolution = {
  inventory: Record<string, PlayerInventory>;
  droppedWeapons: string[];
  pickedUp: Record<string, string>;
};

/** Conta apenas armas inimigas que a equipa pode efetivamente recolher depois de distribuir as armas dos próprios colegas eliminados. */
export function countRecoverableEnemyWeapons(
  homePlayers: Player[],
  homeInventory: Record<string, PlayerInventory>,
  homeAliveIds: string[],
  awayPlayers: Player[],
  awayInventory: Record<string, PlayerInventory>,
  awayAliveIds: string[],
): number {
  const homeAlive = new Set(homeAliveIds);
  const awayAlive = new Set(awayAliveIds);
  const homeUnarmedSurvivors = homePlayers.filter(player =>
    homeAlive.has(player.id) && !(homeInventory[player.id] ?? emptyInventory()).weapon
  ).length;
  const homeOwnWeaponDrops = homePlayers.filter(player =>
    !homeAlive.has(player.id) && !!(homeInventory[player.id] ?? emptyInventory()).weapon
  ).length;
  const remainingPickupSlots = Math.max(0, homeUnarmedSurvivors - homeOwnWeaponDrops);
  const enemyWeaponDrops = awayPlayers.filter(player =>
    !awayAlive.has(player.id) && !!(awayInventory[player.id] ?? emptyInventory()).weapon
  ).length;
  return Math.min(remainingPickupSlots, enemyWeaponDrops);
}

export const emptyInventory = (): PlayerInventory => ({ weapon: null, armor: null, utility: [] });

/** Remove compras redundantes quando o jogador já transporta arma/armadura. */
export function applyCarriedEquipment(
  buys: PlayerBuy[],
  inventory: Record<string, PlayerInventory>,
): PlayerBuy[] {
  return buys.map((buy) => {
    const carried = inventory[buy.playerId] ?? emptyInventory();
    const purchases = buy.purchases.filter((item) => {
      if (item.kind === "weapon" && carried.weapon) return false;
      if (item.kind === "armor" && carried.armor) return false;
      return true;
    });
    const weapon = purchases.find((item) => item.kind === "weapon");
    const armor = purchases.find((item) => item.kind === "armor");
    const carriedWeaponPower = BUY_ITEMS.find((item) => item.id === carried.weapon && item.kind === "weapon")?.power ?? 30;
    const carriedArmorPower = BUY_ITEMS.find((item) => item.id === carried.armor && item.kind === "armor")?.power ?? 0;
    const utilityPower = purchases.filter((item) => item.kind === "utility" || item.kind === "kit")
      .reduce((sum, item) => sum + item.power, 0);
    return {
      ...buy,
      purchases,
      spent: purchases.reduce((sum, item) => sum + item.price, 0),
      armor: carried.armor ? carriedArmorPower : (armor?.power ?? 0),
      weaponPower: (carried.weapon ? carriedWeaponPower : (weapon?.power ?? 30)) + (carried.armor ? carriedArmorPower : (armor?.power ?? 0)) + utilityPower,
    };
  });
}

/** Sobreviventes mantêm equipamento; armas dos eliminados podem ser recolhidas por colegas sem arma. */
export function resolveRoundInventory(
  players: Player[],
  current: Record<string, PlayerInventory>,
  aliveIds: string[],
): InventoryResolution {
  const alive = new Set(aliveIds);
  const next: Record<string, PlayerInventory> = {};
  const droppedWeapons: string[] = [];
  for (const player of players) {
    const carried = current[player.id] ?? emptyInventory();
    if (alive.has(player.id)) {
      next[player.id] = { ...carried, utility: [] };
    } else {
      if (carried.weapon) droppedWeapons.push(carried.weapon);
      next[player.id] = emptyInventory();
    }
  }
  const pickedUp: Record<string, string> = {};
  const recipients = players.filter((player) => alive.has(player.id) && !next[player.id].weapon);
  for (const recipient of recipients) {
    const weapon = droppedWeapons.shift();
    if (!weapon) break;
    next[recipient.id] = { ...next[recipient.id], weapon };
    pickedUp[recipient.id] = weapon;
  }
  return { inventory: next, droppedWeapons, pickedUp };
}

export function resetInventory(players: Player[]): Record<string, PlayerInventory> {
  return Object.fromEntries(players.map((player) => [player.id, emptyInventory()]));
}
