import { describe, expect, it } from "vitest";
import { getPlayerVoiceProfile, getVoiceCallout, inferVoiceCallout } from "./voiceComms";

describe("tactical voice communications", () => {
  it("maps combat events to distinct short callouts", () => {
    expect(inferVoiceCallout("Flash lançada no A")?.category).toBe("flash");
    expect(inferVoiceCallout("Smoke lançada")?.category).toBe("smoke");
    expect(inferVoiceCallout("Granada detetada")?.category).toBe("grenade");
    expect(inferVoiceCallout("Bomba plantada")?.category).toBe("bomb-planted");
  });

  it("provides a dedicated callout when a player eliminates an opponent", () => {\n    expect(getVoiceCallout("enemy-down").text).toContain("eliminado");\n  });\n\n  it("does not invent voice lines for unrelated messages", () => {
    expect(inferVoiceCallout("Jogador mudou de posição")).toBeNull();
  });

  it("assigns stable but distinct voice profiles to individual players", () => {
    const first = getPlayerVoiceProfile("player-1", ["Voice A", "Voice B"]);
    const repeated = getPlayerVoiceProfile("player-1", ["Voice A", "Voice B"]);
    const second = getPlayerVoiceProfile("player-2", ["Voice A", "Voice B"]);
    expect(first).toEqual(repeated);
    expect(first).not.toEqual(second);
    expect(first.voiceName).toBeTruthy();
    expect(first.pitch).toBeGreaterThanOrEqual(0.82);
    expect(first.pitch).toBeLessThan(1.19);
  });

  it("defines cooldowns and priorities for voice traffic", () => {
    const flash = getVoiceCallout("flash");
    const smoke = getVoiceCallout("smoke");
    expect(flash.priority).toBeGreaterThan(smoke.priority);
    expect(flash.cooldownMs).toBeGreaterThan(0);
  });
});
