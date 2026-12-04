import type { DisplayPanel, DisplayPanelPayload, MediaType, VideoItem } from "@/shared/displayPanel";
import type { Room, Service } from "@/shared/types";
import { roomTypeLabel } from "./roomLogic";

export const MAX_PLAYLIST = 4;

/** Código do vídeo (11 caracteres) de um link youtube.com/watch, youtu.be, /embed/ ou /shorts/. */
export function youtubeId(url: string): string | null {
  const m = (url || "").match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

/** Link de incorporação gravado no painel (a TV reproduz mudo; repete se `loop`). Vazio se o link não é reconhecido. */
export function toEmbedUrl(url: string, loop: boolean): string {
  const id = youtubeId(url);
  if (!id) return "";
  return `https://www.youtube.com/embed/${id}?autoplay=1&mute=1${loop ? `&loop=1&playlist=${id}` : ""}&controls=0&modestbranding=1`;
}

/** Link exibido no campo: o de incorporação volta a ser o link de assistir. */
export const toWatchUrl = (url: string | null | undefined): string => {
  const id = youtubeId(url ?? "");
  return id && (url ?? "").includes("/embed/") ? `https://www.youtube.com/watch?v=${id}` : (url ?? "");
};

export const MEDIA_LABEL: Record<MediaType, string> = { youtube: "YouTube", video: "Vídeos enviados", mixed: "Alternado" };

/** "YouTube", "Vídeos enviados · 2 vídeos" ... (coluna Mídia). */
export function mediaSummary(p: Pick<DisplayPanel, "media_type" | "video_playlist">): string {
  const type = (p.media_type in MEDIA_LABEL ? p.media_type : "youtube") as MediaType;
  if (type === "youtube") return MEDIA_LABEL.youtube;
  const n = p.video_playlist?.length ?? 0;
  return `${MEDIA_LABEL[type]} · ${n} ${n === 1 ? "vídeo" : "vídeos"}`;
}

/** Texto da coluna Serviços: lista vazia = todos da unidade. */
export const panelServicesText = (p: Pick<DisplayPanel, "services">): string => (p.services?.length ? p.services.map((s) => s.name).join(", ") : "Todos os serviços");
export const panelRoomsText = (p: Pick<DisplayPanel, "rooms">): string => (p.rooms?.length ? p.rooms.map((r) => r.name).join(", ") : "Todas as salas dos serviços");

/** Salas da unidade que atendem ao menos um dos serviços marcados (sem serviço marcado = todas as salas da unidade). */
export function availableRooms(rooms: readonly Room[], unitId: number, serviceIds: readonly number[]): Room[] {
  return rooms.filter((r) => r.unit_id === unitId && (serviceIds.length === 0 || ((r.services ?? []) as { id: number }[]).some((s) => serviceIds.includes(s.id))));
}

/** Salas agrupadas pelo tipo (Guichê, Sala, Consultório), na ordem em que aparecem. */
export function groupRooms(rooms: readonly Room[]): { name: string; rooms: Room[] }[] {
  const groups = new Map<string, Room[]>();
  for (const r of rooms) {
    const key = roomTypeLabel(r.room_type);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups].map(([name, list]) => ({ name, rooms: list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true })) }));
}

const list = (a: readonly string[]) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} e ${a[a.length - 1]}`);

/** Resumo do que o painel vai chamar (faixa azul do painel). */
export function callRuleText(opts: { services: readonly Pick<Service, "name">[] | null; rooms: readonly Pick<Room, "name">[] | null }): string {
  if (opts.services?.length === 0 || opts.rooms?.length === 0) return "Com esta configuração o painel não exibe nenhuma chamada.";
  const sv = opts.services === null ? "todos os serviços da unidade" : list(opts.services.map((s) => s.name));
  const rm = opts.rooms === null ? "qualquer sala ou guichê dos serviços" : opts.rooms.length > 4 ? `${opts.rooms.length} salas e guichês` : list(opts.rooms.map((r) => r.name));
  return `Este painel vai chamar senhas de ${sv} quando forem chamadas em ${rm}.`;
}

/** Erro do formulário (ou `null`). `sources` = o que o painel chama; nome obrigatório; link do YouTube reconhecido. */
export function validatePanel(v: { name: string; unitId: number; mediaType: MediaType; youtubeUrl: string; picked: { services: number[] | null; rooms: number[] | null } }): Record<string, string> {
  const e: Record<string, string> = {};
  if (v.name.trim().length < 2) e.name = "Informe o nome do painel.";
  if (!v.unitId) e.unit = "Escolha a unidade.";
  if (v.picked.services?.length === 0) e.services = "Marque pelo menos um serviço ou escolha “Todos da unidade”.";
  if (v.picked.rooms?.length === 0) e.rooms = "Marque pelo menos uma sala ou guichê, ou escolha “Todas dos serviços”.";
  if (v.mediaType !== "video" && v.youtubeUrl.trim() && !youtubeId(v.youtubeUrl)) e.youtube = "Link não reconhecido. Use youtube.com/watch?v=... ou youtu.be/...";
  return e;
}

/** Corpo para gravar. `all*` = "todos" (lista vazia no back; a unidade cobre os serviços). */
export function buildPayload(v: { name: string; unitId: number; services: number[] | null; rooms: number[] | null; mediaType: MediaType; youtubeUrl: string; playlist: string[]; loop: boolean; audio: boolean }): DisplayPanelPayload {
  return {
    name: v.name.trim(), unit_id: v.unitId, service_ids: v.services ?? [], room_ids: v.rooms ?? [],
    media_type: v.mediaType,
    media_url: v.mediaType === "video" ? "" : toEmbedUrl(v.youtubeUrl, v.loop),
    video_playlist: v.mediaType === "youtube" ? [] : v.playlist.slice(0, MAX_PLAYLIST),
    youtube_loop: v.loop, play_media_audio: v.audio,
  };
}

/** Nome curto de um vídeo da biblioteca. */
export const videoLabel = (v: VideoItem): string => v.name.split(" - ").pop() ?? v.name;
