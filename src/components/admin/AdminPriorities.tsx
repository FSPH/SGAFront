import React, { useMemo, useState } from "react";
import { Info, Plus, Star } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PriorityIcon } from "@/components/PriorityIcon";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { ADMIN_ROUTES } from "@/lib/adminRoutes";
import { Link } from "react-router";
import { useAlert } from "@/hooks/useAlert";
import { adminService, type PriorityType, type Service } from "@/services/adminService";
import { isSystemPriority } from "@/utils/priorityTypes";
import { AsidePanel, SplitLayout } from "./crud/AsidePanel";
import { usePendingAction } from "@/hooks/usePendingAction";
import { ConfirmDialog } from "./crud/ConfirmDialog";
import { ListSkeleton } from "./crud/ListSkeleton";
import { ListTable, type Column } from "./crud/ListTable";
import { RowActions, RowButton } from "./crud/RowActions";
import { StatusChip } from "./crud/StatusChip";
import { PriorityForm } from "./PriorityForm";
import { NORMAL_LEVEL, deleteCopy, sortPriorities, usageCount } from "./priorityLogic";

interface AdminPrioritiesProps {
  priorities: PriorityType[];
  services: Service[];
  onRefresh: () => void;
  /** Primeira carga em andamento: mostra skeleton em vez do estado vazio. */
  loading?: boolean;
}

type Panel = { priority: PriorityType | null; session: number } | null;
type Row = PriorityType & { normal?: boolean };

/** Linha fixa do atendimento normal (nível 0): explica o ponto de partida da fila; não é um tipo cadastrado. */
const NORMAL_ROW: Row = { id: -1, name: "Normal", code: "NORMAL", description: "", emoji: "🎫", icon: "ticket", priority_level: NORMAL_LEVEL, normal: true };

const link = "font-bold text-[#1D4ED8] hover:underline";

