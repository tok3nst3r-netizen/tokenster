import { describe, expect, it } from "vitest";
import { starterTeam } from "./engine";
import { createInitialTransferState, negotiateTransfer } from "./transfers";
import { advanceAcademyMonth, addGraduatesToFreeAgentMarket, addUnplacedProspectsToFreeAgentMarket, markAlumniAsContracted, competeAcademyTournament, academyDevelopmentPercent, discoverYouthProspect, createInitialAcademy, hireAcademyCoach, playAcademyLeagueMatch, playAcademyPlayoff, promoteYouthPlayer, scoutYouthPlayer, signYouthPlayer, youthRecruitmentFee } from "./youth";

describe("youth academy", () => {
  it("graduates academy members after age 21 and keeps an alumni record", () => {
    const academy = { ...createInitialAcademy(), members: [{ ...createInitialAcademy().prospects[0], id: "veteran-academy", age: 21 }] };
    const result = advanceAcademyMonth(academy, true).academy;
    expect(result.members.some(player => player.id === "veteran-academy")).toBe(false);
    const ageTwenty = { ...createInitialAcademy(), members: [{ ...createInitialAcademy().prospects[0], id: "age-twenty", age: 20 }] };
    const stillTraining = advanceAcademyMonth(ageTwenty, true).academy;
    expect(stillTraining.members.some(player => player.id === "age-twenty" && player.age === 21)).toBe(true);
    expect(stillTraining.alumni.some(player => player.id === "age-twenty")).toBe(false);
    const ageTwentyOne = { ...createInitialAcademy(), members: [{ ...createInitialAcademy().prospects[0], id: "last-season", age: 21 }] };
    const lastTrainingMonth = advanceAcademyMonth(ageTwentyOne, false).academy;
    expect(lastTrainingMonth.members.some(player => player.id === "last-season" && player.age === 21)).toBe(true);
    expect(lastTrainingMonth.alumni.some(player => player.id === "last-season")).toBe(false);
    expect(result.alumni.some(player => player.id === "veteran-academy" && player.age === 22)).toBe(true);
  });
  it("preserves the full alumni history beyond twenty graduates", () => {
    const base = createInitialAcademy();
    const alumni = Array.from({ length: 25 }, (_, index) => ({ ...base.prospects[0], id: `historic-alumni-${index}`, age: 21 }));
    const result = advanceAcademyMonth({ ...base, alumni, members: [{ ...base.prospects[1], id: "new-graduate", age: 21 }] }, true).academy;
    expect(result.alumni).toHaveLength(26);
    expect(result.alumni.some(player => player.id === "historic-alumni-0")).toBe(true);
    expect(result.alumni.some(player => player.id === "new-graduate" && player.age === 22)).toBe(true);
  });
  it("makes elite potential prospects rare and keeps potential individualized", () => {
    const academy = createInitialAcademy();
    const potentials = academy.prospects.map(player => player.potential);
    expect(new Set(potentials).size).toBeGreaterThan(1);
    expect(potentials.filter(value => value >= 95).length).toBeLessThanOrEqual(1);
    const discovered = Array.from({ length: 10 }, (_, index) => {
      const state = { ...academy, eventsPlayed: index };
      return discoverYouthProspect(state, "FACEIT").prospect.potential;
    });
    expect(discovered.every(value => value >= 70 && value <= 99)).toBe(true);
  });
  it("trains younger academy players faster than older players with the same development rate", () => {
    const base = createInitialAcademy();
    const young = { ...base.prospects[0], id: "young-training", age: 12, developmentRate: 1, focus: "aim" as const, aim: 60, potential: 99 };
    const older = { ...young, id: "older-training", age: 20 };
    const youngNext = advanceAcademyMonth({ ...base, prospects: [], members: [young] }).academy.members[0];
    const olderNext = advanceAcademyMonth({ ...base, prospects: [], members: [older] }).academy.members[0];
    expect((youngNext.aim - young.aim) + (youngNext.developmentProgress ?? 0)).toBeGreaterThanOrEqual((olderNext.aim - older.aim) + (olderNext.developmentProgress ?? 0));
  });
  it("creates a deterministic intake with five prospects", () => {
    expect(createInitialAcademy().prospects).toHaveLength(5);
    expect(createInitialAcademy().prospects.every(player => player.age >= 9 && player.age <= 16)).toBe(true);
    expect(createInitialAcademy().prospects.every(player => ["Ranked", "FACEIT"].includes(player.discoveryMode))).toBe(true);
    expect(createInitialAcademy().prospects.some(player => player.affiliationTeam)).toBe(true);
  });
  it("moves unsigned 16-year-old prospects into the existing free-agent market at season rollover", () => {
    const base = createInitialAcademy();
    const seniorProspect = { ...base.prospects[0], id: "unsigned-senior-prospect", age: 16 };
    const agedOut = advanceAcademyMonth({ ...base, prospects: [seniorProspect] }, true).academy;
    const initialMarket = createInitialTransferState(starterTeam("Atlantic Five"));
    const market = addUnplacedProspectsToFreeAgentMarket(initialMarket, [{ ...seniorProspect, age: 17 }]);
    const freeAgent = market.market.find(player => player.id === seniorProspect.id);
    expect(agedOut.prospects.some(player => player.id === seniorProspect.id)).toBe(false);
    expect(freeAgent).toMatchObject({ id: seniorProspect.id, age: 17, freeAgent: true, value: 0 });
    expect(freeAgent?.alumniId).toBeUndefined();
    expect(addUnplacedProspectsToFreeAgentMarket(market, [{ ...seniorProspect, age: 17 }]).market.filter(player => player.id === seniorProspect.id)).toHaveLength(1);
  });
  it("deduplicates repeated unsigned prospects and avoids alumni ID collisions", () => {
    const base = createInitialAcademy();
    const initial = createInitialTransferState(starterTeam("Atlantic Five"));
    const prospect = { ...base.prospects[0], id: "unsigned-dedup-check", age: 17 };
    const existingAlumni = { ...initial.market[0], id: "different-market-id", alumniId: prospect.id };
    const state = { ...initial, market: [...initial.market, existingAlumni] };
    const next = addUnplacedProspectsToFreeAgentMarket(state, [prospect, prospect]);
    expect(next.market.filter(player => player.id === prospect.id || player.alumniId === prospect.id)).toHaveLength(1);
  });
  it("prices free-agent salary expectations higher for greater development potential", () => {
    const base = createInitialAcademy();
    const low = { ...base.prospects[0], id: "low-potential", potential: 78 };
    const high = { ...base.prospects[0], id: "high-potential", potential: 96 };
    const initial = createInitialTransferState(starterTeam("Atlantic Five"));
    const market = addGraduatesToFreeAgentMarket(initial, [low, high]);
    const lowOffer = market.market.find(player => player.id === low.id)!.askingSalary;
    const highOffer = market.market.find(player => player.id === high.id)!.askingSalary;
    expect(highOffer).toBeGreaterThan(lowOffer);
  });
  it("preserves scouting source and former club when an unsigned prospect becomes a free agent", () => {
    const base = createInitialAcademy();
    const prospect = { ...base.prospects[0], id: "linked-free-agent", age: 17, discoveryMode: "FACEIT" as const, affiliationTeam: "Nexus Academy" };
    const market = addUnplacedProspectsToFreeAgentMarket(createInitialTransferState(starterTeam("Atlantic Five")), [prospect]);
    const freeAgent = market.market.find(player => player.id === prospect.id);
    expect(freeAgent).toMatchObject({ freeAgent: true, age: 17, discoveryMode: "FACEIT", affiliationTeam: "Nexus Academy", potential: prospect.potential, region: prospect.region });
  });

  it("never evicts academy graduates when the market contains a large alumni history", () => {
    const base = createInitialAcademy();
    const initial = createInitialTransferState(starterTeam("Atlantic Five"));
    const alumniMarket = Array.from({ length: 35 }, (_, index) => ({
      ...initial.market[0], id: `protected-alumni-${index}`, alumniId: `alumni-${index}`,
      freeAgent: true, value: 0, age: 30,
    }));
    const prospects = Array.from({ length: 12 }, (_, index) => ({
      ...base.prospects[index % base.prospects.length], id: `protected-graduate-${index}`, age: 17,
    }));
    const state = { ...initial, market: alumniMarket };
    const market = addUnplacedProspectsToFreeAgentMarket(state, prospects);
    expect(market.market.filter(player => player.academyGraduate)).toHaveLength(12);
    expect(prospects.every(prospect => market.market.some(player => player.id === prospect.id))).toBe(true);
    expect(market.market.filter(player => player.alumniId)).toHaveLength(35);
  });

  it("keeps academy graduates protected when a new alumni batch enters a crowded market", () => {
    const base = createInitialAcademy();
    const initial = createInitialTransferState(starterTeam("Atlantic Five"));
    const alumniMarket = Array.from({ length: 35 }, (_, index) => ({
      ...initial.market[0], id: `historic-alumni-${index}`, alumniId: `historic-alumni-${index}`,
      freeAgent: true, value: 0,
    }));
    const academyGraduates = Array.from({ length: 12 }, (_, index) => ({
      ...initial.market[0], id: `academy-graduate-${index}`, academyGraduate: true,
      freeAgent: true, value: 0,
    }));
    const state = { ...initial, market: [...alumniMarket, ...academyGraduates] };
    const newAlumni = { ...base.prospects[0], id: "new-alumni-after-academy", age: 22 };
    const next = addGraduatesToFreeAgentMarket(state, [newAlumni]);
    expect(next.market.filter(player => player.academyGraduate)).toHaveLength(12);
    expect(next.market.filter(player => player.alumniId)).toHaveLength(36);
    expect(next.market.some(player => player.id === newAlumni.id && player.alumniId === newAlumni.id)).toBe(true);
  });

  it("deduplicates repeated alumni intake and preserves scouting provenance", () => {
    const academy = createInitialAcademy();
    const initial = createInitialTransferState(starterTeam("Atlantic Five"));
    const graduate = { ...academy.prospects[0], id: "alumni-duplicate-check", age: 22, discoveryMode: "FACEIT" as const, affiliationTeam: "Nexus Academy" };
    const next = addGraduatesToFreeAgentMarket(initial, [graduate, graduate]);
    const matches = next.market.filter(player => player.id === graduate.id);
    expect(matches).toHaveLength(1);
    expect(matches[0].alumniId).toBe(graduate.id);
    expect(matches[0].discoveryMode).toBe("FACEIT");
    expect(matches[0].affiliationTeam).toBe("Nexus Academy");
  });

  it("returns every prospect who ages out so the career can place them in free agents", () => {
    const base = createInitialAcademy();
    const senior = { ...base.prospects[0], id: "aging-out-at-season-end", age: 16 };
    const legacy = { ...base.prospects[1], id: "legacy-overage-prospect", age: 18 };
    const rollover = advanceAcademyMonth({ ...base, prospects: [senior, legacy] }, true);
    expect(rollover.unplacedProspects.map(player => [player.id, player.age])).toEqual([
      ["aging-out-at-season-end", 17],
      ["legacy-overage-prospect", 19],
    ]);
    expect(rollover.academy.prospects.some(player => player.id === senior.id || player.id === legacy.id)).toBe(false);
    const market = addUnplacedProspectsToFreeAgentMarket(createInitialTransferState(starterTeam("Atlantic Five")), rollover.unplacedProspects);
    expect(market.market.filter(player => player.id === senior.id || player.id === legacy.id)).toHaveLength(2);
  });

  it("never discards unsigned prospects when the scouting list is full or a new season starts", () => {
    const base = createInitialAcademy();
    const full = { ...base, prospects: Array.from({ length: 12 }, (_, index) => ({ ...base.prospects[index % base.prospects.length], id: `preserved-${index}`, age: 12 + (index % 5) })) };
    expect(() => discoverYouthProspect(full, "Ranked")).toThrow(/lista de prospeção está cheia/i);
    const rollover = advanceAcademyMonth(full, true).academy;
    expect(rollover.prospects).toHaveLength(12);
    expect(full.prospects.filter(player => player.age < 16).every(player => rollover.prospects.some(candidate => candidate.id === player.id))).toBe(true);
    expect(rollover.prospects.some(player => player.id === "preserved-9")).toBe(false);
    const room = { ...full, prospects: full.prospects.slice(0, 9) };
    const next = advanceAcademyMonth(room, true).academy;
    expect(next.prospects).toHaveLength(12);
    expect(room.prospects.filter(player => player.age < 16).every(player => next.prospects.some(candidate => candidate.id === player.id))).toBe(true);
  });

  it("preserves every valid prospect in oversized legacy saves at season rollover", () => {
    const base = createInitialAcademy();
    const legacyProspects = Array.from({ length: 14 }, (_, index) => ({
      ...base.prospects[index % base.prospects.length],
      id: `legacy-prospect-${index + 1}`,
      age: 12 + (index % 4),
    }));
    const result = advanceAcademyMonth({ ...base, prospects: legacyProspects }, true).academy;
    expect(result.prospects).toHaveLength(14);
    expect(legacyProspects.every(player => result.prospects.some(candidate => candidate.id === player.id))).toBe(true);
  });

  it("discovers prospects through in-game Ranked and FACEIT scouting with club status", () => {
    const base = createInitialAcademy();
    const ranked = discoverYouthProspect(base, "Ranked");
    const faceit = discoverYouthProspect(base, "FACEIT");
    expect(ranked.prospect.discoveryMode).toBe("Ranked");
    expect(faceit.prospect.discoveryMode).toBe("FACEIT");
    expect(ranked.prospect.age).toBeGreaterThanOrEqual(9);
    expect(ranked.prospect.age).toBeLessThanOrEqual(16);
    expect(["Iberia","South America","Nordics","Central Europe","Eastern Europe"]).toContain(faceit.prospect.region);
    expect(ranked.academy.prospects.length).toBe(6);
    expect(typeof faceit.prospect.affiliationTeam === "string" || faceit.prospect.affiliationTeam === null).toBe(true);
    const regional = discoverYouthProspect(base, "Ranked", { Iberia: 30 });
    expect(regional.prospect.region).toBe("Iberia");
    expect(regional.prospect.potential).toBeGreaterThanOrEqual(ranked.prospect.potential - 10);
  });
  it("reveals prospects through scouting and signs only sufficiently scouted talent", () => {
    let academy = createInitialAcademy();
    const id = academy.prospects[0].id;
    expect(() => signYouthPlayer(academy, id)).toThrow(/scouting/i);
    academy = scoutYouthPlayer(academy, id);
    academy = scoutYouthPlayer(academy, id);
    academy = scoutYouthPlayer(academy, id);
    const signed = signYouthPlayer(academy, id, "Atlantic Five");
    expect(signed.members).toHaveLength(1);
    expect(signed.members[0].affiliationTeam).toBe("Atlantic Five Academy");
    expect(signed.members[0].scoutingAffiliationTeam).toBeNull();
    const attached = { ...createInitialAcademy().prospects[1], affiliationTeam: "Nexus Academy" };
    const independent = { ...createInitialAcademy().prospects[2], affiliationTeam: null };
    expect(youthRecruitmentFee(attached)).toBeGreaterThan(youthRecruitmentFee(independent));
    let linkedAcademy = createInitialAcademy();
    const linkedId = linkedAcademy.prospects[0].id;
    linkedAcademy = { ...linkedAcademy, prospects: linkedAcademy.prospects.map(player => player.id === linkedId ? { ...player, affiliationTeam: "Nexus Academy", scouting: 65 } : player) };
    const linkedSigned = signYouthPlayer(linkedAcademy, linkedId, "Atlantic Five");
    expect(linkedSigned.members[0].affiliationTeam).toBe("Atlantic Five Academy");
    expect(linkedSigned.members[0].scoutingAffiliationTeam).toBe("Nexus Academy");
  });
  it("trains academy members and progresses scouting monthly", () => {
    let academy = createInitialAcademy();
    const id = academy.prospects[0].id;
    academy = scoutYouthPlayer(academy, id); academy = scoutYouthPlayer(academy, id); academy = scoutYouthPlayer(academy, id);
    academy = signYouthPlayer(academy, id);
    const before = academy.members[0].aim;
    const next = advanceAcademyMonth(academy);
    expect(next.academy.members[0].aim).toBeGreaterThan(before);
    expect(next.academy.prospects[0].scouting).toBeGreaterThan(15);
  });
  it("generates a fresh intake and ages academy members at season end", () => {
    const academy = createInitialAcademy();
    const next = advanceAcademyMonth(academy, true).academy;
    expect(next.intakeSeason).toBe(2);
    expect(next.prospects.every(player => player.age >= 9 && player.age <= 16)).toBe(true);
    expect(next.prospects.length).toBeLessThanOrEqual(10);
    expect(next.league.round).toBe(0);
  });

  it("hires academy staff and gives the coach a monthly cost and training bonus", () => {
    const academy = hireAcademyCoach(createInitialAcademy());
    expect(academy.coach?.salary).toBe(4000);
    expect(advanceAcademyMonth({ ...academy, members: [{ ...createInitialAcademy().prospects[0], scouting: 100 }] }).academy.members[0].aim).toBeGreaterThan(57);
  });
  it("runs academy tournaments and tracks results and rewards", () => {
    let academy = createInitialAcademy();
    for (const prospect of [...academy.prospects]) {
      academy = scoutYouthPlayer(academy, prospect.id);
      academy = scoutYouthPlayer(academy, prospect.id);
      academy = scoutYouthPlayer(academy, prospect.id);
      academy = signYouthPlayer(academy, prospect.id);
    }
    const event = competeAcademyTournament(academy);
    expect(event.academy.eventsPlayed).toBe(1);
    expect(event.prize).toBeGreaterThan(0);
    expect(event.academy.reputation).toBeGreaterThan(0);
  });
  it("awards development progress in academy tournaments with higher rewards at higher tiers", () => {
    let academy = createInitialAcademy();
    for (const prospect of [...academy.prospects]) {
      academy = scoutYouthPlayer(academy, prospect.id);
      academy = scoutYouthPlayer(academy, prospect.id);
      academy = scoutYouthPlayer(academy, prospect.id);
      academy = signYouthPlayer(academy, prospect.id);
    }
    academy = { ...academy, members: academy.members.map(player => ({ ...player, age: 16, potential: 99, aim: 60, focus: "aim" as const, developmentProgress: 0 })) };
    expect(academyDevelopmentPercent(academy.members[0])).toBe(0);
    const local = competeAcademyTournament(academy, "local");
    expect(local.entryFee).toBe(1000);
    expect(local.developmentBonus).toBeGreaterThan(0);
    expect(academyDevelopmentPercent(local.academy.members[0])).toBeGreaterThan(0);
    const international = competeAcademyTournament(academy, "international");
    expect(international.entryFee).toBeGreaterThan(local.entryFee);
    expect(international.prize).toBeGreaterThan(local.prize);
    expect(international.developmentBonus).toBeGreaterThan(local.developmentBonus);
  });

  it("plays a five-round academy league and resolves playoffs", () => {
    let academy = createInitialAcademy();
    for (const prospect of [...academy.prospects]) { academy = scoutYouthPlayer(academy, prospect.id); academy = scoutYouthPlayer(academy, prospect.id); academy = scoutYouthPlayer(academy, prospect.id); academy = signYouthPlayer(academy, prospect.id); }
    academy = {...academy,members:academy.members.map(player=>({...player,aim:95,gamesense:95,utility:95,consistency:95,potential:99}))};
    for (let i=0;i<5;i++) academy = playAcademyLeagueMatch(academy).academy;
    expect(academy.league.round).toBe(5);
    expect(academy.league.results).toHaveLength(5);
    const playoff = playAcademyPlayoff(academy);
    expect(playoff.academy.league.champion).toBeTruthy();
    expect(() => playAcademyPlayoff(playoff.academy)).toThrow(/já foram/);
  });
  it("limits the annual prospect pool to twelve players", () => {
    const academy = {...createInitialAcademy(),prospects:[...createInitialAcademy().prospects,...createInitialAcademy().prospects,...createInitialAcademy().prospects]};
    expect(advanceAcademyMonth(academy,true).academy.prospects.length).toBeLessThanOrEqual(12);
  });
  it("prevents promotion to the main roster before age sixteen", () => {
    let academy = createInitialAcademy();
    const id = academy.prospects[0].id;
    academy = scoutYouthPlayer(academy,id); academy = scoutYouthPlayer(academy,id); academy = scoutYouthPlayer(academy,id);
    academy = signYouthPlayer(academy,id);
    const state = createInitialTransferState(starterTeam("Test"));
    expect(() => promoteYouthPlayer(academy,state,id,state.team.players[0].id,5000)).toThrow(/16 anos/);
  });
  it("adds graduates to the existing transfer market as free agents without a fee", () => {
    const base = createInitialAcademy();
    const graduate = { ...base.prospects[0], id: "alumni-market-1", age: 21, potential: 88 };
    const academy = advanceAcademyMonth({ ...base, members: [graduate] }, true).academy;
    const player = academy.alumni.find(member => member.id === graduate.id)!;
    const initial = createInitialTransferState(starterTeam("Atlantic Five"));
    const withFreeAgent = addGraduatesToFreeAgentMarket(initial, [player]);
    const marketPlayer = withFreeAgent.market.find(member => member.alumniId === player.id)!;
    expect(marketPlayer.freeAgent).toBe(true);
    expect(marketPlayer.value).toBe(0);
    expect(addGraduatesToFreeAgentMarket(withFreeAgent, [player]).market.filter(member => member.alumniId === player.id)).toHaveLength(1);
    const outgoing = withFreeAgent.team.players[0];
    const signed = negotiateTransfer(withFreeAgent, marketPlayer.id, outgoing.id, marketPlayer.askingSalary, 3);
    expect(signed.fee).toBe(0);
    const updatedAcademy = markAlumniAsContracted(academy, player.id, "Atlantic Five", marketPlayer.askingSalary, 3);
    expect(updatedAcademy.alumni.find(member => member.id === player.id)?.professionalTeam).toBe("Atlantic Five");
    const crowded = { ...initial, market: [...initial.market, ...Array.from({ length: 32 }, (_, index) => ({ ...initial.market[0], id: `old-alumni-${index}`, alumniId: `old-alumni-${index}`, freeAgent: true, value: 0 }))] };
    const preserved = addGraduatesToFreeAgentMarket(crowded, [player]);
    expect(preserved.market.filter(member => member.alumniId)).toHaveLength(33);
    expect(preserved.market.some(member => member.alumniId === player.id)).toBe(true);
  });
  it("keeps graduates without immediate offers in the free-agent pool until signed", () => {
    const base = createInitialAcademy();
    const graduate = { ...base.prospects[0], id: "age-twenty", age: 21, potential: 78 };
    const academy = advanceAcademyMonth({ ...base, members: [graduate] }, true).academy;
    const freeAgent = academy.alumni.find(player => player.id === graduate.id)!;
    expect(freeAgent.careerStatus).toBe("free-agent");
    expect(freeAgent.professionalTeam).toBeNull();
    expect(freeAgent.professionalOffers).toHaveLength(0);
  });
  it("promotes a youth player by replacing a first-team player and moving their contract", () => {
    let academy = createInitialAcademy();
    const id = academy.prospects[0].id;
    academy = scoutYouthPlayer(academy, id); academy = scoutYouthPlayer(academy, id); academy = scoutYouthPlayer(academy, id);
    academy = signYouthPlayer(academy, id);
    academy = {...academy,members:academy.members.map(player=>({...player,age:16}))};
    const state = createInitialTransferState(starterTeam("Test"));
    const promoted = promoteYouthPlayer(academy, state, id, state.team.players[0].id, 5000);
    expect(promoted.state.team.players).toHaveLength(5);
    expect(promoted.state.team.players.some(player => player.id === id)).toBe(true);
    expect(promoted.academy.members).toHaveLength(0);
    expect(promoted.state.contracts[id].monthsRemaining).toBe(36);
  });
});
