import { describe, expect, it } from "vitest";
import { applyCarriedEquipment, emptyInventory, resolveRoundInventory, resetInventory } from "./inventory";
import { starterTeam } from "./engine";
import { planTeamBuy } from "./economy";

describe("persistent player inventory", () => {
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
});
