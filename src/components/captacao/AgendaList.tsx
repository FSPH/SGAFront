import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import {
  ArrowRight, CalendarCheck, CheckCircle2, Clock, FileQuestion, Pencil, Plus, Search, Settings2, Trash2, WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { useAlert } from "@/hooks/useAlert";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import { AGENDA_STATUS_LABEL, AGENDA_STATUSES, agendaOfflineReasons, type Agenda, type AgendaStatus } from "@/shared/captacao";
import { AgendaStatusBadge, badge } from "./AgendaStatusBadge";
import { PersonSearchDialog } from "./PersonSearchDialog";
import { errorMessage } from "./captacaoLogic";
import { fieldCls, smallLabelCls } from "./fieldStyles";

interface AgendaListProps {
  units: Unit[];
  services: Service[];
}

/** "Criar agendamento": agendas de agendamento de doadores; criar/retomar (wizard), configurar e excluir. */
export const AgendaList: React.FC<AgendaListProps> = ({ units, services }) => {
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unitFilter, setUnitFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<AgendaStatus | "">("");
  const [searchOpen, setSearchOpen] = useState(false);
  const navigate = useNavigate();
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

  const openCreate = () => navigate("/captacao/agendas/nova");
  const openEdit = (a: Agenda) => navigate(`/captacao/agendas/${a.id}/editar`);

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
                  {a.status === "DRAFT" && (
                    <Button type="button" size="sm" variant="outline" className="border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                      onClick={() => openEdit(a)} aria-label={`Continuar configuração da agenda ${a.name}`}>
                      <ArrowRight aria-hidden="true" /> Continuar configuração
                    </Button>
                  )}
                  <Button type="button" size="sm" onClick={() => navigate(`/captacao/agendas/${a.id}/configurar`)} aria-label={`Configurar agenda ${a.name}`}>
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

      <PersonSearchDialog open={searchOpen} agendas={agendas} onClose={() => setSearchOpen(false)} />
      {alertModal}
    </div>
  );
};

