import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CreditCard, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AsidePanel, SplitLayout } from "@/components/admin/crud/AsidePanel";
import { ListTable, type Column } from "@/components/admin/crud/ListTable";
import { RowButton } from "@/components/admin/crud/RowActions";
import { Field, Notice, ToggleRow } from "@/components/admin/crud/fields";
import { inputCls } from "@/components/admin/crud/fieldClasses";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import {
  cobrancaPlataformaService,
  type EmpresaCobranca,
  type EstadoAcesso,
  type Modulo,
  type ReguaConfig,
  type ReguaOverride,
} from "./cobrancaPlataformaService";

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatBRL(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Converte centavos → "000,00" para input. */
function centavosToInput(centavos: number): string {
  return (centavos / 100).toFixed(2).replace(".", ",");
}

/** Converte string "000,00" → centavos inteiros. */
function inputToCentavos(value: string): number {
  const numeric = value.replace(/[^\d]/g, "");
  return parseInt(numeric || "0", 10);
}

/** Aplica máscara de moeda ao digitar: "12345" → "123,45". */
function maskBRL(value: string): string {
  const digits = value.replace(/[^\d]/g, "");
  if (!digits) return "";
  const cents = parseInt(digits, 10);
  return (cents / 100).toFixed(2).replace(".", ",");
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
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

// ── Tipos de painel ────────────────────────────────────────────────────────────

type TabId = "resumo" | "modulos" | "regua";

type PanelCobranca =
  | { kind: "empresa"; empresa: EmpresaCobranca }
  | { kind: "novo-modulo"; n: number }
  | { kind: "editar-modulo"; modulo: Modulo }
  | { kind: "novo-preco"; modulo: Modulo }
  | null;

// ── Componente principal ───────────────────────────────────────────────────────

export default function PlataformaCobrancaPage() {
  const [tab, setTab] = useState<TabId>("resumo");
  const [empresas, setEmpresas] = useState<EmpresaCobranca[] | null>(null);
  const [modulos, setModulos] = useState<Modulo[] | null>(null);
  const [regua, setRegua] = useState<ReguaConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<PanelCobranca>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [counter, setCounter] = useState(0);

  // Filtros da lista de empresas
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoAcesso | "">("");
  const [busca, setBusca] = useState("");

  const loadEmpresas = useCallback(async () => {
    try {
      setEmpresas(await cobrancaPlataformaService.listEmpresas());
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar a lista de empresas."));
    }
  }, []);

  const loadModulos = useCallback(async () => {
    try {
      setModulos(await cobrancaPlataformaService.listModulos());
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar os módulos."));
    }
  }, []);

  const loadRegua = useCallback(async () => {
    try {
      setRegua(await cobrancaPlataformaService.getRegua());
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar a régua."));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(null);
    if (tab === "resumo") void loadEmpresas();
    else if (tab === "modulos") void loadModulos();
    else if (tab === "regua") { void loadEmpresas(); void loadRegua(); }
  }, [tab, loadEmpresas, loadModulos, loadRegua]);

  // MRR calculado no front
  const mrr = useMemo(() => {
    if (!empresas) return 0;
    return empresas
      .filter((e) => e.estado === "ATIVA" || e.estado === "AVISO" || e.estado === "RESTRITA")
      .reduce((acc, e) => acc + (e.precoVigenteCentavos ?? 0), 0);
  }, [empresas]);

  // Contadores por estado
  const contadores = useMemo(() => {
    const c: Record<EstadoAcesso, number> = {
      ISENTA: 0, TRIAL: 0, ATIVA: 0, AVISO: 0, RESTRITA: 0, SUSPENSA: 0, CORTADA: 0,
    };
    for (const e of empresas ?? []) c[e.estado]++;
    return c;
  }, [empresas]);

  // Lista filtrada
  const empresasFiltradas = useMemo(() => {
    return (empresas ?? []).filter((e) => {
      const matchEstado = !estadoFiltro || e.estado === estadoFiltro;
      const matchBusca = !busca || e.nome.toLowerCase().includes(busca.toLowerCase());
      return matchEstado && matchBusca;
    });
  }, [empresas, estadoFiltro, busca]);

  const reavaliar = async (e: EmpresaCobranca) => {
    if (busyId !== null) return;
    setBusyId(e.id); setFailure(null); setNotice(null);
    try {
      await cobrancaPlataformaService.reavaliarEmpresa(e.id);
      setNotice(`Empresa ${e.nome} reavaliada.`);
      await loadEmpresas();
    } catch (err) {
      setFailure(errorMessage(err, "Não foi possível reavaliar a empresa."));
    } finally { setBusyId(null); }
  };

  const reconciliar = async (e: EmpresaCobranca) => {
    if (busyId !== null) return;
    setBusyId(e.id); setFailure(null); setNotice(null);
    try {
      await cobrancaPlataformaService.reconciliarEmpresa(e.id);
      setNotice(`Empresa ${e.nome} reconciliada.`);
      await loadEmpresas();
    } catch (err) {
      setFailure(errorMessage(err, "Não foi possível reconciliar a empresa."));
    } finally { setBusyId(null); }
  };

  // ── Colunas da tabela ────────────────────────────────────────────────────────

  const colsEmpresas: Column<EmpresaCobranca>[] = [
    {
      key: "nome", header: "Empresa", width: "minmax(0,1.4fr)",
      render: (e) => <strong className="break-words text-sm font-extrabold">{e.nome}</strong>,
    },
    {
      key: "estado", header: "Estado", width: "minmax(0,0.7fr)",
      render: (e) => <EstadoBadge estado={e.estado} />,
    },
    {
      key: "atraso", header: "Dias em atraso", width: "minmax(0,0.7fr)", hideWhenPanel: true,
      render: (e) => <span className="text-slate-700">{e.diasAtraso ? String(e.diasAtraso) : "–"}</span>,
    },
    {
      key: "proximo", header: "Próx. pagamento", width: "minmax(0,0.9fr)", hideWhenPanel: true,
      render: (e) => <span className="text-slate-700">{e.proximoPagamento ? new Date(e.proximoPagamento).toLocaleDateString("pt-BR") : "–"}</span>,
    },
    {
      key: "acoes", header: "Ações", width: "minmax(0,1.6fr)", align: "center",
      render: (e) => {
        const busy = busyId !== null;
        return (
          <>
            <RowButton tone="neutral" disabled={busy} onClick={() => { setNotice(null); setPanel({ kind: "empresa", empresa: e }); }} aria-label={`Detalhe de ${e.nome}`}>Detalhe</RowButton>
            <RowButton tone="edit" disabled={busy} onClick={() => void reavaliar(e)} aria-label={`Reavaliar ${e.nome}`}>Reavaliar</RowButton>
            <RowButton tone="neutral" disabled={busy} onClick={() => void reconciliar(e)} aria-label={`Reconciliar ${e.nome}`}>Reconciliar</RowButton>
          </>
        );
      },
    },
  ];

  const colsModulos: Column<Modulo>[] = [
    {
      key: "nome", header: "Nome", width: "minmax(0,1.2fr)",
      render: (m) => <strong className="break-words text-sm font-extrabold">{m.nome}</strong>,
    },
    {
      key: "code", header: "Código", width: "minmax(0,1fr)",
      render: (m) => <code className="text-xs text-slate-600">{m.code}</code>,
    },
    {
      key: "status", header: "Situação", width: "minmax(0,0.6fr)",
      render: (m) => (
        <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${m.is_active ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-500"}`}>
          {m.is_active ? "Ativo" : "Inativo"}
        </span>
      ),
    },
    {
      key: "preco", header: "Preço vigente", width: "minmax(0,0.8fr)",
      render: (m) => <span className="text-slate-700">{m.precoVigenteCentavos != null ? formatBRL(m.precoVigenteCentavos) : "–"}</span>,
    },
    {
      key: "acoes", header: "Ações", width: "minmax(0,2.2fr)", align: "center",
      render: (m) => {
        const busy = busyId !== null;
        const toggleModulo = async () => {
          if (busy) return;
          setBusyId(m.id); setFailure(null);
          try {
            const updated = await cobrancaPlataformaService.toggleModulo(m.id, !m.is_active);
            setNotice(`Módulo ${updated.nome} ${updated.is_active ? "ativado" : "desativado"}.`);
            await loadModulos();
          } catch (err) {
            setFailure(errorMessage(err, "Não foi possível alterar o módulo."));
          } finally { setBusyId(null); }
        };
        const sinc = async () => {
          if (busy) return;
          setBusyId(m.id); setFailure(null);
          try {
            await cobrancaPlataformaService.sincronizarModulo(m.id);
            setNotice(`Módulo ${m.nome} sincronizado com o Stripe.`);
          } catch (err) {
            setFailure(errorMessage(err, "Não foi possível sincronizar."));
          } finally { setBusyId(null); }
        };
        return (
          <>
            <RowButton tone="edit" disabled={busy} onClick={() => { setNotice(null); setPanel({ kind: "editar-modulo", modulo: m }); }} aria-label={`Editar módulo ${m.nome}`}>Editar</RowButton>
            <RowButton tone={m.is_active ? "warn" : "ok"} disabled={busy} onClick={() => void toggleModulo()} aria-label={`${m.is_active ? "Desativar" : "Ativar"} módulo ${m.nome}`}>{m.is_active ? "Desativar" : "Ativar"}</RowButton>
            <RowButton tone="neutral" disabled={busy} onClick={() => { setNotice(null); setPanel({ kind: "novo-preco", modulo: m }); }} aria-label={`Novo preço para ${m.nome}`}>Novo preço</RowButton>
            <RowButton tone="neutral" disabled={busy} onClick={() => void sinc()} aria-label={`Sincronizar ${m.nome} com Stripe`}>Stripe</RowButton>
          </>
        );
      },
    },
  ];

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <AppShell
      title="Cobrança"
      subtitle="MRR, estados de acesso, módulos, preços e régua de inadimplência."
      actions={
        tab === "modulos" ? (
          <Button type="button" onClick={() => { setNotice(null); setCounter((n) => n + 1); setPanel({ kind: "novo-modulo", n: counter + 1 }); }} className="h-[42px] rounded-full px-5 text-sm font-bold">
            <CreditCard aria-hidden="true" /> Novo módulo
          </Button>
        ) : undefined
      }
    >
      {/* Abas */}
      <div role="tablist" aria-label="Seções de cobrança" className="flex gap-1 rounded-full bg-background p-[3px] self-start">
        {(["resumo", "modulos", "regua"] as TabId[]).map((t) => (
          <button
            key={t} type="button" role="tab" aria-selected={tab === t}
            onClick={() => { setPanel(null); setNotice(null); setFailure(null); setTab(t); }}
            className={`h-8 rounded-full px-4 text-[12.5px] font-bold transition-colors ${tab === t ? "bg-white text-primary shadow-[0_1px_2px_rgba(15,23,42,0.12)]" : "text-slate-600 hover:text-foreground"}`}
          >
            {t === "resumo" ? "Resumo" : t === "modulos" ? "Módulos" : "Régua"}
          </button>
        ))}
      </div>

      {notice && <p role="status" className="text-xs font-bold text-green-800">{notice}</p>}
      {failure && <p role="alert" className="rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#92400E]">{failure}</p>}
      {error && (
        <div role="alert" className="flex items-center gap-3 rounded-xl bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-red-700">
          <span className="flex-1">{error}</span>
          <Button type="button" variant="outline" onClick={() => { setError(null); if (tab === "resumo") void loadEmpresas(); else if (tab === "modulos") void loadModulos(); else { void loadRegua(); void loadEmpresas(); } }} className="rounded-full">Tentar novamente</Button>
        </div>
      )}

      {/* ABA RESUMO */}
      {tab === "resumo" && (
        <div className="space-y-4" role="tabpanel" aria-label="Resumo">
          {/* MRR */}
          <div className="flex flex-wrap gap-3">
            <div className="rounded-2xl border border-border bg-card px-5 py-4 min-w-[160px]">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">MRR</p>
              <p className="text-2xl font-extrabold mt-1">{empresas ? formatBRL(mrr) : "–"}</p>
            </div>
            {(["ISENTA", "TRIAL", "ATIVA", "AVISO", "RESTRITA", "SUSPENSA", "CORTADA"] as EstadoAcesso[]).map((est) => (
              <button
                key={est} type="button"
                onClick={() => setEstadoFiltro((prev) => (prev === est ? "" : est))}
                aria-pressed={estadoFiltro === est}
                className={`rounded-2xl border px-4 py-3 min-w-[90px] text-left transition-colors ${estadoFiltro === est ? "border-primary bg-accent" : "border-border bg-card hover:bg-muted"}`}
              >
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">{ESTADO_LABELS[est]}</p>
                <p className="text-xl font-extrabold mt-0.5">{empresas ? String(contadores[est]) : "–"}</p>
              </button>
            ))}
          </div>

          {/* Filtros */}
          <div className="flex flex-wrap gap-2 items-center">
            <Input
              aria-label="Buscar empresa"
              placeholder="Buscar por nome…"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className={`${inputCls} max-w-[260px]`}
            />
            {estadoFiltro && (
              <Button type="button" variant="outline" onClick={() => setEstadoFiltro("")} className="h-9 rounded-full px-3 text-xs">
                Limpar filtro: {ESTADO_LABELS[estadoFiltro]}
              </Button>
            )}
          </div>

          <SplitLayout>
            <div className="w-full min-w-0 flex-1">
              {empresas === null && !error ? (
                <p role="status" className="rounded-[14px] border border-border bg-card p-8 text-center text-sm text-slate-600">Carregando empresas…</p>
              ) : (
                <ListTable
                  label="Empresas — cobrança"
                  rows={empresasFiltradas}
                  rowKey={(e) => e.id}
                  columns={colsEmpresas}
                  panelOpen={panel !== null}
                  selectedKey={panel?.kind === "empresa" ? panel.empresa.id : null}
                  onRowClick={(e) => { setNotice(null); setPanel({ kind: "empresa", empresa: e }); }}
                />
              )}
            </div>
            {panel?.kind === "empresa" && (
              <AsidePanel title={panel.empresa.nome} subtitle="Detalhe de cobrança" onClose={() => setPanel(null)} widthClass="lg:w-[440px]">
                <EmpresaCobrancaDetail
                  empresa={panel.empresa}
                  onReavaliar={() => void reavaliar(panel.empresa)}
                  onReconciliar={() => void reconciliar(panel.empresa)}
                  onUpdated={(updated) => {
                    setEmpresas((prev) => prev ? prev.map((e) => e.id === updated.id ? updated : e) : prev);
                    setPanel({ kind: "empresa", empresa: updated });
                  }}
                  onNotice={setNotice}
                  onFailure={setFailure}
                />
              </AsidePanel>
            )}
          </SplitLayout>
        </div>
      )}

      {/* ABA MÓDULOS */}
      {tab === "modulos" && (
        <div role="tabpanel" aria-label="Módulos">
          <SplitLayout>
            <div className="w-full min-w-0 flex-1">
              {modulos === null && !error ? (
                <p role="status" className="rounded-[14px] border border-border bg-card p-8 text-center text-sm text-slate-600">Carregando módulos…</p>
              ) : (
                <ListTable
                  label="Módulos de cobrança"
                  rows={modulos ?? []}
                  rowKey={(m) => m.id}
                  columns={colsModulos}
                  panelOpen={panel !== null}
                  selectedKey={panel?.kind === "editar-modulo" || panel?.kind === "novo-preco" ? (panel as { modulo: Modulo }).modulo.id : null}
                />
              )}
            </div>
            {panel?.kind === "novo-modulo" && (
              <AsidePanel title="Novo módulo" subtitle="Cadastre nome, código e permissões vinculadas." onClose={() => setPanel(null)} widthClass="lg:w-[420px]">
                <ModuloForm
                  key={panel.n}
                  onCancel={() => setPanel(null)}
                  onSaved={(m) => { setNotice(`Módulo "${m.nome}" criado.`); setPanel(null); void loadModulos(); }}
                />
              </AsidePanel>
            )}
            {panel?.kind === "editar-modulo" && (
              <AsidePanel title={`Editar: ${panel.modulo.nome}`} onClose={() => setPanel(null)} widthClass="lg:w-[420px]">
                <ModuloForm
                  key={panel.modulo.id}
                  modulo={panel.modulo}
                  onCancel={() => setPanel(null)}
                  onSaved={(m) => { setNotice(`Módulo "${m.nome}" atualizado.`); setPanel(null); void loadModulos(); }}
                />
              </AsidePanel>
            )}
            {panel?.kind === "novo-preco" && (
              <AsidePanel title={`Novo preço — ${panel.modulo.nome}`} onClose={() => setPanel(null)} widthClass="lg:w-[380px]">
                <PrecoForm
                  modulo={panel.modulo}
                  onCancel={() => setPanel(null)}
                  onSaved={(m) => { setNotice(`Preço de ${m.nome} atualizado.`); setPanel(null); void loadModulos(); }}
                />
              </AsidePanel>
            )}
          </SplitLayout>
        </div>
      )}

      {/* ABA RÉGUA */}
      {tab === "regua" && (
        <div role="tabpanel" aria-label="Régua" className="space-y-4">
          <SplitLayout>
            <div className="w-full min-w-0 flex-1 space-y-4">
              <div className="rounded-2xl border border-border bg-card p-6">
                <h2 className="mb-4 text-sm font-extrabold uppercase tracking-wide text-slate-500">Régua global</h2>
                {regua === null && !error ? (
                  <p role="status" className="text-sm text-slate-600">Carregando régua…</p>
                ) : regua ? (
                  <ReguaForm
                    regua={regua}
                    onSaved={(r) => { setRegua(r); setNotice("Régua global salva."); }}
                    onFailure={setFailure}
                  />
                ) : null}
              </div>

              {/* Régua por empresa */}
              <div className="rounded-2xl border border-border bg-card p-6">
                <h2 className="mb-4 text-sm font-extrabold uppercase tracking-wide text-slate-500">Override por empresa</h2>
                {empresas === null ? (
                  <p role="status" className="text-sm text-slate-600">Carregando empresas…</p>
                ) : (
                  <ReguaEmpresaSelector
                    empresas={empresas}
                    onNotice={setNotice}
                    onFailure={setFailure}
                  />
                )}
              </div>
            </div>
            {/* Painel de empresa quando clicado na régua */}
            {panel?.kind === "empresa" && (
              <AsidePanel title={panel.empresa.nome} subtitle="Override de régua" onClose={() => setPanel(null)} widthClass="lg:w-[440px]">
                <EmpresaCobrancaDetail
                  empresa={panel.empresa}
                  onReavaliar={() => void reavaliar(panel.empresa)}
                  onReconciliar={() => void reconciliar(panel.empresa)}
                  onUpdated={(updated) => {
                    setEmpresas((prev) => prev ? prev.map((e) => e.id === updated.id ? updated : e) : prev);
                    setPanel({ kind: "empresa", empresa: updated });
                  }}
                  onNotice={setNotice}
                  onFailure={setFailure}
                />
              </AsidePanel>
            )}
          </SplitLayout>
        </div>
      )}
    </AppShell>
  );
}

// ── Sub-componentes ────────────────────────────────────────────────────────────

function EmpresaCobrancaDetail({
  empresa,
  onReavaliar,
  onReconciliar,
  onUpdated,
  onNotice,
  onFailure,
}: {
  empresa: EmpresaCobranca;
  onReavaliar: () => void;
  onReconciliar: () => void;
  onUpdated: (e: EmpresaCobranca) => void;
  onNotice: (m: string) => void;
  onFailure: (m: string) => void;
}) {
  const [regua, setRegua] = useState<ReguaOverride | null>(null);
  const [reguaLoading, setReguaLoading] = useState(false);
  const [showReguaForm, setShowReguaForm] = useState(false);

  // Trial
  const [trialFim, setTrialFim] = useState(empresa.trialFim ?? "");
  const [savingTrial, setSavingTrial] = useState(false);

  // Isenção
  const [isenta, setIsenta] = useState(empresa.isenta);
  const [motivoIsencao, setMotivoIsencao] = useState(empresa.motivoIsencao ?? "");
  const [savingIsencao, setSavingIsencao] = useState(false);

  const loadRegua = useCallback(async () => {
    setReguaLoading(true);
    try {
      setRegua(await cobrancaPlataformaService.getReguaEmpresa(empresa.id));
    } catch {
      setRegua({});
    } finally { setReguaLoading(false); }
  }, [empresa.id]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadRegua(); }, [loadRegua]);

  const salvarTrial = async () => {
    if (savingTrial || !trialFim) return;
    setSavingTrial(true);
    try {
      const updated = await cobrancaPlataformaService.estenderTrial(empresa.id, trialFim);
      onUpdated(updated);
      onNotice(`Trial de ${empresa.nome} estendido até ${new Date(trialFim).toLocaleDateString("pt-BR")}.`);
    } catch (e) {
      onFailure(errorMessage(e, "Não foi possível estender o trial."));
    } finally { setSavingTrial(false); }
  };

  const salvarIsencao = async () => {
    if (savingIsencao) return;
    setSavingIsencao(true);
    try {
      const updated = await cobrancaPlataformaService.setIsencao(empresa.id, isenta, isenta ? motivoIsencao : undefined);
      onUpdated(updated);
      onNotice(isenta ? `${empresa.nome} marcada como isenta.` : `Isenção de ${empresa.nome} removida.`);
    } catch (e) {
      onFailure(errorMessage(e, "Não foi possível salvar a isenção."));
    } finally { setSavingIsencao(false); }
  };

  const removerReguaOverride = async () => {
    try {
      await cobrancaPlataformaService.deleteReguaEmpresa(empresa.id);
      setRegua({});
      setShowReguaForm(false);
      onNotice("Override de régua removido.");
    } catch (e) {
      onFailure(errorMessage(e, "Não foi possível remover o override."));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Estado atual */}
      <div className="flex items-center gap-2">
        <span className="text-xs font-bold text-slate-500">Estado atual:</span>
        <EstadoBadge estado={empresa.estado} />
      </div>

      {/* Trial */}
      {(empresa.estado === "TRIAL" || empresa.trialFim) && (
        <div className="rounded-xl border border-border bg-background p-3 flex flex-col gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Trial</span>
          {empresa.trialFim && (
            <p className="text-xs text-slate-600">Fim do trial: <strong>{new Date(empresa.trialFim).toLocaleDateString("pt-BR")}</strong></p>
          )}
          <Field id="trial-fim" label="Estender até">
            {(aria) => (
              <Input
                {...aria}
                type="date"
                value={trialFim}
                onChange={(e) => setTrialFim(e.target.value)}
                className={inputCls}
              />
            )}
          </Field>
          <Button type="button" loading={savingTrial} disabled={!trialFim} onClick={() => void salvarTrial()} className="h-9 rounded-full text-sm font-bold">
            {savingTrial ? "Salvando…" : "Estender trial"}
          </Button>
        </div>
      )}

      {/* Isenção */}
      <div className="rounded-xl border border-border bg-background p-3 flex flex-col gap-2">
        <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Isenção</span>
        <ToggleRow label="Empresa isenta de cobrança" checked={isenta} onChange={setIsenta} disabled={savingIsencao} />
        {isenta && (
          <Field id="motivo-isencao" label="Motivo da isenção">
            {(aria) => (
              <Input
                {...aria}
                value={motivoIsencao}
                onChange={(e) => setMotivoIsencao(e.target.value)}
                placeholder="Descreva o motivo…"
                className={inputCls}
              />
            )}
          </Field>
        )}
        <Button type="button" loading={savingIsencao} onClick={() => void salvarIsencao()} className="h-9 rounded-full text-sm font-bold">
          {savingIsencao ? "Salvando…" : "Salvar isenção"}
        </Button>
      </div>

      {/* Régua override */}
      <div className="rounded-xl border border-border bg-background p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Override de régua</span>
          {regua && Object.keys(regua).length > 0 && (
            <Button type="button" variant="outline" onClick={() => void removerReguaOverride()} className="h-7 rounded-full px-2 text-xs font-bold border-red-200 text-red-700 hover:bg-red-50">
              Remover override
            </Button>
          )}
        </div>
        {reguaLoading ? (
          <p className="text-xs text-slate-500">Carregando régua…</p>
        ) : (
          <>
            {regua && Object.keys(regua).length > 0 && (
              <p className="text-xs text-slate-600">Override ativo: {Object.entries(regua).filter(([, v]) => v != null).map(([k, v]) => `${k}=${String(v)}`).join(", ")}</p>
            )}
            <Button type="button" variant="outline" onClick={() => setShowReguaForm((s) => !s)} className="h-8 rounded-full text-xs font-bold">
              {showReguaForm ? "Fechar formulário" : "Configurar override"}
            </Button>
            {showReguaForm && (
              <ReguaOverrideForm
                empresaId={empresa.id}
                regua={regua ?? {}}
                onSaved={(r) => { setRegua(r); setShowReguaForm(false); onNotice("Override de régua salvo."); }}
                onFailure={onFailure}
              />
            )}
          </>
        )}
      </div>

      {/* Ações */}
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onReavaliar} className="h-9 flex-1 rounded-full text-xs font-bold">
          <RefreshCw className="size-3" aria-hidden="true" /> Reavaliar
        </Button>
        <Button type="button" variant="outline" onClick={onReconciliar} className="h-9 flex-1 rounded-full text-xs font-bold">
          Reconciliar
        </Button>
      </div>
    </div>
  );
}

// ── Formulário de módulo ──────────────────────────────────────────────────────

function ModuloForm({
  modulo,
  onSaved,
  onCancel,
}: {
  modulo?: Modulo;
  onSaved: (m: Modulo) => void;
  onCancel: () => void;
}) {
  const [nome, setNome] = useState(modulo?.nome ?? "");
  const [code, setCode] = useState(modulo?.code ?? "");
  const [descricao, setDescricao] = useState(modulo?.descricao ?? "");
  const [permissionModules, setPermissionModules] = useState(modulo?.permission_modules ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const handleNome = (v: string) => {
    setNome(v);
    if (!modulo) setCode(slugify(v));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const errs: Record<string, string> = {};
    if (!nome.trim()) errs.nome = "Informe o nome.";
    if (!code.trim()) errs.code = "Informe o código.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const payload = { nome: nome.trim(), code: code.trim(), descricao: descricao.trim() || undefined, permission_modules: permissionModules.trim() || undefined };
      const result = modulo
        ? await cobrancaPlataformaService.updateModulo(modulo.id, payload)
        : await cobrancaPlataformaService.createModulo(payload);
      onSaved(result);
    } catch (err) {
      setErrors({ form: errorMessage(err, "Não foi possível salvar o módulo.") });
    } finally { setSaving(false); }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={modulo ? `Editar ${modulo.nome}` : "Novo módulo"} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-3">
        <Field id="mod-nome" label="Nome *" wide error={errors.nome}>
          {(aria) => <Input {...aria} value={nome} onChange={(e) => handleNome(e.target.value)} autoComplete="off" className={inputCls} />}
        </Field>
        <Field id="mod-code" label="Código (auto)" error={errors.code} hint="Snake_case, sem espaços.">
          {(aria) => <Input {...aria} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} className={inputCls} />}
        </Field>
        <Field id="mod-desc" label="Descrição" wide>
          {(aria) => <Input {...aria} value={descricao} onChange={(e) => setDescricao(e.target.value)} className={inputCls} />}
        </Field>
        <Field id="mod-perm" label="Módulos de permissão" wide hint="Separados por vírgula.">
          {(aria) => <Input {...aria} value={permissionModules} onChange={(e) => setPermissionModules(e.target.value)} placeholder="modulo.a, modulo.b" className={inputCls} />}
        </Field>
        {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      </div>
      <div className="flex gap-2">
        <Button type="submit" loading={saving} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : modulo ? "Salvar" : "Criar módulo"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
}

// ── Formulário de preço ───────────────────────────────────────────────────────

function PrecoForm({ modulo, onSaved, onCancel }: { modulo: Modulo; onSaved: (m: Modulo) => void; onCancel: () => void }) {
  const [valor, setValor] = useState(modulo.precoVigenteCentavos != null ? centavosToInput(modulo.precoVigenteCentavos) : "");
  const [motivo, setMotivo] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const errs: Record<string, string> = {};
    if (!valor) errs.valor = "Informe o valor.";
    if (!motivo.trim()) errs.motivo = "Motivo é obrigatório.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const result = await cobrancaPlataformaService.addPreco(modulo.id, {
        valorCentavos: inputToCentavos(valor),
        motivo: motivo.trim(),
      });
      onSaved(result);
    } catch (err) {
      setErrors({ form: errorMessage(err, "Não foi possível salvar o preço.") });
    } finally { setSaving(false); }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={`Novo preço para ${modulo.nome}`} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-1 gap-3">
        <Field id="preco-valor" label="Valor (R$) *" error={errors.valor} hint="Apenas números; dois últimos dígitos são centavos.">
          {(aria) => (
            <Input
              {...aria}
              inputMode="numeric"
              value={valor}
              onChange={(e) => setValor(maskBRL(e.target.value))}
              placeholder="0,00"
              className={inputCls}
            />
          )}
        </Field>
        <Field id="preco-motivo" label="Motivo *" error={errors.motivo}>
          {(aria) => <Input {...aria} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: reajuste anual 2026" className={inputCls} />}
        </Field>
        {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      </div>
      <div className="flex gap-2">
        <Button type="submit" loading={saving} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar preço"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
}

// ── Formulário de régua global ────────────────────────────────────────────────

function ReguaForm({ regua, onSaved, onFailure }: { regua: ReguaConfig; onSaved: (r: ReguaConfig) => void; onFailure: (m: string) => void }) {
  const [form, setForm] = useState<ReguaConfig & { motivo: string }>({ ...regua, motivo: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const setN = (key: keyof ReguaConfig) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: parseInt(e.target.value || "0", 10) }));

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (saving) return;
    const errs: Record<string, string> = {};
    if (!form.motivo.trim()) errs.motivo = "Motivo é obrigatório.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const result = await cobrancaPlataformaService.updateRegua(form);
      onSaved(result);
    } catch (e) {
      onFailure(errorMessage(e, "Não foi possível salvar a régua."));
    } finally { setSaving(false); }
  };

  const fields: Array<{ key: keyof ReguaConfig; label: string }> = [
    { key: "trial_days", label: "Dias de trial" },
    { key: "dias_aviso", label: "Dias → Aviso" },
    { key: "dias_restrita", label: "Dias → Restrita" },
    { key: "dias_suspensa", label: "Dias → Suspensa" },
    { key: "dias_cortada", label: "Dias → Cortada" },
    { key: "stale_hours", label: "Horas de stale" },
  ];

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label="Régua global" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        {fields.map(({ key, label }) => (
          <Field key={key} id={`regua-${key}`} label={label}>
            {(aria) => <Input {...aria} type="number" min={0} value={String(form[key])} onChange={setN(key)} className={inputCls} />}
          </Field>
        ))}
        <Field id="regua-motivo" label="Motivo *" wide error={errors.motivo}>
          {(aria) => <Input {...aria} value={form.motivo} onChange={(e) => setForm((f) => ({ ...f, motivo: e.target.value }))} placeholder="Descreva o motivo da alteração…" className={inputCls} />}
        </Field>
      </div>
      <Button type="submit" loading={saving} className="h-[42px] rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar régua global"}</Button>
    </form>
  );
}

