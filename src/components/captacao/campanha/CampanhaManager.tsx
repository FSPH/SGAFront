import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ArrowLeft, BarChart3, CalendarCheck, Copy, FileText, Link2, Link2Off, Plus, Settings2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { ApiError } from "@/lib/apiClient";
import { formatDateISO } from "@/lib/format";
import { useAlert } from "@/hooks/useAlert";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import { AGENDA_STATUSES, type AgendaStatus } from "@/shared/captacao";
import { CAMPAIGN_ACTION_TYPE_LABEL, CAMPAIGN_STATUS_LABEL, type CampaignDetail } from "@/shared/captacaoCampanha";
import { AgendaStatusBadge } from "../AgendaStatusBadge";
import { errorMessage } from "../captacaoLogic";
import { VincularAgendaDialog } from "./VincularAgendaDialog";
import { agendaLinkError, linkErrorNeedsReload, unlinkWarning } from "./campanhaAgendaLink";
import { CampanhaDataForm } from "./CampanhaDataForm";
import { CampanhaIndicators } from "./CampanhaIndicators";
import { CampanhaStatusBadge, OfferBanner } from "./CampanhaBits";
import { campanhaActionError, campanhaCloneHref, offerNotice, statusActions, type StatusAction } from "./campanhaLogic";

interface CampanhaManagerProps {
  campanhaId: number;
  units: Unit[];
  services: Service[];
  onBack: () => void;
}

type TabKey = "data" | "agendas" | "indicators";
const tabCls = "data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-4 py-2.5 rounded-lg flex-shrink-0 font-bold text-slate-600";
const card = "bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-6";

