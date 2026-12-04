import React, { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AddressFields } from "@/components/captacao/AddressFields";
import type { AddressValues } from "@/components/captacao/addressLogic";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { adminService, type Unit } from "@/services/adminService";
import { UnitSchema } from "@/shared/types";
import { formatCNPJ, formatPhone } from "@/shared/validationUtils";
import { inputCls, textareaCls } from "./crud/fieldClasses";
import { Field, FieldGroupTitle, Notice, Segmented } from "./crud/fields";
import { UNIT_ADDRESS_LIMITS, addressFromText, composeAddress, fileToLogoDataUrl, validateLogoFile, validateLogoUrl } from "./unitLogic";
import { Building2 } from "lucide-react";

interface UnitFormProps {
  /** Unidade em edição; `null` = nova. */
  unit: Unit | null;
  onSaved: () => void;
  onCancel: () => void;
}

type LogoMode = "url" | "arquivo";
const PANEL_LABEL = "text-xs font-bold text-slate-700";

/** Formulário do painel lateral de Unidades: nome, CNPJ, telefone, logo (URL ou arquivo), endereço com CEP e descrição. */
export const UnitForm: React.FC<UnitFormProps> = ({ unit, onSaved, onCancel }) => {
  const [name, setName] = useState(unit?.name ?? "");
  const [cnpj, setCnpj] = useState(unit?.cnpj ?? "");
  const [phone, setPhone] = useState(unit?.phone ?? "");
  const [description, setDescription] = useState(unit?.description ?? "");
  const [logo, setLogo] = useState(unit?.logo_url ?? "");
  const [logoMode, setLogoMode] = useState<LogoMode>("url");
  const [address, setAddress] = useState<AddressValues>(() => addressFromText(unit?.address));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const patchAddress = (changes: Partial<AddressValues>) => setAddress((a) => ({ ...a, ...changes }));

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    const problem = validateLogoFile(file);
    if (problem) { setErrors((e) => ({ ...e, logo_url: problem })); return; }
    try {
      setLogo(await fileToLogoDataUrl(file));
      setErrors(({ logo_url: _drop, ...rest }) => rest);
    } catch (e) {
      setErrors((prev) => ({ ...prev, logo_url: errorMessage(e, "Não foi possível ler a imagem.") }));
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const payload = { name: name.trim(), cnpj: cnpj || null, phone: phone || null, address: composeAddress(address), description: description.trim() || null, logo_url: logo.trim() || null };
    const found: Record<string, string> = {};
    const parsed = UnitSchema.safeParse({ ...payload, id: unit?.id });
    if (!parsed.success) for (const issue of parsed.error.issues) if (issue.path[0] && !found[String(issue.path[0])]) found[String(issue.path[0])] = issue.message;
    const logoProblem = validateLogoUrl(logo);
    if (logoProblem) found.logo_url = logoProblem;
    setErrors(found);
    if (Object.keys(found).length > 0) {
      const first = Object.keys(found)[0];
      document.getElementById(`unit-${first}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      if (unit?.id !== undefined) await adminService.updateUnit(unit.id, payload);
      else await adminService.createUnit(payload);
      onSaved();
    } catch (err) {
      setErrors({ form: errorMessage(err, "Não foi possível salvar a unidade.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={unit ? "Editar unidade" : "Nova unidade"} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-3">
        <Field id="unit-name" label="Nome da unidade *" wide error={errors.name} hint="Como a unidade aparece nos filtros, no totem e para o público.">
          {(aria) => <Input {...aria} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Matriz Centro" autoComplete="off" className={inputCls} />}
        </Field>
        <Field id="unit-cnpj" label="CNPJ" error={errors.cnpj}>
          {(aria) => <Input {...aria} value={cnpj} onChange={(e) => setCnpj(formatCNPJ(e.target.value))} placeholder="00.000.000/0000-00" maxLength={18} inputMode="numeric" className={inputCls} />}
        </Field>
        <Field id="unit-phone" label="Telefone" error={errors.phone}>
          {(aria) => <Input {...aria} value={phone} onChange={(e) => setPhone(formatPhone(e.target.value))} placeholder="(00) 00000-0000" maxLength={15} inputMode="tel" className={inputCls} />}
        </Field>

        <div className="col-span-2 flex flex-col gap-1.5">
          <span className="flex items-center justify-between text-xs font-bold text-slate-700">
            Logo
            <Segmented kind="pressed" label="Origem da logo" value={logoMode} onChange={setLogoMode} options={[{ value: "url", label: "URL" }, { value: "arquivo", label: "Enviar arquivo" }]} />
          </span>
          <div className="flex items-center gap-2.5">
            <span className="flex size-[52px] flex-none items-center justify-center rounded-xl border border-border bg-slate-50">
              {logo && !errors.logo_url ? <img src={logo} alt="Prévia da logo" className="size-10 object-contain" /> : <Building2 className="size-6 text-slate-400" aria-hidden="true" />}
            </span>
            {logoMode === "url" ? (
              <Field id="unit-logo_url" label="URL da logo" className="flex-1 [&>label]:sr-only" error={errors.logo_url}>
                {(aria) => <Input {...aria} value={logo.startsWith("data:") ? "" : logo} onChange={(e) => setLogo(e.target.value)} placeholder="https://exemplo.com/logo.png" className={inputCls} />}
              </Field>
            ) : (
              <div className="flex flex-1 flex-col gap-1">
                <button type="button" onClick={() => fileRef.current?.click()} className="flex h-[52px] flex-col items-center justify-center rounded-[10px] border-[1.5px] border-dashed border-[#93C5FD] bg-[#F5F8FF]">
                  <strong className="text-[12.5px] text-[#1D4ED8]">Selecionar arquivo</strong>
                  <span className="text-[11px] text-slate-600">PNG, JPG ou SVG</span>
                </button>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/svg+xml" aria-label="Arquivo da logo" className="sr-only" onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = ""; }} />
                {errors.logo_url && <p role="alert" className="text-xs font-bold text-red-700">{errors.logo_url}</p>}
              </div>
            )}
          </div>
          <span className="text-xs font-medium text-slate-500">Usada no totem, na senha impressa e como logo padrão da página de agendamento.</span>
        </div>

        <FieldGroupTitle title="Endereço" hint="Mostrado no comprovante do agendamento. Informe o CEP para preencher o resto." />
        <div className="col-span-2 grid grid-cols-1 gap-3 md:grid-cols-2">
          <AddressFields values={address} errors={errors} patch={patchAddress} idPrefix="unit-addr" limits={UNIT_ADDRESS_LIMITS} labelClassName={PANEL_LABEL} />
        </div>
        {errors.address && <p role="alert" className="col-span-2 text-xs font-bold text-red-700">{errors.address}</p>}

        <Field id="unit-description" label="Descrição" wide hint="Uso interno, para a equipe identificar a unidade.">
          {(aria) => <Textarea {...aria} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Breve descrição" className={textareaCls} />}
        </Field>
        {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={saving} aria-busy={saving || undefined} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
};

