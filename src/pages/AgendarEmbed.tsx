import { useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import AgendarPage from "@/pages/Agendar";
import { parseEmbedParams, startPath, storeParams } from "@/components/agendar/embedMode";

/**
 * /#/agendar/embed?cor=..&cantos=..&inicio=..: porta de entrada do agendamento incorporado. Guarda os parâmetros (validados) na sessão
 * do iframe e leva ao "começar em" escolhido; as demais telas /agendar/* seguem no mesmo visual enquanto estiverem dentro do iframe.
 */
export default function AgendarEmbedPage() {
  const [search] = useSearchParams();
  const [params] = useState(() => {
    const p = parseEmbedParams(search);
    storeParams(p);
    return p;
  });
  const start = startPath(params.start);
  return start ? <Navigate to={start} replace /> : <AgendarPage />;
}
