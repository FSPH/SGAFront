import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ArrowLeft, Copy, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { ApiError } from "@/lib/apiClient";
import { useAlert } from "@/hooks/useAlert";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import { CAMPAIGN_STATUS_LABEL, type CampaignDetail } from "@/shared/captacaoCampanha";
import { errorMessage } from "../captacaoLogic";
import { VincularAgendaDialog } from "./VincularAgendaDialog";
import { agendaLinkError, linkErrorNeedsReload, unlinkWarning } from "./campanhaAgendaLink";
import { CampanhaDataForm } from "./CampanhaDataForm";
import { CampanhaAgendasTab } from "./CampanhaAgendasTab";
import { CampanhaOverview } from "./CampanhaOverview";
import { CampanhaTips } from "./CampanhaTips";
import { CampanhaStatusBadge, OfferBanner } from "./CampanhaBits";
import { AGENDAS_TIPS, DATA_TIPS, OVERVIEW_TIPS } from "./campanhaTipTexts";
import { CAMPANHA_STEP, campanhaActionError, campanhaCloneHref, offerNotice, periodLabel, statusActions, type StatusAction } from "./campanhaLogic";

interface CampanhaManagerProps {
  campanhaId: number;
  units: Unit[];
  services: Service[];
  onBack: () => void;
}

type TabKey = "overview" | "data" | "agendas";
const tabCls = "h-[38px] flex-1 rounded-[10px] border-0 bg-transparent px-3 text-[13.5px] font-bold text-slate-600 data-[state=active]:bg-accent data-[state=active]:text-secondary-foreground data-[state=active]:shadow-none";
const pillBtn = "h-10 rounded-[10px] px-4 text-[13px] font-bold";

/** Gestão de uma campanha: visão geral, dados e agendas vinculadas; muda status e exclui com confirmação. */
export const CampanhaManager: React.FC<CampanhaManagerProps> = ({ campanhaId, units, services, onBack }) => {
  const navigate = useNavigate();
  const [campanha, setCampanha] = useState<CampaignDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<TabKey>("overview");
  const [dataStep, setDataStep] = useState<number>(CAMPANHA_STEP.identificacao);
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
  const generate = () => guard(() => navigate(`/captacao/campanhas/${campanhaId}/agenda/nova`));
  const goToGoals = () => { setDataStep(CAMPANHA_STEP.metas); setTab("data"); };
  const tips = tab === "overview" ? OVERVIEW_TIPS : tab === "agendas" ? AGENDAS_TIPS : DATA_TIPS[dataStep];

  return (
    <div className="space-y-4">
      <Button type="button" variant="outline" className="h-[34px] self-start rounded-[10px] px-3.5 text-[13px] font-bold" onClick={() => guard(onBack)}>
        <ArrowLeft aria-hidden="true" /> Campanhas
      </Button>
      {campanha && (
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="mr-auto flex min-w-0 flex-col gap-1">
            <h1 className="flex flex-wrap items-center gap-2.5 text-2xl font-extrabold sm:text-[28px]">
              <span className="break-words">{campanha.name}</span> <CampanhaStatusBadge status={campanha.effectiveStatus} />
            </h1>
            <p className="text-sm text-muted-foreground">
              <span className="font-mono">{campanha.campaignCode}</span> · {campanha.actionTypeName} · {periodLabel(campanha.startsOn, campanha.endsOn)}
              {campanha.partner ? ` · ${campanha.partner.name}` : ""}
            </p>
          </div>
          {statusActions(campanha.effectiveStatus).map((a) => (
            <Button key={a.to} type="button" variant="outline" disabled={busy}
              className={`${pillBtn} ${a.to === "CANCELLED" ? "border-red-300 text-destructive hover:text-destructive" : ""}`} onClick={() => changeStatus(a)}>
              {a.label}
            </Button>
          ))}
          <Button type="button" variant="outline" className={pillBtn} disabled={busy}
            onClick={() => guard(() => navigate(campanhaCloneHref(campanhaId)))} aria-label={`Duplicar campanha ${campanha.name}`}>
            <Copy aria-hidden="true" /> Duplicar
          </Button>
          <Button type="button" variant="outline" size="icon" className="size-10 rounded-full hover:text-red-700" disabled={busy}
            onClick={remove} aria-label={`Excluir campanha ${campanha.name}`} title="Excluir">
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      )}

      <AsyncBlock loading={loading && !campanha} error={error} onRetry={() => void load()} skeletonClassName="h-64">
        {campanha && (
          <>
            <OfferBanner notice={offerNotice(campanha)} />
            <Tabs value={tab} onValueChange={(next) => { if (next !== tab) guard(() => setTab(next as TabKey)); }} className="space-y-4">
              <TabsList className="h-auto w-full justify-start gap-1 rounded-[14px] border border-border bg-card p-1">
                <TabsTrigger value="overview" className={tabCls}>Visão geral</TabsTrigger>
                <TabsTrigger value="data" className={tabCls}>Dados</TabsTrigger>
                <TabsTrigger value="agendas" className={tabCls}>Agendas vinculadas ({campanha.agendas.length})</TabsTrigger>
              </TabsList>
              <CampanhaTips tips={tips} />
              <TabsContent value="overview">
                <CampanhaOverview campanha={campanha} refreshing={refreshing} onRefresh={() => void load(true)} onEditGoals={goToGoals} />
              </TabsContent>
              {/* O formulário fica montado (só oculto) para não perder alterações ao trocar de aba. */}
              <TabsContent value="data" forceMount className="data-[state=inactive]:hidden">
                <CampanhaDataForm key={campanha.id} campanha={campanha} units={units} services={services} onSaved={setCampanha} onDirtyChange={setDataDirty}
                  step={dataStep} onStepChange={setDataStep} onViewAgendas={() => guard(() => setTab("agendas"))} />
              </TabsContent>
              <TabsContent value="agendas">
                <CampanhaAgendasTab campanha={campanha} closed={closed} busy={busy} onGenerate={generate} onLink={() => guard(() => setLinkOpen(true))}
                  onOpen={(a) => guard(() => navigate(`/captacao/agendas/${a.id}/configurar`))} onUnlink={unlink} />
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
