import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, CalendarX, ClipboardList, Clock, Eye, FileText, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { useAlert } from "@/hooks/useAlert";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import { agendaOfflineReasons, hasText, type Agenda } from "@/shared/captacao";
import { AgendaDataForm } from "./AgendaDataForm";
import { AgendaPreview } from "./AgendaPreview";
import { AgendaRulesEditor } from "./AgendaRulesEditor";
import { AgendaStatusBadge } from "./AgendaStatusBadge";
import { CampanhaNameLink } from "./campanha/CampanhaLink";
import { AppointmentsPanel } from "./AppointmentsPanel";
import { BlockedDatesEditor } from "./BlockedDatesEditor";
import { QuestionnaireEditor } from "./QuestionnaireEditor";
import { errorMessage } from "./captacaoLogic";
import { useGlobalConsent } from "./useGlobalConsent";

interface AgendaManagerProps {
  agendaId: number;
  units: Unit[];
  services: Service[];
  onBack: () => void;
}

type TabKey = "data" | "rules" | "blocks" | "questionnaire" | "preview" | "appointments";
/** Abas com rascunho local que pode ter alterações não salvas. */
type EditableTab = "data" | "rules" | "blocks" | "questionnaire";
const NO_DIRTY: Record<EditableTab, boolean> = { data: false, rules: false, blocks: false, questionnaire: false };

const tabCls = "h-8 flex-none flex-shrink-0 rounded-full border border-input bg-white px-3 text-[12.5px] font-bold text-slate-700 data-[state=active]:border-primary data-[state=active]:bg-accent data-[state=active]:text-secondary-foreground data-[state=active]:shadow-none";

