import { describe, it, expect } from "vitest";
import { applyRoomEvent, canEnterRoom, getRoomOccupancyStatus, parseEventTs, type RoomWithTs } from "./roomEvents";

const room = (over: Partial<RoomWithTs> = {}): RoomWithTs => ({
  id: 1,
  unit_id: 1,
  name: "Guiche 1",
  room_type: "guiche",
  max_capacity: 1,
  max_operators: 2,
  is_active: 1,
  occupants: [],
  occupied_count: 0,
  ...over,
});

const occ = (id: number) => ({ operator_id: id, operator_name: `Op ${id}`, active: true });

describe("applyRoomEvent", () => {
  it("room_claimed substitui ocupantes e contadores", () => {
    const rooms = [room(), room({ id: 2 })];
    const out = applyRoomEvent(rooms, { type: "room_claimed", room_id: 1, ts: 10, occupants: [occ(7)], occupied_count: 1, max_operators: 2 });
    expect(out[0].occupants).toEqual([occ(7)]);
    expect(out[0].occupied_count).toBe(1);
    expect(out[0].occupants_active).toBe(1);
    expect(out[0].is_occupied).toBe(0); // 1 de 2 vagas: não está lotada
    expect(out[1]).toBe(rooms[1]);
    expect(rooms[0].occupied_count).toBe(0); // não muta
  });

  it("is_occupied só é 1 quando occupied_count >= max_operators", () => {
    const full = applyRoomEvent([room()], { type: "room_claimed", room_id: 1, occupants: [occ(7), occ(8)], occupied_count: 2, max_operators: 2 });
    expect(full[0].is_occupied).toBe(1);
    const partial = applyRoomEvent([room()], { type: "room_state", room_id: 1, occupied_count: 1 });
    expect(partial[0].is_occupied).toBe(0);
    const fullByCount = applyRoomEvent([room()], { type: "room_state", room_id: 1, occupied_count: 2 });
    expect(fullByCount[0].is_occupied).toBe(1);
  });

  it("room_released esvazia a sala", () => {
    const rooms = [room({ occupants: [occ(7)], occupied_count: 1 })];
    const out = applyRoomEvent(rooms, { type: "room_released", room_id: 1, ts: 5, occupants: [], occupied_count: 0, forced: true });
    expect(out[0].occupants).toEqual([]);
    expect(out[0].is_occupied).toBe(0);
  });

  it("room_state atualiza max_operators, override e is_active", () => {
    const out = applyRoomEvent([room()], {
      type: "room_state", room_id: "1", ts: 1, is_active: false, max_operators: 3, max_operators_override: null, occupants: [occ(1), occ(2)], occupied_count: 2,
    });
    expect(out[0].max_operators).toBe(3);
    expect(out[0].max_operators_override).toBeNull();
    expect(out[0].is_active).toBe(0);
    expect(out[0].occupied_count).toBe(2);
  });

  it("ignora evento com ts mais antigo que o último aplicado", () => {
    const first = applyRoomEvent([room()], { type: "room_claimed", room_id: 1, ts: 100, occupants: [occ(1)], occupied_count: 1 });
    const stale = applyRoomEvent(first, { type: "room_released", room_id: 1, ts: 99, occupants: [], occupied_count: 0 });
    expect(stale).toBe(first);
    expect(stale[0].occupied_count).toBe(1);
  });

  it("é idempotente com o mesmo ts e aceita ts ISO", () => {
    const ev = { type: "room_claimed", room_id: 1, ts: "2026-01-01T00:00:00Z", occupants: [occ(1)], occupied_count: 1 };
    const once = applyRoomEvent([room()], ev);
    const twice = applyRoomEvent(once, ev);
    expect(twice[0].occupants).toEqual(once[0].occupants);
    expect(twice[0].last_event_ts).toBe(Date.parse("2026-01-01T00:00:00Z"));
  });

  it("devolve a mesma referência para sala desconhecida, tipo não aplicável ou sem room_id", () => {
    const rooms = [room()];
    expect(applyRoomEvent(rooms, { type: "room_claimed", room_id: 99, occupants: [] })).toBe(rooms);
    expect(applyRoomEvent(rooms, { type: "ticket_called", room_id: 1 })).toBe(rooms);
    expect(applyRoomEvent(rooms, { type: "room_state" })).toBe(rooms);
  });

  it("usa apenas occupied_count quando não há lista de ocupantes", () => {
    const out = applyRoomEvent([room()], { type: "room_state", room_id: 1, occupied_count: 2 });
    expect(out[0].occupied_count).toBe(2);
  });
});

describe("parseEventTs", () => {
  it("interpreta número, string numérica, ISO e rejeita lixo", () => {
    expect(parseEventTs(5)).toBe(5);
    expect(parseEventTs("12")).toBe(12);
    expect(parseEventTs("2026-01-01T00:00:00Z")).toBe(Date.parse("2026-01-01T00:00:00Z"));
    expect(parseEventTs("abc")).toBeNull();
    expect(parseEventTs(undefined)).toBeNull();
  });
});

describe("canEnterRoom", () => {
  it("lotada só habilita para administrador; inativa nunca; livre sempre", () => {
    expect(canEnterRoom("full", true, false)).toBe(false);
    expect(canEnterRoom("full", true, true)).toBe(true);
    expect(canEnterRoom("inactive", false, true)).toBe(false);
    expect(canEnterRoom("free", false, false)).toBe(true);
    expect(canEnterRoom("full", false, false)).toBe(true); // eu já ocupo a sala
  });
});

describe("getRoomOccupancyStatus", () => {
  it("deriva livre/parcial/cheia/inativa", () => {
    expect(getRoomOccupancyStatus(room())).toBe("free");
    expect(getRoomOccupancyStatus(room({ occupied_count: 1 }))).toBe("partial");
    expect(getRoomOccupancyStatus(room({ occupied_count: 2 }))).toBe("full");
    expect(getRoomOccupancyStatus(room({ occupied_count: 3 }))).toBe("full");
    expect(getRoomOccupancyStatus(room({ is_active: 0 }))).toBe("inactive");
    expect(getRoomOccupancyStatus(room({ occupied_count: undefined, occupants_active: 1, max_operators: undefined }))).toBe("full");
  });
});
