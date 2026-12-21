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

  it("charges recurring academy staff costs and protects operating cash", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const staffCost = 4_000;
    const result = advanceCareerMonth(state, { season: 1, month: 4 }, staffCost);
    expect(result.wagesPaid).toBe(state.finance.monthlyWages);
    expect(result.additionalMonthlyCosts).toBe(staffCost);
    expect(result.totalMonthlyCosts).toBe(state.finance.monthlyWages + staffCost);
    expect(result.state.finance.operatingCash).toBe(state.finance.operatingCash - result.totalMonthlyCosts);
    const lowCash = { ...state, finance: { ...state.finance, operatingCash: state.finance.monthlyWages + staffCost - 1 } };
    expect(() => advanceCareerMonth(lowCash, { season: 1, month: 4 }, staffCost)).toThrow(/custos fixos/);
    expect(() => advanceCareerMonth(state, { season: 1, month: 4 }, -1)).toThrow(/inválidos/);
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

  it("rejects invalid renewal terms and missing player contracts", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const player = state.team.players[0];
    const current = state.contracts[player.id];
    expect(() => renewContract(state, player.id, Math.floor(current.salary * 0.89), 2)).toThrow("demasiado baixa");
    expect(() => renewContract(state, player.id, current.salary, 0)).toThrow("entre 1 e 5 anos");
    expect(() => renewContract(state, "missing-player", 10_000, 2)).toThrow("não encontrado");
  });

  it("does not mutate finances when a renewal signing bonus is unaffordable", () => {
    const initial = createInitialTransferState(starterTeam("Atlantic Five"));
    const state = { ...initial, finance: { ...initial.finance, transferBudget: 100 } };
    const player = state.team.players[0];
    const before = { ...state.finance };
    expect(() => renewContract(state, player.id, state.contracts[player.id].salary + 500, 2)).toThrow("Orçamento insuficiente");
    expect(state.finance).toEqual(before);
    expect(initial.finance.transferBudget).toBeGreaterThan(100);
  });

  it("allows a player at contract expiry to renew before continuing the career", () => {
    const initial = createInitialTransferState(starterTeam("Atlantic Five"));
    const player = initial.team.players[0];
    const state = { ...initial, contracts: { ...initial.contracts, [player.id]: { ...initial.contracts[player.id], monthsRemaining: 0 } } };
    const renewed = renewContract(state, player.id, state.contracts[player.id].salary, 2);
    expect(renewed.contracts[player.id].monthsRemaining).toBe(24);
    expect(renewed.contracts[player.id].salary).toBe(state.contracts[player.id].salary);
  });

  it("keeps every academy graduate in the free-agent market across annual refreshes", () => {
    const initial = createInitialTransferState(starterTeam("Atlantic Five"));
    const alumni = Array.from({ length: 31 }, (_, index) => ({
      ...initial.market[0],
      id: `graduate-${index}`,
      alumniId: `graduate-${index}`,
      freeAgent: true,
      age: 30,
      value: 0,
    }));
    const crowded = { ...initial, market: [...initial.market, ...alumni] };
    const advanced = advanceCareerMonth(crowded, { season: 1, month: 12 });
    const retained = advanced.state.market.filter(player => player.alumniId);
    expect(retained).toHaveLength(31);
    expect(retained.every(player => player.age === 31)).toBe(true);
    expect(advanced.state.market.some(player => player.alumniId === "graduate-30")).toBe(true);
  });

  it("round-trips a career save and rejects corrupt data", () => {
    const baseTransferState = createInitialTransferState(starterTeam("Atlantic Five"));
    const transferState = { ...baseTransferState, regionalSeason: 1, regionalSeasonResults: [
      { region: "Iberia" as const, rating: 64, wins: 7, draws: 1, losses: 2, points: 22, slots: 3, influenceChange: 3 },
      { region: "South America" as const, rating: 60, wins: 6, draws: 1, losses: 3, points: 19, slots: 3, influenceChange: 2 },
      { region: "Nordics" as const, rating: 54, wins: 5, draws: 1, losses: 4, points: 16, slots: 2, influenceChange: 2 },
      { region: "Central Europe" as const, rating: 50, wins: 4, draws: 1, losses: 5, points: 13, slots: 2, influenceChange: 0 },
      { region: "Eastern Europe" as const, rating: 45, wins: 3, draws: 1, losses: 6, points: 10, slots: 2, influenceChange: 0 },
    ] };
    const initialAcademy = createInitialAcademy();
    const linkedProspect = initialAcademy.prospects[0];
    const academy = { ...initialAcademy, prospects: initialAcademy.prospects.slice(1), members: [{ ...linkedProspect, id: "signed-prospect", scoutingAffiliationTeam: "Nexus Academy", affiliationTeam: "Atlantic Five Academy" }] };
    const save: CareerSave = {
      schema: 2, academy, savedAt: "2026-01-01T00:00:00.000Z", home: transferState.team, transferState,
      history: [], result: null, map: "Mirage", matchCompetition: "international", buyStrategy: "balanced",
      manualLoadout: {}, clock: { season: 1, month: 1 }, conversationHistory: { "prospect-1": "TU: Olá\\nNyx: Vamos conversar." },
    };
    expect(parseCareer(serializeCareer(save))?.transferState.team.name).toBe("Atlantic Five");
    expect(parseCareer(serializeCareer(save))?.matchCompetition).toBe("international");
    expect(parseCareer(serializeCareer(save))?.transferState.regionalSeasonResults?.reduce((sum, item) => sum + item.slots, 0)).toBe(12);
    expect(parseCareer(serializeCareer(save))?.academy.members[0].scoutingAffiliationTeam).toBe("Nexus Academy");
    expect(parseCareer(serializeCareer(save))?.conversationHistory?.["prospect-1"]).toContain("Vamos conversar");
    const provenanceSave = JSON.parse(serializeCareer(save));
    provenanceSave.transferState.market[0].affiliationTeam = "Nexus Academy";
    provenanceSave.transferState.market[0].discoveryMode = "FACEIT";
    expect(parseCareer(JSON.stringify(provenanceSave))?.transferState.market[0]).toMatchObject({ affiliationTeam: "Nexus Academy", discoveryMode: "FACEIT" });
    provenanceSave.transferState.market[0].discoveryMode = "Unknown";
    expect(parseCareer(JSON.stringify(provenanceSave))).toBeNull();
    provenanceSave.transferState.market[0].discoveryMode = "FACEIT";
    provenanceSave.transferState.market[0].academyGraduate = "yes";
    expect(parseCareer(JSON.stringify(provenanceSave))).toBeNull();
    const invalidConversation = { ...JSON.parse(serializeCareer(save)), conversationHistory: { "prospect-1": "x".repeat(12001) } };
    expect(parseCareer(JSON.stringify(invalidConversation))).toBeNull();
    const legacy = JSON.parse(serializeCareer(save)) as Record<string, unknown>;
    legacy.schema = 1; delete legacy.academy;
    const migrated = parseCareer(JSON.stringify(legacy));
    expect(migrated?.schema).toBe(2);
    expect(migrated?.academy.prospects.length).toBe(5);
    const invalidMonth = { ...JSON.parse(serializeCareer(save)), clock: { season: 1, month: 13 } };
    const invalidSeason = { ...JSON.parse(serializeCareer(save)), clock: { season: 0, month: 1 } };
    expect(parseCareer(JSON.stringify(invalidMonth))).toBeNull();
    expect(parseCareer(JSON.stringify(invalidSeason))).toBeNull();
    const invalidFinance = { ...JSON.parse(serializeCareer(save)), transferState: { ...transferState, finance: { ...transferState.finance, operatingCash: -1 } } };
    const invalidContract = { ...JSON.parse(serializeCareer(save)), transferState: { ...transferState, contracts: { ...transferState.contracts, [transferState.team.players[0].id]: { ...transferState.contracts[transferState.team.players[0].id], salary: Number.NaN } } } };
    const invalidStrategy = { ...JSON.parse(serializeCareer(save)), buyStrategy: "unknown" };
    const invalidMatchCompetition = { ...JSON.parse(serializeCareer(save)), matchCompetition: "world-final" };
    const expiredNegativeContract = { ...JSON.parse(serializeCareer(save)), transferState: { ...transferState, contracts: { ...transferState.contracts, [transferState.team.players[0].id]: { ...transferState.contracts[transferState.team.players[0].id], monthsRemaining: -1 } } } };
    const zeroSalaryContract = { ...JSON.parse(serializeCareer(save)), transferState: { ...transferState, contracts: { ...transferState.contracts, [transferState.team.players[0].id]: { ...transferState.contracts[transferState.team.players[0].id], salary: 0 } } } };
    expect(parseCareer(JSON.stringify(invalidFinance))).toBeNull();
    expect(parseCareer(JSON.stringify(invalidContract))).toBeNull();
    expect(parseCareer(JSON.stringify(invalidStrategy))).toBeNull();
    expect(parseCareer(JSON.stringify(invalidMatchCompetition))).toBeNull();
    expect(parseCareer(JSON.stringify(expiredNegativeContract))).toBeNull();
    expect(parseCareer(JSON.stringify(zeroSalaryContract))).toBeNull();
    legacy.schema = 2; legacy.academy = { prospects: "invalid", members: [], capacity: 8 };
    expect(parseCareer(JSON.stringify(legacy))).toBeNull();
    const invalidScoutingAffiliation = JSON.parse(serializeCareer(save));
    invalidScoutingAffiliation.academy.members[0].scoutingAffiliationTeam = 42;
    expect(parseCareer(JSON.stringify(invalidScoutingAffiliation))).toBeNull();
    const malformedAcademyPlayer = JSON.parse(serializeCareer(save));
    malformedAcademyPlayer.academy.prospects[0].aim = "excellent";
    expect(parseCareer(JSON.stringify(malformedAcademyPlayer))).toBeNull();
    const overAgeProspect = JSON.parse(serializeCareer(save));
    overAgeProspect.academy.prospects[0].age = 17;
    expect(parseCareer(JSON.stringify(overAgeProspect))).toBeNull();
    const duplicateAcademyPlayer = JSON.parse(serializeCareer(save));
    duplicateAcademyPlayer.academy.members.push({ ...duplicateAcademyPlayer.academy.prospects[0] });
    expect(parseCareer(JSON.stringify(duplicateAcademyPlayer))).toBeNull();
    const invalidTrainingFocus = JSON.parse(serializeCareer(save));
    invalidTrainingFocus.academy.members.push({ ...invalidTrainingFocus.academy.prospects[0], id: "academy-member-test" });
    invalidTrainingFocus.academy.members[0].focus = "unlimited";
    expect(parseCareer(JSON.stringify(invalidTrainingFocus))).toBeNull();

    const invalidMarket = JSON.parse(serializeCareer(save));
    invalidMarket.transferState.market[0].askingSalary = -1;
    expect(parseCareer(JSON.stringify(invalidMarket))).toBeNull();
    const duplicateMarketPlayer = JSON.parse(serializeCareer(save));
    duplicateMarketPlayer.transferState.market[1].id = duplicateMarketPlayer.transferState.market[0].id;
    expect(parseCareer(JSON.stringify(duplicateMarketPlayer))).toBeNull();
    const missingStarterContract = JSON.parse(serializeCareer(save));
    delete missingStarterContract.transferState.contracts[missingStarterContract.home.players[0].id];
    expect(parseCareer(JSON.stringify(missingStarterContract))).toBeNull();
    const orphanedContract = JSON.parse(serializeCareer(save));
    orphanedContract.transferState.contracts["former-player"] = { playerId: "former-player", salary: 10_000, years: 2, signingBonus: 0, monthsRemaining: 24, potential: 80 };
    expect(parseCareer(JSON.stringify(orphanedContract))).toBeNull();
    const mismatchedTeam = JSON.parse(serializeCareer(save));
    mismatchedTeam.transferState.team.players[0].id = "orphan-player";
    expect(parseCareer(JSON.stringify(mismatchedTeam))).toBeNull();
    const invalidRegionalInfluence = JSON.parse(serializeCareer(save));
    invalidRegionalInfluence.transferState.regionalInfluence.Iberia = 31;
    expect(parseCareer(JSON.stringify(invalidRegionalInfluence))).toBeNull();
    const duplicateRegionalResult = JSON.parse(serializeCareer(save));
    duplicateRegionalResult.transferState.regionalSeasonResults[4].region = "Iberia";
    expect(parseCareer(JSON.stringify(duplicateRegionalResult))).toBeNull();
    const invalidRegionalSlots = JSON.parse(serializeCareer(save));
    invalidRegionalSlots.transferState.regionalSeasonResults[0].slots = 4;
    expect(parseCareer(JSON.stringify(invalidRegionalSlots))).toBeNull();
    const missingRegionalResult = JSON.parse(serializeCareer(save));
    missingRegionalResult.transferState.regionalSeasonResults.pop();
    expect(parseCareer(JSON.stringify(missingRegionalResult))).toBeNull();
    expect(parseCareer("{broken")).toBeNull();
    expect(parseCareer(null)).toBeNull();
  });
});
