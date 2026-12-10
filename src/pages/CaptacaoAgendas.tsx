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

  return (
    <CaptacaoShell title="Agendas de captação" subtitle="Horários que o site da instituição oferece aos usuários." hideHeader={agendaId != null}>
      <AsyncBlock loading={loading} error={error} skeletonClassName="h-40">
        {id !== undefined && agendaId == null ? (
          <AgendaNotFound />
        ) : agendaId != null ? (
          <AgendaManager agendaId={agendaId} units={units} services={services} onBack={() => navigate("/captacao/agendas")} />
        ) : (
          <AgendaList units={units} services={services} />
        )}
      </AsyncBlock>
    </CaptacaoShell>
  );
}
