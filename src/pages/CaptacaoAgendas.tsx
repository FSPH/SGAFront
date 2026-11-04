import { useNavigate, useParams } from "react-router";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { AgendaList } from "@/components/captacao/AgendaList";
import { AgendaNotFound } from "@/components/captacao/AgendaNotFound";
import { parseAgendaId } from "@/components/captacao/captacaoLogic";
import { AgendaManager } from "@/components/captacao/AgendaManager";
import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { useCaptacaoCatalog } from "@/components/captacao/useCaptacaoCatalog";

/** /captacao/agendas ("Criar agendamento") e /captacao/agendas/:id/configurar. */
export default function CaptacaoAgendasPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { units, services, loading, error } = useCaptacaoCatalog();
  const agendaId = parseAgendaId(id);
  const unitName = (u: number) => units.find((x) => x.id === u)?.name ?? `Unidade #${u}`;
  const serviceName = (s: number) => services.find((x) => x.id === s)?.name ?? `Serviço #${s}`;

  return (
    <CaptacaoShell title="Criar agendamento" subtitle="Agendas de captação de doadores">
      <AsyncBlock loading={loading} error={error} skeletonClassName="h-40">
        {id !== undefined && agendaId == null ? (
          <AgendaNotFound />
        ) : agendaId != null ? (
          <AgendaManager agendaId={agendaId} unitName={unitName} serviceName={serviceName}
            onBack={() => navigate("/captacao/agendas")} onEdit={(a) => navigate(`/captacao/agendas/${a.id}/editar`)} />
        ) : (
          <AgendaList units={units} services={services} />
        )}
      </AsyncBlock>
    </CaptacaoShell>
  );
}
