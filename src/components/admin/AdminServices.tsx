import React, { useMemo, useState } from "react";
import { Package, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { useAlert } from "@/hooks/useAlert";
import { adminService, type PriorityType, type Room, type Service, type Unit } from "@/services/adminService";
import { AsidePanel, SplitLayout } from "./crud/AsidePanel";
import { usePendingAction } from "@/hooks/usePendingAction";
import { ConfirmDialog } from "./crud/ConfirmDialog";
import { ListSkeleton } from "./crud/ListSkeleton";
import { ListTable, type Column } from "./crud/ListTable";
import { RowActions, RowButton } from "./crud/RowActions";
import { StatusChip } from "./crud/StatusChip";
import { ServiceForm } from "./ServiceForm";
import { ServiceRoomsDialog } from "./ServiceRoomsDialog";
import { normalModeLabel, roomsOfService, roomsSummary, toggleNotice } from "./serviceLogic";

interface AdminServicesProps {
  services: Service[];
  units: Unit[];
  rooms: Room[];
  priorities: PriorityType[];
  /** Primeira carga em andamento: mostra skeleton em vez do estado vazio. */
  loading?: boolean;
  onRefresh: () => void;
}

type Panel = { service: Service | null; session: number } | null;

const pill = "h-10 rounded-full border border-input bg-white px-3.5 text-[13px] font-bold";

/** Serviços: catálogo em tabela com painel lateral (dados, prioridades e motivos), "Gerenciar salas", ativar/desativar e excluir. */
export const AdminServices: React.FC<AdminServicesProps> = ({ services, units, rooms, priorities, loading = false, onRefresh }) => {
  const [panel, setPanel] = useState<Panel>(null);
  const [unitFilter, setUnitFilter] = useState<number | null>(null);
  const [roomsOf, setRoomsOf] = useState<Service | null>(null);
  const [toDelete, setToDelete] = useState<Service | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState(0);
  const { pending, track } = usePendingAction();
  const { showAlert, alertModal } = useAlert();

  const open = (service: Service | null) => { setSession((n) => n + 1); setNotice(null); setPanel({ service, session: session + 1 }); };
  const failed = (e: unknown) => showAlert({ title: "Não foi possível concluir", description: errorMessage(e), type: "error" });
  const unitName = (id: number | null) => units.find((u) => u.id === id)?.name ?? "Todas";
  const shown = useMemo(
    () => [...services].filter((s) => !unitFilter || s.unit_id === unitFilter).sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [services, unitFilter],
  );

  const toggle = async (s: Service) => {
    if (s.id === undefined) return;
    try {
      await track(() => adminService.toggleService(s.id as number));
      setNotice(toggleNotice(s.name, s.is_active !== 1));
      onRefresh();
    } catch (e) { failed(e); }
  };

  const remove = async (s: Service) => {
    setToDelete(null);
    if (s.id === undefined) return;
    try {
      await track(() => adminService.deleteService(s.id as number));
      if (panel?.service?.id === s.id) setPanel(null);
      setNotice(`${s.name} excluído.`);
      onRefresh();
    } catch (e) { failed(e); }
  };

  const saveRooms = async (roomIds: number[]): Promise<string | null> => {
    if (roomsOf?.id === undefined) return null;
    try {
      await adminService.saveServiceRooms(roomsOf.id, roomIds);
      setNotice(`Salas de ${roomsOf.name} salvas.`);
      setRoomsOf(null);
      onRefresh();
      return null;
    } catch (e) { return errorMessage(e, "Não foi possível salvar as salas."); }
  };

  const columns: Column<Service>[] = [
    {
      key: "name", header: "Serviço", width: "minmax(0,1.5fr)",
      render: (s) => (
        <button type="button" onClick={() => open(s)} aria-label={`Abrir serviço ${s.name}`} className="flex min-w-0 items-center gap-2.5 text-left">
          <span aria-hidden="true" className="size-3 flex-none rounded" style={{ background: s.color || "#2563EB" }} />
          <strong className="break-words text-sm hover:underline">{s.name}</strong>
          {s.is_active !== 1 && <StatusChip tone="off" className="text-[11px]">Inativo</StatusChip>}
        </button>
      ),
    },
    { key: "prefix", header: "Sigla", width: "minmax(0,0.5fr)", render: (s) => <strong className="text-[#1D4ED8]">{s.prefix}</strong> },
    { key: "unit", header: "Unidade", width: "minmax(0,0.8fr)", hideWhenPanel: true, render: (s) => <span className="block min-w-0 truncate text-slate-700" title={unitName(s.unit_id)}>{unitName(s.unit_id)}</span> },
    { key: "sla", header: "SLA", width: "minmax(0,0.6fr)", hideWhenPanel: true, render: (s) => <span className="text-slate-700">{s.sla_minutes} min</span> },
    { key: "normal", header: "Atend. normal", width: "minmax(0,0.9fr)", hideWhenPanel: true, render: (s) => <span className="text-slate-700">{normalModeLabel(s)}</span> },
    {
      key: "rooms", header: "Salas", width: "minmax(0,1.2fr)",
      render: (s) => {
        const names = roomsOfService(rooms, s.id).map((r) => r.name);
        return <span className={names.length ? "truncate text-slate-700" : "font-bold text-red-700"} title={names.join(", ")}>{roomsSummary(names)}</span>;
      },
    },
    {
      key: "actions", header: "Ações", width: "400px", align: "center",
      render: (s) => (
        <RowActions subject={s.name} disabled={pending} onEdit={() => open(s)} active={s.is_active === 1} onToggle={() => void toggle(s)} onDelete={() => setToDelete(s)}
          before={<RowButton tone="neutral" aria-label={`Gerenciar salas de ${s.name}`} onClick={() => setRoomsOf(s)}>Gerenciar salas</RowButton>} />
      ),
    },
  ];

  const linkedRooms = toDelete ? roomsOfService(rooms, toDelete.id).length : 0;

  return (
    <AppShell
      title="Serviços"
      subtitle="Catálogo de serviços: o que gera senha no totem e na recepção, e em quais salas cada um é atendido."
      actions={<Button type="button" onClick={() => open(null)} className="h-[42px] rounded-full px-5 text-sm font-bold"><Plus aria-hidden="true" /> Novo serviço</Button>}
    >
      <section aria-label="Filtros" className="flex items-center gap-2.5">
        <select aria-label="Unidade" className={pill} value={unitFilter ?? ""} onChange={(e) => setUnitFilter(e.target.value ? Number(e.target.value) : null)}>
          <option value="">Todas as unidades</option>
          {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </section>
      {notice && <p role="status" className="rounded-[10px] bg-[#F0FDF4] px-3 py-2.5 text-[13px] font-semibold text-[#166534]">{notice}</p>}
      <SplitLayout>
        <div className="w-full min-w-0 flex-1">
          {loading ? <ListSkeleton label="serviços" /> : shown.length === 0 ? (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent"><Package className="size-8 text-primary" aria-hidden="true" /></div>
              <h2 className="mb-2 text-xl font-extrabold">Nenhum serviço encontrado</h2>
              <p className="mb-6 text-sm text-slate-600">Cadastre os serviços de atendimento para começar a gerar senhas.</p>
              <Button type="button" onClick={() => open(null)} className="h-11 rounded-full px-5 font-bold"><Plus aria-hidden="true" /> Criar serviço</Button>
            </div>
          ) : (
            <ListTable label="Serviços" rows={shown} rowKey={(s) => s.id ?? s.name} columns={columns} panelOpen={panel !== null} selectedKey={panel?.service?.id ?? null} dimmed={(s) => s.is_active !== 1} onRowClick={(s) => open(s)} />
          )}
        </div>
        {panel && (
          <AsidePanel title={panel.service ? "Editar serviço" : "Novo serviço"} subtitle="O que o público escolhe no totem e na página de agendamento. As etapas ficam em Fluxos de atendimento." onClose={() => setPanel(null)}>
            <ServiceForm key={panel.session} service={panel.service} units={units} priorities={priorities} onCancel={() => setPanel(null)} onCreated={onRefresh}
              onSaved={() => { setNotice("Serviço salvo."); setPanel(null); onRefresh(); }} />
          </AsidePanel>
        )}
      </SplitLayout>

      <ServiceRoomsDialog service={roomsOf} rooms={rooms} onClose={() => setRoomsOf(null)} onSave={saveRooms} />
      <ConfirmDialog
        open={toDelete !== null} title="Excluir serviço?" confirmLabel="Excluir serviço" onClose={() => setToDelete(null)} onConfirm={() => toDelete && void remove(toDelete)}
        alternative={toDelete && toDelete.is_active === 1 ? { label: "Desativar em vez disso", onClick: () => { const s = toDelete; setToDelete(null); void toggle(s); } } : undefined}
        note={linkedRooms > 0 ? `Ele está vinculado a ${linkedRooms} ${linkedRooms === 1 ? "sala" : "salas"}. Se tiver fluxo de atendimento ou senhas no histórico, a exclusão é recusada. Para manter o histórico e os relatórios, prefira desativar.` : "Se o serviço tiver fluxo de atendimento ou senhas no histórico, a exclusão é recusada. Para manter o histórico e os relatórios, prefira desativar."}
      >
        O serviço <strong>{toDelete?.name}</strong> será excluído. Essa ação não pode ser desfeita.
      </ConfirmDialog>
      {alertModal}
    </AppShell>
  );
};
