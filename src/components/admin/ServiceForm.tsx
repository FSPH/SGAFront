import React, { useEffect, useState } from "react";
import { Link } from "react-router";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { ADMIN_ROUTES } from "@/lib/adminRoutes";
import { cn } from "@/lib/utils";
import { adminService, type PriorityType, type Service, type Unit } from "@/services/adminService";
import { ServiceSchema } from "@/shared/types";
import { inputCls, selectCls } from "./crud/fieldClasses";
import { Field, Notice, ToggleRow } from "./crud/fields";
import { HEX_COLOR, MAX_REASON_LENGTH, cleanReasons, joinPriorityCodes, parsePriorityCodes, priorityWarning, reasonsChanged, reasonsError, type ReasonDraft } from "./serviceLogic";

interface ServiceFormProps {
  service: Service | null;
  units: Unit[];
  priorities: PriorityType[];
  onSaved: () => void;
  onCancel: () => void;
  /** Chamado logo depois do POST que cria o serviço (para a lista já mostrá-lo, mesmo se os motivos falharem). */
  onCreated?: () => void;
}

const link = "font-bold text-[#1D4ED8] hover:underline";
const DEFAULT_COLOR = "#2563EB";

/** Formulário do painel lateral de Serviços: dados da senha, prioridades atendidas e motivos de finalização do serviço. */
export const ServiceForm: React.FC<ServiceFormProps> = ({ service, units, priorities, onSaved, onCancel, onCreated }) => {
  // Id do serviço já gravado: depois do POST, um novo envio edita (PUT) este id em vez de criar outro serviço.
  const [savedId, setSavedId] = useState<number | undefined>(service?.id);
  const [unitId, setUnitId] = useState<number>(service?.unit_id ?? units[0]?.id ?? 0);
  const [name, setName] = useState(service?.name ?? "");
  const [prefix, setPrefix] = useState(service?.prefix ?? "");
  const [sla, setSla] = useState(String(service?.sla_minutes ?? 20));
  const [color, setColor] = useState(service?.color ?? DEFAULT_COLOR);
  const [allowNormal, setAllowNormal] = useState(service?.allow_normal !== false);
  const [codes, setCodes] = useState<string[]>(() => parsePriorityCodes(service?.priority_criteria));
  const [reasons, setReasons] = useState<ReasonDraft[]>([]);
  // Motivos como estavam ao abrir o painel: só regrava (PUT) se a lista mudou.
  const [loadedReasons, setLoadedReasons] = useState<ReasonDraft[]>([]);
  const [newReason, setNewReason] = useState("");
  const [reasonsLoaded, setReasonsLoaded] = useState(!service?.id);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (service?.id === undefined) return;
    let alive = true;
    adminService.getServiceCancelReasons(service.id)
      .then((list) => {
        if (!alive) return;
        const loaded = list.map((r) => ({ id: r.id, label: r.label }));
        setReasons(loaded);
        setLoadedReasons(loaded);
        setReasonsLoaded(true);
      })
      .catch(() => { if (alive) setErrors((e) => ({ ...e, reasons: "Não foi possível carregar os motivos. Feche e abra o painel para tentar de novo." })); });
    return () => { alive = false; };
  }, [service?.id]);

  const active = priorities.filter((p) => p.is_active === 1);
  const activeCodes = active.map((p) => p.code);
  const selected = codes.filter((c) => activeCodes.includes(c));
  const allOn = active.length > 0 && selected.length === active.length;
  const warning = priorityWarning(allowNormal, selected.length);

  const toggleCode = (code: string) => setCodes((l) => (l.includes(code) ? l.filter((c) => c !== code) : [...l, code]));

  const addReason = () => {
    const t = newReason.trim();
    if (!t) return;
    setReasons((l) => [...l, { label: t }]);
    setNewReason("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const clean = cleanReasons(reasons);
    const payload = { name: name.trim(), prefix: prefix.trim().toUpperCase(), color, sla_minutes: Number(sla), priority_criteria: joinPriorityCodes(selected), unit_id: unitId || null, allow_normal: allowNormal };
    const found: Record<string, string> = {};
    const parsed = ServiceSchema.safeParse({ ...payload, id: savedId });
    if (!parsed.success) for (const i of parsed.error.issues) if (i.path[0] && !found[String(i.path[0])]) found[String(i.path[0])] = i.message;
    if (!HEX_COLOR.test(color)) found.color = "Use uma cor no formato #2563EB.";
    if (!Number.isInteger(payload.sla_minutes) && !found.sla_minutes) found.sla_minutes = "Informe os minutos em número inteiro.";
    if (!unitId) found.unit_id = "Escolha a unidade responsável.";
    const reasonProblem = reasonsError(clean);
    if (reasonProblem) found.reasons = reasonProblem;
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`svc-${first}`)?.focus(); return; }
    setSaving(true);
    try {
      let id: number;
      let created = false;
      try {
        if (savedId !== undefined) {
          id = savedId;
          await adminService.updateService(id, payload);
        } else {
          id = ((await adminService.createService(payload)) as { id: number }).id;
          created = true;
          setSavedId(id);
          onCreated?.();
        }
      } catch (err) {
        setErrors({ form: errorMessage(err, "Não foi possível salvar o serviço.") });
        return;
      }
      // Só mexe nos motivos se a lista carregou (senão um erro de rede apagaria o catálogo) e se ela mudou.
      if (reasonsLoaded && reasonsChanged(loadedReasons, clean)) {
        try {
          await adminService.saveServiceCancelReasons(id, clean);
        } catch {
          // O serviço já está gravado: o form segue editando esse id e um novo "Salvar" só tenta os motivos de novo (sem duplicar).
          setErrors({ form: `${created ? "Serviço criado" : "Dados do serviço salvos"}; não foi possível salvar os motivos de finalização. Confira a lista e clique em Salvar para tentar de novo.` });
          return;
        }
      }
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  const editing = savedId !== undefined;

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={editing ? "Editar serviço" : "Novo serviço"} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-3">
        <Field id="svc-unit_id" label="Unidade responsável *" wide error={errors.unit_id} hint="O serviço só aparece nos totens e salas desta unidade.">
          {(aria) => (
            <select {...aria} value={unitId} onChange={(e) => setUnitId(Number(e.target.value))} className={selectCls}>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          )}
        </Field>
        <Field id="svc-name" label="Nome do serviço *" wide error={errors.name} hint="Texto do botão no totem e na página de agendamento.">
          {(aria) => <Input {...aria} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className={inputCls} />}
        </Field>
        <Field id="svc-prefix" label="Sigla da senha *" error={errors.prefix} hint="Antes do número: DS-018.">
          {(aria) => <Input {...aria} value={prefix} maxLength={3} onChange={(e) => setPrefix(e.target.value.toUpperCase())} className={cn(inputCls, "font-mono uppercase")} />}
        </Field>
        <Field id="svc-sla_minutes" label="SLA estimado (min)" error={errors.sla_minutes} hint="Espera aceitável. Acima disso, a senha fica em alerta.">
          {(aria) => <Input {...aria} type="number" min={1} value={sla} onChange={(e) => setSla(e.target.value)} className={inputCls} />}
        </Field>
        <Field id="svc-color" label="Cor de exibição" wide error={errors.color} hint="Identifica o serviço no totem, no painel de TV e nas filas.">
          {(aria) => (
            <span className="flex items-center gap-2">
              <input type="color" aria-label="Escolher cor" value={HEX_COLOR.test(color) && color.length === 7 ? color : DEFAULT_COLOR} onChange={(e) => setColor(e.target.value.toUpperCase())} className="size-10 flex-none cursor-pointer rounded-[10px] border border-input bg-white p-0.5" />
              <Input {...aria} value={color} onChange={(e) => setColor(e.target.value)} className={cn(inputCls, "font-mono")} />
            </span>
          )}
        </Field>
        <ToggleRow label="Atendimento normal" description="Permitir geração de senhas comuns no totem." checked={allowNormal} onChange={setAllowNormal} />

        <div className="col-span-2 flex flex-col gap-1 text-xs font-bold text-slate-700">
          <span className="flex items-center justify-between">Prioridades atendidas<span className="text-[11.5px] font-extrabold text-[#1D4ED8]">{selected.length} de {active.length}</span></span>
          <span className="text-xs font-medium text-slate-600">Clique para marcar ou desmarcar. Elas aparecem como opção no totem, na recepção e no check-in deste serviço.</span>
          <div role="group" aria-label="Prioridades atendidas" className="flex flex-wrap gap-1.5">
            {priorities.map((p) => {
              const on = selected.includes(p.code);
              const off = p.is_active !== 1;
              return (
                <button key={p.code} type="button" role="checkbox" aria-checked={on} disabled={off} onClick={() => toggleCode(p.code)} title={off ? "Prioridade inativa. Ative em Prioridades para poder usar." : undefined}
                  className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-bold", off ? "cursor-not-allowed border border-dashed border-input bg-slate-50 text-slate-400" : on ? "border-2 border-primary bg-[#EAF1FF] text-[#1D4ED8]" : "border border-input bg-white text-slate-700")}>
                  {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7" /></svg>}
                  {p.name}<span className="text-[11px] font-semibold opacity-80">nível {p.priority_level ?? 0}</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => setCodes(allOn ? [] : [...activeCodes])} className="text-xs font-bold text-[#1D4ED8] hover:underline">{allOn ? "Desmarcar todas" : "Marcar todas"}</button>
            <Link to={ADMIN_ROUTES.prioridades} className={cn(link, "ml-auto text-xs")}>Gerenciar prioridades</Link>
          </div>
          {warning && <Notice tone="warn" role="status">{warning}</Notice>}
        </div>

        <div className="col-span-2 flex flex-col gap-1.5 border-t border-slate-100 pt-2.5 text-xs font-bold text-slate-700">
          <span className="flex items-center justify-between pt-2.5">Motivos de finalização<span className="text-[11.5px] font-extrabold text-[#1D4ED8]">{reasons.length} {reasons.length === 1 ? "motivo" : "motivos"}</span></span>
          <span className="text-xs font-medium text-slate-600">Aparecem para o operador ao finalizar um atendimento deste serviço. A opção “Outros”, com texto livre, está sempre disponível.</span>
          <ul aria-label="Motivos de finalização" className="flex flex-col gap-1.5">
            {reasons.map((r, i) => (
              <li key={r.id ?? `n${i}`} className="flex items-center gap-1.5">
                <input type="text" aria-label={`Motivo ${i + 1}`} value={r.label} maxLength={MAX_REASON_LENGTH} onChange={(e) => setReasons((l) => l.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                  className="h-9 min-w-0 flex-1 rounded-[10px] border border-border bg-white px-3 text-[13px] font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" />
                <button type="button" aria-label={`Remover motivo ${r.label}`} onClick={() => setReasons((l) => l.filter((_, j) => j !== i))} className="flex size-9 flex-none items-center justify-center rounded-[10px] border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"><Trash2 className="size-[15px]" aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
          {reasonsLoaded && reasons.length === 0 && <Notice tone="warn" role="status">Nenhum motivo cadastrado. O operador terá só a opção “Outros”.</Notice>}
          <div className="flex gap-1.5">
            <input type="text" aria-label="Novo motivo" value={newReason} maxLength={MAX_REASON_LENGTH} placeholder="Novo motivo, ex.: Usuário não compareceu ao chamado" onChange={(e) => setNewReason(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addReason(); } }}
              className="h-9 min-w-0 flex-1 rounded-[10px] border border-input bg-white px-3 text-[13px] font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" />
            <Button type="button" variant="outline" onClick={addReason} className="h-9 flex-none rounded-full border-primary bg-accent px-3.5 text-[12.5px] font-bold text-secondary-foreground">Adicionar</Button>
          </div>
          {errors.reasons && <p role="alert" className="text-xs font-bold text-red-700">{errors.reasons}</p>}
        </div>
        {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      </div>
      <div className="flex gap-2">
        <Button type="submit" loading={saving} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
};
