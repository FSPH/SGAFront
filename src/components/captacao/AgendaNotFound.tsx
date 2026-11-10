import React from "react";
import { Link } from "react-router";
import { ArrowLeft, SearchX } from "lucide-react";

interface NotFoundProps {
  /** Padrões: agenda de captação. As campanhas reaproveitam o componente trocando os textos e o destino. */
  title?: string;
  description?: string;
  backTo?: string;
  backLabel?: string;
}

/** Id inválido/inexistente na URL: mensagem clara e caminho de volta à lista. */
export const AgendaNotFound: React.FC<NotFoundProps> = ({
  title = "Agenda não encontrada.",
  description = "O endereço não corresponde a nenhuma agenda de captação.",
  backTo = "/captacao/agendas",
  backLabel = "Voltar para as agendas",
}) => (
  <div role="alert" className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center space-y-3">
    <SearchX className="w-10 h-10 mx-auto text-slate-500" aria-hidden="true" />
    <p className="text-sm font-bold text-slate-800">{title}</p>
    <p className="text-sm text-slate-600">{description}</p>
    <Link to={backTo} className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
      <ArrowLeft className="w-4 h-4" aria-hidden="true" /> {backLabel}
    </Link>
  </div>
);
