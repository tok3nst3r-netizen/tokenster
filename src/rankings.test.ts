import { describe, expect, it } from "vitest";
import { simulateMatch, starterTeam } from "./engine";
import { rankHLTVPlayers, rankHLTVTeams } from "./rankings";

describe("HLTV-inspired rankings", () => {
  it("ranks players from actual match statistics and exposes performance attributes", () => {
    const home=starterTeam("Alpha");
    const away=starterTeam("Beta");
    const match=simulateMatch(home,away,"Mirage");
    const ranking=rankHLTVPlayers([match],[...home.players.map(player=>({player,teamName:home.name})),...away.players.map(player=>({player,teamName:away.name}))]);
    expect(ranking).toHaveLength(10);
    expect(ranking.every(player=>player.maps===1&&player.rounds>0&&Number.isFinite(player.rating))).toBe(true);
    expect(ranking[0]).toHaveProperty("firepower");
    expect(ranking[0]).toHaveProperty("opening");
    expect(ranking[0]).toHaveProperty("utility");
  });

  it("uses form, tournament achievements and event points for club rankings", () => {
    const records={
      alpha:{teamName:"Alpha",region:"Iberia" as const,matches:20,wins:16,draws:1,losses:3,points:49,rating:88},
      beta:{teamName:"Beta",region:"Nordics" as const,matches:20,wins:9,draws:2,losses:9,points:29,rating:72},
    };
    const events={major:{eventId:"summer-major",season:3,participants:[],fixtures:[],completedFixtures:[],champion:"Alpha",pointsAwarded:{Alpha:500}}};
    const ranking=rankHLTVTeams(records,events,3);
    expect(ranking[0].teamName).toBe("Alpha");
    expect(ranking[0].eventPoints).toBe(500);
    expect(ranking[0].rankScore).toBeGreaterThan(ranking[1].rankScore);
  });
});
