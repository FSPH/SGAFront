import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { turnstileSiteKey } from "./turnstileConfig";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
}
type TurnstileWindow = Window & { turnstile?: TurnstileApi };

let scriptPromise: Promise<TurnstileApi> | null = null;

/** Carrega o script oficial uma única vez, só quando um widget é realmente montado. */
function loadTurnstile(): Promise<TurnstileApi> {
  const w = window as TurnstileWindow;
  if (w.turnstile) return Promise.resolve(w.turnstile);
  // Reaproveita o carregamento em curso/concluído enquanto o <script> ainda estiver no documento.
  if (scriptPromise && document.head.querySelector(`script[src="${SCRIPT_SRC}"]`)) return scriptPromise;
  scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => (w.turnstile ? resolve(w.turnstile) : reject(new Error("turnstile")));
    script.onerror = () => { scriptPromise = null; script.remove(); reject(new Error("turnstile")); };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

interface TurnstileWidgetProps {
  /** Token válido (string) ou null quando expira/falha/é resetado. */
  onToken: (token: string | null) => void;
  /** Incrementar força um novo desafio (o token do Turnstile vale para uma única verificação). */
  resetSignal?: number;
  /** Mensagem de erro de validação (ex.: "Confirme que você não é um robô"). */
  error?: string;
  siteKey?: string;
}

/**
 * Cloudflare Turnstile. Sem site key (dev) mostra um aviso e deixa o back decidir se aceita o POST sem token;
 * com site key o script é carregado sob demanda.
 */
export const TurnstileWidget: React.FC<TurnstileWidgetProps> = ({ onToken, resetSignal = 0, error, siteKey = turnstileSiteKey() }) => {
  const host = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const api = useRef<TurnstileApi | null>(null);
  const onTokenRef = useRef(onToken);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { onTokenRef.current = onToken; }, [onToken]);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatus("loading");
    loadTurnstile()
      .then((ts) => {
        if (cancelled || !host.current) return;
        api.current = ts;
        widgetId.current = ts.render(host.current, {
          sitekey: siteKey,
          theme: "light",
          language: "pt-br",
          callback: (token: string) => onTokenRef.current(token),
          "expired-callback": () => onTokenRef.current(null),
          "error-callback": () => onTokenRef.current(null),
        });
        setStatus("ready");
      })
      .catch(() => { if (!cancelled) setStatus("error"); });
    return () => {
      cancelled = true;
      if (widgetId.current && api.current) {
        try { api.current.remove(widgetId.current); } catch { /* widget já removido */ }
      }
      widgetId.current = null;
      onTokenRef.current(null);
    };
  }, [siteKey, attempt]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (widgetId.current && api.current) {
      try { api.current.reset(widgetId.current); } catch { /* ignore */ }
    }
    onTokenRef.current(null);
  }, [resetSignal]);

  if (!siteKey) {
    return (
      <div role="note" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <p>
          Verificação de segurança não configurada neste ambiente (VITE_TURNSTILE_SITEKEY ausente). O envio só será
          aceito se o servidor estiver com a verificação desativada.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div ref={host} data-testid="turnstile-host" className="min-h-[65px]" aria-label="Verificação de segurança" />
      {status === "loading" && <p className="text-xs text-slate-600" role="status">Carregando verificação de segurança…</p>}
      {status === "error" && (
        <div role="alert" className="flex flex-col items-start gap-1 text-sm text-red-800">
          <p>Não foi possível carregar a verificação de segurança. Verifique sua conexão ou bloqueadores de conteúdo.</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="inline-flex items-center gap-1 font-bold underline min-h-[44px]">
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" /> Tentar novamente
          </button>
        </div>
      )}
      {error && <p role="alert" className="text-red-700 text-xs font-bold">{error}</p>}
    </div>
  );
};