/** Gestão de uma campanha: dados, agendas vinculadas e indicadores; muda status e exclui com confirmação. */
export const CampanhaManager: React.FC<CampanhaManagerProps> = ({ campanhaId, units, services, onBack }) => {
  const navigate = useNavigate();
  const [campanha, setCampanha] = useState<CampaignDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<TabKey>("data");
  const [dataDirty, setDataDirty] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const { confirm, showAlert, alertModal } = useAlert();

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      setCampanha(await captacaoService.getCampanha(campanhaId));
    } catch (e) {
      if (!silent) setError(errorMessage(e, "Não foi possível carregar a campanha."));
      else showAlert({ title: "Não foi possível atualizar", description: errorMessage(e), type: "error" });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- showAlert muda a cada render; a busca depende só do id
  }, [campanhaId]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar/trocar o id (padrão do projeto)
  useEffect(() => { void load(); }, [load]);

  // Fechar/recarregar a aba do navegador com alterações não salvas.
  useEffect(() => {
    if (!dataDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dataDirty]);

  /** Executa `action` direto ou, com alterações não salvas, pede confirmação. */
  const guard = (action: () => void) => {
    if (!dataDirty) return action();
    confirm(
      "Alterações não salvas",
      "A aba Dados tem alterações que ainda não foram salvas (use o botão Salvar dados). Se continuar, elas serão perdidas.",
      action, "Continuar sem salvar", "Voltar e salvar",
    );
  };

  const changeStatus = (a: StatusAction) =>
    confirm(a.confirmTitle, a.confirmText, async () => {
      setBusy(true);
      try {
        const saved = await captacaoService.setCampanhaStatus(campanhaId, a.to);
        setCampanha(saved);
        showAlert({ title: "Status atualizado", description: `"${saved.name}" agora está: ${CAMPAIGN_STATUS_LABEL[saved.effectiveStatus].toLowerCase()}.`, type: "success" });
      } catch (e) {
        showAlert({ title: "Não foi possível mudar o status", description: campanhaActionError(e), type: "error" });
        if (e instanceof ApiError && e.code === "INVALID_TRANSITION") void load(true);
      } finally {
        setBusy(false);
      }
    }, a.confirmLabel, "Voltar");

  const remove = () => {
    if (!campanha) return;
    confirm("Excluir campanha?", `A campanha "${campanha.name}" será removida definitivamente. Só é possível excluir campanhas sem agendas vinculadas.`, async () => {
      setBusy(true);
      try {
        await captacaoService.deleteCampanha(campanhaId);
        onBack();
      } catch (e) {
        showAlert({ title: "Não foi possível excluir", description: campanhaActionError(e), type: "error" });
        if (e instanceof ApiError && e.code === "HAS_AGENDAS") void load(true);
      } finally {
        setBusy(false);
      }
    });
  };

  const unlink = (agenda: { id: number; name: string; status: string }) =>
    confirm(`Desvincular "${agenda.name}"?`, campanha ? unlinkWarning(agenda, campanha) : unlinkWarning(agenda, { effectiveStatus: "ACTIVE" }), async () => {
      setBusy(true);
      try {
        await captacaoService.unlinkCampanhaAgenda(campanhaId, agenda.id);
        showAlert({ title: "Agenda desvinculada", description: `"${agenda.name}" não pertence mais a esta campanha.`, type: "success" });
        void load(true);
      } catch (e) {
        showAlert({ title: "Não foi possível desvincular", description: agendaLinkError(e), type: "error" });
        if (linkErrorNeedsReload(e)) void load(true);
      } finally {
        setBusy(false);
      }
    }, "Sim, desvincular", "Voltar");

  const closed = campanha ? campanha.effectiveStatus === "ENDED" || campanha.effectiveStatus === "CANCELLED" : false;
  const unitName = units.find((u) => u.id === campanha?.unitId)?.name ?? `Unidade #${campanha?.unitId}`;
  const serviceName = services.find((s) => s.id === campanha?.serviceId)?.name ?? `Serviço #${campanha?.serviceId}`;
  const generate = () => guard(() => navigate(`/captacao/campanhas/${campanhaId}/agenda/nova`));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => guard(onBack)}>
            <ArrowLeft aria-hidden="true" /> Campanhas
          </Button>
          {campanha && (
            <div className="min-w-0">
              <h3 className="text-lg font-black text-slate-800 tracking-tight flex flex-wrap items-center gap-2">
                <span className="break-words">{campanha.name}</span> <CampanhaStatusBadge status={campanha.effectiveStatus} />
              </h3>
              <p className="text-xs text-slate-600">
                <span className="font-mono">{campanha.campaignCode}</span> · {CAMPAIGN_ACTION_TYPE_LABEL[campanha.actionType]} · {unitName} · {serviceName}
              </p>
              <p className="text-xs text-slate-600">Período: {formatDateISO(campanha.startsOn)} a {formatDateISO(campanha.endsOn)}</p>
            </div>
          )}
        </div>
        {campanha && (
          <div className="flex flex-wrap items-center gap-2">
            {statusActions(campanha.effectiveStatus).map((a) => (
              <Button key={a.to} type="button" variant="outline" disabled={busy}
                className={`min-h-[44px] sm:min-h-9 ${a.danger ? "text-red-700 hover:text-red-800" : ""}`} onClick={() => changeStatus(a)}>
                {a.label}
              </Button>
            ))}
            <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" disabled={busy}
              onClick={() => guard(() => navigate(campanhaCloneHref(campanhaId)))} aria-label={`Duplicar campanha ${campanha.name}`}>
              <Copy aria-hidden="true" /> Duplicar
            </Button>
            <Button type="button" variant="outline" size="icon" className="min-h-[44px] min-w-[44px] sm:min-h-9 sm:min-w-9 hover:text-red-700" disabled={busy}
              onClick={remove} aria-label={`Excluir campanha ${campanha.name}`} title="Excluir">
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>

      <AsyncBlock loading={loading && !campanha} error={error} onRetry={() => void load()} skeletonClassName="h-64">
        {campanha && (
          <>
            <OfferBanner notice={offerNotice(campanha)} />
            <Tabs value={tab} onValueChange={(next) => { if (next !== tab) guard(() => setTab(next as TabKey)); }} className="space-y-4">
              <TabsList className="w-full bg-white/70 backdrop-blur-md border border-slate-200/50 rounded-xl p-1 h-auto flex flex-nowrap overflow-x-auto justify-start gap-1 custom-scrollbar">
                <TabsTrigger value="data" className={tabCls}><FileText className="w-4 h-4 mr-1.5" aria-hidden="true" />Dados</TabsTrigger>
                <TabsTrigger value="agendas" className={tabCls}><CalendarCheck className="w-4 h-4 mr-1.5" aria-hidden="true" />Agendas vinculadas ({campanha.agendas.length})</TabsTrigger>
                <TabsTrigger value="indicators" className={tabCls}><BarChart3 className="w-4 h-4 mr-1.5" aria-hidden="true" />Indicadores</TabsTrigger>
              </TabsList>
              {/* O formulário fica montado (só oculto) para não perder alterações ao trocar de aba. */}
              <TabsContent value="data" forceMount className="data-[state=inactive]:hidden">
                <CampanhaDataForm key={campanha.id} campanha={campanha} units={units} services={services} onSaved={setCampanha} onDirtyChange={setDataDirty} />
              </TabsContent>
              <TabsContent value="agendas">
                <div className={`${card} space-y-4`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-black text-slate-800">Agendas desta campanha</h3>
                      <p className="text-xs text-slate-600">As agendas herdam o período e o status da campanha: só oferecem vagas com a campanha ativa e dentro das datas.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button type="button" variant="outline" className="min-h-[44px] rounded-xl font-bold" disabled={closed || busy} onClick={() => guard(() => setLinkOpen(true))}>
                        <Link2 aria-hidden="true" /> Vincular agenda existente
                      </Button>
                      <Button type="button" className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-black min-h-[44px] rounded-xl hover:opacity-95"
                        disabled={closed} onClick={generate}>
                        <Plus aria-hidden="true" /> Gerar agenda
                      </Button>
                    </div>
                  </div>
                  {closed && <p className="text-sm text-slate-700">Campanhas encerradas ou canceladas não geram nem recebem agendas.</p>}
                  {campanha.agendas.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 p-8 text-center text-sm text-slate-600">
                      Nenhuma agenda vinculada ainda. Use <strong>Gerar agenda</strong> para criar uma já preenchida com os dados da campanha ou <strong>Vincular agenda existente</strong> para trazer uma agenda comum.
                    </div>
                  ) : (
                    <ul aria-label="Agendas vinculadas" className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {campanha.agendas.map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/80 p-3">
                          <div className="min-w-0">
                            <p className="font-black text-sm text-slate-800 break-words">{a.name}</p>
                            <p className="text-xs font-mono text-slate-600 truncate">/{a.slug}</p>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {(AGENDA_STATUSES as readonly string[]).includes(a.status) && <AgendaStatusBadge status={a.status as AgendaStatus} />}
                            <Button type="button" size="sm" variant="outline" className="min-h-[44px] sm:min-h-8 hover:text-red-700" disabled={busy}
                              aria-label={`Desvincular agenda ${a.name}`} onClick={() => unlink(a)}>
                              <Link2Off aria-hidden="true" /> Desvincular
                            </Button>
                            <Button type="button" size="sm" className="min-h-[44px] sm:min-h-8" aria-label={`Configurar agenda ${a.name}`} onClick={() => guard(() => navigate(`/captacao/agendas/${a.id}/configurar`))}>
                              <Settings2 aria-hidden="true" /> Configurar
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </TabsContent>
              <TabsContent value="indicators">
                <CampanhaIndicators campanha={campanha} refreshing={refreshing} onRefresh={() => void load(true)} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </AsyncBlock>
      {campanha && (
        <VincularAgendaDialog open={linkOpen} onOpenChange={setLinkOpen} campanha={campanha}
          onChanged={(linked) => {
            void load(true);
            if (linked) showAlert({ title: "Agenda vinculada", description: `"${linked.name}" agora pertence a esta campanha.`, type: "success" });
          }} />
      )}
      {alertModal}
    </div>
  );
};
