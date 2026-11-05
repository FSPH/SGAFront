import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, CalendarX, ClipboardList, Clock, Eye, Pencil, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { captacaoService } from "@/services/captacaoService";
import { agendaOfflineReasons, hasText, type Agenda } from "@/shared/captacao";
import { AgendaPreview } from "./AgendaPreview";
import { AgendaRulesEditor } from "./AgendaRulesEditor";
import { AgendaStatusBadge } from "./AgendaStatusBadge";
import { AppointmentsPanel } from "./AppointmentsPanel";
import { BlockedDatesEditor } from "./BlockedDatesEditor";
import { QuestionnaireEditor } from "./QuestionnaireEditor";
import { errorMessage } from "./captacaoLogic";
import { useGlobalConsent } from "./useGlobalConsent";

interface AgendaManagerProps {
  agendaId: number;
  unitName: (id: number) => string;
  serviceName: (id: number) => string;
  onBack: () => void;
  onEdit: (agenda: Agenda) => void;
}

const tabCls = "data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 px-4 py-2.5 rounded-lg flex-shrink-0 font-bold text-slate-600";

/** Configuração de uma agenda: horários, bloqueios, questionário, pré-visualização e agendamentos. */
export const AgendaManager: React.FC<AgendaManagerProps> = ({ agendaId, unitName, serviceName, onBack, onEdit }) => {
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  /** Incrementa a cada salvamento, para a pré-visualização recarregar. */
  const [revision, setRevision] = useState(0);
  const globalConsent = useGlobalConsent();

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
            <Pencil aria-hidden="true" /> Editar agenda
          </Button>
        )}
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
              healthConsentMissing={agenda.status === "ACTIVE" && !!globalConsent.consent && !hasText(globalConsent.consent.healthConsentText)}
              onPublished={() => void load()} /></TabsContent>
            <TabsContent value="preview"><AgendaPreview agendaId={agenda.id} version={revision} /></TabsContent>
            <TabsContent value="appointments"><AppointmentsPanel agendaId={agenda.id} timezone={agenda.timezone} /></TabsContent>
          </Tabs>
        )}
      </AsyncBlock>
    </div>
  );
};
