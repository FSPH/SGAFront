import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { captacaoService } from "@/services/captacaoService";
import { ACTION_TYPE_LIMITS as L, type ActionTypeDto } from "@/shared/captacaoTipoAcao";
import { errorMessage } from "../captacaoLogic";
import { FormField } from "../FormField";
import { MSG_NAME_DUPLICATE, previewText, toTypePayload, typeConflictOf, usageText, validateTypeName } from "./tiposLogic";

interface TipoAcaoFormProps {
  /** Tipo em edição; `null` = novo. */
  type: ActionTypeDto | null;
  /** Todos os tipos já cadastrados (detecta nome repetido antes de ir ao servidor). */
  allTypes: readonly ActionTypeDto[];
  /** Tipo gravado (criado ou atualizado). O painel continua aberto, com o aviso "Tipo salvo.". */
  onSaved: (type: ActionTypeDto) => void;
  onCancel: () => void;
}

const FIELD_NAME = "tipo-acao-nome";
const FIELD_DESC = "tipo-acao-descricao";
const inputRound = "h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold";

/** Formulário do painel lateral de "Tipos de ação": cria (POST) ou edita (PATCH) e mostra como o tipo aparece na campanha. */
export const TipoAcaoForm: React.FC<TipoAcaoFormProps> = ({ type, allTypes, onSaved, onCancel }) => {
  // Depois do primeiro POST o formulário passa a editar o tipo criado (um novo "Salvar" não duplica).
  const [current, setCurrent] = useState<ActionTypeDto | null>(type);
  const [nome, setNome] = useState(type?.nome ?? "");
  const [descricao, setDescricao] = useState(type?.descricao ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const edit = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setter(e.target.value);
    setError(null);
    setSaved(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaved(false);
    const problem = validateTypeName(nome, allTypes, current?.id);
    if (problem) {
      setError(problem);
      document.getElementById(FIELD_NAME)?.focus();
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const payload = toTypePayload(nome, descricao);
      const result = current ? await captacaoService.updateActionType(current.id, payload) : await captacaoService.createActionType(payload);
      setCurrent(result);
      setNome(result.nome);
      setDescricao(result.descricao ?? "");
      setSaved(true);
      onSaved(result);
    } catch (err) {
      setError(typeConflictOf(err) ? MSG_NAME_DUPLICATE : errorMessage(err, "Não foi possível salvar o tipo."));
    } finally {
      setSaving(false);
    }
  };

  const used = current?.campaignCount ?? 0;
  const preview = previewText(nome || "Nome do tipo", descricao);

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={type ? "Editar tipo de ação" : "Novo tipo de ação"} className="flex flex-col gap-3.5">
      <FormField id={FIELD_NAME} label="Nome do tipo *" hint="Curto e claro. Não pode repetir o nome de outro tipo.">
        {(aria) => (
          <Input {...aria} value={nome} maxLength={L.nome.max} autoComplete="off" aria-required="true" aria-invalid={error ? true : undefined}
            aria-describedby={`${FIELD_NAME}-hint${error ? " tipo-acao-erro" : ""}`} className={`${inputRound} ${error ? "border-amber-500" : ""}`} onChange={edit(setNome)} />
        )}
      </FormField>
      <FormField id={FIELD_DESC} label="Para que serve" hint="Aparece logo abaixo das opções quando o tipo é escolhido na campanha." counter={`${descricao.length}/${L.descricao}`}>
        {(aria) => <Textarea {...aria} value={descricao} maxLength={L.descricao} rows={3} className="rounded-xl border-slate-200 bg-slate-50" onChange={edit(setDescricao)} />}
      </FormField>

      <div className="flex flex-col gap-2 rounded-xl bg-slate-50 p-3">
        <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500">Como aparece na campanha</span>
        <span className="self-start rounded-full border-2 border-primary bg-[#EAF1FF] px-3.5 py-1.5 text-[13px] font-bold text-[#1D4ED8]">{nome.trim() || "Nome do tipo"}</span>
        <p className="rounded-lg border-l-4 border-primary bg-[#EFF6FF] px-3 py-2 text-[12.5px] text-slate-700">{preview}</p>
      </div>

      {used > 0 && (
        <p role="note" className="flex items-start gap-2 rounded-xl border border-blue-200 bg-[#EFF6FF] p-3 text-[12.5px] text-blue-900">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Usado em {usageText(used)}. Mudar o nome atualiza essas campanhas também.
        </p>
      )}
      {error && (
        <p id="tipo-acao-erro" role="alert" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[12.5px] font-bold text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
      {saved && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-green-300 bg-green-50 p-3 text-[12.5px] font-bold text-green-900">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> Tipo salvo.
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <Button type="submit" disabled={saving} aria-busy={saving || undefined} className="h-11 flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar tipo"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-11 rounded-full px-5 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
};
