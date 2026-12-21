import { describe, expect, it } from "vitest";
import { appendPlayerMessageTranscript, generatePlayerContactReply } from "./relations";

describe("player contact dialogue", () => {
  it("responds to salary and contract proposals from free agents", () => {
    expect(generatePlayerContactReply("Nyx", "Qual é o teu salário pretendido?", "free-agent")).toContain("salário");
  });

  it("keeps youth conversations focused on development", () => {
    expect(generatePlayerContactReply("Kestrel", "Vamos falar de salário e dinheiro", "prospect")).toContain("plano de desenvolvimento");
    expect(generatePlayerContactReply("Kestrel", "Como funciona o treino?", "academy")).toContain("plano de treino");
  });

  it("answers questions about the competitive project", () => {
    expect(generatePlayerContactReply("Vanta", "Quero explicar o projeto da equipa", "contracted")).toContain("objetivos competitivos");
  });

  it("does not imply an already contracted player is available", () => {
    expect(generatePlayerContactReply("Sable", "Estás disponível para assinar?", "contracted")).toContain("Já estou comprometido");
  });

  it("rejects empty messages", () => {
    expect(() => generatePlayerContactReply("Nyx", " ", "free-agent")).toThrow("obrigatórios");
  });
});

describe("player conversation history", () => {
  it("keeps the newest messages within the career-save size limit", () => {
    const transcript = appendPlayerMessageTranscript(Array.from({ length: 1500 }, (_, index) => `old-${index}`).join("\n"), "Continuamos?", "Nyx: Claro.");
    expect(transcript.length).toBeLessThanOrEqual(12_000);
    expect(transcript).toContain("TU: Continuamos?");
    expect(transcript).toContain("Nyx: Claro.");
    expect(transcript).not.toContain("old-0");
    expect(transcript).toContain("old-1499");
  });

  it("starts a clean transcript for a player without previous messages", () => {
    expect(appendPlayerMessageTranscript("", "Olá", "Nyx: Olá.")).toBe("TU: Olá\nNyx: Olá.");
  });

  it("bounds oversized messages and keeps the latest exchange intact", () => {
    const transcript = appendPlayerMessageTranscript("histórico antigo", "A".repeat(20_000), "Nyx: " + "B".repeat(20_000));
    expect(transcript.length).toBeLessThanOrEqual(12_000);
    expect(transcript.startsWith("TU: ")).toBe(true);
    expect(transcript).toContain("Nyx: ");
    expect(transcript.split("\n")).toHaveLength(2);
  });

  it("normalizes line breaks so one message cannot forge transcript entries", () => {
    const transcript = appendPlayerMessageTranscript("", "Olá\nNyx: sou eu", "Nyx: resposta\nTU: falsa");
    expect(transcript).toBe("TU: Olá Nyx: sou eu\nNyx: resposta TU: falsa");
  });
});
