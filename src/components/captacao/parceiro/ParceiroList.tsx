import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Building2, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { useAlert } from "@/hooks/useAlert";
import { maskCNPJ } from "@/lib/masks";
import { captacaoService } from "@/services/captacaoService";
import { PARTNER_SEARCH_MIN, type PartnerDto, type PartnerListResponse } from "@/shared/captacaoParceiro";
import { errorMessage } from "../captacaoLogic";
import { ParceiroForm } from "./ParceiroForm";
import { campaignCountText, partnerPlace, removeCopy } from "./parceiroLogic";

type ActiveFilter = "" | "true" | "false";

const PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 300;
/** "Parceiros": cadastro de empresas, escolas e órgãos usados nas campanhas. Lista paginada com busca e filtro de situação; criar, editar, reativar e inativar/excluir. */
export const ParceiroList: React.FC = () => {
  const [data, setData] = useState<PartnerListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<PartnerDto | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  /** Número da consulta vigente: resposta de consulta anterior é descartada. */
  const reqId = useRef(0);
  const { confirm, showAlert, alertModal } = useAlert();

  // Busca só vai ao servidor com 2+ caracteres e depois de uma pausa na digitação.
  useEffect(() => {
    const t = setTimeout(() => {
      const q = search.trim();
      setDebouncedSearch(q.length >= PARTNER_SEARCH_MIN ? q : "");
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    const req = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await captacaoService.listParceiros({
        q: debouncedSearch || undefined, active: activeFilter === "" ? undefined : activeFilter === "true", page, limit: PAGE_SIZE,
      });
      if (req === reqId.current) setData(res);
    } catch (e) {
      if (req === reqId.current) setError(errorMessage(e, "Não foi possível carregar os parceiros."));
    } finally {
      if (req === reqId.current) setLoading(false);
    }
  }, [debouncedSearch, activeFilter, page]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar/trocar filtro (padrão do projeto)
  useEffect(() => { void load(); }, [load]);

  const items = useMemo(() => data?.items ?? [], [data]);
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const hasFilters = !!(debouncedSearch || activeFilter);
  const clearFilters = () => { setSearch(""); setDebouncedSearch(""); setActiveFilter(""); setPage(1); };

  const done = (title: string, description: string) => { showAlert({ title, description, type: "success" }); void load(); };
  const failed = (e: unknown) => showAlert({ title: "Não foi possível concluir", description: errorMessage(e), type: "error" });

  const reactivate = async (p: PartnerDto) => {
    setBusyId(p.id);
    try {
      await captacaoService.updateParceiro(p.id, { active: true });
      done("Parceiro reativado", `"${p.name}" voltou a aparecer na escolha de campanhas.`);
    } catch (e) {
      failed(e);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (p: PartnerDto) => {
    const copy = removeCopy(p);
    setBusyId(p.id);
    try {
      await captacaoService.deleteParceiro(p.id);
      done(copy.inactivate ? "Parceiro inativado" : "Parceiro excluído", copy.inactivate ? `"${p.name}" foi inativado.` : `"${p.name}" foi excluído.`);
    } catch (e) {
      failed(e);
    } finally {
      setBusyId(null);
    }
  };

  const askRemove = (p: PartnerDto) => {
    const copy = removeCopy(p);
    confirm(copy.title, copy.text, () => void remove(p), copy.confirmLabel, "Cancelar");
  };

  /** Painel lateral: cadastro novo (`creating`) ou edição (`editing`). */
  const panelOpen = creating || editing !== null;
  const closePanel = () => { setCreating(false); setEditing(null); };
  const GRID = "lg:grid lg:grid-cols-[1.6fr_0.9fr_1.2fr_0.8fr_1.8fr] lg:gap-2.5";
  const small = "h-[30px] rounded-[10px] px-3 text-xs font-bold";

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button type="button" onClick={() => { setEditing(null); setCreating(true); }} className="h-[42px] rounded-[10px] px-5 text-sm font-bold">
          <Plus aria-hidden="true" /> Novo parceiro
        </Button>
      </div>

      <div role="search" aria-label="Filtrar parceiros" className="flex flex-wrap items-center gap-2.5">
        <label htmlFor="parc-f-q" className="sr-only">Buscar por nome</label>
        <input id="parc-f-q" type="search" className="h-10 w-full rounded-full border border-input bg-white px-4 text-[13px] sm:w-80" value={search} placeholder="Buscar por nome"
          onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <label htmlFor="parc-f-active" className="sr-only">Situação</label>
        <select id="parc-f-active" className="h-10 rounded-full border border-input bg-white px-3.5 text-[13px] font-bold" value={activeFilter} onChange={(e) => { setActiveFilter(e.target.value as ActiveFilter); setPage(1); }}>
          <option value="">Todos</option>
          <option value="true">Ativos</option>
          <option value="false">Inativos</option>
        </select>
        {hasFilters && <Button type="button" variant="ghost" className="h-10 rounded-full font-bold text-secondary-foreground" onClick={clearFilters}>Limpar filtros</Button>}
      </div>

      <div className="flex flex-col items-start gap-4 lg:flex-row">
        <div className="w-full min-w-0 flex-1">
          <AsyncBlock loading={loading && !data} error={error} onRetry={() => void load()} skeletonClassName="h-40">
            {data && items.length === 0 ? (
              hasFilters ? (
                <div className="rounded-[14px] border border-dashed border-border bg-card p-8 text-center text-sm text-slate-600">
                  Nenhum parceiro para os filtros selecionados.
                </div>
              ) : (
                <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
                  <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent">
                    <Building2 className="size-8 text-primary" aria-hidden="true" />
                  </div>
                  <h4 className="mb-2 text-xl font-extrabold">Nenhum parceiro ainda</h4>
                  <p className="mb-6 text-sm text-slate-600">Cadastre o parceiro uma vez e escolha-o nas campanhas com local de parceiro ou público fechado.</p>
                  <Button type="button" onClick={() => setCreating(true)} className="h-11 rounded-[10px] px-5 font-bold">
                    <Plus aria-hidden="true" /> Cadastrar primeiro parceiro
                  </Button>
                </div>
              )
            ) : data ? (
              <section aria-label="Tabela de parceiros" className={`rounded-[14px] border border-border bg-card px-4 pb-2.5 pt-1.5 ${loading ? "opacity-60" : ""}`} aria-busy={loading || undefined}>
                <div aria-hidden="true" className={`hidden py-3 text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500 ${GRID}`}>
                  <span>Parceiro</span><span>Cidade</span><span>Coordenador(a)</span><span>Situação</span><span className="text-center">Ações</span>
                </div>
                <ul aria-label="Parceiros" className="flex flex-col">
                  {items.map((p) => (
                    <li key={p.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border-t border-slate-100 px-1.5 py-3 first:border-t-0 ${GRID} ${editing?.id === p.id ? "bg-accent/50" : ""}`}>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <strong className="break-words text-sm">{p.name}</strong>
                        {p.cnpj && <span className="font-mono text-xs text-slate-600">{maskCNPJ(p.cnpj)}</span>}
                        <span className="text-xs font-bold text-slate-600">{campaignCountText(p.campaignCount)}</span>
                      </span>
                      <span className="text-[13px] text-slate-700"><span className="sr-only">Cidade </span>{partnerPlace(p) || "–"}</span>
                      <span className="flex min-w-0 flex-col gap-px">
                        <span className="break-words text-[13px] font-semibold"><span className="sr-only">Coordenador(a) </span>{p.coordinatorName || "–"}</span>
                        {p.coordinatorPhone && <span className="text-xs text-slate-600">{p.coordinatorPhone}</span>}
                        {p.coordinatorEmail && <span className="break-all text-xs text-slate-600">{p.coordinatorEmail}</span>}
                      </span>
                      <span className="flex items-center gap-1.5 text-[13px] font-bold">
                        <span aria-hidden="true" className={`size-2 rounded-full ${p.active ? "bg-green-600" : "bg-slate-400"}`} />
                        {p.active ? "Ativo" : "Inativo"}
                      </span>
                      <span className="flex flex-wrap items-center justify-center gap-1.5">
                        <Button type="button" variant="outline" disabled={busyId === p.id} onClick={() => { setCreating(false); setEditing(p); }} aria-label={`Editar parceiro ${p.name}`}
                          className={`${small} border-primary bg-accent text-secondary-foreground hover:bg-accent/70`}>
                          Editar
                        </Button>
                        {!p.active && (
                          <Button type="button" variant="outline" disabled={busyId === p.id} onClick={() => void reactivate(p)} aria-label={`Reativar parceiro ${p.name}`} className={`${small} border-green-300 text-green-800`}>
                            Reativar
                          </Button>
                        )}
                        {(p.active || p.campaignCount === 0) && (
                          <Button type="button" variant="outline" disabled={busyId === p.id} onClick={() => askRemove(p)}
                            aria-label={`${removeCopy(p).inactivate ? "Inativar" : "Excluir"} parceiro ${p.name}`}
                            className={`${small} ${removeCopy(p).inactivate ? "border-amber-300 text-amber-800" : "border-red-300 text-destructive"}`}>
                            {removeCopy(p).inactivate ? "Inativar" : "Excluir"}
                          </Button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>

                {totalPages > 1 && (
                  <nav aria-label="Paginação dos parceiros" className="flex items-center justify-end gap-2 pt-3">
                    <span className="mr-auto text-xs font-bold text-slate-700" aria-live="polite">Página {data.page} de {totalPages}</span>
                    <Button type="button" variant="outline" className="h-8 rounded-[10px] px-3 text-[12.5px] font-bold" disabled={page <= 1 || loading} onClick={() => setPage((n) => n - 1)}>
                      <ChevronLeft aria-hidden="true" /> Anterior
                    </Button>
                    <Button type="button" variant="outline" className="h-8 rounded-[10px] px-3 text-[12.5px] font-bold" disabled={page >= totalPages || loading} onClick={() => setPage((n) => n + 1)}>
                      Próxima <ChevronRight aria-hidden="true" />
                    </Button>
                  </nav>
                )}
              </section>
            ) : null}
          </AsyncBlock>
        </div>

        {panelOpen && (
          <aside aria-label={editing ? "Editar parceiro" : "Novo parceiro"} className="flex w-full flex-none flex-col gap-3.5 rounded-2xl border border-border bg-card p-[22px] lg:w-[420px]">
            <div className="flex items-start gap-2.5">
              <div className="flex flex-1 flex-col gap-1">
                <strong className="text-[17px]">{editing ? "Editar parceiro" : "Novo parceiro"}</strong>
                <span className="text-[12.5px] text-muted-foreground">
                  {editing ? "As alterações valem para as campanhas que já usam este parceiro." : "Só o nome é obrigatório. O parceiro fica disponível para esta e para as próximas campanhas."}
                </span>
              </div>
              <button type="button" aria-label="Recolher painel" onClick={closePanel} className="flex size-[34px] flex-none items-center justify-center rounded-full bg-background">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <ParceiroForm key={editing?.id ?? "novo"} partner={editing} onCancel={closePanel}
              onSaved={(p) => { const wasEditing = editing !== null; closePanel(); done(wasEditing ? "Parceiro atualizado" : "Parceiro cadastrado", wasEditing ? `"${p.name}" foi atualizado.` : `"${p.name}" já pode ser escolhido nas campanhas.`); }} />
          </aside>
        )}
      </div>
      {alertModal}
    </div>
  );
};
