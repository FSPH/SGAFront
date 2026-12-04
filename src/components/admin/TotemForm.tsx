import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { adminService, type Service, type TotemDto, type Unit } from "@/services/adminService";
import { inputCls, selectCls } from "./crud/fieldClasses";
import { CheckCard, Field, Notice, Segmented } from "./crud/fields";
import { servicesCount, unitServices } from "./totemLogic";

interface TotemFormProps {
  totem: TotemDto | null;
  units: Unit[];
  services: Service[];
  onSaved: () => void;
  onCancel: () => void;
}

/** Formulário do painel lateral de Totens: unidade, nome e quais serviços o totem oferece (todos da unidade ou os escolhidos). */
export const TotemForm: React.FC<TotemFormProps> = ({ totem, units, services, onSaved, onCancel }) => {
  const [unitId, setUnitId] = useState<number>(totem?.unit_id ?? units[0]?.id ?? 0);
  const [name, setName] = useState(totem?.name ?? "");
  const [all, setAll] = useState(!totem?.services || totem.services.length === 0);
  const [picked, setPicked] = useState<number[]>(totem?.services ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const options = unitServices(services, unitId);
  const valid = picked.filter((id) => options.some((s) => s.id === id));
  const toggle = (id: number) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const changeUnit = (id: number) => { setUnitId(id); setPicked([]); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const found: Record<string, string> = {};
    if (!unitId) found.unit = "Escolha a unidade.";
    if (name.trim().length < 2) found.name = "Informe o nome do totem.";
    if (!all && valid.length === 0) found.services = "Marque pelo menos um serviço para o totem funcionar.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`totem-${first}`)?.focus(); return; }
    setSaving(true);
    try {
      const ids = all ? [] : valid;
      if (totem) {
        await adminService.updateTotem(totem.id, { unit_id: unitId, name: name.trim() });
        await adminService.setTotemServices(totem.id, ids);
      } else {
        await adminService.createTotem({ unit_id: unitId, name: name.trim(), service_ids: ids });
      }
      onSaved();
    } catch (err) {
      setErrors({ form: errorMessage(err, "Não foi possível salvar o totem.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={totem ? "Editar totem" : "Criar novo totem"} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-3">
        <Field id="totem-unit" label="Unidade *" wide error={errors.unit}>
          {(aria) => (
            <select {...aria} value={unitId} onChange={(e) => changeUnit(Number(e.target.value))} className={selectCls}>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          )}
        </Field>
        <Field id="totem-name" label="Nome do totem *" wide error={errors.name}>
          {(aria) => <Input {...aria} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className={inputCls} />}
        </Field>
        <div className="col-span-2 flex flex-col gap-2 text-xs font-bold text-slate-700">
          <span className="flex items-center justify-between">Serviços exibidos no totem<span className="text-[11.5px] font-extrabold text-[#1D4ED8]">{servicesCount(all, valid.length, options.length)}</span></span>
          <Segmented label="Quais serviços aparecem" value={all ? "todos" : "escolher"} onChange={(v) => setAll(v === "todos")} options={[{ value: "todos", label: "Todos da unidade" }, { value: "escolher", label: "Escolher serviços" }]} />
          {all ? (
            <span className="rounded-[10px] bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-600">O totem mostra todos os serviços ativos da unidade. Serviços novos aparecem sozinhos.</span>
          ) : (
            <div id="totem-services" tabIndex={-1} className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-600">Marque os serviços que o usuário poderá escolher neste totem.</span>
              {options.length === 0 && <Notice tone="warn" role="status">Esta unidade não tem serviços ativos.</Notice>}
              {options.map((s) => {
                const on = valid.includes(s.id as number);
                return (
                  <CheckCard key={s.id} checked={on} onChange={() => toggle(s.id as number)}>
                    <span aria-hidden="true" className="flex size-[30px] flex-none items-center justify-center rounded-lg text-[11px] font-extrabold text-white" style={{ background: s.color || "#2563EB", opacity: on ? 1 : 0.45 }}>{s.prefix}</span>
                    <strong className="flex-1 text-[13px]">{s.name}</strong>
                  </CheckCard>
                );
              })}
              {errors.services && <Notice tone="warn" role="alert">{errors.services}</Notice>}
            </div>
          )}
        </div>
        {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={saving} aria-busy={saving || undefined} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar configuração"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
};
