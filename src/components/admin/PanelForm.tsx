import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { cn } from "@/lib/utils";
import { adminService, type Room, type Service, type Unit } from "@/services/adminService";
import type { DisplayPanel, MediaType, VideoItem } from "@/shared/displayPanel";
import { inputCls, selectCls } from "./crud/fieldClasses";
import { CheckCard, Field, Notice, Segmented } from "./crud/fields";
import { PanelMediaEditor } from "./PanelMediaEditor";
import { availableRooms, buildPayload, callRuleText, groupRooms, toWatchUrl, validatePanel } from "./panelLogic";
import { unitServices } from "./totemLogic";

interface Props {
  panel: DisplayPanel | null;
  units: Unit[];
  services: Service[];
  rooms: Room[];
  videos: VideoItem[];
  /** Depois de enviar/apagar vídeo a lista da biblioteca precisa recarregar. */
  onVideosChanged: () => void;
  onSaved: () => void;
  onCancel: () => void;
  onDeleteVideo: (v: VideoItem) => void;
}

type Tab = "chamadas" | "midia";
/** Painel novo começa sem vídeo: o link padrão antigo estava indisponível ("Vídeo indisponível"). */
const DEFAULT_YT = "";

/** Formulário do painel lateral de Painéis de TV: aba Chamadas (unidade, serviços, salas) e aba Mídia. */
export const PanelForm: React.FC<Props> = ({ panel, units, services, rooms, videos, onVideosChanged, onSaved, onCancel, onDeleteVideo }) => {
  const [tab, setTab] = useState<Tab>("chamadas");
  const [name, setName] = useState(panel?.name ?? "");
  const [unitId, setUnitId] = useState<number>(panel?.unit_id ?? rooms.find((r) => panel?.room_ids?.includes(r.id as number))?.unit_id ?? services.find((s) => panel?.service_ids?.includes(s.id as number))?.unit_id ?? units[0]?.id ?? 0);
  const [svcAll, setSvcAll] = useState(!panel?.service_ids?.length);
  const [svc, setSvc] = useState<number[]>(panel?.service_ids ?? []);
  const [roomAll, setRoomAll] = useState(!panel?.room_ids?.length);
  const [room, setRoom] = useState<number[]>(panel?.room_ids ?? []);
  const [mediaType, setMediaType] = useState<MediaType>((panel?.media_type as MediaType) ?? "youtube");
  const [yt, setYt] = useState(panel ? toWatchUrl(panel.media_url) : DEFAULT_YT);
  const [loop, setLoop] = useState(panel?.youtube_loop ?? true);
  const [audio, setAudio] = useState(panel?.play_media_audio ?? false);
  const [playlist, setPlaylist] = useState<string[]>(panel?.video_playlist ?? []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const created = panel?.id ?? null; // só painel já salvo aceita envio de vídeo

  const unitSvcs = unitServices(services, unitId);
  const chosenSvc = svcAll ? [] : svc.filter((id) => unitSvcs.some((s) => s.id === id));
  const roomOptions = availableRooms(rooms, unitId, chosenSvc);
  const chosenRooms = roomAll ? [] : room.filter((id) => roomOptions.some((r) => r.id === id));
  const toggle = (list: number[], set: (l: number[]) => void, id: number) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const changeUnit = (id: number) => { setUnitId(id); setSvc([]); setRoom([]); };

  const picked = { services: svcAll ? null : chosenSvc, rooms: roomAll ? null : chosenRooms };
  const rule = callRuleText({ services: picked.services === null ? null : unitSvcs.filter((s) => picked.services!.includes(s.id as number)), rooms: picked.rooms === null ? null : roomOptions.filter((r) => picked.rooms!.includes(r.id as number)) });
  const problems = validatePanel({ name, unitId, mediaType, youtubeUrl: yt, picked });
  const chamadasBad = !!(problems.services || problems.rooms || problems.unit || problems.name);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setErrors(problems);
    if (Object.keys(problems).length > 0) {
      setTab(problems.youtube && !chamadasBad ? "midia" : "chamadas");
      return;
    }
    setSaving(true);
    try {
      const body = buildPayload({ name, unitId, services: picked.services, rooms: picked.rooms, mediaType, youtubeUrl: yt, playlist, loop, audio });
      if (created !== null) await adminService.updateDisplayPanel(created, body);
      else await adminService.createDisplayPanel(body);
      onSaved();
    } catch (err) {
      setErrors({ form: errorMessage(err, "Não foi possível salvar o painel.") });
    } finally {
      setSaving(false);
    }
  };

  const upload = async (file: File) => {
    if (created === null) return;
    setUploading(true);
    try { await adminService.uploadPanelVideo(created, file); onVideosChanged(); }
    catch (err) { setErrors({ form: errorMessage(err, "Não foi possível enviar o vídeo.") }); setTab("midia"); }
    finally { setUploading(false); }
  };

  const tabs: { id: Tab; label: string; badge: boolean }[] = [{ id: "chamadas", label: "Chamadas", badge: chamadasBad && Object.keys(errors).length > 0 }, { id: "midia", label: "Mídia", badge: false }];

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={panel ? "Editar painel" : "Novo painel"} className="flex flex-col gap-4">
      <div role="tablist" aria-label="Seções do painel" className="grid grid-cols-2 rounded-full bg-background p-[3px]">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" id={`panel-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-pane-${t.id}`} onClick={() => setTab(t.id)}
            className={cn("flex h-8 items-center justify-center rounded-full text-[12.5px] font-bold", tab === t.id ? "bg-white text-[#1D4ED8] shadow-[0_1px_2px_rgba(15,23,42,0.12)]" : "text-slate-600")}>
            {t.label}{t.badge && <span aria-label="Precisa de atenção" className="ml-1.5 inline-flex size-4 items-center justify-center rounded-full bg-amber-500 text-[11px] font-extrabold text-white">!</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="panel-pane-chamadas" aria-labelledby="panel-tab-chamadas" hidden={tab !== "chamadas"} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field id="panel-name" label="Nome do painel *" wide error={errors.name}>
            {(aria) => <Input {...aria} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Painel da recepção" autoComplete="off" className={inputCls} />}
          </Field>
          <Field id="panel-unit" label="Unidade *" wide error={errors.unit}>
            {(aria) => (
              <select {...aria} value={unitId} onChange={(e) => changeUnit(Number(e.target.value))} className={selectCls}>
                {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            )}
          </Field>
        </div>

        <div className="flex flex-col gap-2 text-xs font-bold text-slate-700">
          <span className="flex items-center justify-between">Serviços chamados neste painel<span className="text-[11.5px] font-extrabold text-[#1D4ED8]">{svcAll ? "Todos" : `${chosenSvc.length} de ${unitSvcs.length}`}</span></span>
          <Segmented label="Quais serviços são chamados" value={svcAll ? "todos" : "escolher"} onChange={(v) => setSvcAll(v === "todos")} options={[{ value: "todos", label: "Todos da unidade" }, { value: "escolher", label: "Escolher serviços" }]} />
          {svcAll ? (
            <span className="rounded-[10px] bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-600">O painel chama senhas de todos os serviços ativos da unidade. Serviços novos entram sozinhos.</span>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {unitSvcs.map((s) => (
                <CheckCard key={s.id} checked={chosenSvc.includes(s.id as number)} onChange={() => toggle(svc, setSvc, s.id as number)} className="px-2 py-1.5">
                  <span aria-hidden="true" className="flex size-[26px] flex-none items-center justify-center rounded-[7px] text-[10.5px] font-extrabold text-white" style={{ background: s.color || "#2563EB" }}>{s.prefix}</span>
                  <strong className="min-w-0 flex-1 truncate text-[12.5px]">{s.name}</strong>
                </CheckCard>
              ))}
              {unitSvcs.length === 0 && <Notice tone="warn" role="status">Esta unidade não tem serviços ativos.</Notice>}
            </div>
          )}
          {errors.services && <Notice tone="warn" role="alert">{errors.services}</Notice>}
        </div>

        <div className="flex flex-col gap-2 text-xs font-bold text-slate-700">
          <span className="flex items-center justify-between">Salas e guichês chamados<span className="text-[11.5px] font-extrabold text-[#1D4ED8]">{roomAll ? "Todas" : `${chosenRooms.length} de ${roomOptions.length}`}</span></span>
          <Segmented label="Quais salas são chamadas" value={roomAll ? "todas" : "escolher"} onChange={(v) => setRoomAll(v === "todas")} options={[{ value: "todas", label: "Todas dos serviços" }, { value: "escolher", label: "Escolher salas" }]} />
          {roomAll ? (
            <span className="rounded-[10px] bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-600">Chama de qualquer sala que atende os serviços marcados{roomOptions.length ? `: ${roomOptions.map((r) => r.name).join(", ")}` : ""}.</span>
          ) : (
            <div className="flex flex-col gap-2.5">
              {groupRooms(roomOptions).map((g) => {
                const ids = g.rooms.map((r) => r.id as number);
                const all = ids.every((id) => chosenRooms.includes(id));
                return (
                  <div key={g.name} className="flex flex-col gap-1.5">
                    <span className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500">{g.name}
                      <button type="button" onClick={() => setRoom(all ? room.filter((id) => !ids.includes(id)) : [...new Set([...room, ...ids])])} className="text-[11.5px] font-bold normal-case tracking-normal text-[#1D4ED8] hover:underline">{all ? "Desmarcar todas" : "Marcar todas"}</button>
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {g.rooms.map((r) => (
                        <CheckCard key={r.id} checked={chosenRooms.includes(r.id as number)} onChange={() => toggle(room, setRoom, r.id as number)} className="px-2 py-1.5">
                          <span className="flex min-w-0 flex-1 flex-col"><strong className="truncate text-[12.5px]">{r.name}</strong><span className="truncate text-[11px] font-semibold text-slate-500">{((r.services ?? []) as { id: number; name: string }[]).map((s) => services.find((x) => x.id === s.id)?.prefix ?? s.name).join(" · ")}</span></span>
                        </CheckCard>
                      ))}
                    </div>
                  </div>
                );
              })}
              {roomOptions.length === 0 && <Notice tone="warn" role="status">Nenhuma sala da unidade atende os serviços marcados.</Notice>}
              <span className="text-xs font-medium text-slate-500">Só aparecem as salas que atendem os serviços marcados acima.</span>
            </div>
          )}
          {errors.rooms && <Notice tone="warn" role="alert">{errors.rooms}</Notice>}
        </div>

        <p role="status" className="flex items-start gap-2.5 rounded-xl bg-[#EAF1FF] px-3 py-2.5 text-[12.5px] leading-snug text-[#1E3A8A]">{rule}</p>
      </div>

      <div role="tabpanel" id="panel-pane-midia" aria-labelledby="panel-tab-midia" hidden={tab !== "midia"}>
        <PanelMediaEditor mediaType={mediaType} onMediaType={setMediaType} youtubeUrl={yt} onYoutubeUrl={setYt} loop={loop} onLoop={setLoop} audio={audio} onAudio={setAudio}
          videos={videos} playlist={playlist} onPlaylist={setPlaylist} canUpload={created !== null} uploading={uploading} onUpload={(f) => void upload(f)} onDeleteVideo={(v) => { onDeleteVideo(v); setPlaylist((l) => l.filter((u) => u !== v.url)); }} />
        {errors.youtube && <Notice tone="warn" role="alert">{errors.youtube}</Notice>}
      </div>

      {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" loading={saving} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar painel"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
};