// ── Seletor de empresa para override de régua ─────────────────────────────────

function ReguaEmpresaSelector({ empresas, onNotice, onFailure }: { empresas: EmpresaCobranca[]; onNotice: (m: string) => void; onFailure: (m: string) => void }) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [regua, setRegua] = useState<ReguaOverride | null>(null);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const selectEmpresa = async (id: number) => {
    setSelectedId(id);
    setLoading(true);
    setRegua(null);
    setShowForm(false);
    try {
      setRegua(await cobrancaPlataformaService.getReguaEmpresa(id));
    } catch {
      setRegua({});
    } finally { setLoading(false); }
  };

  const remover = async () => {
    if (!selectedId) return;
    try {
      await cobrancaPlataformaService.deleteReguaEmpresa(selectedId);
      setRegua({});
      setShowForm(false);
      onNotice("Override removido.");
    } catch (e) {
      onFailure(errorMessage(e, "Não foi possível remover o override."));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Field id="regua-empresa-select" label="Selecionar empresa">
        {(aria) => (
          <select
            {...aria}
            value={selectedId ?? ""}
            onChange={(e) => { const v = Number(e.target.value); if (v) void selectEmpresa(v); }}
            className={`${inputCls} w-full`}
          >
            <option value="">— Selecione —</option>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        )}
      </Field>
      {loading && <p className="text-xs text-slate-500">Carregando…</p>}
      {!loading && regua !== null && selectedId && (
        <>
          {Object.keys(regua).length > 0 ? (
            <p className="text-xs text-slate-600">Override: {Object.entries(regua).filter(([, v]) => v != null).map(([k, v]) => `${k}=${String(v)}`).join(", ")}</p>
          ) : (
            <p className="text-xs text-slate-500">Sem override para esta empresa.</p>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setShowForm((s) => !s)} className="h-8 rounded-full text-xs font-bold">
              {showForm ? "Fechar" : "Configurar override"}
            </Button>
            {Object.keys(regua).length > 0 && (
              <Button type="button" variant="outline" onClick={() => void remover()} className="h-8 rounded-full text-xs font-bold border-red-200 text-red-700 hover:bg-red-50">
                Remover
              </Button>
            )}
          </div>
          {showForm && (
            <ReguaOverrideForm
              empresaId={selectedId}
              regua={regua}
              onSaved={(r) => { setRegua(r); setShowForm(false); onNotice("Override salvo."); }}
              onFailure={onFailure}
            />
          )}
        </>
      )}
    </div>
  );
}

// ── Formulário de override de régua por empresa ────────────────────────────────

function ReguaOverrideForm({ empresaId, regua, onSaved, onFailure }: {
  empresaId: number;
  regua: ReguaOverride;
  onSaved: (r: ReguaOverride) => void;
  onFailure: (m: string) => void;
}) {
  const [form, setForm] = useState({ ...regua, motivo: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const setN = (key: keyof ReguaConfig) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value === "" ? undefined : parseInt(e.target.value, 10) }));

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (saving) return;
    const errs: Record<string, string> = {};
    if (!form.motivo?.trim()) errs.motivo = "Motivo é obrigatório.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const result = await cobrancaPlataformaService.setReguaEmpresa(empresaId, form as Parameters<typeof cobrancaPlataformaService.setReguaEmpresa>[1]);
      onSaved(result);
    } catch (e) {
      onFailure(errorMessage(e, "Não foi possível salvar o override."));
    } finally { setSaving(false); }
  };

  const overrideFields: Array<{ key: keyof ReguaConfig; label: string }> = [
    { key: "trial_days", label: "Dias de trial" },
    { key: "dias_aviso", label: "Dias → Aviso" },
    { key: "dias_restrita", label: "Dias → Restrita" },
    { key: "dias_suspensa", label: "Dias → Suspensa" },
    { key: "dias_cortada", label: "Dias → Cortada" },
    { key: "stale_hours", label: "Horas de stale" },
  ];

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label="Override de régua" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        {overrideFields.map(({ key, label }) => (
          <Field key={key} id={`ov-${empresaId}-${key}`} label={label} hint="Vazio = herda da régua global.">
            {(aria) => (
              <Input
                {...aria}
                type="number"
                min={0}
                value={form[key] != null ? String(form[key]) : ""}
                onChange={setN(key)}
                className={inputCls}
                placeholder="Herdado"
              />
            )}
          </Field>
        ))}
        <Field id={`ov-${empresaId}-motivo`} label="Motivo *" wide error={errors.motivo}>
          {(aria) => <Input {...aria} value={form.motivo ?? ""} onChange={(e) => setForm((f) => ({ ...f, motivo: e.target.value }))} placeholder="Motivo do override…" className={inputCls} />}
        </Field>
      </div>
      <Button type="submit" loading={saving} className="h-[42px] rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar override"}</Button>
    </form>
  );
}

