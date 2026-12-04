import React, { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PriorityIcon } from "@/components/PriorityIcon";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { ADMIN_ROUTES } from "@/lib/adminRoutes";
import { adminService, type PriorityType } from "@/services/adminService";
import { isSystemPriority } from "@/utils/priorityTypes";
import { inputCls, textareaCls } from "./crud/fieldClasses";
import { Field, Notice } from "./crud/fields";
import { IconPicker } from "./IconPicker";
import { levelHint, usageText, validatePriority } from "./priorityLogic";

interface PriorityFormProps {
  /** Prioridade em edição; `null` = nova. */
  priority: PriorityType | null;
  /** Códigos já usados (impede repetir). */
  codes: string[];
  /** Quantos serviços aceitam esta prioridade (0 para uma nova). */
  uso: number;
  nextOrder: number;
  onSaved: () => void;
  onCancel: () => void;
}

/** Formulário do painel lateral de Prioridades: nome, ícone (biblioteca Lucide), código, nível na fila, descrição e ordem no totem. */
export const PriorityForm: React.FC<PriorityFormProps> = ({ priority, codes, uso, nextOrder, onSaved, onCancel }) => {
  const system = isSystemPriority(priority?.code);
  const [name, setName] = useState(priority?.name ?? "");
  const [icon, setIcon] = useState(priority?.icon ?? "");
  const [code, setCode] = useState(priority?.code ?? "");
  const [level, setLevel] = useState(String(priority?.priority_level ?? 1));
  const [description, setDescription] = useState(priority?.description ?? "");
  const [order, setOrder] = useState(String(priority?.display_order ?? nextOrder));
  const [picker, setPicker] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const found = validatePriority({ name, code, level, order, description, icon }, codes, priority?.code);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`prio-${first}`)?.focus(); return; }
    setSaving(true);
    try {
      const body = { name: name.trim(), code: code.trim(), description: description.trim(), emoji: priority?.emoji ?? "", icon: icon || null, priority_level: Number(level), display_order: Number(order) };
      if (priority?.id !== undefined) await adminService.updatePriorityType(priority.id, body);
      else await adminService.createPriorityType(body);
      onSaved();
    } catch (err) {
      setErrors({ form: errorMessage(err, "Não foi possível salvar a prioridade.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={priority ? "Editar prioridade" : "Nova prioridade"} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-3">
        <Field id="prio-name" label="Nome *" wide error={errors.name} hint="Como o público vê no totem e o operador vê na fila.">
          {(aria) => <Input {...aria} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Gestante" autoComplete="off" className={inputCls} />}
        </Field>

        <div className="col-span-2 flex flex-col gap-2 text-xs font-bold text-slate-700">
          <span className="flex flex-col gap-0.5">Ícone no totem<span className="text-xs font-medium text-slate-500">Ajuda o público a reconhecer a opção sem ler. Aparece no botão do totem e na senha impressa.</span></span>
          <div className="flex items-center gap-2.5">
            <span className="flex size-11 flex-none items-center justify-center rounded-xl border border-[#BFDBFE] bg-[#EAF1FF] text-[#1D4ED8]"><PriorityIcon icon={icon} emoji={priority?.emoji} className="size-6" /></span>
            <span className="flex min-w-0 flex-1 flex-col gap-px"><strong className="truncate text-[13px] text-foreground">{icon || "Nenhum ícone"}</strong><span className="text-[11.5px] font-medium text-slate-500">Biblioteca Lucide{!icon && priority?.emoji ? " · hoje usa o emoji" : ""}</span></span>
            <Button type="button" variant="outline" aria-expanded={picker} onClick={() => setPicker((v) => !v)} className="h-[34px] rounded-full border-primary bg-accent px-3.5 text-[12.5px] font-bold text-secondary-foreground">{picker ? "Fechar" : "Escolher ícone"}</Button>
          </div>
          {picker && <IconPicker value={icon} onChange={setIcon} />}
          <div className="flex flex-col gap-1.5 rounded-xl bg-[#0F172A] p-2.5">
            <span className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Como aparece no totem</span>
            <span className="flex items-center gap-3 rounded-[14px] bg-primary px-3.5 py-3 text-white">
              <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-white/20"><PriorityIcon icon={icon} emoji={priority?.emoji} className="size-6" /></span>
              <strong className="text-base">{name.trim() || "Nova prioridade"}</strong>
            </span>
          </div>
        </div>

        <Field id="prio-code" label="Código único" error={errors.code} hint="Uso interno, em relatórios e integrações. Maiúsculas, sem espaço.">
          {(aria) => <Input {...aria} value={code} disabled={system} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s+/g, "_"))} placeholder="GESTANTE" className={`${inputCls} font-mono`} />}
        </Field>
        <Field id="prio-level" label="Nível na fila" error={errors.level} hint={levelHint(Number(level))}>
          {(aria) => <Input {...aria} type="number" min={1} max={99} value={level} onChange={(e) => setLevel(e.target.value)} className={inputCls} />}
        </Field>
        <Field id="prio-description" label="Descrição" wide hint="Quem tem direito, em uma linha. Aparece abaixo do nome no totem.">
          {(aria) => <Textarea {...aria} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: Gestantes em qualquer período da gestação (Lei 10.048/2000)" className={textareaCls} />}
        </Field>
        <Field id="prio-order" label="Ordem no totem" error={errors.order} hint="Posição do botão (0 = primeiro). Não muda quem é chamado.">
          {(aria) => <Input {...aria} type="number" min={0} value={order} onChange={(e) => setOrder(e.target.value)} className={inputCls} />}
        </Field>
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-border bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-700">
        <span className="flex-1">{priority ? usageText(uso) : "Depois de salvar, escolha em quais serviços ela é aceita."}</span>
        <Link to={ADMIN_ROUTES.servicos} className="whitespace-nowrap font-bold text-[#1D4ED8] hover:underline">Escolher serviços</Link>
      </div>
      {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving} aria-busy={saving || undefined} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
};
