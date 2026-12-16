import { describe, expect, it } from "vitest";
import { starterTeam } from "./engine";
import { createInitialTransferState, negotiateTransfer } from "./transfers";
import { advanceAcademyMonth, addGraduatesToFreeAgentMarket, markAlumniAsContracted, competeAcademyTournament, discoverYouthProspect, createInitialAcademy, hireAcademyCoach, playAcademyLeagueMatch, playAcademyPlayoff, promoteYouthPlayer, scoutYouthPlayer, acceptAlumniOffer, signAcademyAlumni, signYouthPlayer, youthRecruitmentFee } from "./youth";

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
  it("creates a deterministic intake with five prospects", () => {
    expect(createInitialAcademy().prospects).toHaveLength(5);
    expect(createInitialAcademy().prospects.every(player => player.age >= 9 && player.age <= 16)).toBe(true);
    expect(createInitialAcademy().prospects.every(player => ["Ranked", "FACEIT"].includes(player.discoveryMode))).toBe(true);
    expect(createInitialAcademy().prospects.some(player => player.affiliationTeam)).toBe(true);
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
    const attached = { ...createInitialAcademy().prospects[1], affiliationTeam: "Nexus Academy" };
    const independent = { ...createInitialAcademy().prospects[2], affiliationTeam: null };
    expect(youthRecruitmentFee(attached)).toBeGreaterThan(youthRecruitmentFee(independent));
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
  });
