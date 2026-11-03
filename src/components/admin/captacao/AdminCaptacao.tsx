import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, ArrowLeft, CalendarCheck, CheckCircle2, ClipboardList, Clock, Eye, FileQuestion, Pencil, Plus, Search, Settings2, Trash2, Users, CalendarX, WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { useAlert } from "@/hooks/useAlert";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import { AGENDA_STATUS_LABEL, AGENDA_STATUSES, agendaOfflineReasons, hasText, type Agenda, type AgendaStatus } from "@/shared/captacao";
import { AgendaFormDialog } from "./AgendaFormDialog";
import { AgendaPreview } from "./AgendaPreview";
import { AgendaRulesEditor } from "./AgendaRulesEditor";
import { AppointmentsPanel } from "./AppointmentsPanel";
import { BlockedDatesEditor } from "./BlockedDatesEditor";
import { PersonSearchDialog } from "./PersonSearchDialog";
import { QuestionnaireEditor } from "./QuestionnaireEditor";
import { errorMessage } from "./captacaoLogic";
import { fieldCls, smallLabelCls } from "./fieldStyles";

interface AdminCaptacaoProps {
  units: Unit[];
  services: Service[];
}

const STATUS_STYLE: Record<AgendaStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-800 border-emerald-200",
  DRAFT: "bg-amber-50 text-amber-900 border-amber-300",
  INACTIVE: "bg-slate-100 text-slate-700 border-slate-200",
};

const badge = "inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border";

const AgendaStatusBadge: React.FC<{ status: AgendaStatus }> = ({ status }) => (
  <span className={`${badge} ${STATUS_STYLE[status]}`}>{AGENDA_STATUS_LABEL[status]}</span>
);

