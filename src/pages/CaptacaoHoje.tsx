import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { DayAppointments } from "@/components/captacao/DayAppointments";
import { useCaptacaoCatalog } from "@/components/captacao/useCaptacaoCatalog";
import { captacaoAccess } from "@/utils/routePermissions";

/** /captacao/hoje ("Agendados do dia"): check-in manual dos doadores. */
export default function CaptacaoHojePage() {
  const { units, loading, error } = useCaptacaoCatalog();
  return (
    <CaptacaoShell title="Agendados do dia" subtitle="Faça o check-in de quem chegou: a senha é gerada na hora; use Imprimir para entregá-la.">
      <AsyncBlock loading={loading} error={error} skeletonClassName="h-40">
        <DayAppointments units={units} canManage={captacaoAccess().management} />
      </AsyncBlock>
    </CaptacaoShell>
  );
}