import { describe, expect, it } from "vitest";
import { starterTeam } from "./engine";
import { createInitialTransferState } from "./transfers";
import { advanceAcademyMonth, addGraduatesToFreeAgentMarket, markAlumniAsContracted, competeAcademyTournament, discoverYouthProspect, createInitialAcademy, hireAcademyCoach, playAcademyLeagueMatch, playAcademyPlayoff, promoteYouthPlayer, scoutYouthPlayer, acceptAlumniOffer, signAcademyAlumni, signYouthPlayer, youthRecruitmentFee } from "./youth";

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
  it("creates a deterministic intake with five prospects", () => {
    expect(createInitialAcademy().prospects).toHaveLength(5);
    expect(createInitialAcademy().prospects.every(player => player.age >= 9 && player.age <= 16)).toBe(true);
    expect(createInitialAcademy().prospects.every(player => ["Ranked", "FACEIT"].includes(player.discoveryMode))).toBe(true);
    expect(createInitialAcademy().prospects.some(player => player.affiliationTeam)).toBe(true);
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
    const attached = { ...createInitialAcademy().prospects[1], affiliationTeam: "Nexus Academy" };
    const independent = { ...createInitialAcademy().prospects[2], affiliationTeam: null };
    expect(youthRecruitmentFee(attached)).toBeGreaterThan(youthRecruitmentFee(independent));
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
  it("generates professional offers at graduation and lets an alumnus accept one", () => {
    const base = createInitialAcademy();
    const graduate = { ...base.prospects[0], id: "graduate-offers", age: 21, potential: 94 };
    const aged = { ...base, members: [graduate] };
    const graduated = advanceAcademyMonth(aged, true).academy;
    const player = graduated.alumni.find(member => member.id === graduate.id)!;
    expect(player.age).toBe(22);
    expect(player.professionalOffers?.length).toBe(3);
    expect(player.professionalTeam).toBeNull();
    const signed = acceptAlumniOffer(graduated, player.id, 0);
    const signedPlayer = signed.alumni.find(member => member.id === player.id)!;
    expect(signedPlayer.professionalTeam).toBe(player.professionalOffers?.[0].team);
    expect(signedPlayer.professionalSalary).toBeGreaterThan(0);
    expect(signedPlayer.professionalContractYears).toBeGreaterThan(0);
    expect(signedPlayer.professionalOffers).toHaveLength(0);
    expect(signedPlayer.careerHistory?.length).toBeGreaterThan(1);
    expect(() => acceptAlumniOffer(signed, player.id, 0)).toThrow(/contrato profissional/);
  });
  it("keeps graduates without immediate offers in the free-agent pool until signed", () => {
    const base = createInitialAcademy();
    const graduate = { ...base.prospects[0], id: "age-twenty", age: 21, potential: 78 };
    const academy = advanceAcademyMonth({ ...base, members: [graduate] }, true).academy;
    const freeAgent = academy.alumni.find(player => player.id === graduate.id)!;
    expect(freeAgent.careerStatus).toBe("free-agent");
    expect(freeAgent.professionalTeam).toBeNull();
    expect(freeAgent.professionalOffers).toHaveLength(0);
    expect(() => acceptAlumniOffer(academy, graduate.id, 0)).toThrow(/indisponível/);
  });
  it("re-signs a graduated alumnus to the main roster while preserving the alumni record", () => {
    const base = createInitialAcademy();
    const graduate = { ...base.prospects[0], id: "alumni-return", age: 22, potential: 91 };
    const academy = { ...base, alumni: [graduate] };
    const state = createInitialTransferState(starterTeam("Test"));
    const signed = signAcademyAlumni(academy, state, graduate.id, state.team.players[0].id, 7000);
    expect(signed.state.team.players.some(player => player.id === graduate.id && player.name === graduate.name)).toBe(true);
    expect(signed.state.contracts[graduate.id].salary).toBe(7000);
    expect(signed.academy.alumni.some(player => player.id === graduate.id)).toBe(true);
    expect(() => signAcademyAlumni(signed.academy, signed.state, graduate.id, signed.state.team.players[1].id, 7000)).toThrow(/já pertence/);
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

    const base = createInitialAcademy();
    const graduate = { ...base.prospects[0], id: "graduate-offers", age: 21, potential: 94 };
    const aged = { ...base, members: [graduate] };
    const graduated = advanceAcademyMonth(aged, true).academy;
    const player = graduated.alumni.find(member => member.id === graduate.id)!;
    expect(player.age).toBe(22);
    expect(player.professionalOffers?.length).toBe(3);
    expect(player.professionalTeam).toBeNull();
    const signed = acceptAlumniOffer(graduated, player.id, 0);
    const signedPlayer = signed.alumni.find(member => member.id === player.id)!;
    expect(signedPlayer.professionalTeam).toBe(player.professionalOffers?.[0].team);
    expect(signedPlayer.professionalSalary).toBeGreaterThan(0);
    expect(signedPlayer.professionalContractYears).toBeGreaterThan(0);
    expect(signedPlayer.professionalOffers).toHaveLength(0);
    expect(signedPlayer.careerHistory?.length).toBeGreaterThan(1);
    expect(() => acceptAlumniOffer(signed, player.id, 0)).toThrow(/contrato profissional/);
  });
  it("keeps graduates without immediate offers in the free-agent pool until signed", () => {
    const base = createInitialAcademy();
    const graduate = { ...base.prospects[0], id: "age-twenty", age: 21, potential: 78 };
    const academy = advanceAcademyMonth({ ...base, members: [graduate] }, true).academy;
    const freeAgent = academy.alumni.find(player => player.id === graduate.id)!;
    expect(freeAgent.careerStatus).toBe("free-agent");
    expect(freeAgent.professionalTeam).toBeNull();
    expect(freeAgent.professionalOffers).toHaveLength(0);
    expect(() => acceptAlumniOffer(academy, graduate.id, 0)).toThrow(/indisponível/);
  });
  it("re-signs a graduated alumnus to the main roster while preserving the alumni record", () => {
    const base = createInitialAcademy();
    const graduate = { ...base.prospects[0], id: "alumni-return", age: 22, potential: 91 };
    const academy = { ...base, alumni: [graduate] };
    const state = createInitialTransferState(starterTeam("Test"));
    const signed = signAcademyAlumni(academy, state, graduate.id, state.team.players[0].id, 7000);
    expect(signed.state.team.players.some(player => player.id === graduate.id && player.name === graduate.name)).toBe(true);
    expect(signed.state.contracts[graduate.id].salary).toBe(7000);
    expect(signed.academy.alumni.some(player => player.id === graduate.id)).toBe(true);
    expect(() => signAcademyAlumni(signed.academy, signed.state, graduate.id, signed.state.team.players[1].id, 7000)).toThrow(/já pertence/);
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
