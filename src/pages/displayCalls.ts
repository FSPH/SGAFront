/**
 * Só uma senha realmente CHAMADA (status "called") entra na fila do painel: ganha destaque, sino e voz.
 * Entradas das chamadas recentes que já seguiram adiante (finalizada, ausente, em atendimento...) são só histórico e nunca anunciam,
 * para o painel de uma sala não falar a chamada de outra.
 */
const CALLED = new Set(["called", "chamado"]);

export function isAnnounceableCall(ticket: { status?: string | null }): boolean {
  return CALLED.has((ticket.status ?? "").toLowerCase());
}
