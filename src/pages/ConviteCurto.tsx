import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router";
import { ConviteIndisponivel, ConviteShell } from "@/components/agendar/ConviteShell";
import { captacaoPublicService } from "@/services/captacaoPublicService";

/** /#/c/:code: resolve o link curto e troca (replace) pela página do convite; código desconhecido => "indisponível". */
export default function ConviteCurtoPage() {
  const { code = "" } = useParams<{ code: string }>();
  const [target, setTarget] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    captacaoPublicService.resolveInviteShortCode(code)
      .then(({ slug, token }) => { if (!cancelled) setTarget(`/convite/${encodeURIComponent(slug)}?c=${encodeURIComponent(token)}`); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [code]);

  if (target) return <Navigate to={target} replace />;
  if (failed) return <ConviteIndisponivel kind="REPLACED" />;
  return (
    <ConviteShell>
      <p role="status" className="text-sm text-slate-600">Abrindo o convite…</p>
    </ConviteShell>
  );
}
