import React, { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { captacaoService } from "@/services/captacaoService";
import { badge } from "../AgendaStatusBadge";
import { campanhaHref } from "./campanhaLogic";

const linkCls = `${badge} bg-violet-50 text-violet-800 border-violet-100 hover:bg-violet-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600`;

/** Selo "Campanha" que leva à gestão da campanha (link simples do HashRouter; não exige contexto do roteador). */
export const CampanhaLink: React.FC<{ campanhaId: number; name?: string | null; agendaName?: string }> = ({ campanhaId, name, agendaName }) => (
  <a href={campanhaHref(campanhaId)} className={linkCls}
    aria-label={`${name ? `Campanha ${name}` : "Campanha vinculada"}${agendaName ? ` da agenda ${agendaName}` : ""}: abrir`}>
    <Megaphone className="w-3 h-3" aria-hidden="true" /> {name ? `Campanha: ${name}` : "De campanha"}
  </a>
);

/** Selo com o NOME da campanha (uma consulta; se falhar, mostra o selo genérico). */
export const CampanhaNameLink: React.FC<{ campanhaId: number; agendaName?: string }> = ({ campanhaId, agendaName }) => {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    captacaoService.getCampanha(campanhaId).then((c) => { if (!cancelled) setName(c.name); }).catch(() => {});
    return () => { cancelled = true; };
  }, [campanhaId]);
  return <CampanhaLink campanhaId={campanhaId} name={name} agendaName={agendaName} />;
};
