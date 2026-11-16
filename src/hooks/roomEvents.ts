import type { Occupant, Room } from '@/shared/types';

/** Eventos de ocupação publicados pelo WebSocket (envelope {type, room_id, ts, ...}). */
export interface RoomEvent {
  type: string;
  room_id?: number | string;
  /** epoch ms ou string de data ISO */
  ts?: number | string;
  occupants?: Occupant[];
  occupied_count?: number;
  max_operators?: number;
  max_operators_override?: number | null;
  is_active?: boolean | number;
  forced?: boolean;
  expired?: boolean;
  by_admin_id?: number | null;
  operator_id?: number | string | null;
  reason?: string;
  [key: string]: unknown;
}

/** Sala + marca do último evento aplicado (para descartar eventos atrasados/duplicados). */
export type RoomWithTs = Room & { last_event_ts?: number };

const APPLICABLE = new Set(['room_claimed', 'room_released', 'room_state']);

export function isRoomOccupancyEvent(type: string): boolean {
  return APPLICABLE.has(type);
}

export function parseEventTs(ts: unknown): number | null {
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts === 'string' && ts) {
    const n = Number(ts);
    if (Number.isFinite(n)) return n;
    const d = Date.parse(ts);
    if (!Number.isNaN(d)) return d;
  }
  return null;
}

/**
 * Aplica um evento de ocupação na lista de salas, sem refetch. Pura e idempotente:
 * - eventos com `ts` MAIS ANTIGO que o último aplicado na sala são ignorados
 *   (mesmo ts = reaplicação idempotente, resultado igual);
 * - sala desconhecida ou evento sem dados utilizáveis: devolve a MESMA referência;
 * - nunca muta `rooms`.
 */
export function applyRoomEvent<T extends RoomWithTs>(rooms: T[], event: RoomEvent): T[] {
  if (!isRoomOccupancyEvent(event.type) || event.room_id == null) return rooms;
  const roomId = Number(event.room_id);
  const idx = rooms.findIndex((r) => r.id === roomId);
  if (idx < 0) return rooms;

  const room = rooms[idx];
  const ts = parseEventTs(event.ts);
  if (ts !== null && room.last_event_ts !== undefined && ts < room.last_event_ts) return rooms;

  const next: T = { ...room };
  if (ts !== null) next.last_event_ts = ts;

  if (Array.isArray(event.occupants)) {
    next.occupants = event.occupants;
    const count = typeof event.occupied_count === 'number' ? event.occupied_count : event.occupants.length;
    next.occupied_count = count;
    next.occupants_active = count;
  } else if (typeof event.occupied_count === 'number') {
    next.occupied_count = event.occupied_count;
    next.occupants_active = event.occupied_count;
  }

  if (typeof event.max_operators === 'number') next.max_operators = event.max_operators;
  if (event.max_operators_override !== undefined) next.max_operators_override = event.max_operators_override;
  // is_occupied = lotada (efetivo), igual ao servidor: occupied_count >= max_operators.
  if (Array.isArray(event.occupants) || typeof event.occupied_count === 'number') {
    next.is_occupied = (next.occupied_count ?? 0) >= (next.max_operators ?? 1) ? 1 : 0;
  }
  if (event.type === 'room_state' && event.is_active !== undefined) {
    next.is_active = event.is_active === true || event.is_active === 1 ? 1 : 0;
  }

  const out = rooms.slice();
  out[idx] = next;
  return out;
}

/**
 * Substitui a lista pela resposta de um refetch preservando a marca de ts de cada sala,
 * para que eventos atrasados continuem sendo descartados depois do refetch.
 */
export function mergeFetchedRooms<T extends RoomWithTs>(prev: T[], fetched: T[]): T[] {
  const tsById = new Map<number, number>();
  prev.forEach((r) => {
    if (r.id !== undefined && r.last_event_ts !== undefined) tsById.set(r.id, r.last_event_ts);
  });
  return fetched.map((r) => {
    const ts = r.id !== undefined ? tsById.get(r.id) : undefined;
    return ts !== undefined ? { ...r, last_event_ts: ts } : r;
  });
}

export type RoomOccupancyStatus ='inactive' | 'free' | 'partial' | 'full';

export function getOccupiedCount(room: Room): number {
  return room.occupied_count ?? room.occupants_active ?? room.occupants?.length ?? 0;
}

/** Status da sala derivado de occupied_count / max_operators (e is_active). */
export function getRoomOccupancyStatus(room: Room): RoomOccupancyStatus {
  if (room.is_active === 0) return 'inactive';
  const count = getOccupiedCount(room);
  const max = room.max_operators ?? 1;
  if (count <= 0) return 'free';
  return count >= max ? 'full' : 'partial';
}

/**
 * O botão de entrar na sala fica habilitado? Sala inativa nunca; lotada só para administrador
 * (o backend é a autoridade e revalida o admin pelo barramento).
 */
export function canEnterRoom(status: RoomOccupancyStatus, isFullForMe: boolean, isAdmin: boolean): boolean {
  if (status === 'inactive') return false;
  return !isFullForMe || isAdmin;
}
