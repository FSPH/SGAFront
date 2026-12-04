import React, { useRef, useState } from "react";
import { ChevronDown, ChevronUp, Copy, GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { cn } from "@/lib/utils";
import { adminService, type Room, type Service, type Workflow } from "@/services/adminService";
import { inputCls, selectCls, textareaCls } from "./crud/fieldClasses";
import { Field, Notice, ToggleRow } from "./crud/fields";
import WorkflowStepFields from "./WorkflowStepFields";
import {
  StepValues, clampAlternation, initialAlternation, insertStep, missingForWorkflow, moveStepTo, selectableRooms, stepAlternationText, stepToValues, validateStep,
} from "./workflowStepLogic";

interface DraftStep { key: string; id?: number; name: string; step_order: number; is_optional: number; room_ids: number[]; alt: number }
type Inline = { index: number; draft: StepValues; isNew: boolean };

interface WorkflowFormProps {
  /** Fluxo em edição; `null` = novo. */
  workflow: Workflow | null;
  services: Service[];
  rooms: Room[];
  onSaved: () => void;
  onCancel: () => void;
}

let keySeed = 0;
const nextKey = () => `s${++keySeed}`;

/** Formulário do painel lateral de Fluxos: dados, etapas (arrastar ou setas), alternância de prioridade por etapa e salas. */
export const WorkflowForm: React.FC<WorkflowFormProps> = ({ workflow, services, rooms, onSaved, onCancel }) => {
  const [name, setName] = useState(workflow?.name ?? "");
  const [serviceId, setServiceId] = useState<number | null>(workflow?.service_id ?? null);
  const [description, setDescription] = useState(workflow?.description ?? "");
  const [active, setActive] = useState(workflow ? workflow.is_active === 1 : true);
  const [steps, setSteps] = useState<DraftStep[]>(() =>
    (workflow?.steps ?? []).map((st, i) => {
      const ids = st.room_ids ?? (st.rooms ?? []).map((r: { id: number }) => r.id);
      return { key: nextKey(), id: st.id, name: st.name, step_order: i + 1, is_optional: st.is_optional ? 1 : 0, room_ids: ids, alt: initialAlternation(st, rooms) };
    }),
  );
  const [inline, setInline] = useState<Inline | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dragRef = useRef<number | null>(null);

  const roomNames = (ids: number[]) => ids.map((id) => rooms.find((r) => r.id === id)?.name).filter(Boolean).join(", ");
  const setAlt = (i: number, v: number) => setSteps((l) => l.map((s, j) => (j === i ? { ...s, alt: clampAlternation(v) } : s)));
  const move = (from: number, to: number) => setSteps((l) => moveStepTo(l, from, to));

  const addStep = () => {
    const index = steps.length;
    setSteps((l) => insertStep(l, { key: nextKey(), name: "", step_order: 0, is_optional: 0, room_ids: [], alt: 0 }, index));
    setInline({ index, draft: { name: "", is_optional: false, room_ids: [] }, isNew: true });
  };
  const commitInline = () => {
    if (!inline || validateStep(inline.draft)) return;
    const { index, draft } = inline;
    setSteps((l) => l.map((s, i) => (i === index ? { ...s, name: draft.name.trim(), is_optional: draft.is_optional ? 1 : 0, room_ids: draft.room_ids } : s)));
    setInline(null);
  };
  const cancelInline = () => {
    if (inline?.isNew) setSteps((l) => l.filter((_, i) => i !== inline.index).map((s, i) => ({ ...s, step_order: i + 1 })));
    setInline(null);
  };
  const duplicate = (i: number) => setSteps((l) => insertStep(l, { ...l[i], key: nextKey(), id: undefined, name: `${l[i].name} (cópia)`, room_ids: [...l[i].room_ids] }, i + 1));
  const remove = (i: number) => { setSteps((l) => l.filter((_, j) => j !== i).map((s, j) => ({ ...s, step_order: j + 1 }))); setInline(null); };

  const missing = missingForWorkflow({ name, serviceId, stepCount: steps.length, editingStep: inline !== null });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || missing.length > 0) return;
    setSaving(true);
    setError(null);
    try {
      const body = {
        name: name.trim(), description, is_active: active, service_id: serviceId,
        steps: steps.map((s, i) => ({ name: s.name, step_order: i + 1, is_optional: s.is_optional, room_ids: s.room_ids, priority_alternation_count: s.alt })),
      };
      if (workflow) await adminService.updateWorkflow(workflow.id, body);
      else await adminService.createWorkflow(body);
      onSaved();
    } catch (err) {
      setError(errorMessage(err, "Não foi possível salvar o fluxo."));
    } finally {
      setSaving(false);
    }
  };

  const iconBtn = (off: boolean) => cn("flex size-[26px] items-center justify-center rounded-lg border border-border bg-white", off ? "cursor-not-allowed text-slate-300" : "text-slate-700 hover:bg-muted");

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={workflow ? "Editar fluxo" : "Novo fluxo"} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-3">
        <Field id="wf-name" label="Nome do fluxo *" wide>
          {(aria) => <Input {...aria} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className={inputCls} />}
        </Field>
        <Field id="wf-service" label="Serviço vinculado *" wide>
          {(aria) => (
            <select {...aria} value={serviceId ?? ""} onChange={(e) => setServiceId(e.target.value ? Number(e.target.value) : null)} className={selectCls}>
              <option value="">Selecione o serviço</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.prefix})</option>)}
            </select>
          )}
        </Field>
        <Field id="wf-desc" label="Descrição" wide>
          {(aria) => <Textarea {...aria} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descreva o propósito deste fluxo..." className={textareaCls} />}
        </Field>
        <ToggleRow label="Fluxo ativo" checked={active} onChange={setActive} />

        <div className="col-span-2 flex flex-col gap-1 text-xs font-bold text-slate-700">
          Etapas
          <span className="text-xs font-medium text-slate-600">Arraste pela alça para mudar a ordem. A senha passa pelas etapas de cima para baixo. Em cada etapa, defina quantas senhas prioritárias são chamadas seguidas antes de 1 normal (0 desativa).</span>
          <ul aria-label="Etapas do fluxo" className="flex flex-col gap-1.5">
            {steps.map((s, i) => {
              const editing = inline?.index === i;
              return (
                <li key={s.key} draggable={!editing}
                  onDragStart={(ev) => { dragRef.current = i; setDragFrom(i); ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", String(i)); }}
                  onDragOver={(ev) => { ev.preventDefault(); if (dragOver !== i) setDragOver(i); }}
                  onDrop={(ev) => { ev.preventDefault(); if (dragRef.current !== null) move(dragRef.current, i); dragRef.current = null; setDragFrom(null); setDragOver(null); }}
                  onDragEnd={() => { dragRef.current = null; setDragFrom(null); setDragOver(null); }}
                  className={cn("flex flex-col gap-2 rounded-[10px] bg-white px-2.5 py-2 text-[13px] font-semibold", dragOver === i && dragFrom !== null && dragFrom !== i ? "border-2 border-dashed border-primary bg-[#F5F8FF]" : "border border-border", dragFrom === i && "opacity-45")}>
                  <div className="flex items-center gap-2.5">
                    <span aria-hidden="true" title="Arrastar" className="flex cursor-grab text-slate-400"><GripVertical className="size-4" /></span>
                    <span className="flex size-6 flex-none items-center justify-center rounded-full bg-primary text-xs font-extrabold text-white">{i + 1}</span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate">{s.name || "Nova etapa"}{s.is_optional === 1 && <span className="ml-1.5 rounded bg-[#FFFBEB] px-1.5 text-[10px] font-extrabold uppercase text-[#92400E]">Opcional</span>}</span>
                      <span className="truncate text-xs font-semibold text-slate-600">{roomNames(s.room_ids) || "Nenhum local configurado"}</span>
                    </span>
                    <span className="flex gap-0.5">
                      <button type="button" aria-label={`Editar etapa ${s.name || i + 1}`} title="Editar nome, salas e opcional" disabled={inline !== null} onClick={() => setInline({ index: i, draft: stepToValues({ name: s.name, is_optional: s.is_optional, room_ids: s.room_ids }), isNew: false })} className={iconBtn(inline !== null)}><Pencil className="size-3.5" aria-hidden="true" /></button>
                      <button type="button" aria-label="Mover etapa para cima" disabled={i === 0} onClick={() => move(i, i - 1)} className={iconBtn(i === 0)}><ChevronUp className="size-3.5" aria-hidden="true" /></button>
                      <button type="button" aria-label="Mover etapa para baixo" disabled={i === steps.length - 1} onClick={() => move(i, i + 1)} className={iconBtn(i === steps.length - 1)}><ChevronDown className="size-3.5" aria-hidden="true" /></button>
                      <button type="button" aria-label={`Duplicar etapa ${s.name || i + 1}`} disabled={inline !== null} onClick={() => duplicate(i)} className={iconBtn(inline !== null)}><Copy className="size-3.5" aria-hidden="true" /></button>
                      <button type="button" aria-label={`Remover etapa ${s.name || i + 1}`} onClick={() => remove(i)} className="flex size-[26px] items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"><Trash2 className="size-3.5" aria-hidden="true" /></button>
                    </span>
                  </div>
                  {editing ? (
                    <div className="ml-[50px] flex flex-col gap-3 rounded-xl border-2 border-primary/40 bg-[#F5F8FF] p-3">
                      <WorkflowStepFields autoFocus values={inline.draft} onChange={(draft) => setInline({ ...inline, draft })} rooms={selectableRooms(rooms, serviceId, inline.draft.room_ids)} hasService={serviceId !== null} />
                      {validateStep(inline.draft) && <p role="alert" className="text-xs font-bold text-red-700">{validateStep(inline.draft)}</p>}
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={cancelInline} className="rounded-full">Cancelar</Button>
                        <Button type="button" size="sm" onClick={commitInline} disabled={!!validateStep(inline.draft)} className="rounded-full">{inline.isNew ? "Adicionar etapa" : "Concluir edição"}</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="ml-[50px] flex items-center gap-2.5 rounded-lg bg-slate-50 px-2.5 py-2">
                      <span className="flex min-w-0 flex-1 flex-col gap-px">
                        <span className="text-[11.5px] font-extrabold text-slate-700">Alternância de prioridade</span>
                        <span className={cn("text-xs font-semibold", s.alt === 0 ? "text-slate-500" : "text-[#1D4ED8]")}>{stepAlternationText(s.alt)}</span>
                      </span>
                      <span role="group" aria-label={`Alternância de prioridade da etapa ${s.name || i + 1}`} className="flex flex-none items-center overflow-hidden rounded-full border border-input bg-white">
                        <button type="button" aria-label="Diminuir" disabled={s.alt === 0} onClick={() => setAlt(i, s.alt - 1)} className={cn("size-[30px] text-base font-extrabold", s.alt === 0 ? "cursor-not-allowed text-slate-300" : "text-[#1D4ED8]")}>−</button>
                        <output className="min-w-[30px] text-center text-sm font-extrabold">{s.alt}</output>
                        <button type="button" aria-label="Aumentar" onClick={() => setAlt(i, s.alt + 1)} className="size-[30px] text-base font-extrabold text-[#1D4ED8]">+</button>
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <button type="button" onClick={addStep} disabled={inline !== null || serviceId === null} title={serviceId === null ? "Escolha o serviço antes de adicionar etapas" : undefined}
          className="col-span-2 flex h-10 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-dashed border-[#93C5FD] bg-[#F5F8FF] text-[13px] font-bold text-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60">
          <Plus className="size-4" aria-hidden="true" /> Adicionar etapa
        </button>
        {error && <Notice tone="warn" role="alert">{error}</Notice>}
        {missing.length > 0 && <Notice tone="info" role="status">Para salvar falta: {missing.join(", ")}.</Notice>}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={saving || missing.length > 0} aria-busy={saving || undefined} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
};
