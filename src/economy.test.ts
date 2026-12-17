import { describe, expect, it } from "vitest";
import { lossBonus, planPlayerBuy, planManualPlayerBuy, awardRoundMoney, START_MONEY, MONEY_CAP } from "./economy";
import { starterTeam } from "./engine";

describe("CS2 economy rules", () => {
  it("uses the five-step consecutive loss bonus ladder", () => {
    expect([0, 1, 2, 3, 4, 8].map(lossBonus)).toEqual([1400, 1900, 2400, 2900, 3400, 3400]);
  });

  it("limits a player's cash to the game money cap", () => {
    const player = starterTeam("Test").players[0];
    const result = awardRoundMoney({
      players: [player],
      cash: { [player.id]: MONEY_CAP - 100 },
      winner: true,
      side: "CT",
      lossStreak: 1,
      method: "Eliminação",
    });
    expect(result.cash[player.id]).toBe(MONEY_CAP);
  });

  it("gives a losing team the appropriate loss bonus and steps the counter up", () => {
    const player = starterTeam("Test").players[0];
    const result = awardRoundMoney({
      players: [player],
      cash: { [player.id]: START_MONEY },
      winner: false,
      side: "T",
      lossStreak: 1,
      method: "Eliminação",
    });
    expect(result.cash[player.id]).toBe(2700);
    expect(result.nextLossStreak).toBe(2);
  });

  it("reduces the loss counter by one after a win, rather than resetting it", () => {
    const player = starterTeam("Test").players[0];
    const result = awardRoundMoney({
      players: [player],
      cash: { [player.id]: 1000 },
      winner: true,
      side: "T",
      lossStreak: 4,
      method: "Eliminação",
    });
    expect(result.nextLossStreak).toBe(3);
    expect(result.cash[player.id]).toBe(4250);
  });

  it("never spends more than the player's available cash", () => {
    const player = starterTeam("Test").players[0];
    for (const budget of [0, 400, 800, 1900, 4700, 16000]) {
      const buy = planPlayerBuy(player, budget, "CT", "full");
      expect(buy.spent).toBeLessThanOrEqual(budget);
      expect(buy.spent).toBeGreaterThanOrEqual(0);
    }
  });

  it("builds a full purchase with enough money and buys less on eco", () => {
    const player = starterTeam("Test").players[0];
    const full = planPlayerBuy(player, 16000, "T", "full");
    const eco = planPlayerBuy(player, 16000, "T", "eco");
    expect(full.spent).toBeGreaterThan(eco.spent);
    expect(full.purchases.some(item => item.kind === "weapon")).toBe(true);
  });

  it("supports manual per-player weapon preferences with side restrictions", () => {
    const player = starterTeam("Manual").players[0];
    const terrorist = planManualPlayerBuy(player, 16000, "T", "ak47");
    const counterTerrorist = planManualPlayerBuy(player, 16000, "CT", "ak47");
    expect(terrorist.purchases[0].id).toBe("ak47");
    expect(counterTerrorist.purchases[0].id).toBe("m4");
    expect(counterTerrorist.spent).toBeLessThanOrEqual(16000);
  });

  it("never exceeds the individual budget in manual mode", () => {
    const player = starterTeam("Budget").players[0];
    for (const budget of [0, 400, 800, 1900, 4700, 16000]) {
      const buy = planManualPlayerBuy(player, budget, "CT", "awp");
      expect(buy.spent).toBeLessThanOrEqual(budget);
      expect(buy.spent).toBeGreaterThanOrEqual(0);
    }
  });
  it("uses a Desert Eagle for an eco buy when the player can afford it", () => {
    const player = starterTeam("Eco test").players[0];
    const deagleEco = planPlayerBuy(player, 800, "T", "eco");
    expect(deagleEco.purchases.map(item => item.id)).toEqual(["deagle"]);
    expect(deagleEco.spent).toBe(700);
    const lowEco = planPlayerBuy(player, 650, "T", "eco");
    expect(lowEco.purchases.map(item => item.id)).toEqual(["kevlar"]);
    expect(lowEco.spent).toBe(650);
    const poorEco = planPlayerBuy(player, 600, "T", "eco");
    expect(poorEco.purchases).toHaveLength(0);
  });

});
