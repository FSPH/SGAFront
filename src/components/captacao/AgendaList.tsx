import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { CalendarCheck, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { useAlert } from "@/hooks/useAlert";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import { AGENDA_STATUS_LABEL, AGENDA_STATUSES, type Agenda, type AgendaStatus } from "@/shared/captacao";
import { AgendaStatusBadge } from "./AgendaStatusBadge";
import { CampanhaLink } from "./campanha/CampanhaLink";
import { PersonSearchDialog } from "./PersonSearchDialog";
import { errorMessage } from "./captacaoLogic";


const pillCls = "h-10 rounded-full border border-input bg-white px-3.5 text-[13px] font-bold";

interface AgendaListProps {
  units: Unit[];
  services: Service[];
}

/** "Criar agendamento": agendas de agendamento de doadores; criar (wizard), configurar (tudo numa tela) e excluir. */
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

  const setStatus = async (a: Agenda, status: AgendaStatus) => {
    try {
      const updated = await captacaoService.updateAgenda(a.id, { status });
      setAgendas((list) => list.map((x) => (x.id === a.id ? updated : x)));
      showAlert({ title: status === "ACTIVE" ? "Agenda ativada" : "Agenda desativada", description: `"${a.name}" agora está ${AGENDA_STATUS_LABEL[status].toLowerCase()}.`, type: "success" });
    } catch (e) {
      showAlert({ title: "Não foi possível alterar a situação", description: errorMessage(e), type: "error" });
    }
  };

  const GRID = "lg:grid lg:grid-cols-[2fr_0.8fr_1.6fr_1.2fr_1.5fr] lg:gap-2.5";
  const small = "h-[30px] rounded-full px-3 text-xs font-bold";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="outline" className="h-10 rounded-full font-bold" onClick={() => setSearchOpen(true)}>
          <Search aria-hidden="true" /> Buscar titular
        </Button>
        <Button type="button" onClick={openCreate} className="h-[42px] rounded-full px-5 text-sm font-bold">
          <Plus aria-hidden="true" /> Criar agenda
        </Button>
      </div>

      <div role="search" aria-label="Filtrar agendas" className="flex flex-wrap items-center gap-2.5">
        <label htmlFor="cap-f-unit" className="sr-only">Unidade</label>
        <select id="cap-f-unit" className={pillCls} value={unitFilter} onChange={(e) => { setUnitFilter(e.target.value); setServiceFilter(""); }}>
          <option value="">Todas as unidades</option>
          {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <label htmlFor="cap-f-service" className="sr-only">Serviço</label>
        <select id="cap-f-service" className={pillCls} value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)}>
          <option value="">Todos os serviços</option>
          {filterServices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <label htmlFor="cap-f-status" className="sr-only">Situação</label>
        <select id="cap-f-status" className={pillCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as AgendaStatus | "")}>
          <option value="">Todas as situações</option>
          {AGENDA_STATUSES.map((s) => <option key={s} value={s}>{AGENDA_STATUS_LABEL[s]}</option>)}
        </select>
        {hasFilters && (
          <Button type="button" variant="ghost" className="h-10 rounded-full font-bold text-secondary-foreground" onClick={() => { setUnitFilter(""); setServiceFilter(""); setStatusFilter(""); }}>
            Limpar filtros
          </Button>
        )}
      </div>

      <AsyncBlock loading={loading} error={error} onRetry={load} skeletonClassName="h-40">
        {visible.length === 0 ? (
          hasFilters ? (
            <div className="rounded-[14px] border border-dashed border-border bg-card p-8 text-center text-sm text-slate-600">
              Nenhuma agenda para os filtros selecionados.
            </div>
          ) : (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent">
                <CalendarCheck className="size-8 text-primary" aria-hidden="true" />
              </div>
              <h4 className="mb-2 text-xl font-extrabold">Nenhuma agenda de captação</h4>
              <p className="mb-6 text-sm text-slate-600">Crie uma agenda para que o site da instituição ofereça horários aos doadores.</p>
              <Button type="button" onClick={openCreate} className="h-11 rounded-full px-5 font-bold">
                <Plus aria-hidden="true" /> Criar primeira agenda
              </Button>
            </div>
          )
        ) : (
          <section aria-label="Tabela de agendas" className="rounded-[14px] border border-border bg-card px-4 pb-2.5 pt-1.5">
            <div aria-hidden="true" className={`hidden py-3 text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500 ${GRID}`}>
              <span>Agenda</span><span>Situação</span><span>Capacidade</span><span>Triagem</span><span className="text-center">Ações</span>
            </div>
            <ul aria-label="Agendas" className="flex flex-col">
              {visible.map((a) => (
                <li key={a.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-100 py-3 first:border-t-0 ${GRID}`}>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <strong className="break-words text-sm">{a.name}</strong>
                    <span className="truncate text-xs text-slate-600">/agendar/{a.slug} · {unitName(a.unitId)} · {serviceName(a.serviceId)}</span>
                    {a.campanhaId != null && <CampanhaLink campanhaId={a.campanhaId} agendaName={a.name} />}
                  </span>
                  <span><AgendaStatusBadge status={a.status} /></span>
                  <span className="text-[13px] text-slate-700">{a.slotCapacity} vaga(s)/horário{a.dailyCapacity ? ` · ${a.dailyCapacity}/dia` : ""} · até {a.maxAdvanceDays} dia(s)</span>
                  <span className="text-[13px] text-slate-700">{a.publishedQuestionnaireId ? "Triagem publicada" : "Sem triagem publicada"}</span>
                  <span className="flex flex-wrap items-center justify-center gap-1.5">
                    <Button type="button" variant="outline" onClick={() => navigate(`/captacao/agendas/${a.id}/configurar`)} aria-label={`Configurar agenda ${a.name}`}
                      className={`${small} border-primary bg-accent text-secondary-foreground hover:bg-accent/70`}>
                      Editar
                    </Button>
                    {a.status === "INACTIVE" ? (
                      <Button type="button" variant="outline" onClick={() => void setStatus(a, "ACTIVE")} aria-label={`Ativar agenda ${a.name}`} className={`${small} border-green-300 text-green-800`}>Ativar</Button>
                    ) : (
                      <Button type="button" variant="outline" onClick={() => void setStatus(a, "INACTIVE")} aria-label={`Desativar agenda ${a.name}`} className={`${small} border-amber-300 text-amber-800`}>Desativar</Button>
                    )}
                    <Button type="button" variant="outline" onClick={() => remove(a)} aria-label={`Excluir agenda ${a.name}`} className={`${small} border-red-300 text-destructive`}>Excluir</Button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </AsyncBlock>

      <PersonSearchDialog open={searchOpen} agendas={agendas} onClose={() => setSearchOpen(false)} />
      {alertModal}
    </div>
  );
};