/** Configuração de uma agenda: dados, horários, bloqueios, questionário, pré-visualização e agendamentos. */
export const AgendaManager: React.FC<AgendaManagerProps> = ({ agendaId, units, services, onBack }) => {
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  /** Incrementa a cada salvamento, para a pré-visualização recarregar. */
  const [revision, setRevision] = useState(0);
  const globalConsent = useGlobalConsent();
  const [tab, setTab] = useState<TabKey>("data");
  const [dirty, setDirty] = useState<Record<EditableTab, boolean>>(NO_DIRTY);
  const { confirm, alertModal } = useAlert();
  const unitName = units.find((u) => u.id === agenda?.unitId)?.name ?? `Unidade #${agenda?.unitId}`;
  const serviceName = services.find((s) => s.id === agenda?.serviceId)?.name ?? `Serviço #${agenda?.serviceId}`;
  // Callbacks estáveis: os editores desfazem o "sujo" ao desmontar quando a identidade muda.
  const onDataDirty = useCallback((d: boolean) => setDirty((cur) => (cur.data === d ? cur : { ...cur, data: d })), []);
  const onRulesDirty = useCallback((d: boolean) => setDirty((cur) => (cur.rules === d ? cur : { ...cur, rules: d })), []);
  const onBlocksDirty = useCallback((d: boolean) => setDirty((cur) => (cur.blocks === d ? cur : { ...cur, blocks: d })), []);
  const onQuestionnaireDirty = useCallback((d: boolean) => setDirty((cur) => (cur.questionnaire === d ? cur : { ...cur, questionnaire: d })), []);
  const anyDirty = Object.values(dirty).some(Boolean);

  // Fechar/recarregar a aba do navegador com alterações não salvas.
  useEffect(() => {
    if (!anyDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyDirty]);

  /** Executa `action` direto ou, com alterações não salvas, pede confirmação (os editores ficam montados, só ocultos). */
  const guard = (unsaved: boolean, action: () => void) => {
    if (!unsaved) return action();
    confirm(
      "Alterações não salvas",
      "Esta aba tem alterações que ainda não foram salvas (use o botão de salvar da aba). Se continuar, elas ficam apenas nesta tela e serão perdidas ao sair da configuração.",
      action, "Continuar sem salvar", "Voltar e salvar",
    );
  };
  const selectTab = (next: string) => {
    if (next === tab) return;
    guard(tab in dirty && dirty[tab as EditableTab], () => setTab(next as TabKey));
  };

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
  useEffect(() => { void load(); }, [load]);

  const onSaved = (a: Agenda) => { setAgenda(a); setRevision((r) => r + 1); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => guard(anyDirty, onBack)}>
            <ArrowLeft aria-hidden="true" /> Agendas
          </Button>
          {agenda && (
            <div className="min-w-0">
              <h3 className="text-lg font-black text-slate-800 tracking-tight flex flex-wrap items-center gap-2">
                <span className="break-words">{agenda.name}</span> <AgendaStatusBadge status={agenda.status} />
              </h3>
              <p className="text-xs text-slate-600">{unitName} · {serviceName} · /{agenda.slug}</p>
              {agenda.campanhaId != null && <div className="mt-1"><CampanhaNameLink campanhaId={agenda.campanhaId} agendaName={agenda.name} /></div>}
            </div>
          )}
        </div>
      </div>

      {agenda && agendaOfflineReasons(agenda).length > 0 && (
        <div role="alert" className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <p className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Esta agenda está ativa, mas <strong>fora do ar no site</strong>: falta {agendaOfflineReasons(agenda).join(", ")}.
              Cadastre pelo menos uma janela na aba Horários.
            </span>
          </p>
          <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9 shrink-0 bg-white" onClick={() => selectTab("rules")}>
            <Clock aria-hidden="true" /> Ir para Horários
          </Button>
        </div>
      )}

      <AsyncBlock loading={loading && !agenda} error={error} onRetry={load} skeletonClassName="h-64">
        {agenda && (
          <Tabs value={tab} onValueChange={selectTab} className="space-y-4">
            <TabsList className="h-auto w-full flex-wrap justify-start gap-2 rounded-none bg-transparent p-0">
              <TabsTrigger value="data" className={tabCls}><FileText className="w-4 h-4 mr-1.5" aria-hidden="true" />Dados</TabsTrigger>
              <TabsTrigger value="rules" className={tabCls}><Clock className="w-4 h-4 mr-1.5" aria-hidden="true" />Horários</TabsTrigger>
              <TabsTrigger value="blocks" className={tabCls}><CalendarX className="w-4 h-4 mr-1.5" aria-hidden="true" />Bloqueios</TabsTrigger>
              <TabsTrigger value="questionnaire" className={tabCls}><ClipboardList className="w-4 h-4 mr-1.5" aria-hidden="true" />Questionário</TabsTrigger>
              <TabsTrigger value="preview" className={tabCls}><Eye className="w-4 h-4 mr-1.5" aria-hidden="true" />Pré-visualização</TabsTrigger>
              <TabsTrigger value="appointments" className={tabCls}><Users className="w-4 h-4 mr-1.5" aria-hidden="true" />Agendamentos</TabsTrigger>
            </TabsList>
            {/* Editores com rascunho local ficam montados (só ocultos) para não perder alterações ao trocar de aba. */}
            <TabsContent value="data" forceMount className="data-[state=inactive]:hidden">
              <AgendaDataForm key={agenda.id} agenda={agenda} units={units} services={services} globalConsent={globalConsent} onSaved={onSaved} onDirtyChange={onDataDirty} />
            </TabsContent>
            <TabsContent value="rules" forceMount className="data-[state=inactive]:hidden"><AgendaRulesEditor key={agenda.id} agenda={agenda} onSaved={onSaved} onDirtyChange={onRulesDirty} /></TabsContent>
            <TabsContent value="blocks" forceMount className="data-[state=inactive]:hidden"><BlockedDatesEditor key={agenda.id} agenda={agenda} onSaved={onSaved} onDirtyChange={onBlocksDirty} /></TabsContent>
            <TabsContent value="questionnaire" forceMount className="data-[state=inactive]:hidden"><QuestionnaireEditor agendaId={agenda.id}
              healthConsentMissing={agenda.status === "ACTIVE" && !!globalConsent.consent && !hasText(globalConsent.consent.healthConsentText)}
              onPublished={() => void load()} onDirtyChange={onQuestionnaireDirty} /></TabsContent>
            <TabsContent value="preview"><AgendaPreview agendaId={agenda.id} version={revision} /></TabsContent>
            <TabsContent value="appointments"><AppointmentsPanel agendaId={agenda.id} timezone={agenda.timezone} /></TabsContent>
          </Tabs>
        )}
      </AsyncBlock>
      {alertModal}
    </div>
  );
};
