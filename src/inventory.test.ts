import { describe, expect, it } from "vitest";
import { applyCarriedEquipment, countRecoverableEnemyWeapons, emptyInventory, resolveRoundInventory, resetInventory } from "./inventory";
import { starterTeam } from "./engine";
import { planTeamBuy } from "./economy";

describe("persistent player inventory", () => {
  it("counts only enemy weapons that fit after own surviving teammates recover their drops", () => {
    const home = starterTeam("Home recovery");
    const away = starterTeam("Away recovery");
    const homeState = resetInventory(home.players);
    const awayState = resetInventory(away.players);
    homeState[home.players[0].id] = { weapon: "m4", armor: null, utility: [] };
    homeState[home.players[1].id] = { weapon: "ak47", armor: null, utility: [] };
    homeState[home.players[2].id] = { weapon: null, armor: null, utility: [] };
    awayState[away.players[0].id] = { weapon: "awp", armor: null, utility: [] };
    awayState[away.players[1].id] = { weapon: "ak47", armor: null, utility: [] };
    const homeAlive = [home.players[0].id, home.players[2].id];
    const awayAlive = [away.players[2].id];
    // O drop do colega elimina o único espaço de recolha do sobrevivente sem arma.
    expect(countRecoverableEnemyWeapons(home.players, homeState, homeAlive, away.players, awayState, awayAlive)).toBe(0);
    // Com mais um sobrevivente desarmado, uma arma inimiga passa a ser recuperável.
    const expandedHomeAlive = [...homeAlive, home.players[3].id];
    expect(countRecoverableEnemyWeapons(home.players, homeState, expandedHomeAlive, away.players, awayState, awayAlive)).toBe(1);
  });

  it("keeps weapon and armor for survivors and clears utility", () => {
    const team = starterTeam("Alpha");
    const state = resetInventory(team.players);
    state[team.players[0].id] = { weapon: "ak47", armor: "helmet", utility: ["smoke"] };
    const result = resolveRoundInventory(team.players, state, [team.players[0].id]);
    expect(result.inventory[team.players[0].id]).toEqual({ weapon: "ak47", armor: "helmet", utility: [] });
  });

  it("drops equipment on death and lets an unarmed survivor pick up a weapon", () => {
    const team = starterTeam("Bravo");
    const state = resetInventory(team.players);
    state[team.players[0].id] = { weapon: "awp", armor: "kevlar", utility: [] };
    const result = resolveRoundInventory(team.players, state, [team.players[1].id]);
    expect(result.inventory[team.players[0].id]).toEqual(emptyInventory());
    expect(result.inventory[team.players[1].id].weapon).toBe("awp");
    expect(result.pickedUp[team.players[1].id]).toBe("awp");
  });

  it("does not replace a surviving player's primary weapon", () => {
    const team = starterTeam("Charlie");
    const state = resetInventory(team.players);
    state[team.players[0].id] = { weapon: "m4", armor: null, utility: [] };
    state[team.players[1].id] = { weapon: "awp", armor: null, utility: [] };
    const result = resolveRoundInventory(team.players, state, [team.players[0].id, team.players[1].id]);
    expect(result.inventory[team.players[0].id].weapon).toBe("m4");
    expect(result.inventory[team.players[1].id].weapon).toBe("awp");
    expect(result.droppedWeapons).toEqual([]);
  });

  it("does not rebuy a carried primary weapon or armor", () => {
    const team = starterTeam("Delta");
    const buy = planTeamBuy([team.players[0]], { [team.players[0].id]: 16000 }, "T", "full");
    const inventory = { [team.players[0].id]: { weapon: "ak47", armor: "helmet", utility: [] } };
    const adjusted = applyCarriedEquipment(buy.players, inventory)[0];
    expect(adjusted.purchases.some(item => item.kind === "weapon" || item.kind === "armor")).toBe(false);
    expect(adjusted.spent).toBeLessThan(buy.players[0].spent);
  });

  it("preserves the real power of a carried AWP instead of assigning a generic rifle value", () => {
    const team = starterTeam("Echo");
    const player = team.players[0];
    const buy = planTeamBuy([player], { [player.id]: 16000 }, "T", "full");
    const inventory = { [player.id]: { weapon: "awp", armor: null, utility: [] } };
    const adjusted = applyCarriedEquipment(buy.players, inventory)[0];
    expect(adjusted.purchases.some(item => item.kind === "weapon")).toBe(false);
    expect(adjusted.weaponPower).toBe(100 + 14 + 18);
  });

  it("uses the actual carried armor value when retaining kevlar", () => {
    const team = starterTeam("Foxtrot");
    const player = team.players[0];
    const buy = planTeamBuy([player], { [player.id]: 16000 }, "T", "full");
    const inventory = { [player.id]: { weapon: "deagle", armor: "kevlar", utility: [] } };
    const adjusted = applyCarriedEquipment(buy.players, inventory)[0];
    expect(adjusted.purchases.some(item => item.kind === "weapon" || item.kind === "armor")).toBe(false);
    expect(adjusted.armor).toBe(8);
    expect(adjusted.weaponPower).toBe(58 + 8 + 18);
  });
});
