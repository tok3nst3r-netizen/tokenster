import { describe, expect, it } from "vitest";
import { starterTeam } from "./engine";
import { REGIONS, type TransferState } from "./transfers";
import { advanceCareerMonth, awardRegionalInfluence, contractTimeLabel, getContractStatus, regionalInfluenceLevel, regionalInternationalSlots, simulateRegionalInternationalSeason, buildInternationalTournament, resolveInternationalFixture, simulateInternationalTournamentMatch, recordRegionalClubMatch, createInitialTransferState, createTransferMarket, estimatePlayerValue, generateYouthClass, negotiateTransfer, renewContract } from "./transfers";

describe("transfer market", () => {
  it("generates a varied market with positive values and wages", () => {
    const market = createTransferMarket();
    expect(market.length).toBeGreaterThanOrEqual(10);
    expect(new Set(market.map(player => player.id)).size).toBe(market.length);
    expect(market.every(player => player.value > 0 && player.askingSalary > 0)).toBe(true);
  });

  it("values stronger and younger prospects more highly", () => {
    const elite = { aim: 95, gamesense: 92, utility: 90, consistency: 93 };
    const average = { aim: 70, gamesense: 70, utility: 70, consistency: 70 };
    expect(estimatePlayerValue(elite, 19)).toBeGreaterThan(estimatePlayerValue(average, 28));
  });

  it("generates stable fictional prospects with identities and development potential", () => {
    const first = generateYouthClass(3);
    expect(first).toEqual(generateYouthClass(3));
    expect(first).toHaveLength(8);
    expect(new Set(first.map(player => player.id)).size).toBe(8);
    expect(first.every(player => player.age! >= 16 && player.age! <= 23 && player.nationality && player.personality && player.potential >= Math.round(player.aim*.34+player.gamesense*.28+player.utility*.16+player.consistency*.22))).toBe(true);
  });

  it("adjusts international qualification slots and regional strength from annual results", () => {
    const initial = { Iberia: 30, "South America": 20, Nordics: 10, "Central Europe": 5, "Eastern Europe": 0 };
    const slots = regionalInternationalSlots(initial);
    expect(Object.values(slots).reduce((sum,value)=>sum+value,0)).toBe(12);
    expect(slots.Iberia).toBeGreaterThan(slots["Eastern Europe"]);
    const first = simulateRegionalInternationalSeason(initial, 4);
    expect(first).toEqual(simulateRegionalInternationalSeason(initial, 4));
    expect(first.results).toHaveLength(5);
    expect(first.results.reduce((sum,result)=>sum+result.slots,0)).toBe(12);
    expect(first.results.every(result=>result.wins+result.draws+result.losses===10)).toBe(true);
    expect(first.results.some(result=>first.influence[result.region]!==initial[result.region])).toBe(true);
  });

  it("uses recorded international club results for regional season standings instead of inventing fixtures", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const played = recordRegionalClubMatch(state, ["PT", "ES"], ["BR", "BR"], "home", "international");
    const next = advanceCareerMonth({ ...played, regionalSeasonClubRecords: played.regionalSeasonClubRecords }, { season: 1, month: 12 });
    const iberia = next.state.regionalSeasonResults?.find(item => item.region === "Iberia");
    const southAmerica = next.state.regionalSeasonResults?.find(item => item.region === "South America");
    const nordics = next.state.regionalSeasonResults?.find(item => item.region === "Nordics");
    expect(iberia).toMatchObject({ wins: 1, draws: 0, losses: 0, points: 3 });
    expect(southAmerica).toMatchObject({ wins: 0, draws: 0, losses: 1, points: 0 });
    expect(nordics).toMatchObject({ wins: 0, draws: 0, losses: 0, points: 0 });
    expect(next.state.regionalSeasonClubRecords).toEqual({});
    expect(next.state.regionalClubRecords?.Iberia?.matches).toBe(1);
  });

  it("qualifies the best clubs by regional slots and creates seeded opening fixtures", () => {
    const records = {
      "iberia-a": { teamName: "Iberia Alpha", region: "Iberia" as const, matches: 4, wins: 4, draws: 0, losses: 0, points: 12 },
      "iberia-b": { teamName: "Iberia Beta", region: "Iberia" as const, matches: 4, wins: 3, draws: 0, losses: 1, points: 9 },
      "iberia-c": { teamName: "Iberia Gamma", region: "Iberia" as const, matches: 4, wins: 1, draws: 0, losses: 3, points: 3 },
      "brazil-a": { teamName: "Brazil Alpha", region: "South America" as const, matches: 4, wins: 3, draws: 1, losses: 0, points: 10 },
    };
    const results = REGIONS.map(region => ({ region, rating: 60, wins: 0, draws: 0, losses: 0, points: 0, slots: region === "Iberia" ? 2 : region === "South America" ? 1 : 0, influenceChange: 0 }));
    const tournament = buildInternationalTournament(2, records, results);
    expect(tournament.qualifiedClubs.map(club => club.teamName)).toEqual(["Iberia Alpha", "Brazil Alpha", "Iberia Beta"]);
    expect(tournament.openingFixtures).toHaveLength(1);
    expect(tournament.openingFixtures[0]).toMatchObject({ homeTeam: "Iberia Alpha", awayTeam: "Brazil Alpha", status: "scheduled" });
    expect(tournament.byes).toEqual(["Iberia Beta"]);
  });

  it("refreshes the transfer market with a new generation each season", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const next = advanceCareerMonth(state,{season:1,month:12});
    expect(next.state.market.some(player => player.id === "regen-s2-1")).toBe(true);
    expect(next.state.regionalSeason).toBe(2);
    expect(next.state.regionalSeasonResults).toHaveLength(5);
    expect(next.state.regionalSeasonResults?.reduce((sum,result)=>sum+result.slots,0)).toBe(12);
    expect(next.state.market.length).toBeLessThanOrEqual(30);
    expect(next.clock).toEqual({season:2,month:1});
  });


  it("keeps every academy alumnus while enforcing the regular market cap", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const alumni = Array.from({ length: 32 }, (_, index) => ({
      ...state.market[index % state.market.length],
      id: `alumni-${index + 1}`,
      alumniId: `graduate-${index + 1}`,
      freeAgent: true,
      age: 22,
    }));
    const regular = Array.from({ length: 10 }, (_, index) => ({
      ...state.market[index],
      id: `regular-${index + 1}`,
      alumniId: undefined,
      freeAgent: undefined,
      age: 22,
    }));
    const next = advanceCareerMonth({
      ...state,
      market: [...regular, ...alumni],
      finance: { ...state.finance, operatingCash: 2_000_000 },
    }, { season: 1, month: 12 });
    expect(next.state.market.filter(player => player.alumniId)).toHaveLength(32);
    expect(next.state.market.some(player => player.id.startsWith("regular-"))).toBe(false);
  });

  it("uses the first represented region as a deterministic tie-break for mixed rosters", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const winner = awardRegionalInfluence(state, ["PT", "FR"], 1);
    expect(winner.regionalInfluence.Iberia).toBe(1);
    expect(winner.regionalInfluence["Central Europe"]).toBe(0);
  });

  it("records international club wins, losses, draws and regional influence", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const win = recordRegionalClubMatch(state, ["PT", "ES", "PT"], ["BR", "BR", "BR"], "home", "international", "Atlantic Five", "Samba Stars");
    expect(win.regionalClubRecords?.Iberia).toEqual({ matches: 1, wins: 1, draws: 0, losses: 0, points: 3 });
    expect(win.regionalClubRecords?.["South America"]).toEqual({ matches: 1, wins: 0, draws: 0, losses: 1, points: 0 });
    expect(win.internationalClubRecords?.["atlantic-five"]).toMatchObject({ teamName: "Atlantic Five", region: "Iberia", matches: 1, wins: 1, points: 3 });
    expect(win.internationalClubRecords?.["samba-stars"]).toMatchObject({ teamName: "Samba Stars", region: "South America", matches: 1, losses: 1, points: 0 });
    expect(win.internationalSeasonClubRecords?.["atlantic-five"]?.wins).toBe(1);
    expect(win.regionalInfluence.Iberia).toBe(3);
    expect(win.regionalInfluence["South America"]).toBe(0);
    const draw = recordRegionalClubMatch(state, ["PT"], ["BR"], "draw", "international");
    expect(draw.regionalClubRecords?.Iberia?.points).toBe(1);
    expect(draw.regionalClubRecords?.["South America"]?.points).toBe(1);
    expect(draw.regionalInfluence.Iberia).toBe(1);
    expect(draw.regionalInfluence["South America"]).toBe(1);
    const defeat = recordRegionalClubMatch(state, ["PT"], ["BR"], "away", "international");
    expect(defeat.regionalClubRecords?.Iberia?.losses).toBe(1);
    expect(defeat.regionalClubRecords?.["South America"]?.wins).toBe(1);
  });

  it("keeps regional fixtures limited and ignores international matches between teams from the same region", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const domestic = recordRegionalClubMatch(state, ["PT"], ["BR"], "home", "regional");
    expect(domestic.regionalInfluence.Iberia).toBe(1);
    expect(domestic.regionalClubRecords).toBeUndefined();
    const sameRegion = recordRegionalClubMatch(state, ["PT"], ["ES"], "home", "international", "Atlantic Five", "Lisbon Wolves");
    expect(sameRegion.internationalClubRecords?.["atlantic-five"]?.wins).toBe(1);
    expect(sameRegion.internationalClubRecords?.["lisbon-wolves"]?.losses).toBe(1);
    expect(sameRegion.regionalClubRecords).toBeUndefined();
  });

  it("advances international playoff winners through quarterfinals, semifinals and a champion", () => {
    const records = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`club-${index}`, {
      teamName: `Club ${index + 1}`, region: REGIONS[index % REGIONS.length], matches: 3, wins: 3 - Math.floor(index / 4), draws: 0, losses: Math.floor(index / 4), points: (3 - Math.floor(index / 4)) * 3,
    }]));
    const results = REGIONS.map((region, index) => ({ region, rating: 60, wins: 0, draws: 0, losses: 0, points: 0, slots: index < 2 ? 3 : 2, influenceChange: 0 }));
    let tournament = buildInternationalTournament(3, records, results);
    expect(tournament.openingFixtures).toHaveLength(4);
    expect(tournament.byes).toHaveLength(4);
    for (const fixture of [...tournament.openingFixtures]) tournament = resolveInternationalFixture(tournament, fixture.id, fixture.homeTeam);
    expect(tournament.openingFixtures).toHaveLength(4);
    expect(tournament.openingFixtures[0].round).toBe("Quartos de final");
    for (const fixture of [...tournament.openingFixtures]) tournament = resolveInternationalFixture(tournament, fixture.id, fixture.homeTeam);
    expect(tournament.openingFixtures).toHaveLength(2);
    expect(tournament.openingFixtures[0].round).toBe("Semifinais");
    for (const fixture of [...tournament.openingFixtures]) tournament = resolveInternationalFixture(tournament, fixture.id, fixture.homeTeam);
    expect(tournament.openingFixtures).toHaveLength(1);
    expect(tournament.openingFixtures[0].round).toBe("Final");
    const final = tournament.openingFixtures[0];
    tournament = resolveInternationalFixture(tournament, final.id, final.homeTeam);
    expect(tournament.champion).toBe(final.homeTeam);
    expect(tournament.openingFixtures).toEqual([]);
    expect(tournament.completedFixtures).toHaveLength(11);
  });

  it("simulates a best-of-three international series and awards its champion", () => {
    const records = {
      a: { teamName: "Alpha", region: "Iberia" as const, matches: 20, wins: 16, draws: 0, losses: 4, points: 48 },
      b: { teamName: "Beta", region: "South America" as const, matches: 20, wins: 10, draws: 0, losses: 10, points: 30 },
    };
    const results = REGIONS.map(region => ({ region, rating: 60, wins: 0, draws: 0, losses: 0, points: 0, slots: region === "Iberia" || region === "South America" ? 1 : 0, influenceChange: 0 }));
    const initial = createInitialTransferState(starterTeam("Atlantic Five"));
    const tournament = buildInternationalTournament(1, records, results);
    const state = { ...initial, internationalTournament: tournament };
    const fixture = tournament.openingFixtures[0];
    const simulated = simulateInternationalTournamentMatch(state, fixture.id);
    const completed = simulated.internationalTournament?.completedFixtures?.find(item => item.id === fixture.id);
    expect(completed?.winner).toBeTruthy();
    expect([fixture.homeTeam, fixture.awayTeam]).toContain(completed?.winner);
    expect(completed?.score).toBeTruthy();
    expect(completed?.mapScores?.length).toBeGreaterThanOrEqual(2);
    expect(completed?.mapScores?.length).toBeLessThanOrEqual(4);
    if (simulated.internationalTournament?.champion) {
      expect(simulated.internationalTournament.prizeAwards).toHaveLength(2);
    }
  });


  it("archives the champion and season when the international tournament finishes", () => {
    const records = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`club-${index}`, {
      teamName: `Club ${index + 1}`, region: REGIONS[index % REGIONS.length], matches: 3, wins: 3 - Math.floor(index / 4), draws: 0, losses: Math.floor(index / 4), points: (3 - Math.floor(index / 4)) * 3,
    }]));
    const results = REGIONS.map((region, index) => ({ region, rating: 60, wins: 0, draws: 0, losses: 0, points: 0, slots: index < 2 ? 3 : 2, influenceChange: 0 }));
    let career: TransferState = { ...createInitialTransferState(starterTeam("Atlantic Five")), internationalTournament: buildInternationalTournament(4, records, results) };
    for (let match = 0; match < 11 && career.internationalTournament?.openingFixtures.length; match++) {
      const fixture = career.internationalTournament.openingFixtures[0];
      career = simulateInternationalTournamentMatch(career, fixture.id);
    }
    expect(career.internationalTournament?.champion).toBeTruthy();
    expect(career.championHistory).toHaveLength(1);
    expect(career.championHistory?.[0]).toMatchObject({ season: 4, teamName: career.internationalTournament?.champion });
  });
  it("rejects invalid and duplicate international playoff results", () => {
    const records = {
      a: { teamName: "Alpha", region: "Iberia" as const, matches: 1, wins: 1, draws: 0, losses: 0, points: 3 },
      b: { teamName: "Beta", region: "South America" as const, matches: 1, wins: 1, draws: 0, losses: 0, points: 3 },
    };
    const results = REGIONS.map(region => ({ region, rating: 60, wins: 0, draws: 0, losses: 0, points: 0, slots: region === "Iberia" || region === "South America" ? 1 : 0, influenceChange: 0 }));
    const tournament = buildInternationalTournament(1, records, results);
    const fixture = tournament.openingFixtures[0];
    expect(() => resolveInternationalFixture(tournament, fixture.id, "Unknown")).toThrow("O vencedor");
    const resolved = resolveInternationalFixture(tournament, fixture.id, fixture.homeTeam);
    expect(() => resolveInternationalFixture(resolved, fixture.id, fixture.homeTeam)).toThrow("inexistente");
  });

  it("resets only the current-season club standings after the season closes", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const played = recordRegionalClubMatch(state, ["PT"], ["BR"], "home", "international", "Atlantic Five", "Samba Stars");
    const next = advanceCareerMonth(played, { season: 1, month: 12 });
    expect(next.state.internationalClubRecords?.["atlantic-five"]?.wins).toBe(1);
    expect(next.state.internationalSeasonClubRecords).toEqual({});
  });

  it("rewards tournament winners with persistent regional influence", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const winner = awardRegionalInfluence(state, ["PT", "ES", "PT"], 3);
    expect(winner.regionalInfluence.Iberia).toBe(3);
    expect(state.regionalInfluence.Iberia).toBe(0);
  });

  it("uses regional champions influence to shape the next transfer-market generation", () => {
    const baseline = generateYouthClass(12, 30);
    const boosted = generateYouthClass(12, 30, { Iberia: 30 });
    const baselineIberia = baseline.filter(player => player.region === "Iberia").length;
    const boostedIberia = boosted.filter(player => player.region === "Iberia").length;
    expect(boostedIberia).toBeGreaterThan(baselineIberia);
    expect(boosted).toEqual(generateYouthClass(12, 30, { Iberia: 30 }));
  });

  it("bounds regional influence and rejects invalid tournament awards", () => {
    expect(regionalInfluenceLevel({ Iberia: 99 }, "Iberia")).toBe(30);
    expect(regionalInfluenceLevel({ Iberia: -4 }, "Iberia")).toBe(0);
    expect(regionalInfluenceLevel({ Iberia: Number.NaN }, "Iberia")).toBe(0);
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    expect(() => awardRegionalInfluence(state, ["PT"], 0)).toThrow("entre 1 e 30");
    expect(() => awardRegionalInfluence(state, ["PT"], 31)).toThrow("entre 1 e 30");
    expect(awardRegionalInfluence(state, ["PT"], 30).regionalInfluence.Iberia).toBe(30);
  });

  it("formats contract time remaining without negative month counts", () => {
    expect(contractTimeLabel(8)).toBe("8 meses restantes");
    expect(contractTimeLabel(1)).toBe("1 mês restante");
    expect(contractTimeLabel(0)).toBe("Expira este mês");
    expect(contractTimeLabel(-1)).toBe("Expirado há 1 mês");
    expect(contractTimeLabel(-4)).toBe("Expirado há 4 meses");
    expect(contractTimeLabel(Number.NaN)).toBe("Prazo inválido");
  });

  it("distinguishes active, expiring and expired contracts", () => {
    expect(getContractStatus({ monthsRemaining: 8 })).toBe("active");
    expect(getContractStatus({ monthsRemaining: 3 })).toBe("expiring");
    expect(getContractStatus({ monthsRemaining: 1 })).toBe("expiring");
    expect(getContractStatus({ monthsRemaining: 0 })).toBe("expired");
    expect(getContractStatus({ monthsRemaining: -2 })).toBe("expired");
    expect(getContractStatus({ monthsRemaining: Number.NaN })).toBe("expired");
  });

  it("starts with five contracts and a defined monthly wage bill", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    expect(state.team.players).toHaveLength(5);
    expect(Object.keys(state.contracts)).toHaveLength(5);
    expect(state.finance.monthlyWages).toBeGreaterThan(0);
  });

  it("completes a transfer atomically and keeps five starters", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const target = state.market.find(player => player.value <= state.finance.transferBudget && state.finance.monthlyWages - state.contracts[state.team.players[0].id].salary + player.askingSalary <= state.finance.wageBudget)!;
    const result = negotiateTransfer(state, target.id, state.team.players[0].id, target.askingSalary, 3);
    expect(result.state.team.players).toHaveLength(5);
    expect(result.state.team.players.some(player => player.id === target.id)).toBe(true);
    expect(result.state.team.players.some(player => player.id === result.outgoing.id)).toBe(false);
    expect(result.state.finance.transferBudget).toBe(state.finance.transferBudget - target.value);
    expect(result.state.market.some(player => player.id === target.id)).toBe(false);
    expect(result.state.contracts[target.id].years).toBe(3);
  });


  it("signs academy alumni through the normal market with no transfer fee", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const base = state.market[0];
    const alumnus = {
      ...base,
      id: "alumni-market-1",
      alumniId: "academy-graduate-1",
      freeAgent: true,
      value: 0,
    };
    const marketState = { ...state, market: [alumnus, ...state.market.slice(1)] };
    const result = negotiateTransfer(
      marketState,
      alumnus.id,
      state.team.players[0].id,
      alumnus.askingSalary,
      3,
    );
    expect(result.fee).toBe(0);
    expect(result.state.finance.transferBudget).toBe(state.finance.transferBudget);
    expect(result.state.team.players.some(player => player.id === alumnus.id)).toBe(true);
    expect(result.state.contracts[alumnus.id].monthsRemaining).toBe(36);
  });

  it("allows academy free agents to sign even when the transfer budget is zero", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const base = state.market[0];
    const alumnus = { ...base, id: "alumni-no-budget", alumniId: "graduate-no-budget", freeAgent: true, value: 250_000 };
    const marketState = { ...state, market: [alumnus, ...state.market.slice(1)], finance: { ...state.finance, transferBudget: 0 } };
    const result = negotiateTransfer(marketState, alumnus.id, state.team.players[0].id, alumnus.askingSalary, 3);
    expect(result.fee).toBe(0);
    expect(result.state.finance.transferBudget).toBe(0);
    expect(result.state.team.players.some(player => player.id === alumnus.id)).toBe(true);
  });

  it("rejects unaffordable transfers without mutating the original state", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const expensive = state.market.find(player => player.value > state.finance.transferBudget)!;
    expect(() => negotiateTransfer(state, expensive.id, state.team.players[0].id, expensive.askingSalary, 2)).toThrow("Orçamento de transferências insuficiente");
    expect(state.team.players).toHaveLength(5);
    expect(state.market).toContain(expensive);
  });

  it("rejects offers below the player's wage demand", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const target = state.market[0];
    expect(() => negotiateTransfer(state, target.id, state.team.players[0].id, target.askingSalary - 100, 2)).toThrow("abaixo das exigências");
  });
  it("rejects missing, orphaned and malformed contracts before career operations", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const playerId = state.team.players[0].id;
    const missing = { ...state, contracts: Object.fromEntries(Object.entries(state.contracts).filter(([id]) => id !== playerId)) };
    const orphaned = { ...state, contracts: { ...state.contracts, "former-player": { ...state.contracts[playerId], playerId: "former-player" } } };
    const malformed = { ...state, contracts: { ...state.contracts, [playerId]: { ...state.contracts[playerId], monthsRemaining: -1 } } };
    for (const corrupted of [missing, orphaned, malformed]) {
      expect(() => renewContract(corrupted, playerId, state.contracts[playerId].salary, 2)).toThrow(/contratos|contrato/i);
      expect(() => advanceCareerMonth(corrupted, { season: 1, month: 1 })).toThrow(/contratos|contrato/i);
    }
  });

  it("rejects corrupted club finances before transfers, renewals and month advancement", () => {
    const state = createInitialTransferState(starterTeam("Atlantic Five"));
    const corrupted = { ...state, finance: { ...state.finance, operatingCash: Number.NaN } };
    expect(() => negotiateTransfer(corrupted, state.market[0].id, state.team.players[0].id, state.market[0].askingSalary, 2)).toThrow("dados financeiros");
    expect(() => renewContract(corrupted, state.team.players[0].id, state.contracts[state.team.players[0].id].salary, 2)).toThrow("dados financeiros");
    expect(() => advanceCareerMonth(corrupted, { season: 1, month: 1 })).toThrow("dados financeiros");
    const negativeBudget = { ...state, finance: { ...state.finance, transferBudget: -1 } };
    expect(() => negotiateTransfer(negativeBudget, state.market[0].id, state.team.players[0].id, state.market[0].askingSalary, 2)).toThrow("dados financeiros");
  });

});
