import { describe, it, expect } from "vitest";
import { availableRooms, buildPayload, callRuleText, groupRooms, mediaSummary, panelRoomsText, panelServicesText, toEmbedUrl, toWatchUrl, validatePanel, youtubeId } from "./panelLogic";

describe("panelLogic", () => {
  it("reconhece links do YouTube", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=jfKfPfyJRdk")).toBe("jfKfPfyJRdk");
    expect(youtubeId("https://youtu.be/jfKfPfyJRdk")).toBe("jfKfPfyJRdk");
    expect(youtubeId("https://www.youtube.com/embed/jfKfPfyJRdk?autoplay=1")).toBe("jfKfPfyJRdk");
    expect(youtubeId("https://exemplo.com/video")).toBeNull();
    expect(youtubeId("")).toBeNull();
  });
  it("monta o link de incorporação e volta ao link de assistir", () => {
    expect(toEmbedUrl("https://youtu.be/jfKfPfyJRdk", true)).toBe("https://www.youtube.com/embed/jfKfPfyJRdk?autoplay=1&mute=1&loop=1&playlist=jfKfPfyJRdk&controls=0&modestbranding=1");
    expect(toEmbedUrl("https://youtu.be/jfKfPfyJRdk", false)).not.toContain("loop=1");
    expect(toEmbedUrl("xyz", true)).toBe("");
    expect(toWatchUrl("https://www.youtube.com/embed/jfKfPfyJRdk?autoplay=1")).toBe("https://www.youtube.com/watch?v=jfKfPfyJRdk");
    expect(toWatchUrl("https://youtu.be/jfKfPfyJRdk")).toBe("https://youtu.be/jfKfPfyJRdk");
    expect(toWatchUrl(null)).toBe("");
  });
  it("resumos da tabela", () => {
    expect(mediaSummary({ media_type: "youtube" })).toBe("YouTube");
    expect(mediaSummary({ media_type: "video", video_playlist: ["a", "b"] })).toBe("Vídeos enviados · 2 vídeos");
    expect(mediaSummary({ media_type: "mixed", video_playlist: ["a"] })).toBe("Alternado · 1 vídeo");
    expect(panelServicesText({ services: [] })).toBe("Todos os serviços");
    expect(panelServicesText({ services: [{ id: 1, name: "Doação" }, { id: 2, name: "Cadastro" }] })).toBe("Doação, Cadastro");
    expect(panelRoomsText({ rooms: undefined })).toBe("Todas as salas dos serviços");
  });
  it("salas disponíveis pelos serviços marcados e agrupadas por tipo", () => {
    const rooms = [
      { id: 1, unit_id: 1, name: "Coleta 2", room_type: "sala", services: [{ id: 10 }] },
      { id: 2, unit_id: 1, name: "Coleta 10", room_type: "sala", services: [{ id: 10 }] },
      { id: 3, unit_id: 1, name: "Guichê 1", room_type: "guiche", services: [{ id: 11 }] },
      { id: 4, unit_id: 2, name: "Outra", room_type: "sala", services: [{ id: 10 }] },
    ] as never;
    expect(availableRooms(rooms, 1, [10]).map((r) => r.id)).toEqual([1, 2]);
    expect(availableRooms(rooms, 1, []).map((r) => r.id)).toEqual([1, 2, 3]);
    const groups = groupRooms(availableRooms(rooms, 1, []));
    expect(groups.map((g) => g.name)).toEqual(["Sala", "Guichê"]);
    expect(groups[0].rooms.map((r) => r.name)).toEqual(["Coleta 2", "Coleta 10"]); // ordem natural
  });
  it("resumo da regra de chamada", () => {
    expect(callRuleText({ services: null, rooms: null })).toBe("Este painel vai chamar senhas de todos os serviços da unidade quando forem chamadas em qualquer sala ou guichê dos serviços.");
    expect(callRuleText({ services: [{ name: "A" }, { name: "B" }], rooms: [{ name: "R1" }] })).toBe("Este painel vai chamar senhas de A e B quando forem chamadas em R1.");
    expect(callRuleText({ services: null, rooms: [1, 2, 3, 4, 5].map((n) => ({ name: `R${n}` })) })).toContain("5 salas e guichês");
    expect(callRuleText({ services: [], rooms: null })).toMatch(/não exibe nenhuma chamada/);
  });
  it("validação", () => {
    const ok = { name: "Recepção", unitId: 1, mediaType: "youtube" as const, youtubeUrl: "https://youtu.be/jfKfPfyJRdk", picked: { services: null, rooms: null } };
    expect(validatePanel(ok)).toEqual({});
    expect(validatePanel({ ...ok, name: "a" })).toHaveProperty("name");
    expect(validatePanel({ ...ok, picked: { services: [], rooms: null } })).toHaveProperty("services");
    expect(validatePanel({ ...ok, picked: { services: null, rooms: [] } })).toHaveProperty("rooms");
    expect(validatePanel({ ...ok, youtubeUrl: "lixo" })).toHaveProperty("youtube");
    expect(validatePanel({ ...ok, mediaType: "video", youtubeUrl: "lixo" })).toEqual({});
  });
  it("corpo gravado", () => {
    const base = { name: " P ", unitId: 2, services: null, rooms: [5], mediaType: "mixed" as const, youtubeUrl: "https://youtu.be/jfKfPfyJRdk", playlist: ["a", "b", "c", "d", "e"], loop: true, audio: false };
    const p = buildPayload(base);
    expect(p).toMatchObject({ name: "P", unit_id: 2, service_ids: [], room_ids: [5], media_type: "mixed" });
    expect(p.video_playlist).toHaveLength(4);
    expect(p.media_url).toContain("/embed/jfKfPfyJRdk");
    expect(buildPayload({ ...base, mediaType: "video" })).toMatchObject({ media_url: "" });
    expect(buildPayload({ ...base, mediaType: "youtube" }).video_playlist).toEqual([]);
  });
});
