import { describe, expect, it } from "vitest";
import { starterTeam } from "./engine";
import { advanceCareerMonth, createInitialTransferState, renewContract } from "./transfers";
import { parseCareer, serializeCareer, type CareerSave } from "./career";
import { createInitialAcademy } from "./youth";

describe("career progression", () => {
  it("charges monthly wages and advances the calendar", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const result = advanceCareerMonth(state, { season: 1, month: 4 });
    expect(result.clock).toEqual({ season: 1, month: 5 });
    expect(result.state.finance.operatingCash).toBe(state.finance.operatingCash - state.finance.monthlyWages);
    expect(result.state.contracts[state.team.players[0].id].monthsRemaining).toBe(state.contracts[state.team.players[0].id].monthsRemaining - 1);
  });

  it("starts a new season and develops players towards their potential", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const id = state.team.players[0].id;
    const before = state.team.players[0];
    const result = advanceCareerMonth(state, { season: 1, month: 12 });
    expect(result.clock).toEqual({ season: 2, month: 1 });
    expect(result.developed).toContain(id);
    expect(result.state.team.players[0]).not.toEqual(before);
  });

  it("renews a contract and respects wage and signing bonus budgets", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const player = state.team.players[0];
    const old = state.contracts[player.id];
    const renewed = renewContract(state, player.id, old.salary + 500, 3);
    expect(renewed.contracts[player.id].monthsRemaining).toBe(36);
    expect(renewed.contracts[player.id].salary).toBe(old.salary + 500);
    expect(renewed.finance.monthlyWages).toBe(state.finance.monthlyWages + 500);
    expect(renewed.finance.transferBudget).toBe(state.finance.transferBudget - Math.round((old.salary + 500) * 1.5));
  });

  it("rejects salary renewals that exceed the wage budget", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    expect(() => renewContract(state, state.team.players[0].id, 100_000, 2)).toThrow("massa salarial");
  });

  it("round-trips a career save and rejects corrupt data", () => {
    const transferState = createInitialTransferState(starterTeam("Atlantic Five"));
    const save: CareerSave = {
      schema: 2, academy: createInitialAcademy(), savedAt: "2026-01-01T00:00:00.000Z", home: transferState.team, transferState,
      history: [], result: null, map: "Mirage", buyStrategy: "balanced",
      manualLoadout: {}, clock: { season: 1, month: 1 },
    };
    expect(parseCareer(serializeCareer(save))?.transferState.team.name).toBe("Atlantic Five");
    const legacy = JSON.parse(serializeCareer(save)) as Record<string, unknown>;
    legacy.schema = 1; delete legacy.academy;
    const migrated = parseCareer(JSON.stringify(legacy));
    expect(migrated?.schema).toBe(2);
    expect(migrated?.academy.prospects.length).toBe(5);
    legacy.schema = 2; legacy.academy = { prospects: "invalid", members: [], capacity: 8 };
    expect(parseCareer(JSON.stringify(legacy))).toBeNull();
    expect(parseCareer("{broken")).toBeNull();
    expect(parseCareer(null)).toBeNull();
  });
});
