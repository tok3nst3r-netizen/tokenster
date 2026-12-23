import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, Crosshair, Gamepad2, Medal, RefreshCw, Shield, Swords, Trophy, Users } from "lucide-react";
import { MAPS, interpolateRoundVisualFrame, simulateMatchFlow, starterTeam, type MatchCompetition, type MatchResult, type MatchStep, type RoundPlan, type Team, type PostPlantAction, type RoundVisualFrame } from "./engine";
import { MAP_DATA, getNukeFloor } from "./mapData";
import { getMapCollisionWalls, getMapGeometryStatus, type PlayableMapId } from "./mapGeometry";
import type { BuyStrategy } from "./economy";
import { applyCircuitPoints, buildCircuitCompetition, circuitQualificationRules, getCircuitCalendar, rankCircuitClubs, simulateCircuitFixture } from "./circuit";
import { currentTeamPlayerEntries, rankHLTVPlayers, rankHLTVTeams } from "./rankings";
import { advanceCareerMonth, awardRegionalInfluence, contractTimeLabel, createInitialTransferState, getContractStatus, negotiateTransfer, recordRegionalClubMatch, regionalInternationalSlots, simulateInternationalTournamentMatch, REGIONS, renewContract, type TransferState } from "./transfers";
import { CAREER_SAVE_KEY, parseCareer, serializeCareer } from "./career";
import { ACTIVE_DUTY_MAPS, DEFAULT_TACTICS, ROUND_APPROACH_LABELS, getRoundApproachOptions, runBestOfThreeVeto, type MatchTactics } from "./tactics";
import { appendPlayerMessageTranscript, generatePlayerContactReply } from "./relations";
import { getVoiceCallout, inferVoiceCallout, playVoiceCallout } from "./voiceComms";
import { agePlayersOneYear, applyAnnualDevelopmentBonus, recordMatchDevelopment, setPlayerDevelopmentFocus, type PlayerDevelopmentLedger, type PlayerTrainingFocus } from "./development";
import { advanceAcademyMonth, addGraduatesToFreeAgentMarket, addUnplacedProspectsToFreeAgentMarket, markAlumniAsContracted, competeAcademyTournament, createInitialAcademy, hireAcademyCoach, playAcademyLeagueMatch, playAcademyPlayoff, promoteYouthPlayer, discoverYouthProspect, scoutYouthPlayer, setYouthTrainingFocus, signYouthPlayer, youthRecruitmentFee, academyDevelopmentPercent, type AcademyState, type TrainingFocus, type AcademyTournamentTier } from "./youth";

const playerOverallLabel = (player: { aim: number; gamesense: number; utility: number; consistency: number }) => Math.round(player.aim * .34 + player.gamesense * .28 + player.utility * .16 + player.consistency * .22);

const initialHome = starterTeam("Atlantic Five");
const normalizeGrowthProfile = (team: Team): Team => ({
  ...team,
  players: team.players.map((player, index) => ({
    ...player,
    age: player.age ?? [24, 20, 22, 23, 25][index] ?? 24,
    potential: player.potential ?? Math.min(99, playerOverallLabel(player) + [12, 18, 16, 14, 10][index]),
  })),
});
const initialAway = starterTeam("Rival Esports");
initialAway.players = initialAway.players.map((p, i) => ({ ...p, id: `rival-${i}`, name: ["Kairo", "Vex", "Lynx", "Sage", "Orbit"][i], aim: p.aim + (i % 2 ? 3 : -2) }));
initialAway.rating = 74;

