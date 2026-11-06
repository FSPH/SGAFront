import { useParams } from "react-router";
import { PublicShell } from "@/components/agendar/PublicShell";
import { ConsultaAgendamento } from "@/components/agendar/ConsultaAgendamento";

/** /#/agendar/agendamento/:token: consultar, confirmar, cancelar ou excluir os dados. O token vive só no hash. */
export default function AgendarAgendamentoPage() {
  const { token = "" } = useParams<{ token: string }>();
  return (
    <PublicShell title="Seu agendamento" subtitle="Consulte, confirme ou cancele usando o seu código.">
      <ConsultaAgendamento key={token} token={token} />
    </PublicShell>
  );
}
