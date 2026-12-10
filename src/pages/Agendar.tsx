import { PublicShell } from "@/components/agendar/PublicShell";
import { AgendarLista } from "@/components/agendar/AgendarLista";

/** /#/agendar: serviços e agendas abertas (sem login). Título e apresentação vêm da Página de agendamento configurada. */
export default function AgendarPage() {
  return (
    <PublicShell>
      <AgendarLista />
    </PublicShell>
  );
}
