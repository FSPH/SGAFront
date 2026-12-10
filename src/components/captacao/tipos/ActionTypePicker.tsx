import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { captacaoService } from "@/services/captacaoService";
import { ACTION_TYPE_LIMITS as L, type ActionTypeDto } from "@/shared/captacaoTipoAcao";
import { errorMessage } from "../captacaoLogic";
import { FormField } from "../FormField";
import { MSG_NAME_DUPLICATE, MSG_NAME_REQUIRED, previewText, selectableTypes, toTypePayload, typeConflictOf, validateTypeName } from "./tiposLogic";
import { useActionTypes } from "./useActionTypes";

interface ActionTypePickerProps {
  /** Id do grupo (alvo do foco quando há erro). */
  id: string;
  /** Id do tipo escolhido ("" = nenhum). */
  value: string;
  error?: string;
  /** Tipo escolhido (ou criado agora em "+ Outro"). */
  onSelect: (type: ActionTypeDto) => void;
}

const NEW_NAME = "novo-tipo-nome";
const NEW_DESC = "novo-tipo-descricao";
const MSG_DUPLICATE_HERE = "Já existe um tipo com esse nome. Escolha-o na lista acima.";
const MSG_NAME_MISSING_HERE = "Dê um nome ao novo tipo.";
const chipBase = "h-[34px] rounded-full border-2 px-3.5 text-[13px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600";

/**
 * Escolha do tipo de ação da campanha: chips dos tipos ATIVOS (na edição, o tipo atual aparece mesmo inativo), a descrição do
 * escolhido e o atalho "+ Outro" que cria um tipo novo ali mesmo e já o seleciona.
 */
export const ActionTypePicker: React.FC<ActionTypePickerProps> = ({ id, value, error, onSelect }) => {
  const { types, loading, error: loadError, reload, add } = useActionTypes();
  const [creating, setCreating] = useState(false);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedId = value ? Number(value) : null;
  const options = selectableTypes(types, selectedId);
  const selected = types.find((t) => t.id === selectedId) ?? null;

  const closeCreate = () => { setCreating(false); setNome(""); setDescricao(""); setCreateError(null); };

  const submit = async () => {
    if (saving) return;
    const problem = validateTypeName(nome, types);
    if (problem) {
      setCreateError(problem === MSG_NAME_REQUIRED ? MSG_NAME_MISSING_HERE : problem === MSG_NAME_DUPLICATE ? MSG_DUPLICATE_HERE : problem);
      return;
    }
    setSaving(true);
    setCreateError(null);
    try {
      const made = await captacaoService.createActionType(toTypePayload(nome, descricao));
      add(made);
      onSelect(made);
      setCreated(`Tipo “${made.nome}” criado e selecionado.`);
      closeCreate();
    } catch (e) {
      setCreateError(typeConflictOf(e) ? MSG_DUPLICATE_HERE : errorMessage(e, "Não foi possível criar o tipo."));
    } finally {
      setSaving(false);
    }
  };

  const choose = (t: ActionTypeDto) => { setCreated(null); onSelect(t); };

  return (
    <div className="space-y-2.5">
      <div id={id} tabIndex={-1} role="radiogroup" aria-label="Tipo de ação" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : undefined}
        className="flex flex-wrap items-center gap-2 outline-none">
        {loading && <span className="text-xs text-slate-600">Carregando tipos…</span>}
        {options.map((t) => {
          const on = t.id === selectedId;
          return (
            <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => choose(t)}
              className={`${chipBase} ${on ? "border-[#2563EB] bg-[#EAF1FF] text-[#1D4ED8]" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}>
              {t.nome}{!t.ativo && <span className="ml-1 text-[11px] font-semibold">(inativo)</span>}
            </button>
          );
        })}
        <button type="button" aria-expanded={creating} onClick={() => { setCreated(null); setCreating(true); }}
          className={`${chipBase} border-dashed border-[#93C5FD] bg-white text-[#1D4ED8] hover:bg-[#F5F8FF]`}>
          <Plus className="mr-1 inline size-3.5" aria-hidden="true" />Outro
        </button>
      </div>

      {loadError && (
        <p role="alert" className="text-xs font-bold text-red-700">
          {loadError} <button type="button" className="underline" onClick={() => void reload()}>Tentar de novo</button>
        </p>
      )}
      {selected?.descricao && (
        <p className="rounded-lg border-l-4 border-primary bg-[#EFF6FF] px-3 py-2 text-[12.5px] text-slate-700">{previewText(selected.nome, selected.descricao)}</p>
      )}
      {created && (
        <p role="status" className="flex items-start gap-2 text-xs font-bold text-green-800">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {created}
        </p>
      )}
      {error && <p id={`${id}-err`} className="text-[11px] font-bold text-red-700">{error}</p>}

      {creating && (
        <section aria-label="Criar novo tipo de ação" className="space-y-3 rounded-xl border-2 border-dashed border-[#93C5FD] bg-[#F5F8FF] p-3.5">
          <strong className="block text-sm">Criar novo tipo de ação</strong>
          <FormField id={NEW_NAME} label="Nome do tipo *">
            {(aria) => (
              <Input {...aria} value={nome} maxLength={L.nome.max} autoComplete="off" aria-required="true" className="h-11 rounded-xl border-slate-200 bg-white font-semibold"
                onChange={(e) => { setNome(e.target.value); setCreateError(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void submit(); } }} />
            )}
          </FormField>
          <FormField id={NEW_DESC} label="Para que serve (opcional)" counter={`${descricao.length}/${L.descricao}`}>
            {(aria) => <Textarea {...aria} value={descricao} maxLength={L.descricao} rows={2} className="rounded-xl border-slate-200 bg-white" onChange={(e) => setDescricao(e.target.value)} />}
          </FormField>
          {createError && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[12.5px] font-bold text-amber-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {createError}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={closeCreate} className="h-10 rounded-full px-5 font-bold">Cancelar</Button>
            <Button type="button" disabled={saving} aria-busy={saving || undefined} onClick={() => void submit()} className="h-10 rounded-full px-5 font-bold">
              {saving ? "Criando…" : "Criar e selecionar"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
};
