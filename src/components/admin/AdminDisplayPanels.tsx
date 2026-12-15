import { useCallback, useEffect, useMemo, useState } from "react";
import { Monitor, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { useAdminData } from "@/hooks/useAdminData";
import { useAlert } from "@/hooks/useAlert";
import { useWebSocket } from "@/hooks/useWebSocket";
import { adminService } from "@/services/adminService";
import type { DisplayPanel, VideoItem } from "@/shared/displayPanel";
import { AsidePanel, SplitLayout } from "./crud/AsidePanel";
import { usePendingAction } from "@/hooks/usePendingAction";
import { ConfirmDialog } from "./crud/ConfirmDialog";
import { ListSkeleton } from "./crud/ListSkeleton";
import { ListTable, type Column } from "./crud/ListTable";
import { RowActions, RowButton } from "./crud/RowActions";
import { ActiveChip } from "./crud/StatusChip";
import { PanelForm } from "./PanelForm";
import { mediaSummary, panelRoomsText, panelServicesText, videoLabel } from "./panelLogic";

type Panel = { panel: DisplayPanel | null; session: number } | null;
const MEDIA_DOT: Record<string, string> = { youtube: "#DC2626", video: "#2563EB", mixed: "#7C3AED" };

/** Painéis de TV: tabela com link público, painel lateral (Chamadas e Mídia), ativar/desativar e excluir. */
export default function AdminDisplayPanels() {
  const { units, services, rooms } = useAdminData();
  const [panels, setPanels] = useState<DisplayPanel[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [toDelete, setToDelete] = useState<DisplayPanel | null>(null);
  const [videoToDelete, setVideoToDelete] = useState<VideoItem | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState(0);
  const { pending, track } = usePendingAction();
  const { showAlert, alertModal } = useAlert();

  const load = useCallback(async () => {
    try { setPanels(await adminService.getDisplayPanels()); } catch (e) { console.error("Erro ao carregar painéis:", e); }
    finally { setLoaded(true); }
  }, []);
  const loadVideos = useCallback(async () => { setVideos(await adminService.getPanelVideos().catch(() => [])); }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); void loadVideos(); }, [load, loadVideos]);
  useWebSocket((m) => { if (m.type === "display_panels_updated") { void load(); void loadVideos(); } });

  const open = (p: DisplayPanel | null) => { setSession((n) => n + 1); setNotice(null); setPanel({ panel: p, session: session + 1 }); };
  const failed = (e: unknown) => showAlert({ title: "Não foi possível concluir", description: errorMessage(e), type: "error" });
  const sorted = useMemo(() => [...panels].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), [panels]);
  const url = (p: DisplayPanel) => `${window.location.origin}/#/display/${p.id}`;
  const active = (p: DisplayPanel) => p.is_active !== 0;

  const copy = async (p: DisplayPanel) => {
    try { await navigator.clipboard.writeText(url(p)); } catch { /* sem permissão: Abrir continua */ }
    setCopied(p.id);
    setTimeout(() => setCopied((c) => (c === p.id ? null : c)), 2000);
  };

  const toggle = async (p: DisplayPanel) => {
    try {
      await track(() => adminService.toggleDisplayPanel(p.id));
      setNotice(active(p) ? `O painel ${p.name} foi desativado. O link dele ficou fora do ar.` : `O painel ${p.name} foi ativado.`);
      await load();
    } catch (e) { failed(e); }
  };

  const remove = async (p: DisplayPanel) => {
    setToDelete(null);
    try {
      await track(() => adminService.deleteDisplayPanel(p.id));
      if (panel?.panel?.id === p.id) setPanel(null);
      setNotice(`O painel ${p.name} foi excluído.`);
      await load();
    } catch (e) { failed(e); }
  };

  const removeVideo = async (v: VideoItem) => {
    setVideoToDelete(null);
    try { await adminService.deletePanelVideo(v.url); await loadVideos(); await load(); }
    catch (e) { failed(e); }
  };

  const linkButtons = (p: DisplayPanel) => (
    <>
      <RowButton tone={copied === p.id ? "ok" : "neutral"} aria-label={`Copiar link do painel ${p.name}`} onClick={() => void copy(p)}>{copied === p.id ? "Link copiado" : "Copiar link"}</RowButton>
      <RowButton tone="edit" aria-label={`Abrir painel ${p.name}`} onClick={() => window.open(url(p), "_blank", "noopener")}>Abrir</RowButton>
    </>
  );

  const columns: Column<DisplayPanel>[] = [
    { key: "name", header: "Painel", width: "minmax(0,1.2fr)", render: (p) => <button type="button" onClick={() => open(p)} aria-label={`Abrir painel ${p.name}`} className="min-w-0 break-words text-left text-sm font-extrabold hover:underline">{p.name}</button> },
    { key: "services", header: "Serviços", width: "minmax(0,1fr)", hideWhenPanel: true, render: (p) => <span className="truncate text-[12.5px] text-slate-700" title={panelServicesText(p)}>{panelServicesText(p)}</span> },
    { key: "rooms", header: "Salas e guichês", width: "minmax(0,1fr)", hideWhenPanel: true, render: (p) => <span className="truncate text-[12.5px] text-slate-700" title={panelRoomsText(p)}>{panelRoomsText(p)}</span> },
    { key: "media", header: "Mídia", width: "minmax(0,0.8fr)", render: (p) => <span className="flex items-center gap-1.5 text-[12.5px] text-slate-700"><span aria-hidden="true" className="size-2 flex-none rounded-full" style={{ background: MEDIA_DOT[p.media_type] ?? MEDIA_DOT.youtube }} />{mediaSummary(p)}</span> },
    { key: "status", header: "Situação", width: "minmax(0,0.6fr)", render: (p) => <ActiveChip active={active(p)} /> },
    { key: "link", header: "Link", width: "190px", align: "center", hideWhenPanel: true, render: linkButtons },
    { key: "actions", header: "Ações", width: "260px", align: "center", hideWhenPanel: true, render: (p) => <RowActions subject={`painel ${p.name}`} disabled={pending} onEdit={() => open(p)} active={active(p)} onToggle={() => void toggle(p)} onDelete={() => setToDelete(p)} /> },
  ];

  const current = panel?.panel ? panels.find((p) => p.id === panel.panel!.id) ?? panel.panel : null;

  return (
    <AppShell
      title="Painéis de TV"
      subtitle="Painéis que mostram as chamadas em TVs e monitores, com mídia entre as chamadas."
      actions={<Button type="button" onClick={() => open(null)} className="h-[42px] rounded-full px-5 text-sm font-bold"><Plus aria-hidden="true" /> Novo painel</Button>}
    >
      {notice && <p role="status" className="text-xs font-bold text-green-800">{notice}</p>}
      <SplitLayout>
        <div className="w-full min-w-0 flex-1">
          {!loaded ? <ListSkeleton label="painéis" /> : panels.length === 0 ? (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent"><Monitor className="size-8 text-primary" aria-hidden="true" /></div>
              <h2 className="mb-2 text-xl font-extrabold">Nenhum painel configurado</h2>
              <p className="mb-6 text-sm text-slate-600">Crie painéis para mostrar as senhas em TVs ou monitores.</p>
              <Button type="button" onClick={() => open(null)} className="h-11 rounded-full px-5 font-bold"><Plus aria-hidden="true" /> Criar primeiro painel</Button>
            </div>
          ) : (
            <ListTable label="Painéis de TV" rows={sorted} rowKey={(p) => p.id} columns={columns} panelOpen={panel !== null} selectedKey={panel?.panel?.id ?? null} dimmed={(p) => !active(p)} onRowClick={(p) => open(p)} />
          )}
        </div>
        {panel && (
          <AsidePanel title={panel.panel ? "Editar painel" : "Novo painel"} subtitle="Defina o que o painel chama e a mídia que passa entre as chamadas." widthClass="lg:w-[460px]" onClose={() => setPanel(null)}>
            <PanelForm key={panel.session} panel={panel.panel} units={units} services={services} rooms={rooms} videos={videos} onVideosChanged={() => void loadVideos()}
              onDeleteVideo={setVideoToDelete} onCancel={() => setPanel(null)} onSaved={() => { setNotice("Painel salvo."); setPanel(null); void load(); }} />
            {current && (
              <div className="flex flex-col gap-2 border-t border-slate-100 pt-3">
                <span className="flex items-center justify-between text-xs font-bold text-slate-700">Link do painel<ActiveChip active={active(current)} /></span>
                <div className="flex items-center gap-1.5 rounded-xl border border-border bg-slate-50 py-1.5 pl-3 pr-1.5">
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-700">{url(current)}</span>
                  {linkButtons(current)}
                </div>
                <div className="flex gap-2">
                  <RowButton tone={active(current) ? "warn" : "ok"} disabled={pending} aria-label={`${active(current) ? "Desativar" : "Ativar"} painel ${current.name} (painel lateral)`} onClick={() => void toggle(current)} className="h-9 flex-1 text-[13px]">{active(current) ? "Desativar" : "Ativar"}</RowButton>
                  <RowButton tone="danger" aria-label={`Excluir painel ${current.name} (painel lateral)`} disabled={pending} onClick={() => setToDelete(current)} className="h-9 flex-1 text-[13px]">Excluir painel</RowButton>
                </div>
              </div>
            )}
          </AsidePanel>
        )}
      </SplitLayout>

      <ConfirmDialog
        open={toDelete !== null} title="Excluir painel?" confirmLabel="Excluir painel" onClose={() => setToDelete(null)} onConfirm={() => toDelete && void remove(toDelete)}
        alternative={toDelete && active(toDelete) ? { label: "Desativar em vez disso", onClick: () => { const p = toDelete; setToDelete(null); void toggle(p); } } : undefined}
      >
        O painel <strong>{toDelete?.name}</strong> será excluído e o link dele deixará de funcionar. Para tirar o painel do ar por um tempo, prefira Desativar.
      </ConfirmDialog>
      <ConfirmDialog open={videoToDelete !== null} title="Apagar vídeo?" confirmLabel="Apagar vídeo" onClose={() => setVideoToDelete(null)} onConfirm={() => videoToDelete && void removeVideo(videoToDelete)}>
        O vídeo <strong>{videoToDelete ? videoLabel(videoToDelete) : ""}</strong> será apagado de vez e sai da programação de todos os painéis que o usam.
      </ConfirmDialog>
      {alertModal}
    </AppShell>
  );
}
