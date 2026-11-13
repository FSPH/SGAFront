import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Building2, ChevronLeft, ChevronRight, Mail, MapPin, Pencil, Phone, Plus, Power, Search, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { useAlert } from "@/hooks/useAlert";
import { maskCNPJ } from "@/lib/masks";
import { captacaoService } from "@/services/captacaoService";
import { PARTNER_SEARCH_MIN, type PartnerDto, type PartnerListResponse } from "@/shared/captacaoParceiro";
import { badge } from "../AgendaStatusBadge";
import { errorMessage } from "../captacaoLogic";
import { fieldCls, smallLabelCls } from "../fieldStyles";
import { ParceiroCreateDialog } from "./ParceiroCreateDialog";
import { ParceiroForm } from "./ParceiroForm";
import { campaignCountText, partnerPlace, removeCopy } from "./parceiroLogic";

type ActiveFilter = "" | "true" | "false";

const PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 300;
const primaryBtn =
  "flex items-center gap-2 px-4 py-2 min-h-[44px] bg-gradient-to-r from-emerald-600 to-teal-700 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 active:scale-95 transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Parceiros de Captação</h3>
          <p className="text-xs text-slate-600 font-medium mt-0.5">
            Empresas, escolas e órgãos que recebem coletas ou participam de campanhas. {data ? `${data.total} parceiro${data.total !== 1 ? "s" : ""}.` : ""}
          </p>
        </div>
        <button type="button" onClick={() => setCreating(true)} className={primaryBtn}>
          <Plus className="w-4 h-4" aria-hidden="true" /> Novo parceiro
        </button>
      </div>

      <div role="search" aria-label="Filtrar parceiros" className="flex flex-wrap items-end gap-3 bg-white/70 backdrop-blur-md p-3 rounded-2xl border border-slate-200/50 shadow-sm">
        <div className="w-full sm:w-64">
          <label htmlFor="parc-f-q" className={smallLabelCls}>Buscar por nome</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input id="parc-f-q" type="search" className={`${fieldCls} pl-8`} value={search} placeholder={`Mín. ${PARTNER_SEARCH_MIN} letras`}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
        </div>
        <div className="w-40">
          <label htmlFor="parc-f-active" className={smallLabelCls}>Situação</label>
          <select id="parc-f-active" className={fieldCls} value={activeFilter} onChange={(e) => { setActiveFilter(e.target.value as ActiveFilter); setPage(1); }}>
            <option value="">Todos</option>
            <option value="true">Ativos</option>
            <option value="false">Inativos</option>
          </select>
        </div>
        {hasFilters && <Button type="button" variant="ghost" className="min-h-[44px] sm:min-h-9" onClick={clearFilters}>Limpar filtros</Button>}
      </div>

      <AsyncBlock loading={loading && !data} error={error} onRetry={() => void load()} skeletonClassName="h-40">
        {data && items.length === 0 ? (
          hasFilters ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-8 text-center text-sm text-slate-600">
              Nenhum parceiro para os filtros selecionados.
            </div>
          ) : (
            <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-emerald-200/60 p-12 text-center">
              <div className="w-20 h-20 mx-auto rounded-full bg-emerald-100 flex items-center justify-center mb-4">
                <Building2 className="w-10 h-10 text-emerald-700" aria-hidden="true" />
              </div>
              <h4 className="text-xl font-black text-slate-800 mb-2">Nenhum parceiro ainda</h4>
              <p className="text-slate-600 text-sm font-medium mb-6">Cadastre o parceiro uma vez e escolha-o nas campanhas com local de parceiro ou público fechado.</p>
              <button type="button" onClick={() => setCreating(true)} className={`${primaryBtn} mx-auto`}>
                <Plus className="w-4 h-4" aria-hidden="true" /> Cadastrar primeiro parceiro
              </button>
            </div>
          )
        ) : data ? (
          <div className={`space-y-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading || undefined}>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Parceiros">
              {items.map((p) => (
                <li key={p.id} className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-5 hover:shadow-md transition-all flex flex-col justify-between gap-4">
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-black text-slate-800 text-sm sm:text-base leading-tight break-words">{p.name}</h4>
                        {p.cnpj && <p className="text-xs font-mono text-slate-600">{maskCNPJ(p.cnpj)}</p>}
                      </div>
                      <span className={`${badge} ${p.active ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-slate-100 text-slate-700 border-slate-200"}`}>
                        {p.active ? "Ativo" : "Inativo"}
                      </span>
                    </div>
                    <dl className="space-y-1 text-xs text-slate-700">
                      {partnerPlace(p) && (
                        <div className="flex items-center gap-1.5"><dt className="sr-only">Cidade</dt><MapPin className="w-3.5 h-3.5 shrink-0 text-slate-500" aria-hidden="true" /><dd>{partnerPlace(p)}</dd></div>
                      )}
                      {p.coordinatorName && (
                        <div className="flex items-center gap-1.5"><dt className="sr-only">Coordenador(a)</dt><User className="w-3.5 h-3.5 shrink-0 text-slate-500" aria-hidden="true" /><dd className="break-words">{p.coordinatorName}</dd></div>
                      )}
                      {p.coordinatorEmail && (
                        <div className="flex items-center gap-1.5"><dt className="sr-only">E-mail</dt><Mail className="w-3.5 h-3.5 shrink-0 text-slate-500" aria-hidden="true" /><dd className="break-all">{p.coordinatorEmail}</dd></div>
                      )}
                      {p.coordinatorPhone && (
                        <div className="flex items-center gap-1.5"><dt className="sr-only">Telefone</dt><Phone className="w-3.5 h-3.5 shrink-0 text-slate-500" aria-hidden="true" /><dd>{p.coordinatorPhone}</dd></div>
                      )}
                    </dl>
                    <p className="text-xs font-bold text-slate-600">{campaignCountText(p.campaignCount)}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100/80">
                    {!p.active && (
                      <Button type="button" size="sm" variant="outline" className="min-h-[44px] sm:min-h-8" disabled={busyId === p.id} onClick={() => void reactivate(p)} aria-label={`Reativar parceiro ${p.name}`}>
                        <Power aria-hidden="true" /> Reativar
                      </Button>
                    )}
                    {(p.active || p.campaignCount === 0) && (
                      <Button type="button" size="sm" variant="destructive" className="min-h-[44px] sm:min-h-8" disabled={busyId === p.id} onClick={() => askRemove(p)}
                        aria-label={`${removeCopy(p).inactivate ? "Inativar" : "Excluir"} parceiro ${p.name}`}>
                        <Trash2 aria-hidden="true" /> {removeCopy(p).inactivate ? "Inativar" : "Excluir"}
                      </Button>
                    )}
                    <Button type="button" size="sm" className="min-h-[44px] sm:min-h-8" disabled={busyId === p.id} onClick={() => setEditing(p)} aria-label={`Editar parceiro ${p.name}`}>
                      <Pencil aria-hidden="true" /> Editar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>

            {totalPages > 1 && (
              <nav aria-label="Paginação dos parceiros" className="flex items-center justify-center gap-3">
                <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" disabled={page <= 1 || loading} onClick={() => setPage((n) => n - 1)}>
                  <ChevronLeft aria-hidden="true" /> Anterior
                </Button>
                <span className="text-sm font-bold text-slate-700" aria-live="polite">Página {data.page} de {totalPages}</span>
                <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" disabled={page >= totalPages || loading} onClick={() => setPage((n) => n + 1)}>
                  Próxima <ChevronRight aria-hidden="true" />
                </Button>
              </nav>
            )}
          </div>
        ) : null}
      </AsyncBlock>

      <ParceiroCreateDialog open={creating} onClose={() => setCreating(false)}
        onCreated={(p) => { setCreating(false); done("Parceiro cadastrado", `"${p.name}" já pode ser escolhido nas campanhas.`); }} />

      <Dialog open={editing !== null} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        <DialogContent className="w-[94vw] sm:w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 gap-4 custom-scrollbar" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="font-black text-slate-800">Editar parceiro</DialogTitle>
            <DialogDescription>As alterações valem para as campanhas que já usam este parceiro.</DialogDescription>
          </DialogHeader>
          {editing && (
            <ParceiroForm partner={editing} onCancel={() => setEditing(null)}
              onSaved={(p) => { setEditing(null); done("Parceiro atualizado", `"${p.name}" foi atualizado.`); }} />
          )}
        </DialogContent>
      </Dialog>
      {alertModal}
    </div>
  );
};
