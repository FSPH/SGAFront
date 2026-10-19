/** Datas do servidor sem fuso (ex.: "2026-01-01 10:00:00") são UTC. Retorna epoch ms. */
export function parseServerDate(value: string): number {
  let str = value;
  if (!str.includes('T') && !str.includes('Z')) str = str.replace(' ', 'T') + 'Z';
  return new Date(str).getTime();
}

/**
 * Tempo decorrido (ms) desde `since` segundo o relógio do servidor.
 * `serverOffsetMs` = relógio local - relógio do servidor. Nunca negativo; null se a data é inválida.
 */
export function elapsedSince(since: string | null | undefined, nowMs: number, serverOffsetMs = 0): number | null {
  if (!since) return null;
  const start = parseServerDate(since);
  if (Number.isNaN(start)) return null;
  return Math.max(0, nowMs - serverOffsetMs - start);
}

/** "agora", "12s", "5 min", "2h 05min". */
export function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  if (totalSeconds < 5) return 'agora';
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${String(minutes % 60).padStart(2, '0')}min`;
}
