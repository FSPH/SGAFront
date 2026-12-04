import React, { useRef, useState } from "react";
import { Film, Layers, Play, Upload, Volume2, X, ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MediaType, VideoItem } from "@/shared/displayPanel";
import { MAX_PLAYLIST, videoLabel, youtubeId } from "./panelLogic";

interface Props {
  mediaType: MediaType;
  onMediaType: (t: MediaType) => void;
  youtubeUrl: string;
  onYoutubeUrl: (v: string) => void;
  loop: boolean;
  onLoop: (v: boolean) => void;
  audio: boolean;
  onAudio: (v: boolean) => void;
  videos: VideoItem[];
  playlist: string[];
  onPlaylist: (urls: string[]) => void;
  /** Painel já salvo? Só ele aceita envio de vídeo. */
  canUpload: boolean;
  uploading: boolean;
  onUpload: (file: File) => void;
  onDeleteVideo: (v: VideoItem) => void;
}

const TYPES: { value: MediaType; label: string; desc: string; path: string }[] = [
  { value: "youtube", label: "YouTube", desc: "Um vídeo do YouTube", path: "M22 8.5a3 3 0 0 0-2-2C18 6 12 6 12 6s-6 0-8 .5a3 3 0 0 0-2 2A31 31 0 0 0 2 12a31 31 0 0 0 0 3.5 3 3 0 0 0 2 2c2 .5 8 .5 8 .5s6 0 8-.5a3 3 0 0 0 2-2 31 31 0 0 0 0-7zM10 15V9l5 3z" },
  { value: "video", label: "Vídeos enviados", desc: "Até 4 vídeos em sequência", path: "" },
  { value: "mixed", label: "Alternado", desc: "YouTube e vídeos se revezam", path: "" },
];

const trilho = (on: boolean) => cn("flex h-6 w-10 flex-none items-center rounded-full p-[3px]", on ? "justify-end bg-primary" : "justify-start bg-slate-300");

