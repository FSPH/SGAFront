import { useCallback, useEffect, useState } from "react";
import { CreditCard, ExternalLink } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { AsidePanel } from "@/components/admin/crud/AsidePanel";
import { Notice } from "@/components/admin/crud/fields";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { getBillingState } from "@/lib/billingState";
import {
  assinaturaService,
  type AssinaturaEstado,
  type EstadoAcesso,
  type Fatura,
  type ModuloCatalogo,
  type PreviewResult,
} from "./assinaturaService";

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatBRL(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR");
}

// ── Estado badges ─────────────────────────────────────────────────────────────

const ESTADO_LABELS: Record<EstadoAcesso, string> = {
  ISENTA: "Isenta",
  TRIAL: "Trial",
  ATIVA: "Ativa",
  AVISO: "Aviso",
  RESTRITA: "Restrita",
  SUSPENSA: "Suspensa",
  CORTADA: "Cortada",
};

const ESTADO_CLS: Record<EstadoAcesso, string> = {
  ISENTA: "bg-slate-100 text-slate-700 border-slate-200",
  TRIAL: "bg-blue-50 text-blue-700 border-blue-200",
  ATIVA: "bg-green-50 text-green-700 border-green-200",
  AVISO: "bg-yellow-50 text-yellow-700 border-yellow-200",
  RESTRITA: "bg-orange-50 text-orange-700 border-orange-200",
  SUSPENSA: "bg-red-50 text-red-700 border-red-200",
  CORTADA: "bg-red-100 text-red-900 border-red-300",
};

