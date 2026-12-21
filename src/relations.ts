export type PlayerContactContext = "prospect" | "free-agent" | "academy" | "contracted";

export function generatePlayerContactReply(playerName: string, message: string, context: PlayerContactContext): string {
  const text = message.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (!playerName.trim() || !message.trim()) throw new Error("A mensagem e o jogador são obrigatórios.");
  if (/salario|ordenado|financeir|dinheiro|bonus|proposta/.test(text)) {
    if (context === "prospect" || context === "academy") return `${playerName}: Nesta fase, valorizo sobretudo um plano de desenvolvimento claro. Podemos falar das condições quando estiver mais perto da equipa principal.`;
    return `${playerName}: Estou disponível para analisar uma proposta. Quero perceber o salário, a duração do contrato e o papel que terei na equipa.`;
  }
  if (/treino|academia|desenvolvimento|evolu|formacao/.test(text)) {
    return context === "prospect" || context === "academy"
      ? `${playerName}: Quero continuar a evoluir. Explica-me como será o plano de treino, o acompanhamento e as oportunidades competitivas.`
      : `${playerName}: A evolução é importante para mim. Quero perceber como a equipa trabalha e que objetivos individuais teremos.`;
  }
  if (/projeto|equipa|clube|titular|competir|campeonat/.test(text)) {
    return `${playerName}: O projeto parece interessante. Quero conhecer os objetivos competitivos, a estrutura de treino e o papel que esperam de mim.`;
  }
  if (/disponivel|disponibilidade|contrat|assinar|juntar/.test(text)) {
    if (context === "contracted") return `${playerName}: Já estou comprometido com a equipa. Podemos conversar sobre os meus objetivos e a minha situação contratual.`;
    if (context === "prospect" || context === "academy") return `${playerName}: Tenho interesse em perceber melhor o vosso projeto. Quero saber quais são os próximos passos e as condições de entrada.`;
    return `${playerName}: Estou aberto a conversar. Envia-me uma proposta com as condições e o papel previsto no plantel.`;
  }
  return `${playerName}: Obrigado pela mensagem. Quero conhecer melhor a proposta e perceber se este projeto corresponde aos meus objetivos.`;
}

const MAX_TRANSCRIPT_LENGTH = 12_000;
const MAX_ENTRY_LENGTH = 4_000;

function cleanTranscriptEntry(value: string): string {
  return value.replace(/\r\n?/g, "\n").replace(/\n+/g, " ").trim().slice(0, MAX_ENTRY_LENGTH);
}

export function appendPlayerMessageTranscript(previous: string, message: string, reply: string): string {
  const oversizedExchange = message.length > MAX_ENTRY_LENGTH || reply.length > MAX_ENTRY_LENGTH;
  const history = oversizedExchange ? "" : previous.slice(-MAX_TRANSCRIPT_LENGTH);
  const lines = [...(history ? history.split("\n") : []), `TU: ${cleanTranscriptEntry(message)}`, cleanTranscriptEntry(reply)];
  while (lines.length > 2 && lines.join("\n").length > MAX_TRANSCRIPT_LENGTH) lines.shift();
  return lines.join("\n").slice(-MAX_TRANSCRIPT_LENGTH);
}
