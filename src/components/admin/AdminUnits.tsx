import React, { useMemo, useState } from "react";
import { Building2, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { useAlert } from "@/hooks/useAlert";
import { adminService, type Unit } from "@/services/adminService";
import { AsidePanel, SplitLayout } from "./crud/AsidePanel";
import { usePendingAction } from "@/hooks/usePendingAction";
import { ConfirmDialog } from "./crud/ConfirmDialog";
import { ListSkeleton } from "./crud/ListSkeleton";
import { ListTable, type Column } from "./crud/ListTable";
import { RowActions } from "./crud/RowActions";
import { ActiveChip } from "./crud/StatusChip";
import { UnitForm } from "./UnitForm";

interface AdminUnitsProps {
  units: Unit[];
  /** Primeira carga em andamento: mostra skeleton em vez do estado vazio. */
  loading?: boolean;
  onRefresh: () => void;
}

/** Painel lateral: `session` renova o formulário a cada abertura. */
type Panel = { unit: Unit | null; session: number } | null;

/** Unidades: tabela com painel lateral para criar/editar, Ativar/Desativar e Excluir (só sem vínculos; senão o aviso manda desativar). */
export const AdminUnits: React.FC<AdminUnitsProps> = ({ units, loading = false, onRefresh }) => {
  const [panel, setPanel] = useState<Panel>(null);
  const [toDelete, setToDelete] = useState<Unit | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState(0);
  const { showAlert, alertModal } = useAlert();
  const { pending, track } = usePendingAction();

  const open = (unit: Unit | null) => { setSession((n) => n + 1); setNotice(null); setPanel({ unit, session: session + 1 }); };
  const failed = (e: unknown) => showAlert({ title: "Não foi possível concluir", description: errorMessage(e), type: "error" });
  const sorted = useMemo(() => [...units].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), [units]);

  const toggle = async (u: Unit) => {
    if (u.id === undefined) return;
    try {
      await track(() => adminService.toggleUnit(u.id as number));
      setNotice(u.is_active === 1 ? `A unidade ${u.name} foi desativada.` : `A unidade ${u.name} foi ativada.`);
      onRefresh();
    } catch (e) { failed(e); }
  };

  const remove = async (u: Unit) => {
    setToDelete(null);
    if (u.id === undefined) return;
    try {
      await track(() => adminService.deleteUnit(u.id as number));
      if (panel?.unit?.id === u.id) setPanel(null);
      setNotice(`A unidade ${u.name} foi excluída.`);
      onRefresh();
    } catch (e) { failed(e); }
  };

  const columns: Column<Unit>[] = [
    { key: "name", header: "Unidade", width: "minmax(0,1.4fr)", render: (u) => <button type="button" onClick={() => open(u)} aria-label={`Abrir unidade ${u.name}`} className="min-w-0 break-words text-left text-sm font-extrabold hover:underline">{u.name}</button> },
    { key: "cnpj", header: "CNPJ", width: "minmax(0,1.1fr)", render: (u) => <span className="text-slate-700">{u.cnpj || "–"}</span> },
    { key: "phone", header: "Telefone", width: "minmax(0,1fr)", render: (u) => <span className="text-slate-700">{u.phone || "–"}</span> },
    { key: "address", header: "Endereço", width: "minmax(0,1.5fr)", hideWhenPanel: true, render: (u) => <span className="truncate text-slate-700" title={u.address ?? undefined}>{u.address || "–"}</span> },
    { key: "status", header: "Situação", width: "minmax(0,0.7fr)", render: (u) => <ActiveChip active={u.is_active === 1} /> },
    { key: "actions", header: "Ações", width: "220px", align: "center", render: (u) => <RowActions subject={`unidade ${u.name}`} disabled={pending} onEdit={() => open(u)} active={u.is_active === 1} onToggle={() => void toggle(u)} onDelete={() => setToDelete(u)} /> },
  ];

  const title = panel ? (panel.unit ? "Editar unidade" : "Nova unidade") : "";

  return (
    <AppShell
      title="Unidades"
      subtitle="Locais físicos onde a instituição atende. Cada unidade tem as próprias salas, serviços, totens e painéis."
      actions={<Button type="button" onClick={() => open(null)} className="h-[42px] rounded-full px-5 text-sm font-bold"><Plus aria-hidden="true" /> Nova unidade</Button>}
    >
      {notice && <p role="status" className="text-xs font-bold text-green-800">{notice}</p>}
      <SplitLayout>
        <div className="w-full min-w-0 flex-1">
          {loading ? <ListSkeleton label="unidades" /> : units.length === 0 ? (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent"><Building2 className="size-8 text-primary" aria-hidden="true" /></div>
              <h2 className="mb-2 text-xl font-extrabold">Nenhuma unidade cadastrada</h2>
              <p className="mb-6 text-sm text-slate-600">Cadastre a primeira unidade para começar.</p>
              <Button type="button" onClick={() => open(null)} className="h-11 rounded-full px-5 font-bold"><Plus aria-hidden="true" /> Criar primeira unidade</Button>
            </div>
          ) : (
            <ListTable label="Unidades" rows={sorted} rowKey={(u) => u.id ?? u.name} columns={columns} panelOpen={panel !== null} selectedKey={panel?.unit?.id ?? null} dimmed={(u) => u.is_active !== 1} onRowClick={(u) => open(u)} />
          )}
        </div>
        {panel && (
          <AsidePanel title={title} subtitle="Nome, contato e endereço aparecem no totem, na senha impressa e na página de agendamento." onClose={() => setPanel(null)}>
            <UnitForm key={panel.session} unit={panel.unit} onCancel={() => setPanel(null)} onSaved={() => { setNotice("Unidade salva."); setPanel(null); onRefresh(); }} />
          </AsidePanel>
        )}
      </SplitLayout>

      <ConfirmDialog
        open={toDelete !== null} title="Excluir unidade?" confirmLabel="Excluir unidade" onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && void remove(toDelete)}
        alternative={toDelete && toDelete.is_active === 1 ? { label: "Desativar em vez disso", onClick: () => { const u = toDelete; setToDelete(null); void toggle(u); } } : undefined}
        note="Só é possível excluir unidades sem salas, serviços ou atendimentos vinculados. Se ela já tiver histórico, use Desativar."
      >
        A unidade <strong>{toDelete?.name}</strong> será excluída. Essa ação não pode ser desfeita.
      </ConfirmDialog>
      {alertModal}
    </AppShell>
  );
};