function EstadoBadge({ estado }: { estado: EstadoAcesso }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${ESTADO_CLS[estado]}`}>
      {ESTADO_LABELS[estado]}
    </span>
  );
}

const ESTADOS_PROBLEMA: EstadoAcesso[] = ["AVISO", "RESTRITA", "SUSPENSA", "CORTADA"];

const FATURA_STATUS_CLS: Record<Fatura["status"], string> = {
  pago: "bg-green-50 text-green-700",
  pendente: "bg-yellow-50 text-yellow-700",
  vencido: "bg-red-50 text-red-700",
};

const FATURA_STATUS_LABELS: Record<Fatura["status"], string> = {
  pago: "Pago",
  pendente: "Pendente",
  vencido: "Vencido",
};

// ── Componente principal ───────────────────────────────────────────────────────

export default function AdminAssinaturaPage() {
  const [assinatura, setAssinatura] = useState<AssinaturaEstado | null>(null);
  const [faturas, setFaturas] = useState<Fatura[] | null>(null);
  const [faturasVisiveis, setFaturasVisiveis] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [showModulosPanel, setShowModulosPanel] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);

  // Se billingState já foi definido pelo interceptor 402, usa para exibir o estado imediatamente
  const billingStateFromInterceptor = getBillingState();

  const load = useCallback(async () => {
    setError(null);
    try {
      const [estadoData, faturasData] = await Promise.all([
        assinaturaService.getAssinatura(),
        assinaturaService.getFaturas(),
      ]);
      setAssinatura(estadoData);
      setFaturas(faturasData);
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar os dados de assinatura."));
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const abrirPortal = async () => {
    if (portalBusy) return;
    setPortalBusy(true);
    setFailure(null);
    try {
      const { url } = await assinaturaService.postPortal();
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setFailure(errorMessage(e, "Não foi possível abrir o portal de pagamento."));
    } finally {
      setPortalBusy(false);
    }
  };

  const estadoExibido = assinatura?.estado ?? (billingStateFromInterceptor ?? null);
  const temProblema = estadoExibido != null && ESTADOS_PROBLEMA.includes(estadoExibido);

  return (
    <AppShell
      title="Assinatura"
      subtitle="Gerencie os módulos contratados, faturas e forma de pagamento."
    >
      {notice && <p role="status" className="text-xs font-bold text-green-800">{notice}</p>}
      {failure && <p role="alert" className="rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#92400E]">{failure}</p>}
      {error && (
        <div role="alert" className="flex items-center gap-3 rounded-xl bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-red-700">
          <span className="flex-1">{error}</span>
          <Button type="button" variant="outline" onClick={() => void load()} className="rounded-full">Tentar novamente</Button>
        </div>
      )}

      {assinatura === null && !error && (
        <p role="status" className="rounded-[14px] border border-border bg-card p-8 text-center text-sm text-slate-600">Carregando assinatura…</p>
      )}

      {assinatura && (
        <div className="space-y-6">
          {/* Estado atual */}
          <section aria-label="Estado atual" className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">Estado da assinatura</h2>
              <EstadoBadge estado={assinatura.estado} />
            </div>

            {assinatura.estado === "TRIAL" && assinatura.trialFim && (
              <p className="text-sm text-slate-600">
                Período de trial até <strong>{formatDate(assinatura.trialFim)}</strong>.
              </p>
            )}

            {temProblema && (assinatura.bannerMensagem || assinatura.diasAtraso != null) && (
              <div role="alert" className={`rounded-xl border px-4 py-3 text-sm font-semibold ${ESTADO_CLS[assinatura.estado]}`}>
                {assinatura.bannerMensagem && <p>{assinatura.bannerMensagem}</p>}
                {assinatura.diasAtraso != null && assinatura.diasAtraso > 0 && (
                  <p className="mt-1">{assinatura.diasAtraso} {assinatura.diasAtraso === 1 ? "dia" : "dias"} em atraso.</p>
                )}
              </div>
            )}
          </section>

          {/* Módulos contratados */}
          <section aria-label="Módulos contratados" className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">Módulos contratados</h2>
              <div className="flex gap-2 flex-wrap">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => { setFailure(null); setShowModulosPanel(true); }}
                  className="h-9 rounded-full px-4 text-xs font-bold"
                >
                  <CreditCard className="size-3" aria-hidden="true" /> Gerenciar plano
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  loading={portalBusy}
                  onClick={() => void abrirPortal()}
                  className="h-9 rounded-full px-4 text-xs font-bold"
                >
                  <ExternalLink className="size-3" aria-hidden="true" /> Gerenciar pagamento
                </Button>
              </div>
            </div>

            {assinatura.modulos.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum módulo contratado.</p>
            ) : (
              <ul className="divide-y divide-border" aria-label="Lista de módulos">
                {assinatura.modulos.map((m) => (
                  <li key={m.code} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="font-semibold text-foreground">{m.nome}</span>
                    <span className="text-slate-600">{formatBRL(m.precoCentavos)}<span className="text-slate-400">/mês</span></span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Faturas */}
          <section aria-label="Faturas" className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">Faturas</h2>
            {faturas === null ? (
              <p role="status" className="text-sm text-slate-500">Carregando faturas…</p>
            ) : faturas.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhuma fatura encontrada.</p>
            ) : (
              <>
                <ul className="divide-y divide-border" aria-label="Lista de faturas">
                  {faturas.slice(0, faturasVisiveis).map((f) => (
                    <li key={f.id} className="flex items-center justify-between gap-4 py-2.5 text-sm flex-wrap">
                      <span className="text-slate-600 w-24 shrink-0">{formatDate(f.data)}</span>
                      <span className="font-semibold text-foreground">{formatBRL(f.valorCentavos)}</span>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${FATURA_STATUS_CLS[f.status]}`}>
                        {FATURA_STATUS_LABELS[f.status]}
                      </span>
                      {f.url ? (
                        <a
                          href={f.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-auto text-xs font-bold text-primary underline-offset-2 hover:underline flex items-center gap-1"
                          aria-label={`Ver fatura de ${formatDate(f.data)}`}
                        >
                          Ver fatura <ExternalLink className="size-3" aria-hidden="true" />
                        </a>
                      ) : <span className="ml-auto" />}
                    </li>
                  ))}
                </ul>
                {faturas.length > faturasVisiveis && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setFaturasVisiveis((n) => n + 10)}
                    className="h-9 rounded-full text-xs font-bold"
                  >
                    Ver mais
                  </Button>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* Painel de alteração de módulos */}
      {showModulosPanel && (
        <AsidePanel
          title="Gerenciar plano"
          subtitle="Selecione os módulos desejados e confirme a alteração."
          onClose={() => setShowModulosPanel(false)}
          widthClass="lg:w-[480px]"
        >
          <ModulosPanel
            assinatura={assinatura!}
            onCancel={() => setShowModulosPanel(false)}
            onSuccess={(msg) => {
              setShowModulosPanel(false);
              setNotice(msg);
              void load();
            }}
            onFailure={setFailure}
          />
        </AsidePanel>
      )}
    </AppShell>
  );
}