export default function App() {
  const [savedCareer] = useState(() => { try { return parseCareer(localStorage.getItem(CAREER_SAVE_KEY)); } catch { return null; } });
  const [home, setHome] = useState<Team>(() => normalizeGrowthProfile(savedCareer?.home ?? initialHome));
  const [away] = useState<Team>(initialAway);
  const [transferState, setTransferState] = useState<TransferState>(() => {
    const state = savedCareer?.transferState ?? createInitialTransferState(initialHome);
    return { ...state, team: normalizeGrowthProfile(state.team) };
  });
  const [outgoingPlayerId, setOutgoingPlayerId] = useState(savedCareer?.home.players[0].id ?? initialHome.players[0].id);
  const [transferNotice, setTransferNotice] = useState("");
  const [faceitFilter, setFaceitFilter] = useState("");
  const [rankedFilter, setRankedFilter] = useState("");
  const [freeAgentFilter, setFreeAgentFilter] = useState("");
  const [contractedFilter, setContractedFilter] = useState("");
  const [selectedListing, setSelectedListing] = useState<{id:string;source:"prospect"|"free-agent"|"contracted"|"academy"}|null>(null);
  const [conversationOpen, setConversationOpen] = useState(false);
  const [conversationInput, setConversationInput] = useState("");
  const [conversationReply, setConversationReply] = useState("");
  const [conversationHistory, setConversationHistory] = useState<Record<string, string>>(() => savedCareer?.conversationHistory ?? {});
  const [renewalYears, setRenewalYears] = useState(2);
  const [careerNotice, setCareerNotice] = useState("");
  const [clock, setClock] = useState(() => savedCareer?.clock ?? { season: 1, month: 1 });
  const [map, setMap] = useState(() => savedCareer?.map ?? MAPS[0]);
  const [nukeFloor, setNukeFloor] = useState<"lower" | "main" | "upper">("main");
  const [matchCompetition, setMatchCompetition] = useState<MatchCompetition>(() => savedCareer?.matchCompetition ?? "regional");
  const [buyStrategy, setBuyStrategy] = useState<BuyStrategy>(() => savedCareer?.buyStrategy ?? "balanced");
  const [tactics, setTactics] = useState<MatchTactics>(() => savedCareer?.tactics ?? DEFAULT_TACTICS);
  const [preMatchPrepared, setPreMatchPrepared] = useState(false);
  const [roundPrompt, setRoundPrompt] = useState<Extract<MatchStep, { type: "choose" }> | null>(null);
  const [roundLogs, setRoundLogs] = useState<Extract<MatchStep, { type: "round" }>["log"][]>([]);
  const [currentRoundPlan, setCurrentRoundPlan] = useState<RoundPlan>({});
  const [visualFrame, setVisualFrame] = useState<RoundVisualFrame | null>(null);
  const [visualFrames, setVisualFrames] = useState<RoundVisualFrame[]>([]);
  const [visualIndex, setVisualIndex] = useState(0);
  const [visualPlayback, setVisualPlayback] = useState(false);
  const [voiceCommsEnabled, setVoiceCommsEnabled] = useState(() => localStorage.getItem("cs2m-voice-enabled") !== "false");
  const [gameEffectsEnabled, setGameEffectsEnabled] = useState(() => localStorage.getItem("cs2m-effects-enabled") !== "false");
  const [masterVolume, setMasterVolume] = useState(() => Number(localStorage.getItem("cs2m-master-volume") ?? "0.65"));
  const [screen, setScreen] = useState<"menu" | "game">("menu");
  const [careerSection, setCareerSection] = useState<"overview" | "champions" | "faceit" | "ranked" | "players" | "teams" | "finances" | "history" | "season" | "circuit">("overview");
  const [seasonSubpage, setSeasonSubpage] = useState("training");
  const [soundSettingsOpen, setSoundSettingsOpen] = useState(false);
  const [menuTransition, setMenuTransition] = useState(false);
  const [transitionLabel, setTransitionLabel] = useState("A ENTRAR NA ARENA");
  const [transitionOrigin, setTransitionOrigin] = useState({ x: 0, y: 0 });
  const menuAudioContextRef = useRef<AudioContext | null>(null);
  const effectsAudioContextRef = useRef<AudioContext | null>(null);
  const menuAmbienceGainRef = useRef<GainNode | null>(null);
  const voiceCooldowns = useRef(new Map<string, number>());
  useEffect(() => {
    localStorage.setItem("cs2m-voice-enabled", String(voiceCommsEnabled));
    localStorage.setItem("cs2m-effects-enabled", String(gameEffectsEnabled));
    localStorage.setItem("cs2m-master-volume", String(masterVolume));
  }, [voiceCommsEnabled, gameEffectsEnabled, masterVolume]);
  const ensureMenuAmbience = () => {
    if (typeof window === "undefined" || screen !== "menu" || masterVolume <= 0) return;
    const AudioContextClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    let context = menuAudioContextRef.current;
    if (!context) {
      context = new AudioContextClass();
      const master = context.createGain();
      master.gain.value = masterVolume * 0.075;
      master.connect(context.destination);
      const low = context.createOscillator();
      low.type = "sine"; low.frequency.value = 46;
      const mid = context.createOscillator();
      mid.type = "triangle"; mid.frequency.value = 69.3;
      const harmonic = context.createOscillator();
      harmonic.type = "sine"; harmonic.frequency.value = 110;
      const lowGain = context.createGain(); lowGain.gain.value = 0.72;
      const midGain = context.createGain(); midGain.gain.value = 0.16;
      const harmonicGain = context.createGain(); harmonicGain.gain.value = 0.045;
      low.connect(lowGain); lowGain.connect(master);
      mid.connect(midGain); midGain.connect(master);
      harmonic.connect(harmonicGain); harmonicGain.connect(master);
      const lfo = context.createOscillator(); lfo.frequency.value = 0.075;
      const lfoGain = context.createGain(); lfoGain.gain.value = 0.012;
      lfo.connect(lfoGain); lfoGain.connect(master.gain);
      low.start(); mid.start(); harmonic.start(); lfo.start();
      menuAudioContextRef.current = context;
      menuAmbienceGainRef.current = master;
    }
    const ambienceGain = menuAmbienceGainRef.current;
    if (ambienceGain) ambienceGain.gain.setTargetAtTime(masterVolume * 0.075, context.currentTime, 0.18);
    void context.resume().catch(() => undefined);
  };
  const playMenuTransitionSound = () => {
    const AudioContextClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass || masterVolume <= 0) return;
    let context = menuAudioContextRef.current;
    if (!context || context.state === "closed") {
      context = new AudioContextClass();
      menuAudioContextRef.current = context;
    }
    const now = context.currentTime;
    const shot = context.createOscillator();
    const shotGain = context.createGain();
    const output = context.createGain();
    output.gain.value = masterVolume * 0.32;
    output.connect(context.destination);
    shot.type = "sawtooth";
    shot.frequency.setValueAtTime(145, now);
    shot.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    shotGain.gain.setValueAtTime(0.0001, now);
    shotGain.gain.exponentialRampToValueAtTime(0.28, now + 0.008);
    shotGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    shot.connect(shotGain); shotGain.connect(output);
    shot.start(now); shot.stop(now + 0.18);
    // Short, low-cost noise burst: 0.24 s instead of allocating a long ambience buffer.
    const length = Math.floor(context.sampleRate * 0.24);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1500, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.23);
    const smokeGain = context.createGain();
    smokeGain.gain.setValueAtTime(0.0001, now + 0.07);
    smokeGain.gain.exponentialRampToValueAtTime(0.12, now + 0.11);
    smokeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    noise.connect(filter); filter.connect(smokeGain); smokeGain.connect(output);
    noise.start(now + 0.06); noise.stop(now + 0.25);
    noise.onended = () => { output.disconnect(); };
    void context.resume().catch(() => undefined);
  };
  const transitionTo = (target: "menu" | "game" | "sound" | "new", source?: HTMLElement) => {
    if (menuTransition) return;
    if (source) { const rect = source.getBoundingClientRect(); setTransitionOrigin({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }); }
    else setTransitionOrigin({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    ensureMenuAmbience();
    setTransitionLabel(target === "game" ? "A ENTRAR NA ARENA" : target === "sound" ? "A AJUSTAR O EQUIPAMENTO" : target === "new" ? "A PREPARAR UMA NOVA ÉPOCA" : "A REGRESSAR AO MENU");
    setMenuTransition(true);
    playMenuTransitionSound();
    const transitionDuration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 50 : 1120;
    window.setTimeout(() => {
      if (target === "game") setScreen("game");
      else if (target === "menu") { setScreen("menu"); setSoundSettingsOpen(false); }
      else if (target === "sound") setSoundSettingsOpen(true);
      else { localStorage.removeItem(CAREER_SAVE_KEY); window.location.reload(); }
      setMenuTransition(false);
    }, transitionDuration);
  };
  useEffect(() => {
    if (screen === "menu") ensureMenuAmbience();
    else {
      const context = menuAudioContextRef.current;
      if (context && context.state !== "closed") void context.close().catch(() => undefined);
      menuAudioContextRef.current = null; menuAmbienceGainRef.current = null;
    }
  }, [screen, masterVolume]);
  useEffect(() => () => {
    const menuContext = menuAudioContextRef.current;
    const effectsContext = effectsAudioContextRef.current;
    if (menuContext && menuContext.state !== "closed") void menuContext.close().catch(() => undefined);
    if (effectsContext && effectsContext.state !== "closed") void effectsContext.close().catch(() => undefined);
  }, []);

  const pendingPrompt = useRef<Extract<MatchStep, { type: "choose" }> | null>(null);
  const matchFlow = useRef<Generator<MatchStep, MatchResult, RoundPlan | undefined> | null>(null);
  const [academy, setAcademy] = useState<AcademyState>(() => savedCareer?.academy ?? createInitialAcademy(savedCareer?.clock.season ?? 1));
  const [development, setDevelopment] = useState<PlayerDevelopmentLedger>(() => savedCareer?.development ?? {});
  const [youthNotice, setYouthNotice] = useState("");
  const [youthOutgoingId, setYouthOutgoingId] = useState(savedCareer?.home.players[0].id ?? initialHome.players[0].id);
  const [veto, setVeto] = useState<{ maps: string[]; actions: { team: string; action: string; map: string }[] } | null>(null);
  const [homeVetoPicks, setHomeVetoPicks] = useState<string[]>(["Mirage", "Nuke"]);
  const [awayVetoPicks, setAwayVetoPicks] = useState<string[]>(["Inferno", "Ancient"]);
  const [manualLoadout, setManualLoadout] = useState<Record<string, string>>(() => savedCareer?.manualLoadout ?? Object.fromEntries(initialHome.players.map(p => [p.id, p.role === "AWPer" ? "awp" : "ak47"])));
  const [result, setResult] = useState<MatchResult | null>(() => savedCareer?.result ?? null);
  const [history, setHistory] = useState<MatchResult[]>(() => savedCareer?.history ?? []);
  const homeAvg = useMemo(() => Math.round(home.players.reduce((n, p) => n + p.aim + p.gamesense + p.utility + p.consistency, 0) / 20), [home]);
  const awayAvg = useMemo(() => Math.round(away.players.reduce((n, p) => n + p.aim + p.gamesense + p.utility + p.consistency, 0) / 20), [away]);
  const hltvPlayerRanking = useMemo(() => rankHLTVPlayers(history, currentTeamPlayerEntries(home, academy.members)), [history, home, academy.members]);
  const hltvTeamRanking = useMemo(() => rankHLTVTeams(transferState.internationalSeasonClubRecords, transferState.circuitCompetitions, clock.season, history), [transferState.internationalSeasonClubRecords, transferState.circuitCompetitions, clock.season, history]);
  const academyStaffSalary = academy.coach?.salary ?? 0;
  const monthlyOperatingCosts = transferState.finance.monthlyWages + academyStaffSalary;
  const operatingRunwayMonths = monthlyOperatingCosts > 0 ? Math.floor(transferState.finance.operatingCash / monthlyOperatingCosts) : 0;
  const championRecords = useMemo(() => {
    const archived = transferState.championHistory ?? [];
    const currentTournament = transferState.internationalTournament;
    if (!currentTournament?.champion || archived.some(record => record.season === currentTournament.season)) return archived;
    const region = currentTournament.qualifiedClubs.find(club => club.teamName === currentTournament.champion)?.region;
    return [...archived, { teamName: currentTournament.champion, season: currentTournament.season, region }];
  }, [transferState.championHistory, transferState.internationalTournament]);
  const faceitProspects = useMemo(() => academy.prospects.filter(player => player.discoveryMode === "FACEIT" && player.name.toLowerCase().includes(faceitFilter.toLowerCase())), [academy.prospects, faceitFilter]);
  const rankedProspects = useMemo(() => academy.prospects.filter(player => player.discoveryMode !== "FACEIT" && player.name.toLowerCase().includes(rankedFilter.toLowerCase())), [academy.prospects, rankedFilter]);
  const filteredFreeAgents = useMemo(() => transferState.market.filter(player => player.freeAgent && player.name.toLowerCase().includes(freeAgentFilter.toLowerCase())), [transferState.market, freeAgentFilter]);
  const contractedPlayers = useMemo(() => [
    ...home.players.map(player => ({ ...player, listingId: player.id, listingTeam: home.name, listingAge: null as number | null, listingContract: transferState.contracts[player.id]?.monthsRemaining ?? 0 })),
    ...academy.members.map(player => ({ ...player, listingId: player.id, listingTeam: player.affiliationTeam ?? `${home.name} Academy`, listingAge: player.age, listingContract: null as number | null })),
  ].filter(player => player.name.toLowerCase().includes(contractedFilter.toLowerCase())), [home.players, home.name, academy.members, transferState.contracts, contractedFilter]);
  const selectedProspect = selectedListing?.source === "prospect" ? academy.prospects.find(player => player.id === selectedListing.id) : undefined;
  const selectedFreeAgent = selectedListing?.source === "free-agent" ? transferState.market.find(player => player.id === selectedListing.id && player.freeAgent) : undefined;
  const selectedTeamPlayer = selectedListing?.source === "contracted" ? home.players.find(player => player.id === selectedListing.id) : undefined;
  const selectedAcademyPlayer = selectedListing?.source === "academy" ? academy.members.find(player => player.id === selectedListing.id) : undefined;
  const selectedPlayer = selectedProspect ?? selectedFreeAgent ?? selectedTeamPlayer ?? selectedAcademyPlayer;

  useEffect(() => {
    try { localStorage.setItem(CAREER_SAVE_KEY, serializeCareer({ schema: 2, academy, development, savedAt: new Date().toISOString(), home, transferState, history, result, map, matchCompetition, buyStrategy, manualLoadout, clock, tactics, conversationHistory })); }
    catch { setCareerNotice("Não foi possível guardar a carreira neste navegador."); }
  }, [home, transferState, history, result, map, matchCompetition, buyStrategy, manualLoadout, clock, tactics, academy, development, conversationHistory]);

  useEffect(() => {
    setConversationReply(selectedListing ? conversationHistory[selectedListing.id] ?? "" : "");
  }, [selectedListing?.id, selectedListing?.source, conversationHistory]);

  useEffect(() => {
    if (!voiceCommsEnabled || !visualFrame) return;
    const event = visualFrame.voiceEvent;
    const callout = event ? getVoiceCallout(event.category) : inferVoiceCallout(visualFrame.message);
    if (callout) playVoiceCallout(callout, {
      enabled: true, volume: masterVolume, language: "pt-PT",
      speakerId: event?.speakerId ?? "team-default",
      cooldowns: voiceCooldowns.current,
    });
  }, [visualFrame?.message, visualFrame?.voiceEvent, voiceCommsEnabled, masterVolume]);
  useEffect(() => {
    const event = visualFrame?.voiceEvent;
    if (!gameEffectsEnabled || !event || masterVolume <= 0 || typeof window === "undefined") return;
    const AudioContextClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    let context = effectsAudioContextRef.current;
    if (!context || context.state === "closed") {
      context = new AudioContextClass();
      effectsAudioContextRef.current = context;
    }
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    const frequencies: Record<string, number> = { flash: 880, smoke: 330, grenade: 145, "bomb-planted": 520, "enemy-down": 660 };
    oscillator.frequency.value = frequencies[event.category] ?? 440;
    oscillator.type = event.category === "grenade" ? "sawtooth" : "sine";
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, masterVolume * 0.12), now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.start(now); oscillator.stop(now + 0.19);

  }, [visualFrame?.voiceEvent, gameEffectsEnabled, masterVolume]);
  useEffect(() => {
    if (!visualPlayback || visualFrames.length === 0) return;
    const current = visualFrames[visualIndex];
    const next = visualFrames[visualIndex + 1];
    if (!current || !next) {
      setVisualPlayback(false);
      setVisualFrames([]);
      setRoundPrompt(pendingPrompt.current);
      pendingPrompt.current = null;
      return;
    }
    const segmentDuration = Math.max(90, Math.min(420, (next.elapsedSeconds - current.elapsedSeconds) * 180));
    const startedAt = performance.now();
    let lastPaintAt = startedAt - 1000 / 30;
    let animationId = 0;
    const animate = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / segmentDuration);
      // Cap React state updates at ~30 FPS while always rendering the exact final snapshot.
      if (progress >= 1 || now - lastPaintAt >= 1000 / 30) {
        setVisualFrame(interpolateRoundVisualFrame(current, next, progress));
        lastPaintAt = now;
      }
      if (progress >= 1) setVisualIndex(index => index + 1);
      else animationId = window.requestAnimationFrame(animate);
    };
    animationId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(animationId);
  }, [visualPlayback, visualFrames, visualIndex]);

  const advanceMonth = () => {
    try {
      const coachSalary = academy.coach?.salary ?? 0;
      const next = advanceCareerMonth(transferState, clock, coachSalary);
      const seasonEnd = clock.month === 12;
      const seasonAwardPlayers = seasonEnd ? agePlayersOneYear(applyAnnualDevelopmentBonus(next.state.team.players, development, clock.season)) : next.state.team.players;
      const nextTeam = { ...next.state.team, players: seasonAwardPlayers };
      setTransferState({ ...next.state, team: nextTeam }); setHome(nextTeam); setClock(next.clock);
      if (seasonEnd) setCareerNotice(old => `${old} Bónus anual de desenvolvimento aplicado com base no rendimento da época.`);
      const youthMonth = advanceAcademyMonth(academy, seasonEnd); setAcademy(youthMonth.academy);
      const graduated = youthMonth.academy.alumni.filter(player => !(academy.alumni ?? []).some(previous => previous.id === player.id));
      const unplacedProspects = youthMonth.unplacedProspects;
      const marketWithGraduates = addGraduatesToFreeAgentMarket(next.state, graduated);
      const marketWithAllFreeAgents = addUnplacedProspectsToFreeAgentMarket(marketWithGraduates, unplacedProspects);
      setTransferState(marketWithAllFreeAgents);
      const freeAgentNotice = unplacedProspects.length ? ` ${unplacedProspects.map(player => player.name).join(", ")} sem contrato entraram no mercado de free agents.` : "";
      setYouthNotice(`${graduated.length ? `Formação concluída: ${graduated.map(player => player.name).join(", ")} entrou no mercado de free agents. ` : ""}${freeAgentNotice}${youthMonth.developed.length ? ` ${youthMonth.developed.length} jovem(ns) evoluíram este mês.` : !graduated.length && !unplacedProspects.length ? "Scouting atualizado; treino mensal concluído." : ""}`);
      setCareerNotice(`${clock.month === 12 ? `Nova época! ${next.developed.length ? `Evoluíram: ${next.developed.map(id => next.state.team.players.find(p => p.id === id)?.name).join(", ")}. ` : ""}${next.state.regionalSeasonResults?.length ? `Circuito internacional: ${[...next.state.regionalSeasonResults].sort((a,b)=>b.points-a.points)[0].region} lidera; vagas para a próxima época: ${next.state.regionalSeasonResults.map(item=>`${item.region} ${item.slots}`).join(" · ")}. ` : ""}` : ""}Mês pago: $ ${next.totalMonthlyCosts.toLocaleString("en-US")} em custos operacionais${coachSalary ? ` (inclui $ ${coachSalary.toLocaleString("en-US")} do treinador).` : "."}`);
    } catch (error) { setCareerNotice(error instanceof Error ? error.message : "Não foi possível avançar o calendário."); }
  };

  const handleYouthAction = (action: () => void) => { try { action(); } catch (error) { setYouthNotice(error instanceof Error ? error.message : "Não foi possível concluir a operação."); } };

  const play = () => {
    matchFlow.current = simulateMatchFlow(home, away, map, buyStrategy, manualLoadout, tactics, getMapCollisionWalls(map));
    const first = matchFlow.current.next();
    setResult(null); setRoundLogs([]); setCurrentRoundPlan({});
    setVisualFrame(null); setVisualFrames([]); setVisualPlayback(false); pendingPrompt.current = null;
    setRoundPrompt(first.done ? null : first.value.type === "choose" ? first.value : null);
  };
  const playNextRound = () => {
    if (!matchFlow.current || !roundPrompt || visualPlayback) return;
    let step = matchFlow.current.next(currentRoundPlan);
    const frames: RoundVisualFrame[] = [];
    let nextPrompt: Extract<MatchStep, { type: "choose" }> | null = null;
    while (!step.done) {
      if (step.value.type === "visual") {
        frames.push(step.value.frame);
        step = matchFlow.current.next();
        continue;
      }
      if (step.value.type === "round") {
        const completedLog = step.value.log;
        setRoundLogs(old => [...old, completedLog]);
        step = matchFlow.current.next();
        continue;
      }
      nextPrompt = step.value;
      if (nextPrompt.phase === "mid") setCurrentRoundPlan(old => ({ ...old, midRoundApproach: undefined, midRoundPrimaryAction: undefined }));
      else if (nextPrompt.phase === "afterplant") setCurrentRoundPlan(old => ({ ...old, postPlantAction: undefined }));
      else if (nextPrompt.phase === "round-end") setCurrentRoundPlan(old => ({ ...old, endRoundAction: undefined }));
      else setCurrentRoundPlan({});
      break;
    }
    if (step.done) {
      const completedMatch: MatchResult = { ...step.value, competition: matchCompetition };
      const developmentUpdate = recordMatchDevelopment(home.players, away, completedMatch, matchCompetition, clock.season, development);
      setDevelopment(developmentUpdate.ledger);
      setHome(old => ({ ...old, players: developmentUpdate.players }));
      setTransferState(old => ({ ...old, team: { ...old.team, players: developmentUpdate.players } }));
      setCareerNotice(`Desenvolvimento individual: ${home.players.map(player => `${player.name} +${(developmentUpdate.bonuses[player.id] ?? 0).toFixed(1)} XP`).join(" · ")}. Dificuldade adversária: ${developmentUpdate.enemyDifficulty}/100.`);
      setResult(completedMatch); setHistory(old => [completedMatch, ...old].slice(0, 8));
      setTransferState(old => recordRegionalClubMatch(old, home.players.map(player => player.nationality ?? "PT"), away.players.map(player => player.nationality ?? "PT"), completedMatch.winner, matchCompetition, home.name, away.name));
      setRoundPrompt(null); setPreMatchPrepared(false); matchFlow.current = null;
    } else if (frames.length) {
      pendingPrompt.current = nextPrompt;
      setRoundPrompt(null);
      setVisualFrames(frames); setVisualIndex(0); setVisualFrame(frames[0]); setVisualPlayback(true);
    } else {
      setRoundPrompt(nextPrompt);
    }
  };
  const updatePlayer = (id: string, value: string) => {
    setHome(old => ({ ...old, players: old.players.map(p => p.id === id ? { ...p, name: value } : p) }));
    setTransferState(old => ({ ...old, team: { ...old.team, players: old.team.players.map(p => p.id === id ? { ...p, name: value } : p) } }));
  };

  const sendPlayerMessage = () => {
    const message = conversationInput.trim();
    if (!message || !selectedPlayer) return;
    try {
      const context = selectedProspect ? "prospect" : selectedFreeAgent ? "free-agent" : selectedAcademyPlayer ? "academy" : "contracted";
      const reply = generatePlayerContactReply(selectedPlayer.name, message, context);
      const transcript = appendPlayerMessageTranscript(conversationHistory[selectedPlayer.id] ?? "", message, reply);
      setConversationHistory(old => ({ ...old, [selectedPlayer.id]: transcript }));
      setConversationReply(transcript);
      setConversationInput("");
    } catch (error) {
      setConversationReply(error instanceof Error ? error.message : "Não foi possível enviar a mensagem.");
    }
  };

    const soundPanel = <div className="sound-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSoundSettingsOpen(false); }}>
    <section className="sound-modal" role="dialog" aria-modal="true" aria-labelledby="sound-modal-title">
      <div className="sound-modal-head"><div><span className="eyebrow">CONFIGURAÇÃO</span><h2 id="sound-modal-title">Som e áudio</h2></div><button className="sound-close" aria-label="Fechar opções de som" onClick={() => setSoundSettingsOpen(false)}>×</button></div>
      <label className="volume-control"><span>VOLUME GERAL <b>{Math.round(masterVolume * 100)}%</b></span><input type="range" min="0" max="1" step="0.01" value={masterVolume} onChange={event => setMasterVolume(Number(event.target.value))}/></label>
      <label className="sound-toggle"><span><b>Comunicações de voz dos jogadores</b><small>Chamadas táticas faladas durante as rondas</small></span><input type="checkbox" checked={voiceCommsEnabled} onChange={event => setVoiceCommsEnabled(event.target.checked)}/></label>
      <label className="sound-toggle"><span><b>Efeitos sonoros do jogo</b><small>Alertas sonoros de granadas, flashes e acontecimentos</small></span><input type="checkbox" checked={gameEffectsEnabled} onChange={event => setGameEffectsEnabled(event.target.checked)}/></label>
      <p className="sound-note">Trilha ambiente original e procedural, criada para este jogo. As definições ficam guardadas neste dispositivo.</p>
      <button className="play-btn sound-back" onClick={() => setSoundSettingsOpen(false)}>VOLTAR</button>
    </section>
  </div>;

  return <>
    {screen === "menu" && <div className="main-menu-screen">
      <div className="main-menu-grain"/><div className="menu-scanline"/>
      <div className="main-menu-content">
        <div className="main-menu-brand"><Crosshair size={34}/><div><strong>CS2 <span>MANAGER</span></strong><small>ESPORTS MANAGEMENT SIMULATOR</small></div></div>
        <div className="main-menu-title"><span>CONSTRÓI A TUA DINASTIA</span><h1>O TEU JOGO.<br/><em>A TUA EQUIPA.</em></h1><p>Gere talento. Prepara estratégias. Domina a competição.</p></div>
        <nav className="main-menu-actions" aria-label="Menu principal">
          <button className="main-menu-primary" disabled={menuTransition} onClick={event => { ensureMenuAmbience(); if (window.confirm("Começar um novo jogo? A carreira atual será substituída.")) transitionTo("new", event.currentTarget); }}><Swords size={18}/> NOVO JOGO <span>→</span></button>
          <button disabled={!savedCareer || menuTransition} onClick={event => transitionTo("game", event.currentTarget)}><Activity size={17}/> CARREGAR JOGO GUARDADO <span>→</span></button>
          <button disabled={menuTransition} onClick={event => transitionTo("sound", event.currentTarget)}><Shield size={17}/> OPÇÕES DE SOM <span>→</span></button>
          <button disabled={menuTransition} onClick={() => { const electronWindow = window as Window & { close?: () => void }; electronWindow.close?.(); }}><span className="menu-exit-mark">×</span> SAIR DO JOGO</button>
        </nav>
        <div className="main-menu-footer"><span>BUILD 2.13.1</span><span>TACTICAL MANAGEMENT EXPERIENCE</span></div>
      </div>
      {soundSettingsOpen && soundPanel}
    </div>}
    {menuTransition && <div className="combat-transition" aria-hidden="true">
      <div className="transition-flash" style={{ left: `${transitionOrigin.x}px`, top: `${transitionOrigin.y}px` }}/><div className="transition-tracer" style={{ top: `${transitionOrigin.y}px` }}/><div className="transition-impact" style={{ left: `${transitionOrigin.x}px`, top: `${transitionOrigin.y}px` }}><i/><i/><i/></div>
      <div className="transition-smoke"><span/><span/><span/></div>
      <div className="transition-caption"><b>{transitionLabel}</b><small>CS2 MANAGER // OPERAÇÃO EM CURSO</small></div>
    </div>}
    {screen === "game" && <main className="shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><Crosshair size={22}/></div><div><strong>CS2 <span>MANAGER</span></strong><small>ESPORTS MANAGEMENT SIMULATOR</small></div></div>
      <div className="version"><button className="subtle-btn menu-return" onClick={event => transitionTo("menu", event.currentTarget)}>MENU PRINCIPAL</button><button className="subtle-btn" onClick={() => setSoundSettingsOpen(true)}>SOM</button><span className="live-dot"/> BUILD 2.13.1 <span className="divider-v"/> MATCH ENGINE</div>
    </header>


    <nav className="career-nav" aria-label="Menu da carreira">
      {([
        ["overview","Visão geral"],["champions","Campeões"],["faceit","FACEIT"],["ranked","Ranked"],["players","Jogadores"],["teams","Equipas"],["finances","Finanças"],["history","Histórico"],["season","Planeamento da temporada"],["circuit","Circuito de torneios"]
      ] as const).map(([id,label]) => <button key={id} className={careerSection === id ? "career-nav-active" : ""} onClick={() => setCareerSection(id)}>{label}</button>)}
    </nav>
    {careerSection === "overview" ? <>
    <section className="hero">
      <div className="hero-copy"><div className="eyebrow"><span/> MODO CARREIRA · SIMULAÇÃO</div><h1>Constrói a tua<br/><em>dinastia.</em></h1><p>Gere talento, prepara a equipa e domina o servidor. Cada ronda conta.</p></div>
      <div className="hero-art"><div className="ring ring-a"/><div className="ring ring-b"/><div className="crosshair-big"><Crosshair size={116} strokeWidth={0.8}/></div><div className="hero-stat"><span>FORMATO</span><strong>MR12</strong><small>13 RONDAS PARA VENCER</small></div></div>
    </section>

    <section className="section-head"><div><span className="eyebrow">01 / CENTRO DE JOGO</span><h2>Próxima partida</h2></div><span className="tag"><Activity size={14}/> SIMULAÇÃO ATIVA</span></section>
    <section className="match-card">
      <div className="match-meta"><span><Shield size={14}/> {matchCompetition === "international" ? "COMPETIÇÃO INTERNACIONAL" : "COMPETIÇÃO REGIONAL"}</span><span>MAPA: <b>{map.toUpperCase()}</b></span><span>ESTILO: <b>{tactics.attack.style === "aggressive" ? "AGRESSIVO" : tactics.attack.style === "defensive" ? "PASSIVO" : "CADENCIADO"}</b></span><label>BO1</label></div>
      <div className="versus">
        <div className="team-block home-team"><div className="team-logo">AF</div><div><span>CASA · CT / T</span><h3>{home.name}</h3><small>FORÇA MÉDIA <b>{homeAvg}</b></small></div></div>
        <div className="score-box">{result ? <><strong>{result.score[0]} <i>:</i> {result.score[1]}</strong><small>{result.winner === "draw" ? "EMPATE" : result.winner === "home" ? "VITÓRIA DA CASA" : "DERROTA"}</small></> : roundPrompt ? <><strong>{roundPrompt.score[0]} <i>:</i> {roundPrompt.score[1]}</strong><small>RONDA {roundPrompt.round} · EM CURSO</small></> : <><strong>VS</strong><small>AGUARDANDO JOGO</small></>}</div>
        <div className="team-block away-team"><div><span>VISITANTE · T / CT</span><h3>{away.name}</h3><small>FORÇA MÉDIA <b>{awayAvg}</b></small></div><div className="team-logo rival">RE</div></div>
      </div>
      <div className="match-controls"><div className="map-select"><label htmlFor="map">ESCOLHER MAPA</label><select id="map" disabled={preMatchPrepared || !!roundPrompt} value={map} onChange={e => setMap(e.target.value)}>{ACTIVE_DUTY_MAPS.map(m => <option key={m}>{m}</option>)}</select><p role="status" aria-live="polite" className="market-generation-note map-geometry-status">{getMapGeometryStatus(map as PlayableMapId).available ? `Geometria de colisão: ${getMapGeometryStatus(map as PlayableMapId).status} · ${getMapGeometryStatus(map as PlayableMapId).wallCount} segmentos` : "Geometria física detalhada ainda não importada para este mapa; a simulação usa rotas táticas aproximadas."}</p></div><div className="map-select"><label htmlFor="match-competition">TIPO DE COMPETIÇÃO</label><select id="match-competition" disabled={preMatchPrepared || !!roundPrompt} value={matchCompetition} onChange={event => setMatchCompetition(event.target.value as MatchCompetition)}><option value="regional">Regional / Nacional (+1 influência)</option><option value="international">Internacional (+3 influência)</option></select></div><div className="map-select"><label htmlFor="buy-strategy">ESTRATÉGIA ECONÓMICA</label><select id="buy-strategy" disabled={preMatchPrepared || !!roundPrompt} value={buyStrategy} onChange={e => setBuyStrategy(e.target.value as BuyStrategy)}><option value="balanced">Equilibrada</option><option value="full">Compra completa</option><option value="force">Force buy</option><option value="eco">Eco / poupar</option><option value="full-eco">Full eco (não comprar nada)</option><option value="manual">Manual por jogador</option></select></div>{roundPrompt ? <button className="play-btn" disabled><Swords size={17}/>PARTIDA EM CURSO</button> : !preMatchPrepared ? <button className="play-btn" onClick={() => setPreMatchPrepared(true)}><Shield size={17}/>CONFIRMAR PREPARAÇÃO · D-1 <span>→</span></button> : <button className="play-btn" onClick={play}><Swords size={17}/>DIA DE JOGO · INICIAR <span>→</span></button>}</div>
    </section>

    <section className="panel career-panel">
      <div className="panel-head"><div><span className="eyebrow">02 / PREPARAÇÃO</span><h2>Sala tática</h2></div><span className="tag">TÁTICAS COM IMPACTO NO MOTOR</span></div>
      <div className="tactic-grid">
        <div className="tactic-side">
          <h3>IDENTIDADE TÁTICA · DEFINIR 1 DIA ANTES</h3>
          <p className="market-generation-note">O estilo escolhido prepara a equipa para o encontro inteiro e influencia o ritmo, a agressividade e a gestão do risco.</p>
          <label>Estilo de jogo
            <select disabled={preMatchPrepared || !!roundPrompt} value={tactics.attack.style === "aggressive" ? "aggressive" : tactics.attack.style === "defensive" ? "passive" : "cadenced"} onChange={e => {
              const style = e.target.value as "aggressive" | "passive" | "cadenced";
              setTactics(old => ({ attack: { ...old.attack, style: style === "passive" ? "defensive" : style === "cadenced" ? "structured" : "aggressive", aggression: style === "aggressive" ? 78 : style === "passive" ? 30 : 48, pace: style === "aggressive" ? 82 : style === "passive" ? 28 : 52, risk: style === "aggressive" ? 72 : style === "passive" ? 24 : 38 }, defence: { ...old.defence, style: style === "passive" ? "defensive" : style === "cadenced" ? "structured" : "aggressive", aggression: style === "aggressive" ? 72 : style === "passive" ? 28 : 46, pace: style === "aggressive" ? 76 : style === "passive" ? 30 : 50, risk: style === "aggressive" ? 68 : style === "passive" ? 22 : 36 } }));
            }}>
              <option value="aggressive">Agressivo — pressão e ritmo alto</option>
              <option value="passive">Passivo — segurança e reação</option>
              <option value="cadenced">Cadenciado — controlo e execução ponderada</option>
            </select>
          </label>
          <div className="career-actions"><span>{preMatchPrepared ? "Preparação D-1 confirmada. O estilo está bloqueado; inicia a partida no dia seguinte." : "Define a identidade tática antes de confirmar a preparação D-1. As ordens de cada ronda são escolhidas durante a partida."}</span>{preMatchPrepared && <button className="subtle-btn" onClick={() => setPreMatchPrepared(false)}>ALTERAR PREPARAÇÃO</button>}</div>
        </div>
      </div>
      {roundPrompt && <div className="decision-pause" role="status" aria-live="polite">
        <div><span className="decision-pause-dot"/><strong>SIMULAÇÃO PAUSADA</strong><small>A ronda só continua depois da decisão do treinador.</small></div>
        <span>{roundPrompt.phase === "start" ? "ANTES DA SAÍDA" : roundPrompt.phase === "mid" ? "DECISÃO DURANTE A RONDA" : roundPrompt.phase === "afterplant" ? "PÓS-PLANT" : roundPrompt.phase === "failed-entry" ? "ENTRADA FALHADA" : "FIM DE RONDA"} · R{String(roundPrompt.round).padStart(2, "0")}</span>
      </div>}
      {(visualFrame || roundPrompt) && <section className="tactical-replay" aria-label="Reprodução tática da ronda">
        <div className="tactical-replay-head"><div><span className="eyebrow">REPRODUÇÃO DA RONDA · {map.toUpperCase()}</span><strong>{visualPlayback ? "RONDA EM MOVIMENTO" : roundPrompt ? "RONDA PAUSADA PARA DECISÃO" : "ÚLTIMO ACONTECIMENTO"}</strong></div><span>{visualFrame ? `T+${Math.floor(visualFrame.elapsedSeconds)}s` : "PRÉ-RONDA"}</span></div>
        {map === "Nuke" && <div className="nuke-floor-selector" role="group" aria-label="Piso do mapa Nuke"><span>PISO VISÍVEL</span><button type="button" className={nukeFloor === "upper" ? "active" : ""} onClick={() => setNukeFloor("upper")}>SUPERIOR</button><button type="button" className={nukeFloor === "main" ? "active" : ""} onClick={() => setNukeFloor("main")}>PRINCIPAL</button><button type="button" className={nukeFloor === "lower" ? "active" : ""} onClick={() => setNukeFloor("lower")}>INFERIOR</button></div>}
        <div className="tactical-map-wrap">
          <svg className="tactical-map" viewBox="0 0 100 100" role="img" aria-label={`Mapa tático 2D de ${map}, com cartografia de referência e acontecimentos simulados`}>
            <image href={MAP_DATA[map]?.image ?? MAP_DATA.Mirage.image} x="0" y="0" width="100" height="100" preserveAspectRatio="none"/>
            <rect x="0.5" y="0.5" width="99" height="99" fill="none" stroke="#9aabb8" strokeWidth=".6" opacity=".8"/>
            {(["A", "B"] as const).map(site => { const [x, y] = MAP_DATA[map]?.sites[site] ?? MAP_DATA.Mirage.sites[site]; if (map === "Nuke" && getNukeFloor(x, y) !== nukeFloor) return null; return <g key={site}><circle cx={x} cy={y} r="3.2" fill="#263b2b" stroke="#c5e59a" strokeWidth=".8"/><text x={x} y={y + 1.2} textAnchor="middle" fill="#eaffd0" fontSize="3.2" fontWeight="bold">{site}</text></g>; })}
            {(() => { const [x, y] = MAP_DATA[map]?.mid ?? MAP_DATA.Mirage.mid; if (map === "Nuke" && getNukeFloor(x, y) !== nukeFloor) return null; return <g><circle cx={x} cy={y} r="2.2" fill="#24394b" stroke="#a9c8df" strokeWidth=".7"/><text x={x} y={y - 3} textAnchor="middle" fill="#e0f0ff" fontSize="2.8">MEIO</text></g>; })()}
            {(visualFrame?.effects ?? []).filter(effect => map !== "Nuke" || getNukeFloor(effect.x, effect.y) === nukeFloor).map(effect => <circle key={effect.id} cx={effect.x} cy={effect.y} r={effect.radius} fill={effect.kind === "smoke" ? "#aebac6" : effect.kind === "flash" ? "#fff3ad" : effect.kind === "he" ? "#e4a34f" : "#e56f43"} opacity={effect.kind === "smoke" ? ".25" : ".22"} stroke={effect.kind === "smoke" ? "#cbd5df" : "#f0b76b"} strokeWidth=".7"><title>{effect.kind} · {effect.remainingSeconds}s</title></circle>)}
            {(visualFrame?.projectiles ?? []).filter(projectile => map !== "Nuke" || getNukeFloor(projectile.to[0], projectile.to[1]) === nukeFloor).map(projectile => { const controlX = (projectile.from[0] + projectile.to[0]) / 2; const controlY = Math.min(projectile.from[1], projectile.to[1]) - (projectile.arcHeight ?? 7); const inverse = 1 - projectile.progress; const x = inverse * inverse * projectile.from[0] + 2 * inverse * projectile.progress * controlX + projectile.progress * projectile.progress * projectile.to[0]; const y = inverse * inverse * projectile.from[1] + 2 * inverse * projectile.progress * controlY + projectile.progress * projectile.progress * projectile.to[1]; return <g key={projectile.id}><path d={`M ${projectile.from[0]} ${projectile.from[1]} Q ${controlX} ${controlY} ${projectile.to[0]} ${projectile.to[1]}`} fill="none" stroke="#e9d18a" strokeDasharray="1.5 1" strokeWidth=".7"/><circle cx={x} cy={y} r="1.8" fill="#ffe29a" stroke="#493a1b" strokeWidth=".5"><title>{projectile.kind}</title></circle></g>; })}
            {visualFrame?.shot && (map !== "Nuke" || (getNukeFloor(visualFrame.shot.from[0], visualFrame.shot.from[1]) === nukeFloor && getNukeFloor(visualFrame.shot.to[0], visualFrame.shot.to[1]) === nukeFloor)) && <g><path d={`M ${visualFrame.shot.from[0]} ${visualFrame.shot.from[1]} L ${visualFrame.shot.to[0]} ${visualFrame.shot.to[1]}`} stroke="#ffe18b" strokeWidth="1.1" strokeDasharray="2 1" opacity=".95"/><circle cx={visualFrame.shot.to[0]} cy={visualFrame.shot.to[1]} r="2" fill="#ffb65c" stroke="#fff1c9" strokeWidth=".6"><title>{visualFrame.shot.weapon} · {visualFrame.shot.damage ?? "?"} de dano{visualFrame.shot.wallsPenetrated ? ` · ${visualFrame.shot.wallsPenetrated} parede(s)` : ""}{visualFrame.shot.throughSmoke ? " · através de smoke" : ""}{visualFrame.shot.armorDamage ? ` · ${visualFrame.shot.armorDamage.toFixed(0)} de armadura absorvida · ${visualFrame.shot.armorRemaining?.toFixed(0) ?? "?"} restantes` : ""}</title></circle></g>}
            {visualFrame?.bomb && (map !== "Nuke" || getNukeFloor(visualFrame.bomb.x, visualFrame.bomb.y) === nukeFloor) && <g transform={`translate(${visualFrame.bomb.x} ${visualFrame.bomb.y})`}><path d="M0 -3 L3 0 L0 3 L-3 0 Z" fill={visualFrame.bomb.status === "planted" ? "#ffcc66" : "#f3e7c7"} stroke="#392c18" strokeWidth=".7"/><text x="0" y="-4.5" textAnchor="middle" fill="#ffe5a7" fontSize="3.5">C4</text></g>}
            {(visualFrame?.players ?? []).filter(player => map !== "Nuke" || getNukeFloor(player.x, player.y) === nukeFloor).map(player => <g key={player.id} transform={`translate(${player.x} ${player.y})`} opacity={player.alive ? 1 : .35}><path d="M 0 0 L 4.8 0 M 2.9 -1.5 L 4.8 0 L 2.9 1.5" transform={`rotate(${player.facing})`} fill="none" stroke="#f8f4e8" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" opacity=".95"/><circle r="3.1" fill={player.side === "T" ? "#d46d55" : "#62a7d2"} stroke={player.alive ? "#f2f5f7" : "#65717a"} strokeWidth=".7"/><text y="1.2" textAnchor="middle" fill="#101820" fontSize="2.7" fontWeight="bold">{player.name.slice(0,1).toUpperCase()}</text><text y="5.8" textAnchor="middle" fill="#eaf1f5" fontSize="2.7">{player.name}</text><title>{player.name} · {player.side} · {player.weapon ?? "sem arma"} · {player.armor ?? "sem armadura"} · {player.utility?.join(", ") ?? "sem utilitários"}</title>{player.carryingBomb && <circle cx="2.8" cy="-2.8" r="1.1" fill="#ffe28a"/>}</g>)}
          </svg>
        </div>
        <div className="tactical-replay-foot"><span>{visualFrame?.message ?? "A aguardar início da ronda"}</span><small>{visualPlayback ? `REPRODUÇÃO ${visualIndex + 1}/${visualFrames.length}` : `MAPA 2D DE REFERÊNCIA · CONFIANÇA ${String(MAP_DATA[map]?.confidence ?? "mid").toUpperCase()} · FIT ${Math.round((MAP_DATA[map]?.fit ?? 0.7) * 100)}%`}</small></div>
        <label className="voice-comms-toggle"><input type="checkbox" checked={voiceCommsEnabled} onChange={event => { setVoiceCommsEnabled(event.target.checked); if (event.target.checked) { const callout = inferVoiceCallout("inimigo avistado"); if (callout) playVoiceCallout(callout, { enabled: true, volume: 0.72, language: "pt-PT", cooldowns: voiceCooldowns.current }); } }}/> Comunicações de voz da equipa (voz sintetizada)</label>
        <div className="tactical-legend"><span><i className="legend-t"/> T</span><span><i className="legend-ct"/> CT</span><span><i className="legend-bomb"/> Bomba</span><span><i className="legend-utility"/> Utilitário</span></div>
      </section>}
      <div className="panel-head"><div><span className="eyebrow">CENTRO DE COMANDO · TREINADOR</span><h3>{roundPrompt ? "Escolhe como a equipa reage" : "Decisão em tempo real"}</h3></div><span className="tag">{roundPrompt ? `PAUSADO · RONDA ${roundPrompt.round}` : "AGUARDA PARTIDA"}</span></div>
      {roundPrompt ? <>
        <p className="market-generation-note">Resultado atual: {roundPrompt.score[0]} : {roundPrompt.score[1]} · Lado: {roundPrompt.side}. {roundPrompt.phase === "start" ? "Define a compra e o plano de abertura, antes da saída das bases." : roundPrompt.phase === "afterplant" ? (roundPrompt.side === "CT" ? "A bomba foi colocada. Decide se a equipa CT tenta recuperar o site ou preserva o equipamento." : "A bomba foi colocada. Define como a equipa T vai defender o bombsite até à explosão.") : roundPrompt.phase === "failed-entry" ? `A entrada falhou. ${roundPrompt.context.bombPossession ? "A tua equipa mantém a bomba." : "A bomba está fora do controlo T."} Escolhe a recuperação da ronda.` : roundPrompt.phase === "round-end" ? `A ronda está a fechar. Escolhe entre recolher armas abandonadas, preservar o equipamento ou, se fores CT perante uma explosão iminente, intercetar jogadores T em retirada antes da detonação.` : `Evento simulado: ${roundPrompt.context?.event === "contact" ? "contacto" : roundPrompt.context?.event === "utility" ? "troca de utilitários" : "recolha de informação"} em ${roundPrompt.context?.location === "mid" ? "Meio" : roundPrompt.context?.location}. ${roundPrompt.context?.timeRemainingSeconds ?? 60}s restantes · ${roundPrompt.context?.friendlyAliveEstimate ?? 5} aliados estimados vivos · ${roundPrompt.context?.enemiesSpotted ?? 0} adversários avistados · ${roundPrompt.context?.utilityChargesRemaining ?? 0} utilitários estimados · bomba por plantar. Decide com base nesta leitura.`}</p>
                        <div className="round-plan-editor">
          {roundPrompt.phase === "start" && <label>Compra<select value={currentRoundPlan.buyStrategy ?? "base"} onChange={e => setCurrentRoundPlan(old => ({...old, buyStrategy:e.target.value==="base" ? undefined : e.target.value as BuyStrategy}))}><option value="base">Automática / estratégia geral</option><option value="balanced">Equilibrada</option><option value="full">Full buy</option><option value="force">Force buy</option><option value="eco">Eco</option><option value="full-eco">Full eco</option><option value="manual">Manual por jogador</option></select></label>}
          {roundPrompt.phase === "afterplant" && <>
            <label>DECISÃO PÓS-PLANT — CT
              <select value={currentRoundPlan.postPlantAction ?? "retake"} onChange={event => setCurrentRoundPlan(old => ({...old, postPlantAction:event.target.value as PostPlantAction}))}>
                <option value="retake">Retake — tentar recuperar o bombsite</option><option value="save">Save — preservar armas e equipamento</option>
              </select>
            </label>
            <label>EXECUÇÃO DO RETAKE — {map} · CT
              <select value={currentRoundPlan.postPlantApproach ?? "retake"} onChange={event => setCurrentRoundPlan(old => ({...old, postPlantApproach:event.target.value as import("./tactics").RoundApproach}))}>
                {getRoundApproachOptions(map, "CT", "post-plant").filter(option => ["retake", "fast-retake", "rotate-a", "rotate-b", "hold-a", "hold-b", "crossfire-a", "crossfire-b"].includes(option) || option.startsWith(map.toLowerCase().replace(" ", "") + "-") || (map === "Dust II" && option.startsWith("dust2-"))).map(option => <option key={option} value={option}>{ROUND_APPROACH_LABELS[option] ?? option}</option>)}
              </select>
            </label>
          </>}
          {roundPrompt.phase !== "afterplant" && <>
            <label>DECISÃO PRIMÁRIA — {roundPrompt.side === "T" ? "ATAQUE" : "DEFESA"}
              <select value={(roundPrompt.phase === "start" ? currentRoundPlan.primaryAction : currentRoundPlan.midRoundPrimaryAction) ?? (roundPrompt.side === "T" ? "rush" : "hold")} onChange={event => setCurrentRoundPlan(old => roundPrompt.phase === "start" ? ({...old, primaryAction:event.target.value as import("./engine").PrimaryRoundAction}) : ({...old, midRoundPrimaryAction:event.target.value as import("./engine").PrimaryRoundAction}))}>
                {roundPrompt.side === "T" ? <><option value="rush">Rush</option><option value="contact">Contacto</option><option value="fake">Fake</option></> : <><option value="hold">Manter posições / defender</option><option value="info-push">Push de informação</option></>}
              </select>
            </label>
            <label>DECISÃO SECUNDÁRIA — {map} · {roundPrompt.side}
              <select value={roundPrompt.phase === "start" ? currentRoundPlan.approach ?? "default" : currentRoundPlan.midRoundApproach ?? "default"} onChange={event => setCurrentRoundPlan(old => roundPrompt.phase === "start" ? ({...old, approach:event.target.value as import("./tactics").RoundApproach}) : ({...old, midRoundApproach:event.target.value as import("./tactics").RoundApproach}))}>
                {getRoundApproachOptions(map, roundPrompt.side).filter(option => {
                  if (roundPrompt.side === "CT") return !["retake", "fast-retake", "save"].includes(option);
                  const action = (roundPrompt.phase === "start" ? currentRoundPlan.primaryAction : currentRoundPlan.midRoundPrimaryAction) ?? "rush";
                  const mapSpecific = option.startsWith(map.toLowerCase().replace(" ", "") + "-") || (map === "Dust II" && option.startsWith("dust2-"));
                  if (mapSpecific) return true;
                  if (action === "rush") return ["default", "rush-mid", "rush-a", "rush-b", "split-a", "split-b"].includes(option);
                  if (action === "contact") return ["default", "contact-a", "contact-b", "slow-default", "mid-control", "lurker-mid"].includes(option);
                  return ["default", "fake-a", "fake-b", "late-a", "late-b", "rotate-a", "rotate-b"].includes(option);
                }).map(option => <option key={option} value={option}>{ROUND_APPROACH_LABELS[option] ?? option}</option>)}
              </select>
            </label>
          </>}
          {roundPrompt.phase === "round-end" && <>
            <label>DECISÃO DE FIM DE RONDA — {roundPrompt.side}
              <select value={currentRoundPlan.endRoundAction ?? "save-equipment"} onChange={event => setCurrentRoundPlan(old => ({ ...old, endRoundAction: event.target.value as import("./engine").RoundEndAction }))}>
                <option value="save-equipment">Save — preservar as armas dos sobreviventes</option>
                <option value="hunt-weapons" disabled={roundPrompt.context.recoverableEnemyWeapons === 0}>Caçar armas — recolher armas dos adversários eliminados</option>
                {roundPrompt.context.canInterceptExit && <option value="intercept-exit">CT — intercetar T em retirada antes da explosão (+ oportunidade de kill)</option>}
              </select>
            </label>
            <p className="market-generation-note">Adversários sobreviventes: {roundPrompt.context.awaySurvivors} · Armas que a equipa pode efetivamente recolher: {roundPrompt.context.recoverableEnemyWeapons}. A opção de interceptação só existe antes da detonação; nunca há eliminações depois de a bomba explodir.</p>
          </>}
          {roundPrompt.phase === "afterplant" && <p className="market-generation-note">Bomba plantada no site {roundPrompt.context && "site" in roundPrompt.context ? roundPrompt.context.site : "—"} · 40 segundos · CT vivos: {roundPrompt.context && "ctAliveEstimate" in roundPrompt.context ? roundPrompt.context.ctAliveEstimate : "—"} · T vivos: {roundPrompt.context && "tAliveEstimate" in roundPrompt.context ? roundPrompt.context.tAliveEstimate : "—"} · {roundPrompt.context && "defuseKitAvailable" in roundPrompt.context && roundPrompt.context.defuseKitAvailable ? "Kit de desativação disponível" : "Sem kit confirmado"}.</p>}
          <button className="play-btn" disabled={visualPlayback} onClick={playNextRound}><Swords size={17}/> {roundPrompt.phase === "start" ? "INICIAR RONDA" : roundPrompt.phase === "afterplant" ? "CONFIRMAR PÓS-PLANT" : roundPrompt.phase === "failed-entry" ? "CONFIRMAR RECUPERAÇÃO" : roundPrompt.phase === "round-end" ? "CONFIRMAR FIM DE RONDA" : "APLICAR DECISÃO E AVANÇAR"} {roundPrompt.round} →</button>
        </div>
      </> : <p className="market-generation-note">{preMatchPrepared ? "Preparação concluída (D-1). O estilo global está fechado. Avança para o dia de jogo para começar a decidir ronda a ronda." : "Confirma primeiro a preparação do encontro (D-1). No dia de jogo, cada ronda terá uma decisão tática própria."}</p>}
      {roundLogs.length > 0 && <div className="round-feed"><div className="feed-title">RONDA ANTERIOR</div>{[...roundLogs].reverse().slice(0,1).map(r=><div className="feed-row" key={r.round}><b>R{String(r.round).padStart(2,"0")}</b><span>{r.winner==="home" ? home.name : away.name}</span><small>{r.method}{r.bomb ? ` · Bomba ${r.bomb.site}: ${r.bomb.outcome === "exploded" ? `explosão (40s), dano em ${Object.keys(r.bomb.damageByPlayer).length} jogadores` : `desativada (${r.bomb.defuseSeconds}s)`}` : ""} · {r.tacticalPlan}</small><strong>{r.score[0]}:{r.score[1]}</strong></div>)}</div>}
      <div className="veto-picks">
        <label>2 mapas preferidos · {home.name}<span><select value={homeVetoPicks[0]} onChange={e => setHomeVetoPicks([e.target.value, homeVetoPicks[1] === e.target.value ? ACTIVE_DUTY_MAPS.find(m => m !== e.target.value && m !== homeVetoPicks[1]) ?? ACTIVE_DUTY_MAPS[0] : homeVetoPicks[1]])}>{MAPS.map(m => <option key={m}>{m}</option>)}</select><select value={homeVetoPicks[1]} onChange={e => setHomeVetoPicks([homeVetoPicks[0] === e.target.value ? ACTIVE_DUTY_MAPS.find(m => m !== e.target.value && m !== homeVetoPicks[0]) ?? ACTIVE_DUTY_MAPS[1] : homeVetoPicks[0], e.target.value])}>{MAPS.map(m => <option key={m}>{m}</option>)}</select></span></label>
        <label>2 mapas preferidos · {away.name}<span><select value={awayVetoPicks[0]} onChange={e => setAwayVetoPicks([e.target.value, awayVetoPicks[1] === e.target.value ? ACTIVE_DUTY_MAPS.find(m => m !== e.target.value && m !== awayVetoPicks[1]) ?? ACTIVE_DUTY_MAPS[0] : awayVetoPicks[1]])}>{MAPS.map(m => <option key={m}>{m}</option>)}</select><select value={awayVetoPicks[1]} onChange={e => setAwayVetoPicks([awayVetoPicks[0] === e.target.value ? ACTIVE_DUTY_MAPS.find(m => m !== e.target.value && m !== awayVetoPicks[0]) ?? ACTIVE_DUTY_MAPS[1] : awayVetoPicks[0], e.target.value])}>{MAPS.map(m => <option key={m}>{m}</option>)}</select></span></label>
      </div>
      <div className="career-actions"><button className="play-btn" onClick={() => { const selected = runBestOfThreeVeto(homeVetoPicks, awayVetoPicks); setVeto(selected); setMap(selected.maps[0]); }}>GERAR VETO BO3 →</button><span>As preferências de mapa influenciam os picks e bans. A primeira escolha fica selecionada para a próxima simulação.</span></div>
      {veto && <div className="economy-rounds"><div className="feed-title">SÉRIE À MELHOR DE TRÊS · {veto.maps.join(" / ")}</div>{veto.actions.map((action, i) => <div className="economy-round" key={i}><b>{action.team === "home" ? home.name : away.name}</b><span>{action.action === "ban" ? "BANIU" : "ESCOLHEU"}</span><strong>{action.map}</strong></div>)}<div className="economy-player"><b>DECIDER</b><strong>{veto.maps[2]}</strong></div></div>}
    </section>

    <section className="panel career-panel">
      <div className="panel-head"><div><span className="eyebrow">03 / GESTÃO</span><h2>Calendário e contratos</h2></div><span className="tag">ÉPOCA {clock.season} · MÊS {clock.month}/12</span></div>
      <p className="market-generation-note">MERCADO GLOBAL · NOVAS GERAÇÕES DE TALENTO A CADA ÉPOCA</p>
      <div className="transfer-finance">
        <div><span>CAIXA OPERACIONAL</span><strong>$ {transferState.finance.operatingCash.toLocaleString("en-US")}</strong></div>
        <div><span>CUSTOS OPERACIONAIS / MÊS</span><strong>$ {monthlyOperatingCosts.toLocaleString("en-US")}</strong><small>Plantel $ {transferState.finance.monthlyWages.toLocaleString("en-US")} · Academia $ {academyStaffSalary.toLocaleString("en-US")}</small></div>
        <div><span>AUTONOMIA FINANCEIRA ESTIMADA</span><strong>{operatingRunwayMonths} MESES</strong></div>
        <div><span>CONTRATOS A EXPIRAR (3 MESES)</span><strong>{Object.values(transferState.contracts).filter(c => getContractStatus(c) === "expiring").length}</strong></div>
        <div><span>CONTRATOS EXPIRADOS</span><strong>{Object.values(transferState.contracts).filter(c => getContractStatus(c) === "expired").length}</strong></div>
      </div>
      {careerNotice && <p className="transfer-notice" role="status">{careerNotice}</p>}
      <div className="contract-list">{home.players.map(player => {
        const contract = transferState.contracts[player.id];
        if (!contract) return null;
        const status = getContractStatus(contract);
        const due = status !== "active";
        return <div className="contract-row" key={player.id}><div><b>{player.name}</b><small>{player.role} · {contractTimeLabel(contract.monthsRemaining)} · $ {contract.salary.toLocaleString("en-US")}/mês</small></div><span className={due ? "contract-due" : "contract-ok"}>{status === "expired" ? "CONTRATO EXPIRADO" : status === "expiring" ? "RENOVAÇÃO URGENTE" : "CONTRATO ATIVO"}</span><button className="market-sign-btn" disabled={transferState.finance.monthlyWages - contract.salary + Math.round(contract.salary * 1.1) > transferState.finance.wageBudget || Math.round(contract.salary * 1.1 * 1.5) > transferState.finance.transferBudget} onClick={() => { try { const next = renewContract(transferState, player.id, Math.round(contract.salary * 1.1), 2); setTransferState(next); setCareerNotice(`Contrato de ${player.name} renovado por 2 anos.`); } catch (error) { setCareerNotice(error instanceof Error ? error.message : "Não foi possível renovar."); } }}>RENOVAR +10% · 2 ANOS</button></div>;
      })}</div>
      <div className="career-actions"><button className="play-btn" onClick={advanceMonth}>AVANÇAR UM MÊS →</button><span>Os salários são pagos ao avançar. No final da época, os jogadores elegíveis desenvolvem atributos.</span></div>
    </section>


    <section className="panel academy-panel">
      <div className="panel-head"><div><span className="eyebrow">04 / FORMAÇÃO</span><h2>Academia de jovens</h2></div><span className="tag">{academy.members.length}/{academy.capacity} VAGAS · ÉPOCA {academy.intakeSeason}</span></div>
      <p className="academy-intro">Descobre talentos em partidas Ranked e FACEIT, verifica se já representam uma academia ou se estão independentes, e acompanha a sua formação antes de os recrutar.</p>
      {youthNotice && <p className="transfer-notice" role="status">{youthNotice}</p>}
      <div className="academy-staff">
        <div><span className="eyebrow">STAFF TÉCNICO</span><strong>{academy.coach ? academy.coach.name : "Sem treinador dedicado"}</strong><small>{academy.coach ? `+1 desenvolvimento por sessão · $ ${academy.coach.salary.toLocaleString("en-US")}/mês` : "Um treinador acelera a evolução dos jovens."}</small></div>
        {!academy.coach && <button className="market-sign-btn" disabled={transferState.finance.operatingCash < 4000} onClick={() => handleYouthAction(() => { setAcademy(old => hireAcademyCoach(old)); setYouthNotice("Treinador contratado. Custo mensal: $4.000."); })}>CONTRATAR · $4K/MÊS</button>}
        <div className="academy-record"><b>{academy.tournamentWins} VITÓRIAS</b><small>{academy.eventsPlayed} EVENTOS · REPUTAÇÃO {academy.reputation}</small><small>INFLUÊNCIA REGIONAL: {Object.entries(transferState.regionalInfluence ?? {}).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([region,score])=>`${region} ${score}`).join(" · ") || "A aguardar títulos"}</small></div>
        <div className="academy-event-actions">{([
          { tier: "local" as AcademyTournamentTier, label: "LOCAL CUP", fee: 1000 },
          { tier: "regional" as AcademyTournamentTier, label: "REGIONAL SERIES", fee: 3000 },
          { tier: "international" as AcademyTournamentTier, label: "INTERNATIONAL MASTERS", fee: 6000 },
        ]).map(option => <button key={option.tier} className="market-sign-btn" disabled={academy.members.length < 5 || transferState.finance.transferBudget < option.fee} onClick={() => handleYouthAction(() => { const event = competeAcademyTournament(academy, option.tier); setAcademy(event.academy); setTransferState(old => { const funded={...old, finance:{...old.finance, transferBudget:old.finance.transferBudget - event.entryFee + event.prize}}; return event.won ? awardRegionalInfluence(funded, academy.members.map(player => player.nationality ?? "PT"), option.tier === "international" ? 6 : option.tier === "regional" ? 4 : 2) : funded; }); setYouthNotice(`${event.eventName}: rating ${event.rating}. ${event.won ? "Vitória" : "Derrota"} — prémio $ ${event.prize.toLocaleString("en-US")}; inscrição $ ${event.entryFee.toLocaleString("en-US")}. Desenvolvimento médio adicional: +${event.developmentBonus}%.`); })}>{option.label} · $ {option.fee.toLocaleString("en-US")}</button>)}</div>
      </div>
      <div className="regional-circuit">
        <div className="regional-circuit-head"><div><span className="eyebrow">RANKING INTERNACIONAL</span><h3>FORÇA DAS REGIÕES</h3><small>{transferState.regionalSeason ? `Resultados da época internacional ${transferState.regionalSeason}` : "Vagas de qualificação iniciais · atualização no fim de cada época"}</small></div><span className="tag">12 VAGAS GLOBAIS</span></div>
        <div className="regional-circuit-grid">{(transferState.regionalSeasonResults?.length ? [...transferState.regionalSeasonResults] : REGIONS.map(region => ({region, rating: 50 + (transferState.regionalInfluence?.[region] ?? 0), wins: 0, draws: 0, losses: 0, points: 0, slots: regionalInternationalSlots(transferState.regionalInfluence)[region], influenceChange: 0}))).sort((a,b)=>b.points-a.points || b.rating-a.rating || a.region.localeCompare(b.region)).map((item,index)=><div className="regional-circuit-row" key={item.region}><b>{index+1}. {item.region}</b><span>FORÇA {item.rating}</span><span>{item.wins || item.draws || item.losses ? `${item.wins}V · ${item.draws}E · ${item.losses}D` : `NÍVEL ${transferState.regionalInfluence?.[item.region] ?? 0}`}</span><strong>{item.slots} {item.slots===1?"VAGA":"VAGAS"}</strong></div>)}</div>
        {transferState.regionalSeasonResults?.length ? <small className="regional-circuit-note">Vitórias, empates e derrotas dos clubes em jogos internacionais alimentam esta classificação; regiões sem jogos registados não recebem resultados inventados.</small> : <small className="regional-circuit-note">Os resultados internacionais disputados pelos clubes determinam a força regional, o potencial das novas gerações e as vagas da época seguinte.</small>}
        <div className="regional-circuit-note"><b>CLASSIFICAÇÃO DOS CLUBES · ÉPOCA ATUAL</b>{Object.values(transferState.internationalSeasonClubRecords ?? {}).length ? [...Object.values(transferState.internationalSeasonClubRecords ?? {})].sort((x,y) => y.points-x.points || y.wins-x.wins || x.teamName.localeCompare(y.teamName)).map((club,index) => <div className="regional-circuit-row" key={`${club.teamName}-${club.region}`}><b>{index+1}. {club.teamName}</b><span>{club.region}</span><span>{club.wins}V · {club.draws}E · {club.losses}D</span><strong>{club.points} pts</strong></div>) : <small>Sem jogos internacionais registados nesta época.</small>}</div>
        {transferState.internationalTournament && <div className="regional-circuit-note"><b>QUALIFICAÇÃO INTERNACIONAL · ÉPOCA {transferState.internationalTournament.season}</b>
          <small>{transferState.internationalTournament.qualifiedClubs.length} clubes apurados com base nos resultados e vagas regionais da época anterior.</small>
          {transferState.internationalTournament.qualifiedClubs.length ? transferState.internationalTournament.qualifiedClubs.map(club => <div className="regional-circuit-row" key={club.teamName}><b>#{club.seed} {club.teamName}</b><span>{club.region}</span><span>{club.wins}V · {club.draws}E · {club.losses}D</span><strong>{club.points} pts</strong></div>) : <small>Ainda não existem clubes com jogos internacionais registados para apuramento.</small>}
          {transferState.internationalTournament.openingFixtures.length > 0 && <><b>CALENDÁRIO · {transferState.internationalTournament.openingFixtures[0].round.toUpperCase()}</b>{transferState.internationalTournament.openingFixtures.map(fixture => <div className="regional-circuit-row" key={fixture.id}><b>{fixture.homeTeam}</b><span>VS</span><button className="market-sign-btn" onClick={() => setTransferState(old => simulateInternationalTournamentMatch(old, fixture.id))}>SIMULAR SÉRIE BO3</button><b>{fixture.awayTeam}</b></div>)}</>}
          {(transferState.internationalTournament.completedFixtures?.length ?? 0) > 0 && <><b>RESULTADOS CONCLUÍDOS</b>{transferState.internationalTournament.completedFixtures!.map(fixture => <div className="regional-circuit-row" key={fixture.id}><span>{fixture.round}</span><b>{fixture.homeTeam}</b><strong>VENCEU</strong><b>{fixture.winner}</b>{fixture.score && <span>{fixture.score[0]}–{fixture.score[1]}</span>}{fixture.mapScores?.map(map => <small key={map.map}>{map.map}: {map.score[0]}–{map.score[1]}</small>)}</div>)}</>}
          {transferState.internationalTournament.byes.length > 0 && <small>Apurados diretamente à fase seguinte: {transferState.internationalTournament.byes.join(", ")}.</small>}
          {transferState.internationalTournament.champion && <><p className="league-champion"><Trophy size={15}/> CAMPEÃO INTERNACIONAL: {transferState.internationalTournament.champion}</p>{transferState.internationalTournament.prizeAwards?.map(award => <div className="regional-circuit-row" key={award.teamName}><b>{award.teamName}</b><span>PRÉMIO</span><strong>$ {award.amount.toLocaleString("en-US")}</strong></div>)}</>}
        </div>}

        <small className="regional-circuit-note">O registo individual de cada clube é atualizado no final dos encontros internacionais; os valores da época são reiniciados quando começa uma nova época.</small>
      </div>
      <div className="academy-league">
        <div className="academy-league-head"><div><span className="eyebrow">CIRCUITO COMPETITIVO</span><h3>LIGA DE ACADEMIAS</h3><small>Jornada {Math.min(academy.league.round,5)} / 5 · 3 pontos por vitória</small></div><div className="academy-league-actions"><button className="market-sign-btn" disabled={academy.members.length<5 || academy.league.round>=5} onClick={() => handleYouthAction(() => { const match=playAcademyLeagueMatch(academy); setAcademy(match.academy); setYouthNotice(`Jornada ${match.round}: ${match.opponent} · ${match.score} · ${match.won?"VITÓRIA":"DERROTA"}.`); })}>JOGAR PRÓXIMA JORNADA</button><button className="market-sign-btn playoff-btn" disabled={academy.members.length<5 || academy.league.round<5 || !!academy.league.champion} onClick={() => handleYouthAction(() => { const event=playAcademyPlayoff(academy); setAcademy(event.academy); if(event.won) setTransferState(old => awardRegionalInfluence(old, academy.members.map(player => player.nationality ?? "PT"), 5)); setYouthNotice(event.won?"CAMPEÕES DA LIGA! +5 DE INFLUÊNCIA REGIONAL PARA A PRÓXIMA GERAÇÃO.":"Playoffs concluídos. A equipa rival venceu a final."); })}>DISPUTAR FINAL</button></div></div>
        {academy.league.champion && <p className="league-champion"><Trophy size={15}/> CAMPEÃO: {academy.league.champion}</p>}
        <div className="league-table-wrap"><table className="league-table"><thead><tr><th>#</th><th>ACADEMIA</th><th>J</th><th>V</th><th>D</th><th>PTS</th></tr></thead><tbody>{academy.league.standings.map((team,index)=><tr key={team.id} className={index===0?"league-home":""}><td>{index+1}</td><td>{team.name}</td><td>{team.played}</td><td>{team.wins}</td><td>{team.losses}</td><td><b>{team.points}</b></td></tr>)}</tbody></table></div>
        <div className="league-results">{academy.league.results.length ? academy.league.results.map(item=><span key={item.round}>J{item.round} · {item.opponent} <b>{item.score}</b></span>) : <small>Calendário por disputar. Inscreve cinco jogadores para começar.</small>}</div>
      </div>
      <div className="academy-columns">
        <div><h3>PROSPEÇÃO · {academy.prospects.length}/12</h3><div className="youth-buttons"><button className="market-sign-btn" disabled={academy.prospects.length >= 12} onClick={() => handleYouthAction(() => { const found=discoverYouthProspect(academy,"Ranked",transferState.regionalInfluence); setAcademy(found.academy); setYouthNotice(`Ranked: ${found.prospect.name}, ${found.prospect.age} anos, ${found.prospect.region}. Desempenho ${found.performance}/100.`); })}>PROCURAR EM RANKED</button><button className="market-sign-btn" disabled={academy.prospects.length >= 12} onClick={() => handleYouthAction(() => { const found=discoverYouthProspect(academy,"FACEIT",transferState.regionalInfluence); setAcademy(found.academy); setYouthNotice(`FACEIT: ${found.prospect.name}, ${found.prospect.age} anos, ${found.prospect.region}. Desempenho ${found.performance}/100.`); })}>PROCURAR NA FACEIT</button></div><div className="youth-list">{academy.prospects.map(player => <article className="youth-card" key={player.id}>
          <div className="youth-card-head"><b>{player.name}</b><span>{player.age} ANOS · {player.role}{player.generated ? ` · ${player.age} anos · ${player.nationality}` : ""}</span></div>
          <div className="scout-meter"><span style={{width:`${player.scouting}%`}}/></div><small>ORIGEM {player.discoveryMode ?? "Ranked"} · REGIÃO {player.region ?? "Por identificar"} · {player.affiliationTeam ? `LIGADO A ${player.affiliationTeam}` : "SEM LIGAÇÃO A UM CLUBE"} · FORMAÇÃO {player.age <= 12 ? "BASE" : player.age <= 14 ? "DESENVOLVIMENTO" : "PRÉ-PROFISSIONAL"} · SCOUTING {player.scouting}% · POTENCIAL {player.scouting >= 65 ? player.potential : "??"}</small>
          <div className="youth-skills">{player.scouting >= 65 ? `MIRA ${player.aim} · JOGO ${player.gamesense} · UTIL. ${player.utility} · CONS. ${player.consistency}` : "Atributos por revelar — continua a observar."}</div>
          <div className="youth-buttons"><button className="market-sign-btn" onClick={() => handleYouthAction(() => setAcademy(old => scoutYouthPlayer(old, player.id)))}>SCOUT +25%</button><button className="market-sign-btn" disabled={player.scouting < 65 || academy.members.length >= academy.capacity || transferState.finance.transferBudget < youthRecruitmentFee(player)} onClick={() => handleYouthAction(() => { const fee=youthRecruitmentFee(player); setAcademy(old => signYouthPlayer(old, player.id, home.name)); setTransferState(old => ({...old, finance:{...old.finance, transferBudget:old.finance.transferBudget-fee}})); setYouthNotice(`${player.name} assinou contrato de formação por $ ${fee.toLocaleString("en-US")}${player.affiliationTeam ? `, incluindo compensação a ${player.affiliationTeam}` : ""}.`); })}>ASSINAR · $ {youthRecruitmentFee(player).toLocaleString("en-US")}</button></div>
        </article>)}</div></div>
        <div><h3>ACADEMIA · 9–21 ANOS</h3><div className="youth-list">{academy.members.length ? academy.members.map(player => <article className="youth-card" key={player.id}>
          <div className="youth-card-head"><b>{player.name}</b><span>{player.age} ANOS · {player.age === 21 ? "ÚLTIMA ÉPOCA · " : ""}{player.role}</span></div><small>{player.scoutingAffiliationTeam ? `ORIGEM: ${player.scoutingAffiliationTeam} · ACADEMIA ATUAL: ${player.affiliationTeam}` : player.affiliationTeam ? `ACADEMIA: ${player.affiliationTeam} · SEM LIGAÇÃO ANTERIOR` : "SEM LIGAÇÃO A OUTRO CLUBE"} · OVR {Math.round((player.aim*.34+player.gamesense*.28+player.utility*.16+player.consistency*.22))} · POTENCIAL {player.potential}</small>
          <div className="youth-skills">MIRA {player.aim} · JOGO {player.gamesense} · UTIL. {player.utility} · CONS. {player.consistency}</div><div className="academy-progress"><div className="academy-progress-label"><span>PROGRESSO PARA O PRÓXIMO PONTO · {player.focus.toUpperCase()}</span><b>{academyDevelopmentPercent(player)}%</b></div><div className="academy-progress-track"><span style={{width: academyDevelopmentPercent(player)+"%"}} /></div><small>OVR {playerOverallLabel(player)} / POTENCIAL {player.potential} · {player.developmentRate.toFixed(2)}× ritmo de treino</small></div>
          <button className="subtle-btn academy-profile-open" onClick={() => {setSelectedListing({id:player.id,source:"academy"});setConversationOpen(false);setConversationReply("");}}>ABRIR DOSSIÊ COMPLETO ↗</button>
          <label className="training-focus">FOCO DE TREINO<select value={player.focus} onChange={event => handleYouthAction(() => setAcademy(old => setYouthTrainingFocus(old, player.id, event.target.value as TrainingFocus)))}><option value="aim">Mira</option><option value="gamesense">Jogo</option><option value="utility">Utilitários</option><option value="consistency">Consistência</option></select></label>
          <label className="training-focus">SUBSTITUIR TITULAR<select value={youthOutgoingId} onChange={event => setYouthOutgoingId(event.target.value)}>{home.players.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
          <button className="market-sign-btn" disabled={player.age < 16 || transferState.finance.monthlyWages-(transferState.contracts[youthOutgoingId]?.salary ?? 0)+5000>transferState.finance.wageBudget} onClick={() => handleYouthAction(() => { const promoted=promoteYouthPlayer(academy, transferState, player.id, youthOutgoingId, 5000); setAcademy(promoted.academy); setTransferState(promoted.state); setHome(promoted.state.team); setYouthOutgoingId(promoted.state.team.players[0].id); setYouthNotice(`${player.name} promovido à equipa principal.`); })}>{player.age < 16 ? `DISPONÍVEL AOS 16 ANOS (${16-player.age} ÉPOCAS)` : "PROMOVER À EQUIPA PRINCIPAL"}</button>
        </article>) : <div className="history-empty">Ainda não há jogadores inscritos na academia.</div>}</div>
        <div className="academy-alumni"><h3>ALUMNI · ESTADO PROFISSIONAL</h3>{academy.alumni?.length ? academy.alumni.slice(-5).reverse().map(player => <div className="academy-alumni-row" key={player.id}><b>{player.name}</b><span>{player.age} anos · {player.role} · potencial {player.potential}</span>{player.professionalTeam ? <small className="alumni-career-status">CONTRATADO: {player.professionalTeam} · ${player.professionalSalary?.toLocaleString("en-US")}/MÊS · {player.professionalContractYears} ANOS</small> : <small className="alumni-career-status">FREE AGENT · {transferState.market.some(member => member.alumniId === player.id) ? "DISPONÍVEL NO MERCADO DE TRANSFERÊNCIAS" : "AGUARDA ENTRADA NO MERCADO"}</small>}</div>) : <small>Ainda não existem jogadores graduados.</small>}</div></div>
      </div>
      <div className="career-actions"><span>Capacidade: {academy.capacity} jogadores · Entrada: 9–16 anos · Formação até aos 21 anos · Promoção à equipa principal: a partir dos 16 · Treino e scouting avançam mensalmente.</span></div>
    </section>

    <section className="dashboard-grid">
      <div className="panel roster-panel"><div className="panel-head"><div><span className="eyebrow">02 / PLANTEL</span><h2>O teu lineup</h2></div><span className="counter"><Users size={14}/> 5 / 5</span></div>
        <div className="roster-list">{home.players.map((p, i) => <div className="player-row" key={p.id}><div className="player-number">0{i + 1}</div><div className="player-info"><input aria-label={`Nome de ${p.role}`} value={p.name} onChange={e => updatePlayer(p.id, e.target.value)}/><small>{p.role} · {p.age ?? "—"} ANOS · POT. {p.potential ?? "—"}</small><select className="player-loadout" aria-label={`Arma preferida de ${p.name}`} value={manualLoadout[p.id] ?? "ak47"} onChange={e => setManualLoadout(old => ({ ...old, [p.id]: e.target.value }))}><option value="ak47">AK-47 (T) / M4 (CT)</option><option value="awp">AWP</option><option value="galil">Galil (T) / FAMAS (CT)</option><option value="smg">SMG</option><option value="deagle">Desert Eagle</option></select></div><div className="player-bars"><span style={{ width: `${p.aim}%` }}/></div><strong>{Math.round((p.aim + p.gamesense + p.utility + p.consistency) / 4)}</strong></div>)}</div>
        <div className="roster-foot"><span>RATING MÉDIO DO PLANTEL</span><strong>{homeAvg}<small> / 100</small></strong></div>
      </div>
      <div className="panel result-panel"><div className="panel-head"><div><span className="eyebrow">03 / ANÁLISE</span><h2>Relatório do jogo</h2></div><div className="panel-icon"><Activity size={17}/></div></div>
        {result ? <><div className="result-summary"><div><span>RONDA FINAL</span><strong>{result.rounds.length}</strong></div><div><span>DURAÇÃO</span><strong>{result.durationMinutes}<small> min</small></strong></div><div><span>OVERTIMES</span><strong>{result.overtimeCount}</strong></div></div><div className="round-feed"><div className="feed-title">ÚLTIMAS RONDAS</div>{result.rounds.slice(-5).reverse().map(r => <div className="feed-row" key={r.round}><span className={r.winner === "home" ? "win-dot" : "loss-dot"}/><b>R{String(r.round).padStart(2, "0")}</b><span>{r.winner === "home" ? home.name : away.name}</span><small>{r.method} · {r.tacticalPlan}</small><strong>{r.score[0]}:{r.score[1]}</strong></div>)}</div></> : <div className="empty-report"><div className="empty-icon"><Gamepad2 size={28}/></div><strong>Sem dados de partida</strong><p>Quando o jogo terminar, vais encontrar aqui o resumo tático e as rondas decisivas.</p></div>}
      </div>
    </section>


    {result && <section className="panel economy-panel"><div className="panel-head"><div><span className="eyebrow">04 / ECONOMIA</span><h2>Banco e compras</h2></div><span className="tag">LIMITE $16.000 · PRÉMIOS POR RONDA</span></div><div className="economy-summary"><div><span>DINHEIRO DA EQUIPA</span><strong>$ {Object.values(result.finalEconomy.home).reduce((a,b) => a+b, 0).toLocaleString("en-US")}</strong></div><div><span>GASTO TOTAL (ÚLTIMA RONDA)</span><strong>$ {result.rounds[result.rounds.length - 1].homeSpent.toLocaleString("en-US")}</strong></div><div><span>ESTRATÉGIA</span><strong>{buyStrategy === "balanced" ? "EQUILIBRADA" : buyStrategy === "full" ? "FULL BUY" : buyStrategy === "force" ? "FORCE BUY" : buyStrategy === "manual" ? "MANUAL" : buyStrategy === "full-eco" ? "FULL ECO" : "ECO"}</strong></div></div><div className="economy-players">{home.players.map(p => <div className="economy-player" key={p.id}><span>{p.name}</span><strong>$ {(result.finalEconomy.home[p.id] ?? 0).toLocaleString("en-US")}</strong></div>)}</div><div className="economy-rounds"><div className="feed-title">DESPESA E RESERVA · ÚLTIMAS RONDAS</div>{result.rounds.slice(-5).reverse().map(r => <div className="economy-round" key={r.round}><b>R{String(r.round).padStart(2, "0")}</b><span>Gasto $ {r.homeSpent.toLocaleString("en-US")}</span><span>Banco $ {r.homeBank.toLocaleString("en-US")}</span><strong>{r.score[0]} : {r.score[1]}</strong></div>)}</div></section>}

    {result && <section className="panel economy-panel"><div className="panel-head"><div><span className="eyebrow">05 / EQUIPAMENTO</span><h2>Inventário após a partida</h2></div><span className="tag">SOBREVIVÊNCIA · DROPS</span></div><div className="economy-players">{home.players.map(p => { const gear = result.finalInventory.home[p.id]; return <div className="economy-player" key={p.id}><span>{p.name} · {gear.weapon ? gear.weapon.toUpperCase() : "PISTOLA"} · {gear.armor ? gear.armor.toUpperCase() : "SEM COLETE"}</span><strong>{gear.utility.length} utilitários</strong></div>; })}</div><div className="economy-rounds"><div className="feed-title">SOBREVIVENTES E ARMAS LARGADAS · ÚLTIMAS RONDAS</div>{result.rounds.slice(-5).reverse().map(r => <div className="economy-round" key={r.round}><b>R{String(r.round).padStart(2, "0")}</b><span>Casa: {r.homeSurvivors}/5</span><span>Rival: {r.awaySurvivors}/5</span><strong>{r.weaponDrops.length ? r.weaponDrops.map(w => w.toUpperCase()).join(", ") : "SEM DROPS"}</strong></div>)}</div></section>}

    <section className="panel player-lists-panel">
      <div className="panel-head"><div><span className="eyebrow">05 / CENTRO DE JOGADORES</span><h2>Listagens independentes</h2></div><span className="tag">ATUALIZAÇÃO EM TEMPO REAL</span></div>
      <p className="market-generation-note">Cada lista apresenta apenas os jogadores da respetiva origem ou situação contratual. As alterações à academia, ao mercado e ao plantel refletem-se automaticamente, sem misturar ou apagar resultados das outras listas.</p>
      <div className="academy-columns">
        <div className="player-source-list"><h3>FACEIT · {academy.prospects.filter(player => player.discoveryMode === "FACEIT").length}</h3><input aria-label="Pesquisar jogadores FACEIT" placeholder="Pesquisar FACEIT..." value={faceitFilter} onChange={event => setFaceitFilter(event.target.value)} /><div className="youth-list">{faceitProspects.map(player => <article className="youth-card listing-clickable" key={player.id} role="button" tabIndex={0} onClick={() => {setSelectedListing({id:player.id,source:"prospect"});setConversationOpen(false);setConversationReply("");}} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelectedListing({id:player.id,source:"prospect"});setConversationOpen(false);setConversationReply("");}}}><div className="youth-card-head"><b>{player.name}</b><span>{player.age} ANOS · {player.role}</span></div><small>{player.region} · {player.affiliationTeam ? `LIGADO A ${player.affiliationTeam}` : "INDEPENDENTE"} · SCOUTING {player.scouting}% · POTENCIAL {player.scouting >= 65 ? player.potential : "??"}</small><div className="youth-skills">OVR {playerOverallLabel(player)} · POTENCIAL {player.potential}</div><span className="listing-open-hint">ABRIR PERFIL ↗</span></article>)}{faceitProspects.length === 0 && <div className="history-empty">Sem resultados FACEIT para esta pesquisa.</div>}</div></div>
        <div className="player-source-list"><h3>RANKED · {academy.prospects.filter(player => player.discoveryMode !== "FACEIT").length}</h3><input aria-label="Pesquisar jogadores Ranked" placeholder="Pesquisar Ranked..." value={rankedFilter} onChange={event => setRankedFilter(event.target.value)} /><div className="youth-list">{rankedProspects.map(player => <article className="youth-card listing-clickable" key={player.id} role="button" tabIndex={0} onClick={() => {setSelectedListing({id:player.id,source:"prospect"});setConversationOpen(false);setConversationReply("");}} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelectedListing({id:player.id,source:"prospect"});setConversationOpen(false);setConversationReply("");}}}><div className="youth-card-head"><b>{player.name}</b><span>{player.age} ANOS · {player.role}</span></div><small>{player.region} · {player.affiliationTeam ? `LIGADO A ${player.affiliationTeam}` : "INDEPENDENTE"} · SCOUTING {player.scouting}% · POTENCIAL {player.scouting >= 65 ? player.potential : "??"}</small><div className="youth-skills">OVR {playerOverallLabel(player)} · POTENCIAL {player.potential}</div></article>)}{rankedProspects.length === 0 && <div className="history-empty">Sem resultados Ranked para esta pesquisa.</div>}</div></div>
        <div className="player-source-list"><h3>FREE AGENTS · {transferState.market.filter(player => player.freeAgent).length}</h3><input aria-label="Pesquisar free agents" placeholder="Pesquisar free agents..." value={freeAgentFilter} onChange={event => setFreeAgentFilter(event.target.value)} /><div className="youth-list">{filteredFreeAgents.map(player => <article className="youth-card listing-clickable" key={player.id} role="button" tabIndex={0} onClick={() => {setSelectedListing({id:player.id,source:"free-agent"});setConversationOpen(false);setConversationReply("");}} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelectedListing({id:player.id,source:"free-agent"});setConversationOpen(false);setConversationReply("");}}}><div className="youth-card-head"><b>{player.name}</b><span>{player.age ?? "—"} ANOS · {player.role}</span></div><small>{player.region ?? "Região por identificar"} · {player.academyGraduate ? "GRADUADO DA ACADEMY · " : ""}{player.discoveryMode ? "ORIGEM "+player.discoveryMode : "ORIGEM MERCADO"} · {player.affiliationTeam ? "LIGAÇÃO ANTERIOR: "+player.affiliationTeam : "SEM LIGAÇÃO ANTERIOR"} · DISPONÍVEL · TAXA $ {player.value.toLocaleString("en-US")} · SALÁRIO $ {player.askingSalary.toLocaleString("en-US")}/MÊS</small><div className="youth-skills">OVR {playerOverallLabel(player)} · POTENCIAL {player.potential}</div><span className="listing-open-hint">ABRIR PERFIL ↗</span></article>)}{filteredFreeAgents.length === 0 && <div className="history-empty">Sem free agents para esta pesquisa.</div>}</div></div>
        <div className="player-source-list"><h3>CONTRATADOS · {home.players.length + academy.members.length}</h3><input aria-label="Pesquisar jogadores contratados" placeholder="Pesquisar contratados..." value={contractedFilter} onChange={event => setContractedFilter(event.target.value)} /><div className="youth-list">{contractedPlayers.map(player => <article className="youth-card listing-clickable" key={player.listingId} role="button" tabIndex={0} onClick={() => {setSelectedListing({id:player.listingId,source:player.listingAge === null ? "contracted" : "academy"});setConversationOpen(false);setConversationReply("");}} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelectedListing({id:player.listingId,source:player.listingAge === null ? "contracted" : "academy"});setConversationOpen(false);setConversationReply("");}}}><div className="youth-card-head"><b>{player.name}</b><span>{player.listingAge === null ? player.role : `${player.listingAge} ANOS · ${player.role}`}</span></div><small>CONTRATADO · {player.listingTeam}{player.listingContract === null ? " · FORMAÇÃO" : ` · ${contractTimeLabel(player.listingContract)}`}</small><div className="youth-skills">OVR {playerOverallLabel(player)} · MIRA {player.aim} · JOGO {player.gamesense}</div></article>)}</div></div>
      </div>
    </section>


    {selectedListing && selectedPlayer && <section className="panel player-profile-panel">
      <div className="panel-head"><div><span className="eyebrow">DOSSIÊ INDIVIDUAL · PERFIL DE JOGADOR</span><h2>{selectedPlayer.name}</h2></div><button className="subtle-btn" onClick={()=>{setSelectedListing(null);setConversationOpen(false);}}>FECHAR PERFIL ×</button></div>
      <div className="player-profile-grid">
        <div className="player-profile-identity"><span className="profile-role">{selectedPlayer.role}</span><strong>{playerOverallLabel(selectedPlayer)}</strong><small>OVERALL</small><p>{String("age" in selectedPlayer ? selectedPlayer.age : "—")} anos · {String("region" in selectedPlayer ? selectedPlayer.region : "nationality" in selectedPlayer ? selectedPlayer.nationality : "Região por identificar")}</p><div className="profile-status">{selectedProspect ? "PROSPECTO "+selectedProspect.discoveryMode+" · SCOUTING "+selectedProspect.scouting+"%" : selectedFreeAgent ? "FREE AGENT · DISPONÍVEL" : selectedAcademyPlayer ? "JOGADOR DA ACADEMY · FORMAÇÃO" : "CONTRATADO · "+home.name}</div></div>
        <div className="player-profile-stats"><h3>ATRIBUTOS</h3><div><span>Mira</span><b>{selectedPlayer.aim}</b></div><div><span>Jogo</span><b>{selectedPlayer.gamesense}</b></div><div><span>Utilidade</span><b>{selectedPlayer.utility}</b></div><div><span>Consistência</span><b>{selectedPlayer.consistency}</b></div><div className="profile-potential"><span>Potencial</span><b>{String("potential" in selectedPlayer ? selectedPlayer.potential : "—")}</b></div>
          {selectedProspect && <><div className="scout-meter"><span style={{width:selectedProspect.scouting+"%"}}/></div><small>SCOUTING {selectedProspect.scouting}% · {selectedProspect.affiliationTeam ? "LIGAÇÃO: "+selectedProspect.affiliationTeam : "SEM LIGAÇÃO A OUTRO CLUBE"}</small></>}
          {selectedFreeAgent && <small>{selectedFreeAgent.academyGraduate ? "GRADUADO DA ACADEMY · " : ""}{selectedFreeAgent.discoveryMode ? "ORIGEM: "+selectedFreeAgent.discoveryMode+" · " : ""}{selectedFreeAgent.affiliationTeam ? "LIGAÇÃO ANTERIOR: "+selectedFreeAgent.affiliationTeam+" · " : "SEM LIGAÇÃO ANTERIOR · "}VALOR DE TRANSFERÊNCIA: $ {selectedFreeAgent.value.toLocaleString("en-US")} · SALÁRIO PRETENDIDO: $ {selectedFreeAgent.askingSalary.toLocaleString("en-US")}/MÊS</small>}
          {selectedTeamPlayer && <small>CONTRATO: {contractTimeLabel(transferState.contracts[selectedTeamPlayer.id]?.monthsRemaining ?? 0)} · SALÁRIO: $ {(transferState.contracts[selectedTeamPlayer.id]?.salary ?? 0).toLocaleString("en-US")}/MÊS</small>}
        </div>
      </div>
      <div className="profile-actions">
        {selectedProspect && <><button className="market-sign-btn" onClick={()=>handleYouthAction(()=>{setAcademy(old=>scoutYouthPlayer(old,selectedProspect.id));setYouthNotice("Scouting de "+selectedProspect.name+" atualizado.");})}>SCOUT +25%</button><button className="market-sign-btn" disabled={selectedProspect.scouting<65||academy.members.length>=academy.capacity||transferState.finance.transferBudget<youthRecruitmentFee(selectedProspect)} onClick={()=>handleYouthAction(()=>{const fee=youthRecruitmentFee(selectedProspect);setAcademy(old=>signYouthPlayer(old,selectedProspect.id,home.name));setTransferState(old=>({...old,finance:{...old.finance,transferBudget:old.finance.transferBudget-fee}}));setYouthNotice(selectedProspect.name+" contratado para a academia por $ "+fee.toLocaleString("en-US")+".");setSelectedListing(null);})}>CONTRATAR PARA A ACADEMIA · $ {youthRecruitmentFee(selectedProspect).toLocaleString("en-US")}</button></>}
        {selectedAcademyPlayer && <div className="contract-renewal-action"><label>FOCO DE TREINO<select value={selectedAcademyPlayer.focus} onChange={event=>handleYouthAction(()=>setAcademy(old=>setYouthTrainingFocus(old,selectedAcademyPlayer.id,event.target.value as TrainingFocus)))}><option value="aim">Mira</option><option value="gamesense">Jogo</option><option value="utility">Utilitários</option><option value="consistency">Consistência</option></select></label><label>SUBSTITUIR TITULAR<select value={youthOutgoingId} onChange={event=>setYouthOutgoingId(event.target.value)}>{home.players.map(player=><option key={player.id} value={player.id}>{player.name}</option>)}</select></label><button className="market-sign-btn" disabled={selectedAcademyPlayer.age<16||transferState.finance.monthlyWages-(transferState.contracts[youthOutgoingId]?.salary??0)+5000>transferState.finance.wageBudget} onClick={()=>handleYouthAction(()=>{const promoted=promoteYouthPlayer(academy,transferState,selectedAcademyPlayer.id,youthOutgoingId,5000);setAcademy(promoted.academy);setTransferState(promoted.state);setHome(promoted.state.team);setYouthOutgoingId(promoted.state.team.players[0].id);setYouthNotice(selectedAcademyPlayer.name+" promovido à equipa principal.");setSelectedListing(null);})}>{selectedAcademyPlayer.age<16?"PROMOÇÃO DISPONÍVEL AOS 16":"PROMOVER À EQUIPA PRINCIPAL"}</button></div>}{selectedFreeAgent && <button className="market-sign-btn" onClick={()=>{try{const tx=negotiateTransfer(transferState,selectedFreeAgent.id,outgoingPlayerId,selectedFreeAgent.askingSalary,3);setTransferState(tx.state);if(selectedFreeAgent.alumniId)setAcademy(old=>markAlumniAsContracted(old,selectedFreeAgent.alumniId!,home.name,selectedFreeAgent.askingSalary,3));setHome(tx.state.team);setOutgoingPlayerId(tx.state.team.players[0].id);setManualLoadout(old=>{const next={...old};delete next[tx.outgoing.id];next[selectedFreeAgent.id]=selectedFreeAgent.role==="AWPer"?"awp":"ak47";return next;});setTransferNotice(selectedFreeAgent.name+" contratado por 3 anos.");setSelectedListing(null);}catch(error){setTransferNotice(error instanceof Error?error.message:"Não foi possível concluir a contratação.");}}}>NEGOCIAR CONTRATO · $ {selectedFreeAgent.askingSalary.toLocaleString("en-US")}/MÊS</button>}
        {selectedTeamPlayer && transferState.contracts[selectedTeamPlayer.id] && transferState.contracts[selectedTeamPlayer.id].monthsRemaining <= 6 && <div className="contract-renewal-action"><label>RENOVAÇÃO<select value={renewalYears} onChange={event=>setRenewalYears(Number(event.target.value))}><option value={1}>1 ano</option><option value={2}>2 anos</option><option value={3}>3 anos</option><option value={4}>4 anos</option><option value={5}>5 anos</option></select></label><button className="market-sign-btn" disabled={transferState.finance.transferBudget < Math.round(transferState.contracts[selectedTeamPlayer.id].salary*1.1*1.5) || transferState.finance.monthlyWages-transferState.contracts[selectedTeamPlayer.id].salary+Math.round(transferState.contracts[selectedTeamPlayer.id].salary*1.1)>transferState.finance.wageBudget} onClick={()=>{try{const current=transferState.contracts[selectedTeamPlayer.id];const salary=Math.round(current.salary*1.1);const next=renewContract(transferState,selectedTeamPlayer.id,salary,renewalYears);setTransferState(next);setHome(next.team);setTransferNotice(`Contrato de ${selectedTeamPlayer.name} renovado por ${renewalYears} anos, com salário mensal de $ ${salary.toLocaleString("en-US")}.`);setSelectedListing(null);}catch(error){setTransferNotice(error instanceof Error?error.message:"Não foi possível renovar o contrato.");}}}>RENOVAR · +10% SALÁRIO</button></div>}<button className="subtle-btn" onClick={()=>setConversationOpen(value=>!value)}>{conversationOpen?"FECHAR CONVERSA":"INICIAR CONVERSA"}</button>
      </div>
      {conversationOpen && <div className="player-conversation"><h3>CONVERSA COM {selectedPlayer.name.toUpperCase()}</h3><p>Envia uma mensagem para iniciar contacto com este jogador.</p><div className="conversation-thread" role="log" aria-live="polite" aria-relevant="additions text">{conversationReply || "Ainda não existe uma conversa. Apresenta o projeto do clube ou pergunta pela disponibilidade do jogador."}</div><div className="conversation-compose"><input aria-label="Mensagem ao jogador" placeholder="Escreve uma mensagem..." value={conversationInput} onChange={event=>setConversationInput(event.target.value)} onKeyDown={event=>{if(event.key==="Enter")sendPlayerMessage();}}/><button className="market-sign-btn" disabled={!conversationInput.trim()} onClick={sendPlayerMessage}>ENVIAR</button></div></div>}
    </section>}
    
    <section className="panel transfer-panel">
      <div className="panel-head"><div><span className="eyebrow">04 / MERCADO</span><h2>Transferências e contratos</h2></div><span className="tag">{transferState.market.length} JOGADORES DISPONÍVEIS</span></div>
      <div className="transfer-finance">
        <div><span>ORÇAMENTO DE TRANSFERÊNCIAS</span><strong>$ {transferState.finance.transferBudget.toLocaleString("en-US")}</strong></div>
        <div><span>MASSA SALARIAL MENSAL</span><strong>$ {transferState.finance.monthlyWages.toLocaleString("en-US")} / $ {transferState.finance.wageBudget.toLocaleString("en-US")}</strong></div>
      </div>
      <div className="transfer-toolbar"><label htmlFor="outgoing-player">JOGADOR A SUBSTITUIR</label><select id="outgoing-player" value={outgoingPlayerId} onChange={event => setOutgoingPlayerId(event.target.value)}>{home.players.map(player => <option key={player.id} value={player.id}>{player.name} · {transferState.contracts[player.id]?.salary.toLocaleString("en-US") ?? 0}$/mês</option>)}</select></div>
      {transferNotice && <p className="transfer-notice" role="status">{transferNotice}</p>}
      <div className="market-grid">{transferState.market.map(player => {
        const outgoingSalary = transferState.contracts[outgoingPlayerId]?.salary ?? 0;
        const affordable = (player.freeAgent || player.value <= transferState.finance.transferBudget) && transferState.finance.monthlyWages - outgoingSalary + player.askingSalary <= transferState.finance.wageBudget;
        return <article className="market-player" key={player.id}>
          <div className="market-player-top"><div><b>{player.name}</b><small>{player.role}{player.generated ? ` · ${player.age} ANOS · ${player.nationality ?? "—"}${player.personality ? ` · ${player.personality}` : ""}` : ""}{player.freeAgent ? " · FREE AGENT" : ` · POTENCIAL ${player.potential}`}</small></div><strong>{playerOverallLabel(player)}</strong></div>
          <div className="market-bars"><span>{player.freeAgent ? "TAXA DE TRANSFERÊNCIA" : "VALOR"} <b>$ {player.value.toLocaleString("en-US")}</b></span><span>SALÁRIO <b>$ {player.askingSalary.toLocaleString("en-US")}/mês</b></span></div>
          <div className="market-skills"><span>MIRA {player.aim}</span><span>JOGO {player.gamesense}</span><span>UTIL. {player.utility}</span><span>CONS. {player.consistency}</span></div>
          <button className="market-sign-btn" disabled={!affordable} onClick={() => {
            try {
              const transaction = negotiateTransfer(transferState, player.id, outgoingPlayerId, player.askingSalary, 3);
              setTransferState(transaction.state);
              if (player.alumniId) setAcademy(old => markAlumniAsContracted(old, player.alumniId!, home.name, player.askingSalary, 3));
              setHome(transaction.state.team);
              setOutgoingPlayerId(transaction.state.team.players[0].id);
              setManualLoadout(old => { const next = { ...old }; delete next[transaction.outgoing.id]; next[player.id] = player.role === "AWPer" ? "awp" : "ak47"; return next; });
              setTransferNotice(`Contrato de ${player.name} assinado por 3 anos. Taxa: $ ${transaction.fee.toLocaleString("en-US")} · Salário: $ ${player.askingSalary.toLocaleString("en-US")}/mês.`);
            } catch (error) { setTransferNotice(error instanceof Error ? error.message : "Não foi possível concluir a transferência."); }
          }}>{affordable ? "CONTRATAR E SUBSTITUIR" : "FORA DO ORÇAMENTO"}</button>
        </article>;
      })}</div>
    </section>

    {result && <section className="panel stats-panel"><div className="panel-head"><div><span className="eyebrow">04 / PERFORMANCE</span><h2>Estatísticas individuais</h2></div><span className="tag"><Medal size={14}/> MATCH MVP: {[...home.players, ...away.players].sort((a,b) => result.playerStats[b.id].rating - result.playerStats[a.id].rating)[0]?.name}</span></div><div className="table-wrap"><table><thead><tr><th>JOGADOR</th><th>EQUIPA</th><th>K</th><th>D</th><th>A</th><th>RATING</th><th>XP ÉPOCA</th><th>XP REGIONAL</th><th>XP INTERNACIONAL</th><th>ÚLTIMO BÓNUS</th></tr></thead><tbody>{[...home.players, ...away.players].sort((a,b) => result.playerStats[b.id].rating - result.playerStats[a.id].rating).map(p => <tr key={p.id}><td><b>{p.name}</b><small>{p.role}</small></td><td>{home.players.some(x => x.id === p.id) ? home.name : away.name}</td><td>{result.playerStats[p.id].kills}</td><td>{result.playerStats[p.id].deaths}</td><td>{result.playerStats[p.id].assists}</td><td><strong className="rating">{result.playerStats[p.id].rating.toFixed(2)}</strong></td><td>{(development[p.id]?.annualXp ?? 0).toFixed(1)}</td><td>{(development[p.id]?.competitionXp.regional ?? 0).toFixed(1)}</td><td>{(development[p.id]?.competitionXp.international ?? 0).toFixed(1)}</td><td>+{(development[p.id]?.lastBonus ?? 0).toFixed(1)}</td></tr>)}</tbody></table></div></section>}

    <section className="section-head history-head"><div><span className="eyebrow">05 / ARQUIVO</span><h2>Histórico recente</h2></div><button className="subtle-btn" onClick={() => { setHistory([]); setResult(null); }}><RefreshCw size={14}/> LIMPAR</button></section>
    <section className="history-list">{history.length ? history.map((h, i) => <div className="history-row" key={i}><div className="history-map"><Trophy size={17}/></div><div className="history-details"><b>{h.map}</b><small>{h.rounds.length} rondas · {h.durationMinutes} min</small></div><strong>{h.score[0]} : {h.score[1]}</strong><span className={h.winner === "home" ? "history-win" : "history-loss"}>{h.winner === "home" ? "VITÓRIA" : h.winner === "away" ? "DERROTA" : "EMPATE"}</span></div>) : <div className="history-empty">Ainda não existem partidas registadas.</div>}</section>

    </> : <section className="career-workspace">
      <div className="career-workspace-head">
        <div><span className="eyebrow">CENTRO DE GESTÃO · ÉPOCA {clock.season} / MÊS {clock.month}</span><h1>{({champions:"Campeões",faceit:"FACEIT",ranked:"Ranked",players:"Jogadores",teams:"Equipas",finances:"Finanças",history:"Histórico",season:"Planeamento da temporada",circuit:"Circuito de torneios"})[careerSection]}</h1></div>
        <button className="subtle-btn" onClick={() => setCareerSection("overview")}>← VISÃO GERAL</button>
      </div>
      {careerSection === "circuit" && <div className="career-data-grid">
        <article className="career-data-card career-data-wide">
          <span className="eyebrow">CALENDÁRIO COMPETITIVO · ÉPOCA {clock.season}</span><h2>Circuito anual</h2>
          <p className="career-empty">Temporada organizada em etapas regionais, eventos internacionais e Majors. Os eventos passados ficam no calendário; o mês atual fica destacado.</p>
          {getCircuitCalendar(clock).filter(event => event.status === "current").map(event => {
            const competitionKey = `${clock.season}-${event.id}`;
            const competition = transferState.circuitCompetitions?.[competitionKey];
            const eligibleCount = Object.values(transferState.internationalClubRecords ?? {}).filter(club => !event.region || club.region === event.region).length;
            return <div className="career-record-row" key={competitionKey}>
              <div><b>{event.name}</b><small>{eligibleCount} equipas na base · {event.location ?? event.region ?? "Internacional"} · peso interno {event.points} pts · {event.prizePool ? `${event.prizePool.toLocaleString("en-US")}` : "sem prémio registado"}</small></div>
              {!competition && <button className="market-sign-btn" disabled={eligibleCount < 2} onClick={() => { try { const created = buildCircuitCompetition(event, clock.season, transferState.internationalClubRecords); setTransferState(old => ({ ...old, circuitCompetitions: { ...(old.circuitCompetitions ?? {}), [competitionKey]: created } })); setCareerNotice(created.participants.length >= 2 ? `Quadro de ${event.name} criado com ${created.participants.length} equipas.` : "Não existem equipas elegíveis suficientes."); } catch (error) { setCareerNotice(error instanceof Error ? error.message : "Não foi possível abrir o torneio."); } }}>GERAR QUADRO</button>}
              {competition && <strong>{competition.champion ? `CAMPEÃO: ${competition.champion}` : `${competition.fixtures.length} CONFRONTOS POR JOGAR`}</strong>}
              {competition && <div className="circuit-event-details">
                <small>APURADOS: {competition.participants.map(club => club.teamName).join(" · ") || "Nenhuma equipa"}</small>
                {competition.fixtures.map(fixture => <div className="regional-circuit-row" key={fixture.id}><b>{fixture.homeTeam}</b><span>VS</span><b>{fixture.awayTeam}</b><button className="market-sign-btn" onClick={() => setTransferState(old => ({ ...old, circuitCompetitions: { ...(old.circuitCompetitions ?? {}), [competitionKey]: simulateCircuitFixture(competition, fixture.id) } }))}>SIMULAR BO3</button></div>)}
                {competition.completedFixtures.map(fixture => <div className="regional-circuit-row" key={fixture.id}><span>R{fixture.round}</span><b>{fixture.homeTeam}</b><strong>{fixture.score?.[0]}–{fixture.score?.[1]}</strong><b>{fixture.winner}</b>{fixture.mapScores?.map(map => <small key={map.map}>{map.map} {map.score[0]}–{map.score[1]}</small>)}</div>)}
                {competition.champion && <small>PONTOS ATRIBUÍDOS: {Object.entries(competition.pointsAwarded).map(([team,points]) => `${team} +${points}`).join(" · ")}</small>}
              </div>}
            </div>;
          })}
          {getCircuitCalendar(clock).map(event=><div className="career-record-row" key={event.id}>
            <div><b>M{String(event.month).padStart(2,"0")} · {event.name}</b><small>{event.startDate ? `${new Date(`${event.startDate}T12:00:00`).toLocaleDateString("pt-PT")} – ${new Date(`${event.endDate}T12:00:00`).toLocaleDateString("pt-PT")}` : `Mês ${event.month}`} · {event.location ?? event.region ?? "Internacional"} · {event.teamCount ?? "—"} equipas · {event.prizePool ? `${event.prizePool.toLocaleString("en-US")}` : "prémio por confirmar"}</small><small>{event.format}</small><small>Apuramento: {event.qualification}</small></div>
            <strong>{event.eventStatus === "postponed" ? "ADIADO" : event.status === "past" ? "JANELA ENCERRADA" : event.status === "current" ? "JANELA ATUAL" : "PRÓXIMO"}</strong>
          </div>)}
        </article>
        <article className="career-data-card">
          <span className="eyebrow">REGRAS DO CIRCUITO · MODELO VRS/HLTV</span><h2>Classificação e acesso</h2><p className="career-empty">Os eventos e dados históricos correspondem ao calendário de 2026. Os pontos apresentados no jogo são uma pontuação interna de época, ponderada pelo nível do evento e pela colocação; não são pontos oficiais publicados pela HLTV ou pela Valve.</p>
          {circuitQualificationRules().map((rule,index)=><div className="career-record-row" key={index}><b>{index+1}.</b><small>{rule}</small></div>)}
        </article>
        <article className="career-data-card career-data-wide">
          <span className="eyebrow">RANKING DE CLUBES · ÉPOCA ATUAL</span><h2>Classificação internacional</h2>
          {rankCircuitClubs(applyCircuitPoints(transferState.internationalSeasonClubRecords, transferState.circuitCompetitions, clock.season)).map((club,index)=><div className="career-record-row" key={club.teamName}><div><b>#{index+1} · {club.teamName}</b><small>{club.region} · {club.matches} jogos · {club.wins}V / {club.draws}E / {club.losses}D</small></div><strong>{club.points} PTS</strong></div>)}
          {!Object.keys(transferState.internationalSeasonClubRecords ?? {}).length && <p className="career-empty">O ranking será preenchido pelos resultados dos encontros internacionais oficiais desta época.</p>}
        </article>
      </div>}
      {careerSection === "champions" && <div className="career-data-grid"><article className="career-data-card career-data-wide"><span className="eyebrow">PALMARÉS DA ORGANIZAÇÃO</span><h2>Campeões por temporada · {championRecords.length}</h2>{championRecords.slice().sort((a,b)=>b.season-a.season).map(record=><div className="career-record-row" key={record.season}><div><b>{record.teamName}</b><small>Época {record.season} · {record.region ?? "Região não registada"}</small></div><strong>CAMPEÃO</strong></div>)}{!championRecords.length && <p className="career-empty">Ainda não existe um campeão internacional registado. Os vencedores serão arquivados automaticamente no fim de cada torneio.</p>}</article><article className="career-data-card"><span className="eyebrow">PRÉMIOS DO ÚLTIMO TORNEIO</span><h2>Distribuição financeira</h2>{(transferState.internationalTournament?.prizeAwards ?? []).map(award=><div className="career-record-row" key={award.teamName}><b>{award.teamName}</b><strong>$ {award.amount.toLocaleString("en-US")}</strong></div>)}{!transferState.internationalTournament?.prizeAwards?.length && <p className="career-empty">Os prémios serão apresentados após a final.</p>}</article></div>}
      {careerSection === "faceit" && <div className="career-data-card"><h2>Lista FACEIT · {faceitProspects.length}</h2><input className="career-search" value={faceitFilter} onChange={event=>setFaceitFilter(event.target.value)} placeholder="Pesquisar jogador..."/>{faceitProspects.map(player=><button type="button" className="career-record-row career-record-button" key={player.id} onClick={()=>{setSelectedListing({id:player.id,source:"prospect"});setConversationOpen(false);setConversationReply("");}}><div><b>{player.name}</b><small>{player.age} anos · {player.region} · {player.affiliationTeam ? "Ligação: "+player.affiliationTeam : "Independente"} · Scouting {player.scouting}%</small></div><strong>OVR {playerOverallLabel(player)} · POT {player.potential} ↗</strong></button>)}</div>}
      {careerSection === "ranked" && <div className="career-data-card"><h2>Lista Ranked · {rankedProspects.length}</h2><input className="career-search" value={rankedFilter} onChange={event=>setRankedFilter(event.target.value)} placeholder="Pesquisar jogador..."/>{rankedProspects.map(player=><button type="button" className="career-record-row career-record-button" key={player.id} onClick={()=>{setSelectedListing({id:player.id,source:"prospect"});setConversationOpen(false);setConversationReply("");}}><div><b>{player.name}</b><small>{player.age} anos · {player.region} · {player.affiliationTeam ? "Ligação: "+player.affiliationTeam : "Independente"} · Scouting {player.scouting}%</small></div><strong>OVR {playerOverallLabel(player)} · POT {player.potential} ↗</strong></button>)}</div>}
      {careerSection === "players" && <div className="career-data-grid"><article className="career-data-card"><h2>Plantel · {home.name}</h2>{home.players.map(player=><button type="button" className="career-record-row career-record-button" key={player.id} onClick={()=>{setSelectedListing({id:player.id,source:"contracted"});setConversationOpen(false);setConversationReply("");}}><div><b>{player.name}</b><small>{player.role} · {player.age} anos</small></div><strong>OVR {playerOverallLabel(player)} · POT {player.potential} ↗</strong></button>)}</article><article className="career-data-card"><h2>Academia</h2>{academy.members.map(player=><button type="button" className="career-record-row career-record-button" key={player.id} onClick={()=>{setSelectedListing({id:player.id,source:"academy"});setConversationOpen(false);setConversationReply("");}}><div><b>{player.name}</b><small>{player.age} anos · {player.role}</small></div><strong>OVR {playerOverallLabel(player)} ↗</strong></button>)}</article><article className="career-data-card career-data-wide"><span className="eyebrow">HLTV-INSPIRED · RATING E ATRIBUTOS</span><h2>Ranking individual</h2>{hltvPlayerRanking.slice(0,20).map((player,index)=><div className="career-record-row" key={player.playerId}><div><b>#{index+1} · {player.name}</b><small>{player.teamName} · {player.role} · {player.maps} mapas · {player.rounds} rondas</small><small>Firepower {Math.round(player.firepower)} · Opening {Math.round(player.opening)} · Trading {Math.round(player.trading)} · Closing {Math.round(player.closing)} · Utility {Math.round(player.utility)}</small></div><strong>{player.rating.toFixed(2)} RATING</strong></div>)}{!hltvPlayerRanking.some(player=>player.maps>0)&&<p className="career-empty">O ranking individual será calculado após as primeiras partidas registadas.</p>}</article></div>}
      {careerSection === "teams" && <div className="career-data-grid"><article className="career-data-card"><h2>{home.name}</h2><p className="career-empty">Equipa principal · força média {homeAvg}</p>{home.players.map(player=><div className="career-record-row" key={player.id}><b>{player.name}</b><small>{player.role}</small></div>)}</article><article className="career-data-card"><h2>{away.name}</h2><p className="career-empty">Adversário de referência · força média {awayAvg}</p>{away.players.map(player=><div className="career-record-row" key={player.id}><b>{player.name}</b><small>{player.role}</small></div>)}</article><article className="career-data-card career-data-wide"><span className="eyebrow">HLTV-INSPIRED · RANKING MUNDIAL</span><h2>Classificação de equipas</h2>{hltvTeamRanking.map((team,index)=><div className="career-record-row" key={team.teamName}><div><b>#{index+1} · {team.teamName}</b><small>{team.region} · {team.matches} jogos · {Math.round(team.winRate*100)}% taxa de resultados · forma {Math.round(team.form*100)}%</small></div><strong>{team.rankScore.toFixed(1)} PTS</strong></div>)}{!hltvTeamRanking.length&&<p className="career-empty">O ranking mundial será preenchido pelos resultados oficiais e torneios do circuito.</p>}</article></div>}
      {careerSection === "finances" && <div className="career-data-grid"><article className="career-data-card"><h2>Contas do clube</h2>{[["Caixa operacional",transferState.finance.operatingCash],["Orçamento de transferências",transferState.finance.transferBudget],["Orçamento salarial",transferState.finance.wageBudget],["Salários mensais",transferState.finance.monthlyWages],["Custos mensais totais",monthlyOperatingCosts]].map(([label,value])=><div className="career-record-row" key={label}><b>{label}</b><strong>$ {Number(value).toLocaleString("en-US")}</strong></div>)}</article><article className="career-data-card"><h2>Autonomia financeira</h2><div className="finance-runway"><strong>{operatingRunwayMonths}</strong><span>MESES ESTIMADOS</span></div></article></div>}
      {careerSection === "history" && <div className="career-data-card"><h2>Histórico de partidas · {history.length}</h2>{history.map((item,index)=><div className="career-record-row" key={index}><div><b>{item.map} · {item.score[0]} : {item.score[1]}</b><small>{item.rounds.length} rondas · {item.durationMinutes} min</small></div><strong>{item.winner === "home" ? "VITÓRIA" : item.winner === "away" ? "DERROTA" : "EMPATE"}</strong></div>)}</div>}
      {careerSection === "season" && <div className="career-season"><div className="career-subnav"><button className={seasonSubpage === "training" ? "career-nav-active" : ""} onClick={()=>setSeasonSubpage("training")}>Treinamento</button><button className={seasonSubpage === "development" ? "career-nav-active" : ""} onClick={()=>setSeasonSubpage("development")}>Desenvolvimento individual</button></div>{seasonSubpage === "training" ? <div className="career-data-card"><h2>Plano de treino · Academia</h2><p className="career-empty">Gestão dos treinos e preparação mensal dos jovens.</p>{academy.members.map(player=><div className="career-record-row career-training-row" key={player.id}><button type="button" className="career-player-link" onClick={()=>{setSelectedListing({id:player.id,source:"academy"});setConversationOpen(false);setConversationReply("");}}><b>{player.name}</b><small>{player.age} anos · {player.role} · {player.affiliationTeam ?? "Sem ligação"}</small><small>OVR {playerOverallLabel(player)} · POT {player.potential}</small></button><label className="career-focus-control">FOCO<select value={player.focus} onChange={event=>handleYouthAction(()=>setAcademy(old=>setYouthTrainingFocus(old,player.id,event.target.value as TrainingFocus)))}><option value="aim">Mira</option><option value="gamesense">Jogo</option><option value="utility">Utilitários</option><option value="consistency">Consistência</option></select></label></div>)}<button className="play-btn" onClick={()=>setSeasonSubpage("development")}>DESENVOLVIMENTO INDIVIDUAL →</button></div> : <div className="career-data-card"><h2>Desenvolvimento individual</h2>{home.players.map(player=><div className="career-record-row career-training-row" key={player.id}><div className="career-player-link"><b>{player.name}</b><small>{player.role} · {player.age} anos · potencial {player.potential}</small><small>{(development[player.id]?.annualXp ?? 0).toFixed(1)} XP anual · +{(development[player.id]?.lastBonus ?? 0).toFixed(1)} XP último jogo</small></div><label className="career-focus-control">FOCO INDIVIDUAL<select value={development[player.id]?.focus ?? (player.role === "AWPer" || player.role === "Entry" ? "aim" : player.role === "IGL" || player.role === "Lurker" ? "gamesense" : player.role === "Support" ? "utility" : "consistency")} onChange={event=>setDevelopment(old=>setPlayerDevelopmentFocus(old,player.id,clock.season,event.target.value as PlayerTrainingFocus))}><option value="aim">Mira</option><option value="gamesense">Jogo</option><option value="utility">Utilitários</option><option value="consistency">Consistência</option></select></label></div>)}<p className="career-empty">A evolução considera idade, potencial e desempenho em cada competição.</p></div>}</div>}
    </section>}

    <footer><span>CS2 MANAGER <b>2.13.1</b></span><span>FEITO PARA QUEM VIVE O JOGO.</span></footer>
    {soundSettingsOpen && soundPanel}
  </main>}
  </>;
}