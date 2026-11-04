import React from "react";
import { Link } from "react-router";
import { ArrowLeft, SearchX } from "lucide-react";

/** Id inválido/inexistente na URL: mensagem clara e caminho de volta à lista. */
export const AgendaNotFound: React.FC = () => (
  <div role="alert" className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center space-y-3">
    <SearchX className="w-10 h-10 mx-auto text-slate-500" aria-hidden="true" />
    <p className="text-sm font-bold text-slate-800">Agenda não encontrada.</p>
    <p className="text-sm text-slate-600">O endereço não corresponde a nenhuma agenda de captação.</p>
    <Link to="/captacao/agendas" className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
      <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Voltar para as agendas
    </Link>
  </div>
);
