import { PublicShell } from "@/components/agendar/PublicShell";
import { AgendarLista } from "@/components/agendar/AgendarLista";

/** /#/agendar: lista pública de agendas (sem login). */
export default function AgendarPage() {
  return (
    <PublicShell title="Agende sua doação" subtitle="Escolha o serviço, depois a agenda, o dia e o horário que ficam melhor para você.">
      <AgendarLista />
    </PublicShell>
  );
}
