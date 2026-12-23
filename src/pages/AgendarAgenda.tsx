import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { PublicShell } from "@/components/agendar/PublicShell";
import { AgendarFluxo } from "@/components/agendar/AgendarFluxo";
import { secondaryBtn } from "@/components/agendar/styles";
import { MANAGE_TOKEN_RE, type PublicAgenda } from "@/shared/captacao";

/** Parâmetro do link da convocação por WhatsApp (`#/agendar/<agenda>?empresa=<empresa>&cv=<token>`). */
const CONVOCACAO_QUERY_PARAM = "cv";

/**
 * /#/agendar/:slug: data/horário, dados do doador e comprovante.
 * `?cv=<token>` (link da convocação): o token é lido UMA vez para a memória do componente e sai da URL visível na hora (replace, sem
 * entrada nova no histórico), para não ficar em favoritos, histórico ou print. Token mal formado é descartado (nunca vai à rede).
 */
export default function AgendarAgendaPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [params, setParams] = useSearchParams();
  const [name, setName] = useState<string | null>(null);
  const [privacyNotice, setPrivacyNotice] = useState<string | null>(null);
  // Estável: o fluxo recarrega a agenda quando o callback muda (e tirar o `cv` da URL re-renderiza a página).
  const onAgendaLoaded = useCallback((a: PublicAgenda) => { setName(a.name); setPrivacyNotice(a.privacyNotice ?? null); }, []);
  const [convocacaoToken] = useState(() => {
    const cv = params.get(CONVOCACAO_QUERY_PARAM) ?? "";
    return MANAGE_TOKEN_RE.test(cv) ? cv : undefined;
  });

  useEffect(() => {
    if (!params.has(CONVOCACAO_QUERY_PARAM)) return;
    const next = new URLSearchParams(params);
    next.delete(CONVOCACAO_QUERY_PARAM);
    setParams(next, { replace: true });
  }, [params, setParams]);

  return (
    <PublicShell title={name ?? "Agendar doação"} subtitle={name ? "Agendamento de doação" : undefined} privacyNotice={privacyNotice}>
      <Link to="/agendar" className={`${secondaryBtn} w-fit print:hidden`}><ArrowLeft className="w-4 h-4" aria-hidden="true" /> Todas as agendas</Link>
      <AgendarFluxo key={slug} slug={slug} convocacaoToken={convocacaoToken} onAgendaLoaded={onAgendaLoaded} />
    </PublicShell>
  );
}
