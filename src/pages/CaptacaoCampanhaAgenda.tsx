import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Megaphone } from "lucide-react";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { AgendaNotFound } from "@/components/captacao/AgendaNotFound";
import { OfferBanner } from "@/components/captacao/campanha/CampanhaBits";
import { campanhaPath, offerNotice, parseCampanhaId, prefillToAgendaForm } from "@/components/captacao/campanha/campanhaLogic";
import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { useCaptacaoCatalog } from "@/components/captacao/useCaptacaoCatalog";
import { AgendaWizard } from "@/components/captacao/wizard/AgendaWizard";
import { Button } from "@/components/ui/button";
import { formatDateISO } from "@/lib/format";
import { useAlert } from "@/hooks/useAlert";
import { captacaoService } from "@/services/captacaoService";
import type { Agenda, AgendaInput } from "@/shared/captacao";
import type { CampaignDetail } from "@/shared/captacaoCampanha";

const LOCKED = ["unitId", "serviceId"] as const;

/**
 * /captacao/campanhas/:id/agenda/nova: o MESMO assistente de agenda, pré-preenchido com a sugestão da campanha e criando o
 * rascunho vinculado a ela (unidade e serviço travados). Depois do primeiro passo é uma agenda comum: horários, bloqueios,
 * questionário e publicação seguem o fluxo normal.
 */
export default function CaptacaoCampanhaAgendaPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const campanhaId = parseCampanhaId(id);
  const { units, services, loading: catalogLoading, error: catalogError } = useCaptacaoCatalog();
  const [campanha, setCampanha] = useState<CampaignDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(campanhaId != null);
  const { showAlert, alertModal } = useAlert();
  const redirectTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(redirectTimer.current), []);

  const load = useCallback(async () => {
    if (campanhaId == null) return;
    setLoading(true);
    setError(null);
    try {
      setCampanha(await captacaoService.getCampanha(campanhaId));
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar a campanha."));
    } finally {
      setLoading(false);
    }
  }, [campanhaId]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar/trocar o id (padrão do projeto)
  useEffect(() => { void load(); }, [load]);

  const prefill = useMemo(() => (campanha ? prefillToAgendaForm(campanha.agendaPrefill) : undefined), [campanha]);
  const back = () => navigate(campanhaId != null ? campanhaPath(campanhaId) : "/captacao/campanhas");
  const closed = campanha ? campanha.effectiveStatus === "ENDED" || campanha.effectiveStatus === "CANCELLED" : false;

  const done = (saved: Agenda) => {
    showAlert({
      title: saved.status === "ACTIVE" ? "Agenda publicada" : "Agenda salva",
      description: `"${saved.name}" foi vinculada à campanha. Abrindo a configuração da agenda…`,
      type: "success",
    });
    redirectTimer.current = setTimeout(() => navigate(`/captacao/agendas/${saved.id}/configurar`), 600);
  };

  return (
    <CaptacaoShell title="Nova agenda da campanha" subtitle={campanha ? campanha.name : "Agenda vinculada à campanha"}>
      {campanhaId == null ? (
        <AgendaNotFound title="Campanha não encontrada." description="O endereço não corresponde a nenhuma campanha de captação." backTo="/captacao/campanhas" backLabel="Voltar para as campanhas" />
      ) : (
        <AsyncBlock loading={loading || catalogLoading} error={error ?? catalogError} onRetry={error ? () => void load() : undefined} skeletonClassName="h-64">
          {campanha && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={back}>
                  <ArrowLeft aria-hidden="true" /> Voltar à campanha
                </Button>
                <p className="flex items-center gap-2 text-sm font-bold text-slate-700">
                  <Megaphone className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  {campanha.name} · {formatDateISO(campanha.startsOn)} a {formatDateISO(campanha.endsOn)}
                </p>
              </div>
              <OfferBanner notice={offerNotice(campanha)} />
              {closed ? (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                  Esta campanha está encerrada ou cancelada e não gera novas agendas.
                </div>
              ) : (
                <AgendaWizard units={units} services={services} initialAgenda={null} prefill={prefill} lockedFields={LOCKED}
                  createAgenda={(payload: AgendaInput) => captacaoService.createCampanhaAgenda(campanha.id, payload).then((r) => r.agenda)}
                  onDone={done} onCancel={back} />
              )}
            </div>
          )}
        </AsyncBlock>
      )}
      {alertModal}
    </CaptacaoShell>
  );
}
