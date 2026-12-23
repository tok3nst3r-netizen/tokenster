import type { MatchResult, Player, Team } from "./engine";
import type { CircuitClubRecord, CircuitCompetition } from "./circuit";

export type HLTVPlayerMetrics = {
  playerId: string; name: string; role: Player["role"]; teamName: string;
  maps: number; rounds: number; kills: number; deaths: number; assists: number;
  damage: number; headshots: number; shotsFired: number; shotsHit: number;
  rating: number; kpr: number; dpr: number; adr: number; hsPercent: number;
  accuracy: number; impact: number; firepower: number; entrying: number;
  trading: number; opening: number; closing: number; sniping: number; utility: number;
};
export type HLTVTeamRanking = { teamName: string; region: string; points: number; rankScore: number; form: number; achievements: number; eventPoints: number; matches: number; winRate: number };

const clamp = (n:number,min=0,max=100) => Math.max(min,Math.min(max,n));
const average = (n:number,d:number) => d ? n/d : 0;

/** HLTV-inspired player leaderboard. Match ratings and round totals come from actual career match records. */
export function rankHLTVPlayers(history: MatchResult[], players: Array<{player:Player;teamName:string}>, limit=50): HLTVPlayerMetrics[] {
  const totals = new Map<string, {name:string;role:Player["role"];teamName:string;maps:number;rounds:number;kills:number;deaths:number;assists:number;damage:number;headshots:number;shotsFired:number;shotsHit:number;ratingSum:number;ratingWeight:number}>();
  const roster = new Map(players.map(({player,teamName})=>[player.id,{player,teamName}]));
  history.slice(-30).forEach((match,mapIndex) => {
    const rounds = Math.max(1,match.rounds.length);
    for (const team of [match.home,match.away]) for (const player of team.players) {
      const stats = match.playerStats[player.id];
      if (!stats) continue;
      const previous = totals.get(player.id) ?? {name:player.name,role:player.role,teamName:team.name,maps:0,rounds:0,kills:0,deaths:0,assists:0,damage:0,headshots:0,shotsFired:0,shotsHit:0,ratingSum:0,ratingWeight:0};
      const recencyWeight = 0.75 + 0.25 * (mapIndex + 1) / Math.max(1,Math.min(history.length,30));
      previous.name=player.name; previous.role=player.role; previous.teamName=team.name;
      previous.maps++; previous.rounds+=rounds; previous.kills+=stats.kills; previous.deaths+=stats.deaths; previous.assists+=stats.assists;
      previous.damage+=stats.damageDealt; previous.headshots+=stats.headshots; previous.shotsFired+=stats.shotsFired; previous.shotsHit+=stats.shotsHit;
      previous.ratingSum+=stats.rating*recencyWeight*rounds; previous.ratingWeight+=recencyWeight*rounds;
      totals.set(player.id,previous);
    }
  });
  for (const {player,teamName} of players) if (!totals.has(player.id)) totals.set(player.id,{name:player.name,role:player.role,teamName,maps:0,rounds:0,kills:0,deaths:0,assists:0,damage:0,headshots:0,shotsFired:0,shotsHit:0,ratingSum:0,ratingWeight:0});
  return [...totals.entries()].map(([playerId,t])=>{
    const kpr=average(t.kills,t.rounds), dpr=average(t.deaths,t.rounds), adr=average(t.damage,t.rounds);
    const hsPercent=average(t.headshots,t.kills)*100, accuracy=average(t.shotsHit,t.shotsFired)*100;
    const rating=average(t.ratingSum,t.ratingWeight);
    const impact=clamp(50+(kpr-0.65)*75+(average(t.assists,t.rounds)-0.12)*35+(rating-1)*25);
    const firepower=clamp(50+(kpr-0.65)*55+(adr-75)*0.45+(hsPercent-45)*0.12);
    const entrying=clamp(48+(t.role==="Entry"?18:t.role==="Lurker"?-8:0)+(kpr-0.65)*10);
    const trading=clamp(50+(t.role==="Support"?12:t.role==="Entry"?-5:0)+average(t.assists,t.rounds)*35);
    const opening=clamp(50+(t.role==="Entry"?20:t.role==="AWPer"?8:t.role==="Lurker"?-10:0));
    const closing=clamp(50+(t.role==="Lurker"?16:t.role==="IGL"?5:0)+(dpr<0.62?8:0));
    const sniping=clamp((t.role==="AWPer"?72: t.role==="Entry"||t.role==="Support"?22:40)+(t.role==="AWPer"?kpr*12:0));
    const utility=clamp(50+(t.role==="Support"?20:t.role==="IGL"?12:0)+average(t.assists,t.rounds)*20);
    return {playerId,name:t.name,role:t.role,teamName:t.teamName,maps:t.maps,rounds:t.rounds,kills:t.kills,deaths:t.deaths,assists:t.assists,damage:t.damage,headshots:t.headshots,shotsFired:t.shotsFired,shotsHit:t.shotsHit,rating,kpr,dpr,adr,hsPercent,accuracy,impact,firepower,entrying,trading,opening,closing,sniping,utility};
  }).sort((a,b)=>b.rating-a.rating||b.impact-a.impact||b.firepower-a.firepower||a.name.localeCompare(b.name)).slice(0,limit);
}

/** HLTV-inspired club ranking: annual achievements decay by season, recent form and event performance matter. */
export function rankHLTVTeams(records: Record<string,CircuitClubRecord>|undefined, competitions:Record<string,CircuitCompetition>|undefined, season:number, recentMatches:MatchResult[]=[]):HLTVTeamRanking[] {
  const clubs=Object.values(records??{});
  return clubs.map(club=>{
    const winRate=average(club.wins+club.draws*0.5,club.matches);
    const related=Object.values(competitions??{}).filter(event=>event.season>=season-1 && (event.participants.some(p=>p.teamName===club.teamName)||event.champion===club.teamName));
    const eventPoints=related.reduce((sum,event)=>sum+(event.pointsAwarded[club.teamName]??0),0);
    const achievements=related.reduce((sum,event)=>sum+(event.champion===club.teamName?eventPointsFor(event.eventId):0),0);
    const recent=recentMatches.slice(-8).filter(match=>match.home.name===club.teamName||match.away.name===club.teamName);
    const form=recent.length?recent.reduce((sum,match)=>sum+(match.winner==="draw"?0.5:(match.winner==="home" ? match.home.name : match.away.name)===club.teamName?1:0),0)/recent.length:winRate;
    const experience=clamp(Math.log2(club.matches+1)*8,0,100);
    const rankScore=clamp(100*(0.36*winRate+0.29*form+0.20*clamp((club.points+eventPoints)/1200,0,1)+0.10*clamp((club.rating??65)/100,0,1)+0.05*experience/100),0,100);
    return {teamName:club.teamName,region:club.region,points:Math.round(club.points+eventPoints),rankScore,form,achievements, eventPoints,matches:club.matches,winRate};
  }).sort((a,b)=>b.rankScore-a.rankScore||b.points-a.points||a.teamName.localeCompare(b.teamName));
}
function eventPointsFor(eventId:string):number {
  if(eventId.includes("world-finals")) return 750;
  if(eventId.includes("summer-major")) return 500;
  if(eventId.includes("spring-masters")) return 250;
  return 100;
}

export function currentTeamPlayerEntries(team:Team, academy:Player[]=[]):Array<{player:Player;teamName:string}> {
  return [...team.players.map(player=>({player,teamName:team.name})),...academy.map(player=>({player,teamName:`${team.name} Academy`}))];
}
