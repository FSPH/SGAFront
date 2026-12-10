import React, { useMemo, useState } from "react";
import { Plus, Tag, X, Info } from "lucide-react";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { Button } from "@/components/ui/button";
import { useAlert } from "@/hooks/useAlert";
import { captacaoService } from "@/services/captacaoService";
import type { ActionTypeDto } from "@/shared/captacaoTipoAcao";
import { errorMessage } from "../captacaoLogic";
import { TipoAcaoDeleteDialog } from "./TipoAcaoDeleteDialog";
import { TipoAcaoForm } from "./TipoAcaoForm";
import { typeInUseCount, usageText } from "./tiposLogic";
import { useActionTypes } from "./useActionTypes";

/** Painel lateral: novo tipo ou edição. `session` renova o formulário a cada abertura (mantém o "Tipo salvo." depois de criar). */
type Panel = { type: ActionTypeDto | null; session: number } | null;

const small = "h-[30px] rounded-full px-3 text-xs font-bold";
const WIDE = "lg:grid lg:grid-cols-[1.4fr_2fr_0.9fr_0.8fr_1.6fr] lg:gap-3";
const NARROW = "lg:grid lg:grid-cols-[1.6fr_1fr_0.9fr] lg:gap-3";

/** "Tipos de ação": cadastro das categorias das campanhas. Tabela com painel lateral (criar/editar), ativar/desativar e excluir (só sem uso). */
export const TipoAcaoList: React.FC = () => {
  const { types, loading, error, reload } = useActionTypes();
  const [panel, setPanel] = useState<Panel>(null);
  const [toDelete, setToDelete] = useState<ActionTypeDto | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState(0);
  const { showAlert, alertModal } = useAlert();

  const open = (type: ActionTypeDto | null) => { setSession((n) => n + 1); setPanel({ type, session: session + 1 }); };
  const failed = (e: unknown) => showAlert({ title: "Não foi possível concluir", description: errorMessage(e), type: "error" });
  const sorted = useMemo(() => [...types].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [types]);
  const grid = panel ? NARROW : WIDE;

  const setActive = async (t: ActionTypeDto, ativo: boolean) => {
    setBusyId(t.id);
    setNotice(null);
    try {
      await captacaoService.updateActionType(t.id, { ativo });
      setNotice(ativo ? `O tipo ${t.nome} foi ativado.` : `O tipo ${t.nome} foi desativado.`);
      await reload();
    } catch (e) {
      failed(e);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (t: ActionTypeDto) => {
    setToDelete(null);
    setBusyId(t.id);
    setNotice(null);
    try {
      await captacaoService.deleteActionType(t.id);
      if (panel?.type?.id === t.id) setPanel(null);
      setNotice(`O tipo ${t.nome} foi excluído.`);
      await reload();
    } catch (e) {
      // Outra pessoa passou a usar o tipo desde que a lista carregou: recarrega e mostra o diálogo "em uso".
      const used = typeInUseCount(e);
      if (used !== null) {
        await reload();
        setToDelete({ ...t, campaignCount: Math.max(used, 1) });
      } else {
        failed(e);
      }
    } finally {
      setBusyId(null);
    }
  };

  const deactivateFromDialog = (t: ActionTypeDto) => { setToDelete(null); void setActive(t, false); };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button type="button" onClick={() => open(null)} className="h-[42px] rounded-full px-5 text-sm font-bold">
          <Plus aria-hidden="true" /> Novo tipo
        </Button>
      </div>

      <p role="note" className="flex items-start gap-2.5 rounded-xl border-l-4 border-[#2563EB] bg-[#EFF6FF] px-4 py-3 text-[13px] text-slate-800">
        <Info className="mt-0.5 size-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
        <span>
          Os tipos ativos aparecem como opção ao criar ou editar uma campanha. <strong>Desativar</strong> tira o tipo das opções sem mexer nas campanhas que já o usam.{" "}
          <strong>Excluir</strong> só é possível para tipos que nenhuma campanha usa.
        </span>
      </p>
      {notice && <p role="status" className="text-xs font-bold text-green-800">{notice}</p>}

      <div className="flex flex-col items-start gap-4 lg:flex-row">
        <div className="w-full min-w-0 flex-1">
          <AsyncBlock loading={loading && types.length === 0} error={error} onRetry={() => void reload()} skeletonClassName="h-40">
            {types.length === 0 && !loading ? (
              <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
                <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent">
                  <Tag className="size-8 text-primary" aria-hidden="true" />
                </div>
                <h4 className="mb-2 text-xl font-extrabold">Nenhum tipo de ação ainda</h4>
                <p className="mb-6 text-sm text-slate-600">Crie um tipo para classificar as campanhas.</p>
                <Button type="button" onClick={() => open(null)} className="h-11 rounded-full px-5 font-bold"><Plus aria-hidden="true" /> Criar primeiro tipo</Button>
              </div>
            ) : (
              <section aria-label="Tabela de tipos de ação" aria-busy={loading || undefined} className={`rounded-[14px] border border-border bg-card px-4 pb-2.5 pt-1.5 ${loading ? "opacity-60" : ""}`}>
                <div aria-hidden="true" className={`hidden py-3 text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500 ${grid}`}>
                  <span>Tipo de ação</span>
                  {!panel && <span>Para que serve</span>}
                  <span>Campanhas</span><span>Situação</span>
                  {!panel && <span className="text-center">Ações</span>}
                </div>
                <ul aria-label="Tipos de ação" className="flex flex-col">
                  {sorted.map((t) => (
                    <li key={t.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border-t border-slate-100 px-1.5 py-3 first:border-t-0 ${grid} ${panel?.type?.id === t.id ? "bg-accent/50" : ""}`}>
                      <button type="button" onClick={() => open(t)} className="min-w-0 break-words text-left text-sm font-extrabold hover:underline" aria-label={`Abrir tipo ${t.nome}`}>{t.nome}</button>
                      {!panel && <span className="truncate text-[13px] text-slate-600" title={t.descricao ?? undefined}><span className="sr-only">Para que serve </span>{t.descricao || "–"}</span>}
                      <span className="text-[13px] font-semibold text-slate-700"><span className="sr-only">Campanhas </span>{usageText(t.campaignCount)}</span>
                      <span>
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${t.ativo ? "bg-[#DCFCE7] text-[#166534]" : "bg-slate-100 text-slate-600"}`}>{t.ativo ? "Ativo" : "Inativo"}</span>
                      </span>
                      {!panel && (
                        <span className="flex flex-wrap items-center justify-center gap-1.5">
                          <Button type="button" variant="outline" disabled={busyId === t.id} onClick={() => open(t)} aria-label={`Editar tipo ${t.nome}`}
                            className={`${small} border-primary bg-accent text-secondary-foreground hover:bg-accent/70`}>Editar</Button>
                          <Button type="button" variant="outline" disabled={busyId === t.id} onClick={() => void setActive(t, !t.ativo)} aria-label={`${t.ativo ? "Desativar" : "Ativar"} tipo ${t.nome}`}
                            className={`${small} ${t.ativo ? "border-amber-300 text-amber-800" : "border-green-300 text-green-800"}`}>{t.ativo ? "Desativar" : "Ativar"}</Button>
                          <Button type="button" variant="outline" disabled={busyId === t.id} onClick={() => setToDelete(t)} aria-label={`Excluir tipo ${t.nome}`}
                            className={`${small} border-red-300 text-destructive`}>Excluir</Button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </AsyncBlock>
        </div>

        {panel && (
          <aside aria-label={panel.type ? "Editar tipo de ação" : "Novo tipo de ação"} className="flex w-full flex-none flex-col gap-3.5 rounded-2xl border border-border bg-card p-[22px] lg:w-[400px]">
            <div className="flex items-start gap-2.5">
              <div className="flex flex-1 flex-col gap-1">
                <strong className="text-[17px]">{panel.type ? "Editar tipo de ação" : "Novo tipo de ação"}</strong>
                <span className="text-[12.5px] text-muted-foreground">O nome aparece como opção nas campanhas. A descrição ajuda a equipe a escolher o tipo certo.</span>
              </div>
              <button type="button" aria-label="Fechar painel" onClick={() => setPanel(null)} className="flex size-[34px] flex-none items-center justify-center rounded-full bg-background">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <TipoAcaoForm key={panel.session} type={panel.type} allTypes={types} onSaved={(saved) => { setPanel((p) => (p ? { ...p, type: saved } : p)); void reload(); }} onCancel={() => setPanel(null)} />
          </aside>
        )}
      </div>

      <TipoAcaoDeleteDialog type={toDelete} onClose={() => setToDelete(null)} onDelete={(t) => void remove(t)} onDeactivate={deactivateFromDialog} />
      {alertModal}
    </div>
  );
};