/** Aba "Captação" do /admin: agendas de agendamento de doadores e sua configuração. */
export const AdminCaptacao: React.FC<AdminCaptacaoProps> = ({ units, services }) => {
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unitFilter, setUnitFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<AgendaStatus | "">("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Agenda | null>(null);
  const [managingId, setManagingId] = useState<number | null>(null);
  const [managerReload, setManagerReload] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const { showAlert, confirm, alertModal } = useAlert();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setAgendas(await captacaoService.listAgendas({ unitId: unitFilter ? Number(unitFilter) : undefined, status: statusFilter || undefined }));
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar as agendas."));
    } finally {
      setLoading(false);
    }
  }, [unitFilter, statusFilter]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar/trocar filtro (padrão do projeto)
  useEffect(() => { void load(); }, [load]);

  const unitName = (id: number) => units.find((u) => u.id === id)?.name ?? `Unidade #${id}`;
  const serviceName = (id: number) => services.find((s) => s.id === id)?.name ?? `Serviço #${id}`;
  const filterServices = useMemo(
    () => services.filter((s) => !unitFilter || s.unit_id === Number(unitFilter)),
    [services, unitFilter],
  );
  const visible = agendas.filter((a) => !serviceFilter || a.serviceId === Number(serviceFilter));
  const hasFilters = !!(unitFilter || serviceFilter || statusFilter);

  const openCreate = () => { setEditing(null); setFormOpen(true); };
  const openEdit = (a: Agenda) => { setEditing(a); setFormOpen(true); };

  const onSaved = (saved: Agenda, created: boolean) => {
    setFormOpen(false);
    setAgendas((list) => (created ? [saved, ...list] : list.map((a) => (a.id === saved.id ? { ...a, ...saved } : a))));
    const versionChanged = !created && editing != null && editing.consentVersion !== saved.consentVersion;
    showAlert({
      title: created ? "Agenda criada" : "Agenda atualizada",
      description: created
        ? "Agora configure os horários e o questionário em \"Configurar\"."
        : versionChanged
          ? `As alterações foram salvas. A versão do consentimento passou de ${editing.consentVersion} para ${saved.consentVersion}.`
          : "As alterações foram salvas.",
      type: "success",
    });
    void load();
  };

  const remove = (a: Agenda) =>
    confirm("Excluir agenda?", `A agenda "${a.name}" e sua configuração serão removidas. Agendas com agendamentos não podem ser excluídas; inative-as.`, async () => {
      try {
        await captacaoService.deleteAgenda(a.id);
        setAgendas((list) => list.filter((x) => x.id !== a.id));
        showAlert({ title: "Agenda excluída", description: `"${a.name}" foi removida.`, type: "success" });
      } catch (e) {
        showAlert({ title: "Não foi possível excluir", description: errorMessage(e), type: "error" });
      }
    });

  if (managingId != null) {
    return (
      <>
        <AgendaManager
          agendaId={managingId}
          reloadToken={managerReload}
          unitName={unitName}
          serviceName={serviceName}
          onBack={() => { setManagingId(null); void load(); }}
          onEdit={openEdit}
        />
        <AgendaFormDialog open={formOpen} agenda={editing} units={units} services={services} onClose={() => setFormOpen(false)}
          onSaved={(saved, created) => { onSaved(saved, created); setManagerReload((n) => n + 1); }} />
        {alertModal}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Agendas de Captação</h3>
          <p className="text-xs text-slate-600 font-medium mt-0.5">
            Agendamento de doadores consumido pelo site da instituição. {agendas.length} agenda{agendas.length !== 1 ? "s" : ""}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className="min-h-[44px] rounded-xl font-bold" onClick={() => setSearchOpen(true)}>
            <Search aria-hidden="true" /> Buscar titular
          </Button>
          <button type="button" onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 min-h-[44px] bg-gradient-to-r from-emerald-600 to-teal-700 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 active:scale-95 transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            <Plus className="w-4 h-4" aria-hidden="true" /> Nova agenda
          </button>
        </div>
      </div>

      <div role="search" aria-label="Filtrar agendas" className="flex flex-wrap items-end gap-3 bg-white/70 backdrop-blur-md p-3 rounded-2xl border border-slate-200/50 shadow-sm">
        <div className="w-48">
          <label htmlFor="cap-f-unit" className={smallLabelCls}>Unidade</label>
          <select id="cap-f-unit" className={fieldCls} value={unitFilter} onChange={(e) => { setUnitFilter(e.target.value); setServiceFilter(""); }}>
            <option value="">Todas</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div className="w-48">
          <label htmlFor="cap-f-service" className={smallLabelCls}>Serviço</label>
          <select id="cap-f-service" className={fieldCls} value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)}>
            <option value="">Todos</option>
            {filterServices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="w-40">
          <label htmlFor="cap-f-status" className={smallLabelCls}>Situação</label>
          <select id="cap-f-status" className={fieldCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as AgendaStatus | "")}>
            <option value="">Todas</option>
            {AGENDA_STATUSES.map((s) => <option key={s} value={s}>{AGENDA_STATUS_LABEL[s]}</option>)}
          </select>
        </div>
        {hasFilters && (
          <Button type="button" variant="ghost" className="min-h-[44px] sm:min-h-9" onClick={() => { setUnitFilter(""); setServiceFilter(""); setStatusFilter(""); }}>
            Limpar filtros
          </Button>
        )}
      </div>

      <AsyncBlock loading={loading} error={error} onRetry={load} skeletonClassName="h-40">
        {visible.length === 0 ? (
          hasFilters ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-8 text-center text-sm text-slate-600">
              Nenhuma agenda para os filtros selecionados.
            </div>
          ) : (
            <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-emerald-200/60 p-12 text-center">
              <div className="w-20 h-20 mx-auto rounded-full bg-emerald-100 flex items-center justify-center mb-4">
                <CalendarCheck className="w-10 h-10 text-emerald-700" aria-hidden="true" />
              </div>
              <h4 className="text-xl font-black text-slate-800 mb-2">Nenhuma agenda de captação</h4>
              <p className="text-slate-600 text-sm font-medium mb-6">Crie uma agenda para que o site da instituição ofereça horários aos doadores.</p>
              <button type="button" onClick={openCreate}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-gradient-to-r from-emerald-600 to-teal-700 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                <Plus className="w-4 h-4" aria-hidden="true" /> Criar primeira agenda
              </button>
            </div>
          )
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Agendas">
            {visible.map((a) => (
              <li key={a.id} className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-5 hover:shadow-md transition-all flex flex-col justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-black text-slate-800 text-sm sm:text-base leading-tight break-words">{a.name}</h4>
                    <AgendaStatusBadge status={a.status} />
                  </div>
                  <p className="text-xs font-mono text-slate-600 truncate">/{a.slug}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <span className={`${badge} bg-indigo-50 text-indigo-800 border-indigo-100 max-w-[180px] truncate`}>{unitName(a.unitId)}</span>
                    <span className={`${badge} bg-sky-50 text-sky-800 border-sky-100 max-w-[180px] truncate`}>{serviceName(a.serviceId)}</span>
                    {a.publishedQuestionnaireId
                      ? <span className={`${badge} bg-emerald-50 text-emerald-800 border-emerald-200`}><CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Triagem publicada</span>
                      : <span className={`${badge} bg-slate-50 text-slate-700 border-slate-200`}><FileQuestion className="w-3 h-3" aria-hidden="true" /> Sem triagem publicada</span>}
                    {agendaOfflineReasons(a).length > 0 && (
                      <span className={`${badge} bg-red-50 text-red-800 border-red-200`} title={`Falta: ${agendaOfflineReasons(a).join(", ")}`}>
                        <WifiOff className="w-3 h-3" aria-hidden="true" /> Fora do ar no site
                        <span className="sr-only">: falta {agendaOfflineReasons(a).join(", ")}</span>
                      </span>
                    )}
                  </div>
                  <p className="flex items-center gap-1.5 text-xs text-slate-600">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    {a.slotIntervalMinutes} min · {a.slotCapacity} vaga(s)/horário{a.dailyCapacity ? ` · ${a.dailyCapacity}/dia` : ""} · até {a.maxAdvanceDays} dia(s)
                  </p>
                </div>
                <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-slate-100/80 flex-wrap">
                  <Button type="button" size="sm" onClick={() => setManagingId(a.id)} aria-label={`Configurar agenda ${a.name}`}>
                    <Settings2 aria-hidden="true" /> Configurar
                  </Button>
                  <Button type="button" variant="outline" size="icon-sm" onClick={() => openEdit(a)} aria-label={`Editar agenda ${a.name}`} title="Editar">
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="outline" size="icon-sm" className="hover:text-red-700" onClick={() => remove(a)} aria-label={`Excluir agenda ${a.name}`} title="Excluir">
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </AsyncBlock>

      <AgendaFormDialog open={formOpen} agenda={editing} units={units} services={services}
        defaultUnitId={unitFilter ? Number(unitFilter) : undefined} onClose={() => setFormOpen(false)} onSaved={onSaved} />
      <PersonSearchDialog open={searchOpen} agendas={agendas} onClose={() => setSearchOpen(false)} />
      {alertModal}
    </div>
  );
};

// ─── Configuração de uma agenda ─────────────────────────────────────────────

interface AgendaManagerProps {
  agendaId: number;
  /** Muda quando os dados gerais são editados fora do gerenciador (Dialog), para recarregar. */
  reloadToken: number;
  unitName: (id: number) => string;
  serviceName: (id: number) => string;
  onBack: () => void;
  onEdit: (agenda: Agenda) => void;
}

const tabCls = "data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-4 py-2.5 rounded-lg flex-shrink-0 font-bold text-slate-600";

const AgendaManager: React.FC<AgendaManagerProps> = ({ agendaId, reloadToken, unitName, serviceName, onBack, onEdit }) => {
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  /** Incrementa a cada salvamento, para a pré-visualização recarregar. */
  const [revision, setRevision] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setAgenda(await captacaoService.getAgenda(agendaId));
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar a agenda."));
    } finally {
      setLoading(false);
    }
  }, [agendaId]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar/trocar filtro (padrão do projeto)
  useEffect(() => { void load(); }, [load, reloadToken]);

  const onSaved = (a: Agenda) => { setAgenda(a); setRevision((r) => r + 1); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={onBack}>
            <ArrowLeft aria-hidden="true" /> Agendas
          </Button>
          {agenda && (
            <div className="min-w-0">
              <h3 className="text-lg font-black text-slate-800 tracking-tight flex flex-wrap items-center gap-2">
                <span className="break-words">{agenda.name}</span> <AgendaStatusBadge status={agenda.status} />
              </h3>
              <p className="text-xs text-slate-600">{unitName(agenda.unitId)} · {serviceName(agenda.serviceId)} · /{agenda.slug}</p>
            </div>
          )}
        </div>
        {agenda && (
          <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => onEdit(agenda)}>
            <Pencil aria-hidden="true" /> Editar dados gerais
          </Button>
        )}
      </div>

      {agenda && agendaOfflineReasons(agenda).length > 0 && (
        <div role="alert" className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <p className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Esta agenda está ativa, mas <strong>fora do ar no site</strong>: falta {agendaOfflineReasons(agenda).join(", ")}.
              Preencha em &quot;Editar dados gerais&quot;.
            </span>
          </p>
          <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9 shrink-0 bg-white" onClick={() => onEdit(agenda)}>
            <Pencil aria-hidden="true" /> Corrigir agora
          </Button>
        </div>
      )}

      <AsyncBlock loading={loading && !agenda} error={error} onRetry={load} skeletonClassName="h-64">
        {agenda && (
          <Tabs defaultValue="rules" className="space-y-4">
            <TabsList className="w-full bg-white/70 backdrop-blur-md border border-slate-200/50 rounded-xl p-1 h-auto flex flex-nowrap overflow-x-auto justify-start gap-1 custom-scrollbar">
              <TabsTrigger value="rules" className={tabCls}><Clock className="w-4 h-4 mr-1.5" aria-hidden="true" />Horários</TabsTrigger>
              <TabsTrigger value="blocks" className={tabCls}><CalendarX className="w-4 h-4 mr-1.5" aria-hidden="true" />Bloqueios</TabsTrigger>
              <TabsTrigger value="questionnaire" className={tabCls}><ClipboardList className="w-4 h-4 mr-1.5" aria-hidden="true" />Questionário</TabsTrigger>
              <TabsTrigger value="preview" className={tabCls}><Eye className="w-4 h-4 mr-1.5" aria-hidden="true" />Pré-visualização</TabsTrigger>
              <TabsTrigger value="appointments" className={tabCls}><Users className="w-4 h-4 mr-1.5" aria-hidden="true" />Agendamentos</TabsTrigger>
            </TabsList>
            {/* Editores com rascunho local ficam montados (só ocultos) para não perder alterações ao trocar de aba. */}
            <TabsContent value="rules" forceMount className="data-[state=inactive]:hidden"><AgendaRulesEditor key={agenda.id} agenda={agenda} onSaved={onSaved} /></TabsContent>
            <TabsContent value="blocks" forceMount className="data-[state=inactive]:hidden"><BlockedDatesEditor key={agenda.id} agenda={agenda} onSaved={onSaved} /></TabsContent>
            <TabsContent value="questionnaire" forceMount className="data-[state=inactive]:hidden"><QuestionnaireEditor agendaId={agenda.id}
              healthConsentMissing={agenda.status === "ACTIVE" && !hasText(agenda.healthConsentText)}
              onEditAgenda={() => onEdit(agenda)} onPublished={() => void load()} /></TabsContent>
            <TabsContent value="preview"><AgendaPreview agendaId={agenda.id} version={`${revision}-${reloadToken}`} /></TabsContent>
            <TabsContent value="appointments"><AppointmentsPanel agendaId={agenda.id} timezone={agenda.timezone} /></TabsContent>
          </Tabs>
        )}
      </AsyncBlock>
    </div>
  );
};
