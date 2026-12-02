import { useState, useEffect } from 'react';
import { adminService, Workflow, WorkflowStep, Room, Service } from '@/services/adminService';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Plus, Trash2, MoveUp, MoveDown, GitBranch, MapPin, Pencil, CheckCircle, XCircle, Copy, AlertTriangle } from 'lucide-react';
import { useAlert } from '@/hooks/useAlert';
import WorkflowStepEditDialog from './WorkflowStepEditDialog';
import WorkflowStepFields from './WorkflowStepFields';
import { StepValues, insertStep, missingForWorkflow, selectableRooms, stepToValues, validateStep } from './workflowStepLogic';

interface AdminWorkflowsProps {
  workflows: Workflow[];
  onRefresh: () => void;
}

/** Etapa aberta para edição rápida a partir do cartão de um fluxo já salvo (salva na hora via PATCH). */
type CardStepEdit = { workflow: Workflow; step: WorkflowStep };
/** Etapa aberta para edição na própria linha do formulário (rascunho local até salvar o fluxo). */
type InlineEdit = { index: number; draft: StepValues; isNew: boolean };

const roomRefs = (allRooms: Room[], ids: number[]) =>
  allRooms.filter((r) => r.id !== undefined && ids.includes(r.id)).map((r) => ({ id: r.id as number, name: r.name, room_type: r.room_type }));

