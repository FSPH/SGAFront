import { useCallback, useEffect, useMemo, useState } from "react";
import { MonitorSmartphone, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { useAdminData } from "@/hooks/useAdminData";
import { useAlert } from "@/hooks/useAlert";
import { useWebSocket } from "@/hooks/useWebSocket";
import { adminService, type TotemDto } from "@/services/adminService";
import { AsidePanel, SplitLayout } from "./crud/AsidePanel";
import { usePendingAction } from "@/hooks/usePendingAction";
import { ConfirmDialog } from "./crud/ConfirmDialog";
import { ListSkeleton } from "./crud/ListSkeleton";
import { ListTable, type Column } from "./crud/ListTable";
import { RowActions, RowButton } from "./crud/RowActions";
import { ActiveChip } from "./crud/StatusChip";
import { TotemForm } from "./TotemForm";
import { servicesText, totemUrl } from "./totemLogic";

type Panel = { totem: TotemDto | null; session: number } | null;

/** O totem avisa que está vivo a cada poucos segundos; sem sinal por 20 s ele aparece offline. */
const ONLINE_WINDOW_MS = 20_000;

/** Totens: tabela com link público (copiar/abrir), painel lateral com serviços exibidos, ativar/desativar e excluir. */
export default function AdminTotems() {
  const { units, services } = useAdminData();
  const [totems, setTotems] = useState<TotemDto[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [toDelete, setToDelete] = useState<TotemDto | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [online, setOnline] = useState<Record<number, number>>({});
  const [session, setSession] = useState(0);
  const { pending, track } = usePendingAction();
  const { showAlert, alertModal } = useAlert();

  const load = useCallback(async () => {
    try { setTotems(await adminService.getTotems()); } catch (e) { console.error("Erro ao carregar totens:", e); }
    finally { setLoaded(true); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  useWebSocket((m) => {
    if (m.type === "totems_updated") void load();
    if (m.type === "totem_heartbeat" && m.totem_id) setOnline((o) => ({ ...o, [Number(m.totem_id)]: Date.now() }));
  });
  useEffect(() => {
    const t = setInterval(() => setOnline((o) => {
      const now = Date.now();
      const next = Object.fromEntries(Object.entries(o).filter(([, at]) => now - at <= ONLINE_WINDOW_MS));
      return Object.keys(next).length === Object.keys(o).length ? o : next;
    }), 4000);
    return () => clearInterval(t);
  }, []);

  const open = (totem: TotemDto | null) => { setSession((n) => n + 1); setNotice(null); setPanel({ totem, session: session + 1 }); };
  const failed = (e: unknown) => showAlert({ title: "Não foi possível concluir", description: errorMessage(e), type: "error" });
  const unitName = (id: number) => units.find((u) => u.id === id)?.name ?? "Unidade desconhecida";
  const sorted = useMemo(() => [...totems].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), [totems]);

  const copy = async (t: TotemDto) => {
    try { await navigator.clipboard.writeText(totemUrl(window.location.origin, t)); } catch { /* sem permissão: o botão Abrir continua */ }
    setCopied(t.id);
    setTimeout(() => setCopied((c) => (c === t.id ? null : c)), 2000);
  };
  const openLink = (t: TotemDto) => window.open(totemUrl(window.location.origin, t), "_blank", "noopener");

  const toggle = async (t: TotemDto) => {
    try {
      await track(() => adminService.toggleTotem(t.id));
      setNotice(t.is_active === 1 ? `O totem ${t.name} foi desativado. O link dele ficou fora do ar.` : `O totem ${t.name} foi ativado.`);
      await load();
    } catch (e) { failed(e); }
  };

  const remove = async (t: TotemDto) => {
    setToDelete(null);
    try {
      await track(() => adminService.deleteTotem(t.id));
      if (panel?.totem?.id === t.id) setPanel(null);
      setNotice(`O totem ${t.name} foi excluído.`);
      await load();
    } catch (e) { failed(e); }
  };

  const linkButtons = (t: TotemDto) => (
    <>
      <RowButton tone={copied === t.id ? "ok" : "neutral"} aria-label={`Copiar link do totem ${t.name}`} onClick={() => void copy(t)}>{copied === t.id ? "Link copiado" : "Copiar link"}</RowButton>
      <RowButton tone="edit" aria-label={`Abrir totem ${t.name}`} onClick={() => openLink(t)}>Abrir</RowButton>
    </>
  );

  const columns: Column<TotemDto>[] = [
    {
      key: "name", header: "Totem", width: "minmax(0,1.2fr)",
      render: (t) => (
        <span className="flex min-w-0 flex-col gap-0.5">
          <button type="button" onClick={() => open(t)} aria-label={`Abrir configuração do totem ${t.name}`} className="min-w-0 break-words text-left text-sm font-extrabold hover:underline">{t.name}</button>
          {online[t.id] && t.is_active === 1 && <span className="text-[11px] font-bold text-[#166534]">● Online agora</span>}
        </span>
      ),
    },
    { key: "unit", header: "Unidade", width: "minmax(0,0.9fr)", render: (t) => <span className="text-slate-700">{unitName(t.unit_id)}</span> },
    { key: "services", header: "Serviços vinculados", width: "minmax(0,1.4fr)", hideWhenPanel: true, render: (t) => <span className="truncate text-slate-700" title={servicesText(t.services, services)}>{servicesText(t.services, services)}</span> },
    { key: "status", header: "Situação", width: "minmax(0,0.7fr)", render: (t) => <ActiveChip active={t.is_active === 1} /> },
    { key: "link", header: "Link", width: "190px", align: "center", hideWhenPanel: true, render: linkButtons },
    {
      key: "actions", header: "Ações", width: "260px", align: "center", hideWhenPanel: true,
      render: (t) => <RowActions subject={`totem ${t.name}`} disabled={pending} onEdit={() => open(t)} active={t.is_active === 1} onToggle={() => void toggle(t)} onDelete={() => setToDelete(t)} />,
    },
  ];

  const current = panel?.totem ? totems.find((t) => t.id === panel.totem!.id) ?? panel.totem : null;

  return (
    <AppShell
      title="Totens"
      subtitle="Totens de autoatendimento de cada unidade e seus links exclusivos."
      actions={<Button type="button" onClick={() => open(null)} className="h-[42px] rounded-full px-5 text-sm font-bold"><Plus aria-hidden="true" /> Criar novo totem</Button>}
    >
      {notice && <p role="status" className="text-xs font-bold text-green-800">{notice}</p>}
      <SplitLayout>
        <div className="w-full min-w-0 flex-1">
          {!loaded ? <ListSkeleton label="totens" /> : totems.length === 0 ? (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent"><MonitorSmartphone className="size-8 text-primary" aria-hidden="true" /></div>
              <h2 className="mb-2 text-xl font-extrabold">Nenhum totem configurado</h2>
              <p className="mb-6 text-sm text-slate-600">Crie totens de autoatendimento para as unidades.</p>
              <Button type="button" onClick={() => open(null)} className="h-11 rounded-full px-5 font-bold"><Plus aria-hidden="true" /> Criar primeiro totem</Button>
            </div>
          ) : (
            <ListTable label="Totens" rows={sorted} rowKey={(t) => t.id} columns={columns} panelOpen={panel !== null} selectedKey={panel?.totem?.id ?? null} dimmed={(t) => t.is_active !== 1} onRowClick={(t) => open(t)} />
          )}
        </div>
        {panel && (
          <AsidePanel title={panel.totem ? "Editar totem" : "Criar novo totem"} subtitle="Insira o nome, selecione a unidade e os serviços." onClose={() => setPanel(null)}>
            <TotemForm key={panel.session} totem={panel.totem} units={units} services={services} onCancel={() => setPanel(null)} onSaved={() => { setNotice("Configuração do totem salva."); setPanel(null); void load(); }} />
            {current && (
              <div className="flex flex-col gap-2 border-t border-slate-100 pt-3">
                <span className="flex items-center justify-between text-xs font-bold text-slate-700">Link público<ActiveChip active={current.is_active === 1} /></span>
                <div className="flex items-center gap-1.5 rounded-xl border border-border bg-slate-50 py-1.5 pl-3 pr-1.5">
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-700">{totemUrl(window.location.origin, current)}</span>
                  {linkButtons(current)}
                </div>
                <div className="flex gap-2">
                  <RowButton tone={current.is_active === 1 ? "warn" : "ok"} disabled={pending} aria-label={`${current.is_active === 1 ? "Desativar" : "Ativar"} totem ${current.name} (painel)`} onClick={() => void toggle(current)} className="h-9 flex-1 text-[13px]">{current.is_active === 1 ? "Desativar" : "Ativar"}</RowButton>
                  <RowButton tone="danger" aria-label={`Excluir totem ${current.name} (painel)`} disabled={pending} onClick={() => setToDelete(current)} className="h-9 flex-1 text-[13px]">Excluir totem</RowButton>
                </div>
              </div>
            )}
          </AsidePanel>
        )}
      </SplitLayout>

      <ConfirmDialog
        open={toDelete !== null} title="Excluir totem?" confirmLabel="Excluir totem" onClose={() => setToDelete(null)} onConfirm={() => toDelete && void remove(toDelete)}
        alternative={toDelete && toDelete.is_active === 1 ? { label: "Desativar em vez disso", onClick: () => { const t = toDelete; setToDelete(null); void toggle(t); } } : undefined}
        note="Para tirar o totem de uso por um tempo, prefira Desativar: o link fica fora do ar e a configuração é mantida."
      >
        O totem <strong>{toDelete?.name}</strong> será excluído e o link público dele deixará de funcionar. Essa ação não pode ser desfeita.
      </ConfirmDialog>
      {alertModal}
    </AppShell>
  );
}
