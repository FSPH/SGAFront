import React, { useMemo, useState } from "react";
import { AlertTriangle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { maskCNPJ, maskPhone } from "@/lib/masks";
import { captacaoService } from "@/services/captacaoService";
import { PARTNER_LIMITS as L, type PartnerDto } from "@/shared/captacaoParceiro";
import { AddressFields } from "../AddressFields";
import { FormField, inputCls } from "../FormField";
import {
  diffParceiroPayload, existingPartnerOf, focusFirstParceiroError, parceiroFieldId, sameName, splitParceiroServerError, toParceiroForm,
  toParceiroPayload, validateParceiroForm, type ParceiroFormValues,
} from "./parceiroLogic";

interface ParceiroFormProps {
  /** Parceiro em edição; `null` = cadastro novo. */
  partner: PartnerDto | null;
  /** Nome sugerido no cadastro novo (o termo que não achou resultado). */
  initialName?: string;
  submitLabel?: string;
  /** Parceiro gravado (criado ou atualizado). */
  onSaved: (partner: PartnerDto) => void;
  onCancel: () => void;
  /** Cadastro novo com nome já existente: escolher o parceiro existente em vez de duplicar. Sem isso o conflito só é avisado. */
  onUseExisting?: (partner: PartnerDto) => void;
}

const primaryBtn = "bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-black min-h-[44px] rounded-xl hover:opacity-95";
const legendCls = "text-sm font-black text-slate-800 mb-2";

/** Parceiro já cadastrado com o mesmo nome (409). `full` = cadastro completo, quando foi possível obtê-lo. */
interface NameConflict {
  name: string;
  active: boolean;
  full: PartnerDto | null;
}

/**
 * Formulário do parceiro, usado no modal de cadastro (assistente da campanha e lista) e na edição da lista. Valida com as
 * mesmas regras do back, grava (POST ou PUT só do que mudou) e trata os conflitos 409 (nome e CNPJ).
 */
export const ParceiroForm: React.FC<ParceiroFormProps> = ({ partner, initialName, submitLabel, onSaved, onCancel, onUseExisting }) => {
  const baseline = useMemo(() => toParceiroForm(partner, { name: initialName }), [partner, initialName]);
  const [form, setForm] = useState<ParceiroFormValues>(baseline);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<NameConflict | null>(null);
  const [saving, setSaving] = useState(false);
  const editing = partner !== null;
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);

  const patch = (changes: Partial<ParceiroFormValues>) => {
    setForm((f) => ({ ...f, ...changes }));
    setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !(k in changes))));
    if ("name" in changes) setConflict(null);
  };

  /** Parceiro existente do 409: o corpo da resposta ou, sem ele, a busca pelo nome. */
  const resolveConflict = async (err: unknown, name: string): Promise<NameConflict> => {
    const found = existingPartnerOf(err);
    if (found?.full) return { name: found.full.name, active: found.full.active, full: found.full };
    try {
      const res = await captacaoService.listParceiros({ q: name, limit: L.pageMax });
      const match = res.items.find((p) => (found ? p.id === found.ref.id : sameName(p.name, name)));
      if (match) return { name: match.name, active: match.active, full: match };
    } catch {
      // sem a busca, o aviso de conflito segue sem o atalho
    }
    return { name: found?.ref.name ?? name, active: found?.ref.active ?? true, full: null };
  };

  const submit = async (e: React.FormEvent) => {
    // O formulário pode estar dentro de outro <form> (modal aberto a partir da campanha): o envio não pode subir até ele.
    e.preventDefault();
    e.stopPropagation();
    if (saving || (editing && !dirty)) return;
    setGeneralError(null);
    setConflict(null);
    const all = validateParceiroForm(form);
    if (Object.keys(all).length > 0) {
      setErrors(all);
      setGeneralError("Revise os campos destacados.");
      focusFirstParceiroError(all);
      return;
    }
    const payload = toParceiroPayload(form);
    setSaving(true);
    try {
      const saved = partner
        ? await captacaoService.updateParceiro(partner.id, diffParceiroPayload(toParceiroPayload(baseline), payload))
        : await captacaoService.createParceiro(payload);
      onSaved(saved);
    } catch (err) {
      const { known, summary, nameConflict } = splitParceiroServerError(err);
      setErrors(known);
      focusFirstParceiroError(known);
      setGeneralError(summary);
      if (nameConflict) setConflict(await resolveConflict(err, payload.name));
    } finally {
      setSaving(false);
    }
  };

  const text = (key: "name" | "logoUrl" | "coordinatorName" | "coordinatorEmail" | "coordinatorPhone" | "cnpj", label: string, o: {
    max: number; required?: boolean; hint?: string; className?: string; type?: string; placeholder?: string; mono?: boolean;
    inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]; onValue?: (v: string) => string; autoComplete?: string;
  }) => (
    <FormField id={parceiroFieldId(key)} label={`${label}${o.required ? " *" : ""}`} error={errors[key]} hint={o.hint} className={o.className}>
      {(aria) => (
        <Input {...aria} type={o.type} inputMode={o.inputMode} value={form[key]} maxLength={o.max} placeholder={o.placeholder} autoComplete={o.autoComplete}
          aria-required={o.required || undefined} className={`${inputCls(errors[key])} ${o.mono ? "font-mono" : ""}`}
          onChange={(e) => patch({ [key]: o.onValue ? o.onValue(e.target.value) : e.target.value })} />
      )}
    </FormField>
  );

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={editing ? "Editar parceiro" : "Novo parceiro"} className="space-y-5">
      {generalError && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {generalError}
        </p>
      )}
      {conflict && (
        <div role="alert" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p>
            Já existe um parceiro chamado <strong>{conflict.name}</strong>
            {conflict.active ? "." : ", mas ele está inativo. Reative-o na tela Parceiros para usá-lo em campanhas."}
          </p>
          {conflict.active && conflict.full && onUseExisting && (
            <Button type="button" variant="outline" className="min-h-[44px] rounded-xl font-bold" onClick={() => onUseExisting(conflict.full!)}>
              Usar o parceiro existente
            </Button>
          )}
        </div>
      )}

      <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <legend className={legendCls}>Parceiro</legend>
        {text("name", "Nome", { required: true, max: L.name.max, className: "md:col-span-2", placeholder: "Ex.: Escola Estadual Central", autoComplete: "off" })}
        {text("cnpj", "CNPJ", {
          max: 18, inputMode: "numeric", placeholder: "00.000.000/0000-00", mono: true, onValue: maskCNPJ,
          hint: "Opcional. Único por parceiro.",
        })}
        {text("logoUrl", "Logo (URL https)", { max: L.url, type: "url", placeholder: "https://…", hint: "Opcional. Somente endereços https." })}
      </fieldset>

      <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
        <legend className={legendCls}>Coordenação do parceiro</legend>
        {text("coordinatorName", "Nome do coordenador(a)", { max: L.coordinatorName.max, className: "md:col-span-2", hint: "Opcional. Contato interno, não é exibido ao público." })}
        {text("coordinatorEmail", "E-mail", { max: L.email, type: "email", autoComplete: "off" })}
        {text("coordinatorPhone", "Telefone", { max: L.phone, type: "tel", placeholder: "(11) 91234-5678", onValue: maskPhone, autoComplete: "off" })}
      </fieldset>

      <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
        <legend className={legendCls}>Endereço</legend>
        <AddressFields values={form} errors={errors} patch={patch} idPrefix="parceiro" limits={L} />
      </fieldset>

      {editing && (
        <div className="border-t border-slate-100 pt-4 space-y-1">
          <div className="flex items-start gap-2 min-h-[44px] pt-1">
            <Checkbox id={parceiroFieldId("active")} checked={form.active} aria-describedby={`${parceiroFieldId("active")}-hint`}
              onCheckedChange={(v) => patch({ active: v === true })} />
            <Label htmlFor={parceiroFieldId("active")} className="text-sm text-slate-700 font-medium leading-snug">Parceiro ativo</Label>
          </div>
          <p id={`${parceiroFieldId("active")}-hint`} className="text-[11px] text-slate-600">
            Parceiros inativos não aparecem na escolha de novas campanhas; as campanhas existentes são mantidas.
          </p>
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" className="min-h-[44px]" onClick={onCancel} disabled={saving}>Cancelar</Button>
        <Button type="submit" className={primaryBtn} disabled={saving || (editing && !dirty)} aria-busy={saving || undefined}>
          <Save aria-hidden="true" /> {saving ? "Salvando…" : submitLabel ?? (editing ? "Salvar parceiro" : "Cadastrar parceiro")}
        </Button>
      </div>
    </form>
  );
};