/** Prioridades: grupos com atendimento preferencial. Tabela com painel lateral, ícone Lucide, nível na fila, ativar/desativar e excluir. */
export const AdminPriorities: React.FC<AdminPrioritiesProps> = ({ priorities, services, loading = false, onRefresh }) => {
  const [panel, setPanel] = useState<Panel>(null);
  const [toDelete, setToDelete] = useState<PriorityType | null>(null);
  const [help, setHelp] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState(0);
  const { pending, track } = usePendingAction();
  const { showAlert, alertModal } = useAlert();

  const open = (priority: PriorityType | null) => { setSession((n) => n + 1); setNotice(null); setPanel({ priority, session: session + 1 }); };
  const failed = (e: unknown) => showAlert({ title: "Não foi possível concluir", description: errorMessage(e), type: "error" });
  const rows: Row[] = useMemo(() => [...sortPriorities(priorities), NORMAL_ROW], [priorities]);

  const toggle = async (p: PriorityType) => {
    if (p.id === undefined || isSystemPriority(p.code)) return;
    try {
      await track(() => adminService.togglePriorityType(p.id as number));
      setNotice(p.is_active === 1 ? `${p.name} desativada. Ela deixa de aparecer no totem, na recepção e no check-in.` : `${p.name} ativada novamente.`);
      onRefresh();
    } catch (e) { failed(e); }
  };

  const remove = async (p: PriorityType) => {
    setToDelete(null);
    if (p.id === undefined) return;
    try {
      await track(() => adminService.deletePriorityType(p.id as number));
      if (panel?.priority?.id === p.id) setPanel(null);
      setNotice(`${p.name} excluída.`);
      onRefresh();
    } catch (e) { failed(e); }
  };

  const columns: Column<Row>[] = [
    {
      key: "name", header: "Prioridade", width: "minmax(0,1.5fr)",
      render: (p) => (
        <button type="button" onClick={(e) => { e.stopPropagation(); if (!p.normal) open(p); }} disabled={p.normal} aria-label={p.normal ? undefined : `Abrir prioridade ${p.name}`} className="flex min-w-0 items-center gap-2.5 text-left text-sm font-extrabold disabled:cursor-default">
          <span className="flex size-[30px] flex-none items-center justify-center rounded-lg bg-[#EAF1FF] text-[#1D4ED8]"><PriorityIcon icon={p.icon} emoji={p.emoji} className="size-[18px]" /></span>
          <span className="break-words">{p.name}</span>
        </button>
      ),
    },
    { key: "code", header: "Código", width: "minmax(0,1fr)", hideWhenPanel: true, render: (p) => <span className="font-mono text-xs text-slate-700">{p.code}</span> },
    { key: "level", header: "Nível", width: "minmax(0,0.5fr)", render: (p) => <span className="text-slate-700">{p.priority_level ?? 1}</span> },
    { key: "order", header: "Ordem", width: "minmax(0,0.5fr)", hideWhenPanel: true, render: (p) => <span className="text-slate-700">{p.normal ? "–" : (p.display_order ?? 0) }</span> },
    {
      key: "status", header: "Situação", width: "minmax(0,0.7fr)",
      render: (p) => (p.normal || isSystemPriority(p.code) ? <StatusChip tone="info">Sistema</StatusChip> : p.is_active === 1 ? <StatusChip tone="ok">Ativa</StatusChip> : <StatusChip tone="off">Inativa</StatusChip>),
    },
    {
      key: "actions", header: "Ações", width: "270px", align: "right",
      render: (p) => (p.normal
        ? <RowButton tone="edit" disabled title="O atendimento normal é fixo, no nível 0">Editar</RowButton>
        : <span onClick={(e) => e.stopPropagation()} className="contents"><RowActions subject={p.name} disabled={pending} onEdit={() => open(p)} active={p.is_active === 1} onToggle={() => void toggle(p)} onDelete={() => setToDelete(p)} locked={isSystemPriority(p.code)} lockedHint="Prioridade do sistema, não pode ser desativada nem excluída" /></span>),
    },
  ];

  const uso = toDelete ? usageCount(toDelete.code, services) : 0;
  const copy = deleteCopy(uso);

  return (
    <AppShell
      title="Prioridades"
      subtitle="Grupos com direito a atendimento preferencial. Aqui você define quem são, como aparecem no totem e quem é chamado primeiro."
      actions={
        <>
          {!help && <Button type="button" variant="outline" onClick={() => setHelp(true)} className="h-[42px] rounded-full border-[#BFDBFE] bg-accent px-4 text-[13px] font-bold text-secondary-foreground">Como funciona</Button>}
          <Button type="button" onClick={() => open(null)} className="h-[42px] rounded-full px-5 text-sm font-bold"><Plus aria-hidden="true" /> Nova prioridade</Button>
        </>
      }
    >
      {help && (
        <div role="note" className="flex items-start gap-3 rounded-[14px] border border-[#BFDBFE] border-l-4 border-l-primary bg-card px-4 py-3.5">
          <span className="flex size-[30px] flex-none items-center justify-center rounded-full bg-[#EAF1FF]"><Info className="size-4 text-[#1D4ED8]" aria-hidden="true" /></span>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <strong className="text-[13.5px]">Como as prioridades funcionam</strong>
            <ul className="grid list-disc gap-x-6 gap-y-1 pl-[18px] text-[12.5px] leading-relaxed text-slate-700 md:grid-cols-2">
              <li><strong>Nível:</strong> decide quem é chamado primeiro. Quanto maior, mais à frente na fila. No mesmo nível vale a ordem de chegada. O 0 é o atendimento normal.</li>
              <li><strong>Ordem de exibição:</strong> só a posição do botão na tela do totem e na recepção. Não muda quem é chamado.</li>
              <li><strong>Onde aparece:</strong> no totem, na recepção e no check-in, apenas nos serviços que aceitam a prioridade. Isso se escolhe em <Link to={ADMIN_ROUTES.servicos} className={link}>Serviços</Link>.</li>
              <li><strong>Alternância:</strong> quantas prioridades são chamadas antes de uma senha normal é definido por etapa em <Link to={ADMIN_ROUTES.fluxos} className={link}>Fluxos de atendimento</Link>.</li>
            </ul>
          </div>
          <Button type="button" variant="outline" onClick={() => setHelp(false)} className="h-[30px] flex-none rounded-full px-3 text-xs font-bold text-slate-600">Ocultar dicas</Button>
        </div>
      )}
      {notice && <p role="status" className="rounded-[10px] bg-[#F0FDF4] px-3 py-2.5 text-[13px] font-semibold text-[#166534]">{notice}</p>}
      <SplitLayout>
        <div className="w-full min-w-0 flex-1">
          {loading ? <ListSkeleton label="prioridades" /> : priorities.length === 0 ? (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent"><Star className="size-8 text-primary" aria-hidden="true" /></div>
              <h2 className="mb-2 text-xl font-extrabold">Nenhuma prioridade configurada</h2>
              <p className="mb-6 text-sm text-slate-600">Cadastre os grupos com atendimento preferencial.</p>
              <Button type="button" onClick={() => open(null)} className="h-11 rounded-full px-5 font-bold"><Plus aria-hidden="true" /> Criar primeira prioridade</Button>
            </div>
          ) : (
            <ListTable
              label="Prioridades" rows={rows} rowKey={(p) => p.id ?? p.code} columns={columns} panelOpen={panel !== null} selectedKey={panel?.priority?.id ?? null}
              dimmed={(p) => !p.normal && p.is_active !== 1} onRowClick={(p) => { if (!p.normal) open(p); }}
              footer={<p className="px-1.5 pb-0.5 pt-2.5 text-xs text-slate-500">A prioridade Normal é do sistema: fica no nível 0 e não pode ser editada, desativada nem excluída.</p>}
            />
          )}
        </div>
        {panel && (
          <AsidePanel title={panel.priority ? "Editar prioridade" : "Nova prioridade"} subtitle="Nome e ícone mostrados ao público, e a posição da senha na fila." onClose={() => setPanel(null)}>
            <PriorityForm key={panel.session} priority={panel.priority} codes={priorities.map((p) => p.code)} uso={panel.priority ? usageCount(panel.priority.code, services) : 0} nextOrder={priorities.length}
              onCancel={() => setPanel(null)} onSaved={() => { setNotice("Prioridade salva."); setPanel(null); onRefresh(); }} />
          </AsidePanel>
        )}
      </SplitLayout>

      <ConfirmDialog
        open={toDelete !== null} title={`Excluir a prioridade ${toDelete?.name ?? ""}?`} confirmLabel="Excluir" onClose={() => setToDelete(null)} onConfirm={() => toDelete && void remove(toDelete)}
        alternative={copy.inUse && toDelete?.is_active === 1 ? { label: "Desativar em vez disso", onClick: () => { const p = toDelete; setToDelete(null); void toggle(p); } } : undefined}
      >
        {copy.text}
      </ConfirmDialog>
      {alertModal}
    </AppShell>
  );
};
