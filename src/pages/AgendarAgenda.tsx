import { useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { PublicShell } from "@/components/agendar/PublicShell";
import { AgendarFluxo } from "@/components/agendar/AgendarFluxo";
import { secondaryBtn } from "@/components/agendar/styles";

/** /#/agendar/:slug: data/horário, dados do doador e comprovante. */
export default function AgendarAgendaPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [name, setName] = useState<string | null>(null);
  return (
    <PublicShell title={name ?? "Agendar doação"} subtitle={name ? "Agendamento de doação" : undefined}>
      <Link to="/agendar" className={`${secondaryBtn} w-fit print:hidden`}><ArrowLeft className="w-4 h-4" aria-hidden="true" /> Todas as agendas</Link>
      <AgendarFluxo key={slug} slug={slug} onAgendaLoaded={(a) => setName(a.name)} />
    </PublicShell>
  );
}