/** Aba "Mídia" do painel de TV: o que passa entre as chamadas (YouTube, vídeos enviados ou os dois). */
export const PanelMediaEditor: React.FC<Props> = ({ mediaType, onMediaType, youtubeUrl, onYoutubeUrl, loop, onLoop, audio, onAudio, videos, playlist, onPlaylist, canUpload, uploading, onUpload, onDeleteVideo }) => {
  const [limit, setLimit] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const id = youtubeId(youtubeUrl);
  const toggleVideo = (url: string) => {
    if (playlist.includes(url)) { setLimit(false); onPlaylist(playlist.filter((u) => u !== url)); return; }
    if (playlist.length >= MAX_PLAYLIST) { setLimit(true); return; }
    setLimit(false);
    onPlaylist([...playlist, url]);
  };
  const move = (i: number, d: -1 | 1) => { const l = [...playlist]; [l[i], l[i + d]] = [l[i + d], l[i]]; onPlaylist(l); };
  const nameOf = (url: string) => { const v = videos.find((x) => x.url === url); return v ? videoLabel(v) : url.split("/").pop() ?? url; };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 text-xs font-bold text-slate-700">
        O que passa entre as chamadas
        <div role="radiogroup" aria-label="Tipo de mídia" className="grid grid-cols-3 gap-2">
          {TYPES.map((t) => {
            const on = t.value === mediaType;
            return (
              <button key={t.value} type="button" role="radio" aria-checked={on} onClick={() => onMediaType(t.value)}
                className={cn("flex flex-col items-start gap-1.5 rounded-xl p-2.5 text-left text-foreground", on ? "border-2 border-primary bg-[#F5F8FF]" : "border border-border bg-white")}>
                <span aria-hidden="true" className={cn("flex size-[30px] items-center justify-center rounded-[9px]", on ? "bg-primary text-white" : "bg-slate-100 text-slate-600")}>
                  {t.value === "youtube" ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={t.path} /></svg> : t.value === "video" ? <Film className="size-[18px]" /> : <Layers className="size-[18px]" />}
                </span>
                <strong className="text-[13px]">{t.label}</strong>
                <span className="text-[11.5px] font-medium leading-snug text-slate-600">{t.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {mediaType !== "video" && (
        <div className="flex flex-col gap-2.5 rounded-[14px] border border-border p-3.5">
          <strong className="flex items-center gap-2 text-[13px]"><span aria-hidden="true" className="flex size-6 items-center justify-center rounded-[7px] bg-red-100 text-red-600"><Play className="size-3 fill-current" /></span>Vídeo do YouTube</strong>
          <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">Link do vídeo
            <input type="text" value={youtubeUrl} onChange={(e) => onYoutubeUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." className="h-10 w-full rounded-[10px] border border-input bg-white px-3 text-[13px] font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" />
          </label>
          <span role="status" className={cn("rounded-lg px-2.5 py-1.5 text-xs font-semibold", id ? "bg-[#F0FDF4] text-[#166534]" : youtubeUrl ? "bg-[#FFFBEB] text-[#92400E]" : "bg-slate-50 text-slate-600")}>
            {id ? `Vídeo reconhecido (código ${id})` : youtubeUrl ? "Link não reconhecido. Use youtube.com/watch?v=... ou youtu.be/..." : "Cole o link do vídeo que vai passar no painel."}
          </span>
          {([["Repetir o vídeo", "Recomeça sozinho quando termina.", loop, onLoop], ["Tocar com som", "Desligado, o vídeo passa sem áudio.", audio, onAudio]] as const).map(([name, desc, on, set]) => (
            <div key={name} className="flex items-center gap-3 border-t border-slate-100 py-2">
              <span className="flex flex-1 flex-col gap-px"><strong className="text-[13px]">{name}</strong><span className="text-xs text-slate-600">{desc}</span></span>
              <button type="button" role="switch" aria-checked={on} aria-label={name} onClick={() => set(!on)} className={trilho(on)}><span className="block size-[18px] rounded-full bg-white" /></button>
            </div>
          ))}
        </div>
      )}

      {mediaType !== "youtube" && (
        <div className="flex flex-col gap-2.5 rounded-[14px] border border-border p-3.5">
          <strong className="flex items-center gap-2 text-[13px]"><span aria-hidden="true" className="flex size-6 items-center justify-center rounded-[7px] bg-[#EAF1FF] text-[#1D4ED8]"><Film className="size-3.5" /></span><span className="flex-1">Vídeos enviados</span><span className="text-[11.5px] font-extrabold text-[#1D4ED8]">{playlist.length} de {MAX_PLAYLIST} na programação</span></strong>
          <span className="text-xs text-slate-600">Clique para incluir na programação (até {MAX_PLAYLIST}). Eles passam em sequência, na ordem abaixo.</span>
          <button type="button" disabled={!canUpload || uploading} onClick={() => file.current?.click()} title={canUpload ? undefined : "Salve o painel antes de enviar vídeos"}
            className="flex h-[52px] items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-[#93C5FD] bg-[#F5F8FF] text-[13px] font-bold text-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60">
            <Upload className="size-4" aria-hidden="true" />{uploading ? "Enviando…" : "Enviar vídeo (MP4)"}
          </button>
          <input ref={file} type="file" accept="video/mp4" aria-label="Arquivo de vídeo" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ""; }} />
          {!canUpload && <span className="text-xs font-semibold text-[#92400E]">Salve o painel primeiro para poder enviar vídeos.</span>}
          {videos.length === 0 && <span className="text-xs text-slate-500">Nenhum vídeo enviado ainda.</span>}
          <div className="grid grid-cols-2 gap-2">
            {videos.map((v) => {
              const k = playlist.indexOf(v.url);
              return (
                <div key={v.url} className="relative">
                  <button type="button" aria-pressed={k >= 0} onClick={() => toggleVideo(v.url)} className={cn("flex w-full flex-col gap-1.5 rounded-xl p-1.5 text-left", k >= 0 ? "border-2 border-primary bg-[#F5F8FF]" : "border border-border bg-white")}>
                    <span className="relative flex h-[70px] items-center justify-center rounded-lg bg-gradient-to-br from-[#1E3A8A] to-[#0F172A]">
                      <Play className="size-5 fill-white text-white opacity-85" aria-hidden="true" />
                      {k >= 0 && <span className="absolute left-1.5 top-1.5 flex size-[22px] items-center justify-center rounded-full bg-primary text-[11.5px] font-extrabold text-white">{k + 1}</span>}
                    </span>
                    <span className="truncate text-[11.5px] font-bold">{videoLabel(v)}</span>
                  </button>
                  <button type="button" aria-label={`Apagar ${videoLabel(v)}`} onClick={() => onDeleteVideo(v)} className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-red-600/90 text-white"><X className="size-3" aria-hidden="true" /></button>
                </div>
              );
            })}
          </div>
          {limit && <span role="alert" className="rounded-lg bg-[#FFFBEB] px-2.5 py-2 text-xs font-semibold text-[#92400E]">A programação já tem {MAX_PLAYLIST} vídeos. Tire um para incluir outro.</span>}
          {playlist.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500">Ordem de exibição</span>
              {playlist.map((url, i) => (
                <div key={url} className="flex items-center gap-2 rounded-[10px] border border-border px-2 py-1.5">
                  <span className="flex size-[22px] flex-none items-center justify-center rounded-full bg-primary text-[11.5px] font-extrabold text-white">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold">{nameOf(url)}</span>
                  <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)} className="flex size-[26px] items-center justify-center rounded-lg border border-border disabled:text-slate-300"><ChevronUp className="size-3.5" aria-hidden="true" /></button>
                  <button type="button" aria-label="Descer" disabled={i === playlist.length - 1} onClick={() => move(i, 1)} className="flex size-[26px] items-center justify-center rounded-lg border border-border disabled:text-slate-300"><ChevronDown className="size-3.5" aria-hidden="true" /></button>
                  <button type="button" aria-label="Tirar da programação" onClick={() => onPlaylist(playlist.filter((u) => u !== url))} className="flex size-[26px] items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700"><Trash2 className="size-3" aria-hidden="true" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <p className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] leading-snug text-slate-600"><Volume2 className="mt-0.5 size-4 flex-none" aria-hidden="true" />Quando uma senha é chamada, a mídia é pausada e o som da chamada toca. A mídia volta sozinha depois.</p>
    </div>
  );
};
