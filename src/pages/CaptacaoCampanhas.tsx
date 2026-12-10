import { useNavigate, useParams } from "react-router";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { AgendaNotFound } from "@/components/captacao/AgendaNotFound";
import { CampanhaList } from "@/components/captacao/campanha/CampanhaList";
import { CampanhaManager } from "@/components/captacao/campanha/CampanhaManager";
import { parseCampanhaId } from "@/components/captacao/campanha/campanhaLogic";
import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { useCaptacaoCatalog } from "@/components/captacao/useCaptacaoCatalog";

/** /captacao/campanhas (lista) e /captacao/campanhas/:id (gestão da campanha). */
export default function CaptacaoCampanhasPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { units, services, loading, error } = useCaptacaoCatalog();
  const campanhaId = parseCampanhaId(id);

  return (
    <CaptacaoShell title="Campanhas de captação" subtitle="Mutirões e ações com período, metas e agendas próprias.">
      <AsyncBlock loading={loading} error={error} skeletonClassName="h-40">
        {id !== undefined && campanhaId == null ? (
          <AgendaNotFound title="Campanha não encontrada." description="O endereço não corresponde a nenhuma campanha de captação." backTo="/captacao/campanhas" backLabel="Voltar para as campanhas" />
        ) : campanhaId != null ? (
          <CampanhaManager campanhaId={campanhaId} units={units} services={services} onBack={() => navigate("/captacao/campanhas")} />
        ) : (
          <CampanhaList units={units} services={services} />
        )}
      </AsyncBlock>
    </CaptacaoShell>
  );
}
