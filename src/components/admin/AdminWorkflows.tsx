import { useMemo, useState } from "react";
import { Eye, GitBranch, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { useAlert } from "@/hooks/useAlert";
import { adminService, type Room, type Service, type Workflow } from "@/services/adminService";
import { AsidePanel, SplitLayout } from "./crud/AsidePanel";
import { usePendingAction } from "@/hooks/usePendingAction";
import { ConfirmDialog } from "./crud/ConfirmDialog";
import { ListSkeleton } from "./crud/ListSkeleton";
import { ListTable, type Column } from "./crud/ListTable";
import { RowActions, RowButton } from "./crud/RowActions";
import { ActiveChip } from "./crud/StatusChip";
import { WorkflowDiagramDialog } from "./WorkflowDiagramDialog";
import { WorkflowForm } from "./WorkflowForm";

interface AdminWorkflowsProps {
  workflows: Workflow[];
  services: Service[];
  rooms: Room[];
  /** Primeira carga em andamento: mostra skeleton em vez do estado vazio. */
  loading?: boolean;
  onRefresh: () => void;
}

type Panel = { workflow: Workflow | null; session: number } | null;

/** Fluxos de atendimento: tabela com painel lateral (etapas com arrastar, alternância por etapa e salas), ativar/desativar e excluir. */
export default function AdminWorkflows({ workflows, services, rooms, loading = false, onRefresh }: AdminWorkflowsProps) {
  const [panel, setPanel] = useState<Panel>(null);
  const [toDelete, setToDelete] = useState<Workflow | null>(null);
  const [viewing, setViewing] = useState<Workflow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState(0);
  const { pending, track } = usePendingAction();
  const { showAlert, alertModal } = useAlert();

  const open = (workflow: Workflow | null) => { setSession((n) => n + 1); setNotice(null); setPanel({ workflow, session: session + 1 }); };
  const failed = (e: unknown) => showAlert({ title: "Não foi possível concluir", description: errorMessage(e), type: "error" });
  const sorted = useMemo(() => [...workflows].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), [workflows]);

  const toggle = async (w: Workflow) => {
    try {
      await track(() => adminService.toggleWorkflow(w.id));
      setNotice(w.is_active === 1 ? `O fluxo ${w.name} foi desativado.` : `O fluxo ${w.name} foi ativado.`);
      onRefresh();
    } catch (e) { failed(e); }
  };

  const remove = async (w: Workflow) => {
    setToDelete(null);
    try {
      await track(() => adminService.deleteWorkflow(w.id));
      if (panel?.workflow?.id === w.id) setPanel(null);
      setNotice(`O fluxo ${w.name} foi excluído.`);
      onRefresh();
    } catch (e) { failed(e); }
  };

  const columns: Column<Workflow>[] = [
    { key: "name", header: "Fluxo", width: "minmax(0,1.5fr)", render: (w) => <button type="button" onClick={() => open(w)} aria-label={`Abrir fluxo ${w.name}`} className="min-w-0 break-words text-left text-sm font-extrabold hover:underline">{w.name}</button> },
    { key: "service", header: "Serviço vinculado", width: "minmax(0,1.1fr)", hideWhenPanel: true, render: (w) => <span className="text-slate-700">{w.service_name ?? "–"}</span> },
    { key: "steps", header: "Etapas", width: "minmax(0,0.5fr)", render: (w) => <span className="text-slate-700">{w.steps?.length ?? 0}</span> },
    { key: "status", header: "Situação", width: "minmax(0,0.6fr)", render: (w) => <ActiveChip active={w.is_active === 1} /> },
    { key: "actions", header: "Ações", width: "330px", align: "center", render: (w) => (
      <RowActions subject={`fluxo ${w.name}`} disabled={pending} onEdit={() => open(w)} active={w.is_active === 1} onToggle={() => void toggle(w)} onDelete={() => setToDelete(w)}
        before={<RowButton tone="neutral" aria-label={`Visualizar fluxo ${w.name}`} onClick={() => setViewing(w)} className="gap-1.5"><Eye className="size-3.5" aria-hidden="true" />Visualizar</RowButton>} />
    ) },
  ];

  return (
    <AppShell
      title="Fluxos de atendimento"
      subtitle="Configure etapas sequenciais vinculadas a serviços."
      actions={<Button type="button" onClick={() => open(null)} className="h-[42px] rounded-full px-5 text-sm font-bold"><Plus aria-hidden="true" /> Novo fluxo</Button>}
    >
      {notice && <p role="status" className="text-xs font-bold text-green-800">{notice}</p>}
      <SplitLayout>
        <div className="w-full min-w-0 flex-1">
          {loading ? <ListSkeleton label="fluxos" /> : workflows.length === 0 ? (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent"><GitBranch className="size-8 text-primary" aria-hidden="true" /></div>
              <h2 className="mb-2 text-xl font-extrabold">Nenhum fluxo cadastrado</h2>
              <p className="mb-6 text-sm text-slate-600">Um fluxo é a sequência de etapas que a senha percorre.</p>
              <Button type="button" onClick={() => open(null)} className="h-11 rounded-full px-5 font-bold"><Plus aria-hidden="true" /> Criar primeiro fluxo</Button>
            </div>
          ) : (
            <ListTable label="Fluxos de atendimento" rows={sorted} rowKey={(w) => w.id} columns={columns} panelOpen={panel !== null} selectedKey={panel?.workflow?.id ?? null} dimmed={(w) => w.is_active !== 1} onRowClick={(w) => open(w)} />
          )}
        </div>
        {panel && (
          <AsidePanel title={panel.workflow ? "Editar fluxo" : "Novo fluxo"} subtitle="Cada etapa tem seus locais; a senha passa por elas em ordem." widthClass="lg:w-[460px]" onClose={() => setPanel(null)}>
            <WorkflowForm key={panel.session} workflow={panel.workflow} services={services} rooms={rooms} onCancel={() => setPanel(null)} onSaved={() => { setNotice("Fluxo salvo."); setPanel(null); onRefresh(); }} />
          </AsidePanel>
        )}
      </SplitLayout>

      <WorkflowDiagramDialog key={viewing?.id ?? "none"} workflow={viewing} onClose={() => setViewing(null)} onEdit={(w) => { setViewing(null); open(w); }} />
      <ConfirmDialog
        open={toDelete !== null} title="Excluir fluxo?" confirmLabel="Excluir fluxo" onClose={() => setToDelete(null)} onConfirm={() => toDelete && void remove(toDelete)}
        alternative={toDelete && toDelete.is_active === 1 ? { label: "Desativar em vez disso", onClick: () => { const w = toDelete; setToDelete(null); void toggle(w); } } : undefined}
        note="Senhas que já estão no fluxo terminam o caminho normalmente. Para parar de usar o fluxo sem perder a configuração, prefira Desativar."
      >
        O fluxo <strong>{toDelete?.name}</strong> será excluído. O serviço {toDelete?.service_name ?? "vinculado"} fica sem fluxo até receber outro, e as senhas novas dele não terão etapas.
      </ConfirmDialog>
      {alertModal}
    </AppShell>
  );
}