// ── Painel de módulos ─────────────────────────────────────────────────────────

function ModulosPanel({
  assinatura,
  onCancel,
  onSuccess,
  onFailure,
}: {
  assinatura: AssinaturaEstado;
  onCancel: () => void;
  onSuccess: (msg: string) => void;
  onFailure: (msg: string) => void;
}) {
  const [catalogo, setCatalogo] = useState<ModuloCatalogo[] | null>(null);
  const [selecionados, setSelecionados] = useState<Set<string>>(
    () => new Set(assinatura.modulos.map((m) => m.code))
  );
  const [metodo, setMetodo] = useState<"cartao" | "boleto_pix">("cartao");
  const [emailCobranca, setEmailCobranca] = useState("");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [catalogoError, setCatalogoError] = useState<string | null>(null);

  useEffect(() => {
    assinaturaService.getModulos()
      .then(setCatalogo)
      .catch((e) => setCatalogoError(errorMessage(e, "Não foi possível carregar o catálogo.")));
  }, []);

  const toggle = (code: string) => {
    setSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code); else next.add(code);
      return next;
    });
    setPreview(null);
  };

  const verPrevia = async () => {
    if (previewBusy) return;
    setPreviewBusy(true);
    try {
      const result = await assinaturaService.previewModulos({ modulos: Array.from(selecionados) });
      setPreview(result);
    } catch (e) {
      onFailure(errorMessage(e, "Não foi possível calcular a prévia."));
    } finally {
      setPreviewBusy(false);
    }
  };

  const confirmar = async () => {
    if (confirmBusy) return;
    setConfirmBusy(true);
    try {
      const modulosList = Array.from(selecionados);
      if (!assinatura.temAssinatura) {
        const { url } = await assinaturaService.postCheckout({
          modulos: modulosList,
          metodo,
          ...(metodo === "boleto_pix" && emailCobranca ? { email: emailCobranca } : {}),
        });
        window.location.href = url;
      } else {
        await assinaturaService.updateModulos({ modulos: modulosList });
        onSuccess("Plano atualizado com sucesso.");
      }
    } catch (e) {
      onFailure(errorMessage(e, "Não foi possível atualizar o plano."));
    } finally {
      setConfirmBusy(false);
    }
  };

  if (catalogoError) {
    return <Notice tone="warn" role="alert">{catalogoError}</Notice>;
  }

  if (catalogo === null) {
    return <p role="status" className="text-sm text-slate-500">Carregando catálogo…</p>;
  }

  const ativosDisponiveis = catalogo.filter((m) => m.is_active);

  return (
    <div className="flex flex-col gap-4">
      {/* Catálogo de módulos */}
      <fieldset>
        <legend className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-500">Módulos disponíveis</legend>
        <ul className="divide-y divide-border" aria-label="Catálogo de módulos">
          {ativosDisponiveis.map((m) => (
            <li key={m.code} className="flex items-center gap-3 py-2.5">
              <input
                type="checkbox"
                id={`mod-${m.code}`}
                checked={selecionados.has(m.code)}
                onChange={() => toggle(m.code)}
                className="size-4 accent-primary"
                aria-label={`Selecionar módulo ${m.nome}`}
              />
              <label htmlFor={`mod-${m.code}`} className="flex-1 cursor-pointer">
                <span className="text-sm font-semibold text-foreground">{m.nome}</span>
                {m.descricao && <span className="ml-2 text-xs text-slate-500">{m.descricao}</span>}
              </label>
              <span className="text-xs text-slate-600 shrink-0">{formatBRL(m.precoCentavos)}/mês</span>
            </li>
          ))}
        </ul>
      </fieldset>

      {/* Método de pagamento (só para novas assinaturas) */}
      {!assinatura.temAssinatura && (
        <fieldset>
          <legend className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-500">Método de pagamento</legend>
          <div className="flex gap-3">
            {(["cartao", "boleto_pix"] as const).map((m) => (
              <label key={m} className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="radio"
                  name="metodo"
                  value={m}
                  checked={metodo === m}
                  onChange={() => setMetodo(m)}
                  className="accent-primary"
                />
                {m === "cartao" ? "Cartão de crédito" : "Boleto / Pix"}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {/* E-mail de cobrança (boleto/Pix) */}
      {!assinatura.temAssinatura && metodo === "boleto_pix" && (
        <fieldset>
          <legend className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-500">E-mail de cobrança</legend>
          <input
            type="email"
            value={emailCobranca}
            onChange={(e) => setEmailCobranca(e.target.value)}
            placeholder="financeiro@suaempresa.com.br"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/50"
            aria-label="E-mail para receber faturas de boleto/Pix"
          />
          <p className="mt-1 text-xs text-slate-500">O Stripe enviará a fatura mensal para este e-mail.</p>
        </fieldset>
      )}

      {/* Prévia de cobrança */}
      {!assinatura.temAssinatura && selecionados.size > 0 && catalogo && (
        <div role="status" className="rounded-xl border border-border bg-background p-3 text-xs text-slate-700 space-y-1">
          <p><strong>Total mensal:</strong> {formatBRL(catalogo.filter((m) => selecionados.has(m.code)).reduce((s, m) => s + m.precoCentavos, 0))}</p>
        </div>
      )}
      {assinatura.temAssinatura && preview && (
        <div role="status" className="rounded-xl border border-border bg-background p-3 text-xs text-slate-700 space-y-1">
          <p><strong>Cobrança imediata (pró-rata):</strong> {formatBRL(preview.cobrancaImediataCentavos)}</p>
          <p><strong>Novo valor mensal:</strong> {formatBRL(preview.novoMensalCentavos)}</p>
        </div>
      )}

      {/* Aviso de redirecionamento para o Stripe */}
      {!assinatura.temAssinatura && (
        <p className="text-xs text-slate-500">
          Ao confirmar, você será redirecionado para o Stripe para finalizar o pagamento.
        </p>
      )}

      <div className="flex gap-2">
        {assinatura.temAssinatura && (
          <Button
            type="button"
            variant="outline"
            loading={previewBusy}
            disabled={selecionados.size === 0}
            onClick={() => void verPrevia()}
            className="h-[42px] flex-1 rounded-full text-sm font-bold"
          >
            {previewBusy ? "Calculando…" : "Ver prévia"}
          </Button>
        )}
        <Button
          type="button"
          loading={confirmBusy}
          disabled={selecionados.size === 0 || (!assinatura.temAssinatura && metodo === "boleto_pix" && !emailCobranca.trim())}
          onClick={() => void confirmar()}
          className="h-[42px] flex-1 rounded-full text-sm font-bold"
        >
          {confirmBusy ? "Aguarde…" : "Confirmar"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={confirmBusy || previewBusy}
          onClick={onCancel}
          className="h-[42px] rounded-full px-4 text-sm font-bold"
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
}