export default function AdminWorkflows({ workflows, onRefresh }: AdminWorkflowsProps) {
  const [services, setServices] = useState<Service[]>([]);
  const [allRooms, setAllRooms] = useState<Room[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [form, setForm] = useState({ name: '', description: '', is_active: true, service_id: null as number | null });
  const [steps, setSteps] = useState<WorkflowStep[]>([]);
  const [inline, setInline] = useState<InlineEdit | null>(null);

  const [cardEdit, setCardEdit] = useState<CardStepEdit | null>(null);
  const [savingStep, setSavingStep] = useState(false);
  const { confirm, alertModal } = useAlert();

  const fetchInternalData = async () => {
    try {
      const [servicesData, roomsData] = await Promise.all([adminService.getServices(), adminService.getRooms()]);
      setServices(servicesData);
      setAllRooms(roomsData);
    } catch (error) {
      console.error('Error fetching data:', error);
    }
  };

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchInternalData(); }, []);

  const resetForm = () => {
    setForm({ name: '', description: '', is_active: true, service_id: null });
    setSteps([]);
    setInline(null);
    setEditingId(null);
  };

  const openCreate = () => { resetForm(); setDialogOpen(true); };

  const closeDialog = () => { resetForm(); setDialogOpen(false); };

  const openEdit = (workflow: Workflow) => {
    resetForm();
    setEditingId(workflow.id);
    setForm({ name: workflow.name, description: workflow.description || '', is_active: workflow.is_active === 1, service_id: workflow.service_id });
    setSteps((workflow.steps ?? []).map((step) => ({ ...step, is_optional: step.is_optional ? 1 : 0, room_ids: step.rooms?.map((r) => r.id) || [] })));
    setDialogOpen(true);
  };

  const payloadSteps = (withId: boolean) =>
    steps.map((step, index) => ({
      ...(withId ? { id: step.id } : {}),
      name: step.name,
      step_order: index + 1,
      is_optional: step.is_optional ? 1 : 0,
      room_ids: step.room_ids,
    }));

  const handleSave = async () => {
    try {
      const body = { name: form.name.trim(), description: form.description, is_active: form.is_active, service_id: form.service_id };
      if (editingId) await adminService.updateWorkflow(editingId, { ...body, steps: payloadSteps(true) });
      else await adminService.createWorkflow({ ...body, steps: payloadSteps(false) });
      closeDialog();
      onRefresh();
    } catch (error) { console.error('Error saving workflow:', error); }
  };

  const handleDeleteWorkflow = (id: number) => {
    confirm('Confirmar Exclusão', 'Tem certeza que deseja excluir este fluxo? Esta ação removerá o vínculo com todos os serviços.', async () => {
      try { await adminService.deleteWorkflow(id); onRefresh(); }
      catch (error) { console.error('Error deleting workflow:', error); }
    });
  };

  const handleToggleWorkflowActive = async (workflow: Workflow) => {
    try { await adminService.toggleWorkflow(workflow.id); onRefresh(); }
    catch (error) { console.error('Error toggling workflow:', error); }
  };

  // ── Etapas no formulário ───────────────────────────────────────────────
  const addStepAt = (index: number) => {
    setSteps((prev) => insertStep(prev, { name: '', step_order: 0, is_optional: 0, room_ids: [], rooms: [] }, index));
    setInline({ index, draft: { name: '', is_optional: false, room_ids: [] }, isNew: true });
  };

  const editStep = (index: number) => setInline({ index, draft: stepToValues(steps[index]), isNew: false });

  const commitInline = () => {
    if (!inline || validateStep(inline.draft)) return;
    const { index, draft } = inline;
    setSteps((prev) => prev.map((st, i) => i !== index ? st : {
      ...st, name: draft.name.trim(), is_optional: draft.is_optional ? 1 : 0, room_ids: draft.room_ids, rooms: roomRefs(allRooms, draft.room_ids),
    }));
    setInline(null);
  };

  const cancelInline = () => {
    if (inline?.isNew) {
      const at = inline.index;
      setSteps((prev) => prev.filter((_, i) => i !== at).map((s, i) => ({ ...s, step_order: i + 1 })));
    }
    setInline(null);
  };

  const duplicateStep = (index: number) => {
    setSteps((prev) => insertStep(prev, { ...prev[index], id: undefined, name: `${prev[index].name} (cópia)`, room_ids: [...(prev[index].room_ids ?? [])], rooms: prev[index].rooms ? [...prev[index].rooms!] : undefined }, index + 1));
  };

  const deleteStep = (index: number) => {
    confirm('Remover etapa', `Remover a etapa "${steps[index].name}" deste fluxo?`, () => {
      setSteps((prev) => prev.filter((_, i) => i !== index).map((s, i) => ({ ...s, step_order: i + 1 })));
    });
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    const to = index + delta;
    setSteps((prev) => {
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[to]] = [next[to], next[index]];
      return next.map((s, i) => ({ ...s, step_order: i + 1 }));
    });
  };

  // ── Edição rápida pelo cartão ──────────────────────────────────────────
  const saveCardStep = async (values: StepValues) => {
    if (!cardEdit || cardEdit.step.id === undefined) return;
    setSavingStep(true);
    try {
      await adminService.updateWorkflowStep(cardEdit.workflow.id, cardEdit.step.id, values);
      setCardEdit(null);
      onRefresh();
    } catch (error) { console.error('Error updating workflow step:', error); }
    finally { setSavingStep(false); }
  };

  const missing = missingForWorkflow({ name: form.name, serviceId: form.service_id, stepCount: steps.length, editingStep: inline !== null });
  const formRooms = (selected: number[]) => selectableRooms(allRooms, form.service_id, selected);

  const insertButton = (index: number) => (
    <button
      type="button"
      onClick={() => addStepAt(index)}
      disabled={inline !== null}
      aria-label={`Inserir etapa na posição ${index + 1}`}
      className="group w-full flex items-center gap-3 py-1 disabled:opacity-0"
    >
      <span className="flex-1 h-px bg-slate-200 group-hover:bg-indigo-300 transition-colors" />
      <span className="flex items-center gap-1 text-[11px] font-bold text-slate-400 group-hover:text-indigo-600 transition-colors">
        <Plus className="w-3 h-3" /> inserir etapa aqui
      </span>
      <span className="flex-1 h-px bg-slate-200 group-hover:bg-indigo-300 transition-colors" />
    </button>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Fluxos de Atendimento</h3>
          <p className="text-xs text-slate-400 font-medium mt-0.5">Configure etapas sequenciais vinculadas a serviços</p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-500 to-indigo-600 text-white text-sm font-black rounded-xl shadow-sm hover:shadow-indigo-200 hover:-translate-y-0.5 active:scale-95 transition-all"
        >
          <Plus className="w-4 h-4" /> Novo Fluxo
        </button>
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        <DialogContent className="max-w-3xl max-h-[95vh] p-0 flex flex-col overflow-hidden">
          <DialogHeader className="p-6 border-b shrink-0 bg-white">
            <DialogTitle className="font-black text-slate-800 text-xl">
              {editingId ? 'Editar fluxo de atendimento' : 'Novo fluxo de atendimento'}
            </DialogTitle>
            <DialogDescription>
              Um fluxo é a sequência de etapas que a senha percorre. Defina o serviço e depois as etapas, indicando onde cada uma é atendida.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/40">
            {/* Passo 1 */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4" aria-labelledby="wf-step-1">
              <h4 id="wf-step-1" className="flex items-center gap-2 text-sm font-black text-slate-800">
                <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs flex items-center justify-center">1</span>
                Dados do fluxo
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="wf-name" className="text-xs font-bold text-slate-600">Nome do fluxo *</Label>
                  <Input id="wf-name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="Ex.: Doação de sangue" className="h-11 rounded-xl bg-white font-semibold" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wf-service" className="text-xs font-bold text-slate-600">Serviço *</Label>
                  <Select value={form.service_id?.toString() || ''} onValueChange={(v) => { const id = parseInt(v); if (!isNaN(id)) setForm((p) => ({ ...p, service_id: id })); }}>
                    <SelectTrigger id="wf-service" className="h-11 rounded-xl bg-white font-semibold">
                      <SelectValue placeholder="Selecione o serviço" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {services.map((service) => (
                        <SelectItem key={service.id} value={service.id?.toString() || ''}>
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: service.color || undefined }} />
                            {service.name} ({service.prefix})
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="wf-desc" className="text-xs font-bold text-slate-600">Descrição (opcional)</Label>
                  <Textarea id="wf-desc" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Para que serve este fluxo" rows={2} className="resize-none rounded-xl bg-white" />
                </div>
                <div className="flex items-center gap-3">
                  <Switch id="wf-active" checked={form.is_active} onCheckedChange={(c) => setForm((p) => ({ ...p, is_active: c }))} className="data-[state=checked]:bg-sky-500" />
                  <Label htmlFor="wf-active" className="text-sm font-bold text-slate-700 cursor-pointer">Fluxo ativo</Label>
                </div>
              </div>
            </section>

            {/* Passo 2 */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3" aria-labelledby="wf-step-2">
              <div className="flex items-center justify-between gap-3">
                <h4 id="wf-step-2" className="flex items-center gap-2 text-sm font-black text-slate-800">
                  <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs flex items-center justify-center">2</span>
                  Etapas ({steps.length})
                </h4>
                {steps.length > 0 && (
                  <Button size="sm" variant="outline" onClick={() => addStepAt(steps.length)} disabled={inline !== null}>
                    <Plus className="w-4 h-4 mr-1" /> Adicionar etapa
                  </Button>
                )}
              </div>

              {steps.length === 0 ? (
                <div className="text-center py-10 bg-indigo-50/40 rounded-xl border-2 border-dashed border-indigo-100">
                  <GitBranch className="w-10 h-10 text-indigo-300 mx-auto mb-2" />
                  <p className="text-indigo-600 font-bold text-sm">Este fluxo ainda não tem etapas</p>
                  <p className="text-slate-400 text-xs mt-0.5 mb-4">Cada etapa é um passo da senha, atendido em guichês ou salas específicos.</p>
                  <Button onClick={() => addStepAt(0)} disabled={!form.service_id} title={form.service_id ? undefined : 'Escolha o serviço no passo 1'}>
                    <Plus className="w-4 h-4 mr-1" /> Adicionar primeira etapa
                  </Button>
                  {!form.service_id && <p className="text-xs text-amber-600 font-semibold mt-2">Escolha o serviço no passo 1 para continuar.</p>}
                </div>
              ) : (
                <ol className="space-y-1">
                  {steps.map((step, index) => {
                    const editing = inline?.index === index;
                    return (
                      <li key={step.id ?? `new-${index}`}>
                        {index === 0 && insertButton(0)}
                        {editing ? (
                          <div className="rounded-xl border-2 border-indigo-300 bg-indigo-50/30 p-4 space-y-4">
                            <p className="text-xs font-black text-indigo-600 uppercase tracking-wider">
                              {inline.isNew ? `Nova etapa (posição ${index + 1})` : `Editando etapa ${index + 1}`}
                            </p>
                            <WorkflowStepFields
                              autoFocus
                              values={inline.draft}
                              onChange={(draft) => setInline({ ...inline, draft })}
                              rooms={formRooms(inline.draft.room_ids)}
                              hasService={form.service_id !== null}
                            />
                            {validateStep(inline.draft) && <p role="alert" className="text-xs font-bold text-red-500">{validateStep(inline.draft)}</p>}
                            <div className="flex justify-end gap-2">
                              <Button variant="outline" size="sm" onClick={cancelInline}>Cancelar</Button>
                              <Button size="sm" onClick={commitInline} disabled={!!validateStep(inline.draft)}>
                                {inline.isNew ? 'Adicionar etapa' : 'Concluir edição'}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start gap-3 p-3 bg-white rounded-xl border border-slate-200 hover:border-indigo-200 transition-colors">
                            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-black text-sm flex items-center justify-center flex-shrink-0">{index + 1}</div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h5 className="font-black text-slate-800 text-sm">{step.name}</h5>
                                {step.is_optional === 1 && <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-600 text-[10px] font-black uppercase border border-amber-200">Pode ser pulada</span>}
                              </div>
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {(step.rooms ?? []).length > 0 ? step.rooms!.map((room: any) => (
                                  <span key={room.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-bold border border-slate-200">
                                    <MapPin className="w-2.5 h-2.5 text-indigo-400" /> {room.name}
                                  </span>
                                )) : (
                                  <span className="inline-flex items-center gap-1 text-xs text-amber-600 font-semibold"><AlertTriangle className="w-3 h-3" /> Nenhum local definido</span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-0.5 flex-shrink-0">
                              <button type="button" onClick={() => editStep(index)} disabled={inline !== null} aria-label={`Editar etapa ${step.name}`} title="Editar" className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30"><Pencil className="w-4 h-4 text-slate-500" /></button>
                              <button type="button" onClick={() => duplicateStep(index)} disabled={inline !== null} aria-label={`Duplicar etapa ${step.name}`} title="Duplicar" className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30"><Copy className="w-4 h-4 text-slate-500" /></button>
                              <button type="button" onClick={() => moveStep(index, -1)} disabled={index === 0 || inline !== null} aria-label={`Mover etapa ${step.name} para cima`} title="Subir" className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30"><MoveUp className="w-4 h-4 text-slate-500" /></button>
                              <button type="button" onClick={() => moveStep(index, 1)} disabled={index === steps.length - 1 || inline !== null} aria-label={`Mover etapa ${step.name} para baixo`} title="Descer" className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30"><MoveDown className="w-4 h-4 text-slate-500" /></button>
                              <button type="button" onClick={() => deleteStep(index)} disabled={inline !== null} aria-label={`Remover etapa ${step.name}`} title="Remover" className="p-1.5 rounded-lg hover:bg-red-50 text-red-400 hover:text-red-600 disabled:opacity-30"><Trash2 className="w-4 h-4" /></button>
                            </div>
                          </div>
                        )}
                        {insertButton(index + 1)}
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>

          <DialogFooter className="p-4 border-t bg-white shrink-0 sm:items-center">
            {missing.length > 0 && (
              <p className="text-xs text-amber-600 font-semibold flex-1" role="status">Falta: {missing.join(', ')}.</p>
            )}
            <Button variant="outline" onClick={closeDialog}>Cancelar</Button>
            <Button onClick={handleSave} disabled={missing.length > 0}>
              {editingId ? 'Salvar alterações' : 'Criar fluxo'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Empty state */}
      {workflows.length === 0 ? (
        <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-indigo-200/60 p-12 text-center">
          <div className="w-20 h-20 mx-auto rounded-full bg-indigo-100 flex items-center justify-center mb-4">
            <GitBranch className="w-10 h-10 text-indigo-600" />
          </div>
          <h3 className="text-xl font-black text-slate-800 mb-2">Nenhum Fluxo Configurado</h3>
          <p className="text-slate-400 text-sm font-medium mb-6">Crie seu primeiro fluxo de atendimento sequencial</p>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-violet-500 to-indigo-600 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 transition-all"
          >
            <Plus className="w-4 h-4" /> Criar Primeiro Fluxo
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {workflows.map((workflow: Workflow) => (
            <div key={workflow.id} className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm overflow-hidden hover:shadow-md transition-all">
              {/* Card header */}
              <div className="bg-gradient-to-r from-indigo-50/80 to-violet-50/80 px-6 py-4 border-b border-indigo-100/60">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <h4 className="font-black text-slate-800 text-base leading-none truncate">{workflow.name}</h4>
                      {workflow.is_active === 1
                        ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider border border-emerald-200 flex-shrink-0"><CheckCircle className="w-3 h-3" /> Ativo</span>
                        : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-400 text-[10px] font-black uppercase tracking-wider border border-slate-200 flex-shrink-0"><XCircle className="w-3 h-3" /> Inativo</span>
                      }
                    </div>
                    {workflow.service_name && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border" style={{ backgroundColor: (workflow.service_color || '#6366f1') + '15', color: workflow.service_color || '#6366f1', borderColor: (workflow.service_color || '#6366f1') + '40' }}>
                        🎫 {workflow.service_name}
                      </span>
                    )}
                    {workflow.description && <p className="text-xs text-slate-500 font-medium mt-1.5 line-clamp-1">{workflow.description}</p>}
                  </div>
                  <div className="flex gap-1.5 flex-shrink-0">
                    <button onClick={() => handleToggleWorkflowActive(workflow)} className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wide rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-all">
                      {workflow.is_active === 1 ? 'Desativar' : 'Ativar'}
                    </button>
                    <button onClick={() => openEdit(workflow)} aria-label={`Editar fluxo ${workflow.name}`} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-slate-500 hover:text-sky-600 transition-all">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleDeleteWorkflow(workflow.id)} aria-label={`Excluir fluxo ${workflow.name}`} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-500 transition-all">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Steps timeline */}
              <div className="px-6 py-4">
                {workflow.steps && workflow.steps.length > 0 ? (
                  <div className="space-y-3">
                    {workflow.steps.map((step: WorkflowStep, index: number) => (
                      <div key={step.id || index} className="flex items-start gap-3">
                        <div className="flex flex-col items-center flex-shrink-0">
                          <div className="w-7 h-7 rounded-full bg-indigo-600 flex items-center justify-center font-black text-white text-xs shadow-sm">{index + 1}</div>
                          {index < workflow.steps!.length - 1 && <div className="w-0.5 flex-1 min-h-[24px] bg-indigo-100 my-1" />}
                        </div>
                        <div className="flex-1 pb-2">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-black text-slate-800 text-sm">{step.name}</span>
                            {step.is_optional === 1 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-600 text-[9px] font-black uppercase border border-amber-200">Opcional</span>
                            )}
                            {step.id !== undefined && (
                              <button
                                onClick={() => setCardEdit({ workflow, step })}
                                aria-label={`Editar etapa ${step.name}`}
                                title="Editar nome, salas e opcional desta etapa"
                                className="ml-auto p-1 rounded-md border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-slate-400 hover:text-sky-600 transition-all"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {step.rooms && step.rooms.length > 0 ? (
                              step.rooms.map((room: any) => (
                                <span key={room.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold border border-slate-200">
                                  <MapPin className="w-2.5 h-2.5 text-indigo-400" /> {room.name}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-slate-400 italic">Nenhum local configurado</span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400 text-sm italic">Nenhuma etapa configurada neste fluxo.</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {cardEdit && (() => {
        const initial = stepToValues(cardEdit.step);
        return (
          <WorkflowStepEditDialog
            title={`Editar etapa: ${initial.name}`}
            initial={initial}
            rooms={selectableRooms(allRooms, cardEdit.workflow.service_id, initial.room_ids)}
            saving={savingStep}
            onSave={saveCardStep}
            onClose={() => setCardEdit(null)}
          />
        );
      })()}
      {alertModal}
    </div>
  );
}
