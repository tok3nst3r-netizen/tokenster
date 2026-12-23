import { describe, expect, it } from "vitest";
import { getVoiceCallout, inferVoiceCallout } from "./voiceComms";

describe("tactical voice communications", () => {
  it("maps combat events to distinct short callouts", () => {
    expect(inferVoiceCallout("Flash lançada no A")?.category).toBe("flash");
    expect(inferVoiceCallout("Smoke lançada")?.category).toBe("smoke");
    expect(inferVoiceCallout("Granada detetada")?.category).toBe("grenade");
    expect(inferVoiceCallout("Bomba plantada")?.category).toBe("bomb-planted");
  });

  it("does not invent voice lines for unrelated messages", () => {
    expect(inferVoiceCallout("Jogador mudou de posição")).toBeNull();
  });

  it("defines cooldowns and priorities for voice traffic", () => {
    const flash = getVoiceCallout("flash");
    const smoke = getVoiceCallout("smoke");
    expect(flash.priority).toBeGreaterThan(smoke.priority);
    expect(flash.cooldownMs).toBeGreaterThan(0);
  });
});
