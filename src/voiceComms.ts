export type VoiceCalloutCategory = "enemy-spotted" | "enemy-heard" | "enemy-down" | "flash" | "smoke" | "grenade" | "bomb-planted" | "bomb-defused" | "rotate" | "retreat" | "hold-angle" | "round-win" | "round-loss";
export type VoiceCallout = { category: VoiceCalloutCategory; text: string; priority: number; cooldownMs: number };

const CALLOUTS: Record<VoiceCalloutCategory, VoiceCallout> = {
  "enemy-spotted": { category: "enemy-spotted", text: "Inimigo avistado!", priority: 5, cooldownMs: 1800 },
  "enemy-heard": { category: "enemy-heard", text: "Ouvi passos. Atenção!", priority: 3, cooldownMs: 2600 },
  "enemy-down": { category: "enemy-down", text: "Adversário eliminado!", priority: 3, cooldownMs: 1800 },
  flash: { category: "flash", text: "Flash a chegar! Vira!", priority: 5, cooldownMs: 1600 },
  smoke: { category: "smoke", text: "Smoke lançada.", priority: 2, cooldownMs: 2200 },
  grenade: { category: "grenade", text: "Granada! Afasta-te!", priority: 5, cooldownMs: 1700 },
  "bomb-planted": { category: "bomb-planted", text: "Bomba armada!", priority: 5, cooldownMs: 5000 },
  "bomb-defused": { category: "bomb-defused", text: "Bomba desarmada.", priority: 5, cooldownMs: 5000 },
  rotate: { category: "rotate", text: "Rodem! Mudança de posição!", priority: 4, cooldownMs: 3000 },
  retreat: { category: "retreat", text: "Recuar! Recuar!", priority: 4, cooldownMs: 3000 },
  "hold-angle": { category: "hold-angle", text: "Segura o ângulo.", priority: 3, cooldownMs: 3000 },
  "round-win": { category: "round-win", text: "Boa! Ronda nossa!", priority: 2, cooldownMs: 5000 },
  "round-loss": { category: "round-loss", text: "Ronda perdida. Próxima.", priority: 2, cooldownMs: 5000 },
};

export function getVoiceCallout(category: VoiceCalloutCategory): VoiceCallout {
  return CALLOUTS[category];
}

/** Mapeia mensagens do motor para chamadas curtas; mensagens desconhecidas não geram fala. */
export function inferVoiceCallout(message: string): VoiceCallout | null {
  const value = message.toLocaleLowerCase();
  if (/bomba.*(armada|plantada)|bomb.*plant/.test(value)) return getVoiceCallout("bomb-planted");
  if (/desarmad|defused/.test(value)) return getVoiceCallout("bomb-defused");
  if (/flash/.test(value)) return getVoiceCallout("flash");
  if (/smoke|fumo/.test(value)) return getVoiceCallout("smoke");
  if (/granada|grenade|molotov/.test(value)) return getVoiceCallout("grenade");
  if (/avist|spotted|inimigo.*visto/.test(value)) return getVoiceCallout("enemy-spotted");
  if (/passos|steps|ouvi/.test(value)) return getVoiceCallout("enemy-heard");
  if (/rodar|rotate/.test(value)) return getVoiceCallout("rotate");
  if (/recuar|retreat|save/.test(value)) return getVoiceCallout("retreat");
  if (/segura.*(angulo|ângulo)|hold angle/.test(value)) return getVoiceCallout("hold-angle");
  return null;
}

export type VoicePlaybackOptions = { enabled: boolean; volume: number; language?: string; rate?: number; speakerId?: string; cooldowns: Map<string, number> };
export type PlayerVoiceProfile = { pitch: number; rate: number; voiceName?: string };

/** Perfil estável por jogador: pequenas diferenças de timbre/ritmo sem imitar vozes protegidas. */
export function getPlayerVoiceProfile(speakerId: string, availableVoiceNames: string[] = []): PlayerVoiceProfile {
  let hash = 0;
  for (const char of speakerId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const voiceName = availableVoiceNames.length ? availableVoiceNames[hash % availableVoiceNames.length] : undefined;
  return { pitch: 0.82 + (hash % 37) / 100, rate: 0.94 + ((hash >>> 5) % 19) / 100, voiceName };
}

/**
 * Fallback de voz original via síntese do sistema. Não contém nem imita gravações
 * extraídas do CS2; o motor aceita futuramente ficheiros próprios/licenciados.
 */
export function playVoiceCallout(callout: VoiceCallout, options: VoicePlaybackOptions): boolean {
  if (!options.enabled || typeof window === "undefined" || !("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) return false;
  const now = Date.now();
  const cooldownKey = `${options.speakerId ?? "team-default"}:${callout.category}`;
  if (now - (options.cooldowns.get(cooldownKey) ?? 0) < callout.cooldownMs) return false;
  options.cooldowns.set(cooldownKey, now);
  const utterance = new SpeechSynthesisUtterance(callout.text);
  utterance.lang = options.language ?? "pt-PT";
  utterance.volume = Math.max(0, Math.min(1, options.volume));
  utterance.rate = options.rate ?? 1.05;
  utterance.pitch = 0.92;
  window.speechSynthesis.speak(utterance);
  return true;
}
