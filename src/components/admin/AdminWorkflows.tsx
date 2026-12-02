import { useState, useEffect } from 'react';
import { adminService, Workflow, WorkflowStep, Room, Service } from '@/services/adminService';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Plus, Trash2, MoveUp, MoveDown, GitBranch, MapPin, Check, Pencil, CheckCircle, XCircle, Copy } from 'lucide-react';
import { useAlert } from '@/hooks/useAlert';
import WorkflowStepEditDialog from './WorkflowStepEditDialog';
import { StepValues, insertStep, selectableRooms, stepToValues } from './workflowStepLogic';

/** Etapa em edição: no cartão do fluxo (salva na hora via PATCH) ou no formulário (edita o rascunho local). */
type StepEdit =
  | { source: 'card'; workflow: Workflow; step: WorkflowStep }
  | { source: 'form'; index: number };

interface AdminWorkflowsProps {
  workflows: Workflow[];
  onRefresh: () => void;
}

export default function AdminWorkflows({ workflows, onRefresh }: AdminWorkflowsProps) {
  const [services, setServices] = useState<Service[]>([]);
  const [openDialog, setOpenDialog] = useState<string | null>(null);

  const [workflowFormData, setWorkflowFormData] = useState({
    name: '',
    description: '',
    is_active: true,
    service_id: null as number | null,
  });
  const [workflowSteps, setWorkflowSteps] = useState<WorkflowStep[]>([]);
  const [newWorkflowStep, setNewWorkflowStep] = useState({
    name: '',
    room_ids: [] as number[],
    is_optional: false,
  });

  const [allRooms, setAllRooms] = useState<Room[]>([]);
  const [workflowServiceRooms, setWorkflowServiceRooms] = useState<Room[]>([]);
  const [editingWorkflow, setEditingWorkflow] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [stepEdit, setStepEdit] = useState<StepEdit | null>(null);
  const [savingStep, setSavingStep] = useState(false);
  const [insertAt, setInsertAt] = useState<string>('end');
  const { confirm, alertModal } = useAlert();

  const fetchInternalData = async () => {
    try {
      const [servicesData, roomsData] = await Promise.all([
        adminService.getServices(),
        adminService.getRooms()
      ]);
      setServices(servicesData);
      setAllRooms(roomsData);
    } catch (error) {
      console.error('Error fetching data:', error);
    }
  };

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchInternalData(); }, []);

  const handleWorkflowServiceChange = (serviceId: number) => {
    const service = services.find(s => s.id === serviceId);
    setWorkflowFormData(prev => ({ ...prev, service_id: serviceId }));
    if (service) {
      setWorkflowServiceRooms(allRooms.filter(room => room.services?.some((s: any) => s.id === serviceId)));
    } else {
      setWorkflowServiceRooms([]);
    }
  };

  const resetWorkflowForm = () => {
    setWorkflowFormData({ name: '', description: '', is_active: true, service_id: null });
    setWorkflowSteps([]);
    setNewWorkflowStep({ name: '', room_ids: [], is_optional: false });
    setInsertAt('end');
    setWorkflowServiceRooms([]);
    setEditingWorkflow(false);
    setEditingId(null);
  };

  const handleCreateWorkflow = async () => {
    try {
      await adminService.createWorkflow({
        name: workflowFormData.name,
        description: workflowFormData.description,
        is_active: workflowFormData.is_active,
        service_id: workflowFormData.service_id,
        steps: workflowSteps.map((step, index) => ({
          name: step.name, step_order: index + 1, is_optional: step.is_optional, room_ids: step.room_ids
        }))
      });
      resetWorkflowForm();
      setOpenDialog(null);
      onRefresh();
    } catch (error) { console.error('Error creating workflow:', error); }
  };

  const handleUpdateWorkflow = async () => {
    if (!editingId) return;
    try {
      await adminService.updateWorkflow(editingId, {
        name: workflowFormData.name,
        description: workflowFormData.description,
        is_active: workflowFormData.is_active,
        service_id: workflowFormData.service_id,
        steps: workflowSteps.map((step, index) => ({
          id: step.id, name: step.name, step_order: index + 1,
          is_optional: step.is_optional ? 1 : 0, room_ids: step.room_ids
        }))
      });
      resetWorkflowForm();
      setOpenDialog(null);
      onRefresh();
    } catch (error) { console.error('Error updating workflow:', error); }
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

  const openEditWorkflowDialog = async (workflow: Workflow) => {
    if (editingId === workflow.id) { setOpenDialog('workflow'); return; }
    setEditingWorkflow(true);
    setEditingId(workflow.id);
    setWorkflowFormData({
      name: workflow.name,
      description: workflow.description || '',
      is_active: workflow.is_active === 1,
      service_id: workflow.service_id,
    });
    if (workflow.steps) {
      setWorkflowSteps(workflow.steps.map(step => ({
        ...step, is_optional: step.is_optional ? 1 : 0,
        room_ids: step.rooms?.map(r => r.id) || []
      })));
    } else {
      setWorkflowSteps([]);
    }
    if (workflow.service_id) {
      const service = services.find(s => s.id === workflow.service_id);
      if (service) {
        setWorkflowServiceRooms(allRooms.filter(room => room.services?.some((s: any) => s.id === workflow.service_id)));
      }
    }
    setOpenDialog('workflow');
  };

  const addWorkflowStep = () => {
    if (!newWorkflowStep.name || newWorkflowStep.room_ids.length === 0) return;
    const selectedRooms = workflowServiceRooms
      .filter(r => r.id !== undefined && newWorkflowStep.room_ids.includes(r.id))
      .map(r => ({ id: r.id as number, name: r.name, room_type: r.room_type }));
    setWorkflowSteps(prev => insertStep(prev, {
      name: newWorkflowStep.name.trim(),
      step_order: 0,
      is_optional: newWorkflowStep.is_optional ? 1 : 0,
      room_ids: [...newWorkflowStep.room_ids],
      rooms: selectedRooms
    }, insertAt === 'end' ? prev.length : Number(insertAt)));
    setNewWorkflowStep({ name: '', room_ids: [], is_optional: false });
    setInsertAt('end');
  };

  const handleDeleteStep = (index: number) => {
    confirm('Confirmar Exclusão do Passo', 'Tem certeza que deseja remover este passo?', () => {
      const updated = [...workflowSteps];
      updated.splice(index, 1);
      updated.forEach((step, i) => { step.step_order = i + 1; });
      setWorkflowSteps(updated);
    });
  };

  const moveStepUp = (index: number) => {
    if (index === 0) return;
    setWorkflowSteps(prev => {
      const updated = [...prev];
      [updated[index - 1], updated[index]] = [updated[index], updated[index - 1]];
      updated.forEach((step, i) => { step.step_order = i + 1; });
      return updated;
    });
  };

  const moveStepDown = (index: number) => {
    if (index === workflowSteps.length - 1) return;
    setWorkflowSteps(prev => {
      const updated = [...prev];
      [updated[index + 1], updated[index]] = [updated[index], updated[index + 1]];
      updated.forEach((step, i) => { step.step_order = i + 1; });
      return updated;
    });
  };

  const duplicateStep = (index: number) => {
    setWorkflowSteps(prev => {
      return insertStep(prev, { ...prev[index], id: undefined, name: `${prev[index].name} (cópia)`, room_ids: [...(prev[index].room_ids ?? [])], rooms: prev[index].rooms ? [...prev[index].rooms!] : undefined }, index + 1);
    });
  };

  const saveStepEdit = async (values: StepValues) => {
    if (!stepEdit) return;
    if (stepEdit.source === 'form') {
      setWorkflowSteps(prev => prev.map((st, i) => i !== stepEdit.index ? st : {
        ...st,
        name: values.name,
        is_optional: values.is_optional ? 1 : 0,
        room_ids: values.room_ids,
        rooms: allRooms.filter(r => r.id !== undefined && values.room_ids.includes(r.id)).map(r => ({ id: r.id as number, name: r.name, room_type: r.room_type })),
      }));
      setStepEdit(null);
      return;
    }
    if (stepEdit.step.id === undefined) return;
    setSavingStep(true);
    try {
      await adminService.updateWorkflowStep(stepEdit.workflow.id, stepEdit.step.id, values);
      setStepEdit(null);
      onRefresh();
    } catch (error) { console.error('Error updating workflow step:', error); }
    finally { setSavingStep(false); }
  };

  const toggleWorkflowRoomSelection = (roomId: number) => {
    setNewWorkflowStep(prev => ({
      ...prev,
      room_ids: prev.room_ids.includes(roomId) ? prev.room_ids.filter(id => id !== roomId) : [...prev.room_ids, roomId]
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Fluxos de Atendimento</h3>
          <p className="text-xs text-slate-400 font-medium mt-0.5">Configure etapas sequenciais vinculadas a serviços</p>
        </div>
        <Dialog open={openDialog === 'workflow'} onOpenChange={(open) => setOpenDialog(open ? 'workflow' : null)}>
          <DialogTrigger asChild>
            <button
              onClick={() => { resetWorkflowForm(); setOpenDialog('workflow'); }}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-500 to-indigo-600 text-white text-sm font-black rounded-xl shadow-sm hover:shadow-indigo-200 hover:-translate-y-0.5 active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" /> Novo Fluxo
            </button>
          </DialogTrigger>

          {/* Dialog — large modal for step configuration */}
          <DialogContent className="max-w-6xl max-h-[95vh] p-0 flex flex-col overflow-hidden">
            <DialogHeader className="p-6 border-b shrink-0 bg-white">
              <DialogTitle className="font-black text-slate-800 text-xl">
                {editingWorkflow ? 'Editar Fluxo de Atendimento' : 'Criar Novo Fluxo de Atendimento'}
              </DialogTitle>
              <DialogDescription>
                Configure as etapas sequenciais. Em cada etapa defina quais guichês ou salas podem atender.
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 overflow-y-auto p-6 space-y-8 bg-slate-50/30">
              {/* Section 1: Basic config */}
              <div className="bg-white/80 backdrop-blur-sm rounded-2xl border border-slate-200/50 p-6 space-y-5">
                <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                  <div className="w-1.5 h-5 bg-indigo-500 rounded-full" />
                  Configurações Básicas
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Nome do Fluxo *</Label>
                    <Input value={workflowFormData.name} onChange={(e) => setWorkflowFormData(prev => ({ ...prev, name: e.target.value }))} placeholder="Ex: Atendimento Completo de Abertura de Conta" className="h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold" />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Serviço Vinculado *</Label>
                    <Select value={workflowFormData.service_id?.toString() || ""} onValueChange={(value) => { const id = parseInt(value); if (!isNaN(id)) handleWorkflowServiceChange(id); }}>
                      <SelectTrigger className="h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold">
                        <SelectValue placeholder="Selecione o serviço" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {services.map((service) => (
                          <SelectItem key={service.id} value={service.id?.toString() || ""}>
                            <div className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: service.color || undefined }} />
                              {service.name} ({service.prefix})
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Descrição</Label>
                    <Textarea value={workflowFormData.description} onChange={(e) => setWorkflowFormData(prev => ({ ...prev, description: e.target.value }))} placeholder="Descreva o propósito deste fluxo..." rows={2} className="resize-none rounded-xl border-slate-200 bg-slate-50" />
                  </div>
                  <div className={`flex items-center justify-between p-4 rounded-2xl border-2 transition-all ${workflowFormData.is_active ? 'bg-sky-50/50 border-sky-100' : 'bg-slate-50 border-slate-100 grayscale'}`}>
                    <Label className="text-sm font-black text-slate-800">Fluxo Ativo</Label>
                    <Switch checked={workflowFormData.is_active} onCheckedChange={(checked) => setWorkflowFormData(prev => ({ ...prev, is_active: checked }))} className="data-[state=checked]:bg-sky-500" />
                  </div>
                </div>
              </div>

              {/* Section 2: Steps */}
              <div className="bg-white/80 backdrop-blur-sm rounded-2xl border border-indigo-100 p-6 space-y-5">
                <h4 className="text-xs font-black text-indigo-600 uppercase tracking-widest flex items-center gap-2">
                  <GitBranch className="w-4 h-4" /> Etapas Configuradas ({workflowSteps.length})
                </h4>
                {workflowSteps.length > 0 ? (
                  <div className="space-y-3">
                    {workflowSteps.map((step, index) => (
                      <div key={index} className="flex items-center gap-3 p-4 bg-white rounded-xl border border-indigo-100 shadow-sm hover:shadow-md transition-all">
                        <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-black text-sm flex items-center justify-center flex-shrink-0 shadow-md shadow-indigo-200">
                          {index + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h5 className="font-black text-slate-800 text-sm truncate">{step.name}</h5>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {step.rooms?.slice(0, 3).map((room: any) => (
                              <span key={room.id} className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-600 text-[10px] font-bold border border-indigo-100 truncate max-w-[110px]">{room.name}</span>
                            ))}
                            {step.rooms && step.rooms.length > 3 && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-400 text-[10px] font-bold border border-slate-200">+{step.rooms.length - 3}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-100 flex-shrink-0">
                          <button onClick={() => setStepEdit({ source: 'form', index })} aria-label={`Editar etapa ${step.name}`} title="Editar etapa" className="p-1.5 rounded-lg hover:bg-white hover:shadow-sm transition-all">
                            <Pencil className="w-3.5 h-3.5 text-slate-500" />
                          </button>
                          <button onClick={() => duplicateStep(index)} aria-label={`Duplicar etapa ${step.name}`} title="Duplicar etapa" className="p-1.5 rounded-lg hover:bg-white hover:shadow-sm transition-all">
                            <Copy className="w-3.5 h-3.5 text-slate-500" />
                          </button>
                          <div className="w-px h-5 bg-slate-200 mx-0.5" />
                          <button onClick={() => moveStepUp(index)} disabled={index === 0} className="p-1.5 rounded-lg hover:bg-white hover:shadow-sm disabled:opacity-30 transition-all">
                            <MoveUp className="w-3.5 h-3.5 text-slate-500" />
                          </button>
                          <button onClick={() => moveStepDown(index)} disabled={index === workflowSteps.length - 1} className="p-1.5 rounded-lg hover:bg-white hover:shadow-sm disabled:opacity-30 transition-all">
                            <MoveDown className="w-3.5 h-3.5 text-slate-500" />
                          </button>
                          <div className="w-px h-5 bg-slate-200 mx-0.5" />
                          <button onClick={() => handleDeleteStep(index)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-400 hover:text-red-600 transition-all">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-10 bg-indigo-50/30 rounded-xl border-2 border-dashed border-indigo-100">
                    <GitBranch className="w-10 h-10 text-indigo-200 mx-auto mb-2" />
                    <p className="text-indigo-400 font-bold text-sm">Nenhuma etapa configurada</p>
                    <p className="text-indigo-300 text-xs mt-0.5">Adicione uma etapa abaixo</p>
                  </div>
                )}
              </div>

              {/* Section 3: Add step */}
              <div className="bg-white/80 backdrop-blur-sm rounded-2xl border border-slate-200/50 p-6">
                <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest flex items-center gap-2 mb-5">
                  <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center flex-shrink-0">
                    <Plus className="w-3.5 h-3.5" />
                  </div>
                  Adicionar Nova Etapa
                </h4>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Nome da Etapa</Label>
                      <Input value={newWorkflowStep.name} onChange={(e) => setNewWorkflowStep(prev => ({ ...prev, name: e.target.value }))} placeholder="Ex: Cadastro Inicial, Triagem..." className="h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold" />
                    </div>
                    <div className={`flex items-center justify-between p-4 rounded-2xl border-2 transition-all ${newWorkflowStep.is_optional ? 'bg-amber-50/50 border-amber-100' : 'bg-slate-50 border-slate-100'}`}>
                      <Label className="text-sm font-black text-slate-700">Etapa Opcional</Label>
                      <Switch checked={newWorkflowStep.is_optional} onCheckedChange={(checked) => setNewWorkflowStep(prev => ({ ...prev, is_optional: checked }))} className="data-[state=checked]:bg-amber-500" />
                    </div>
                    {workflowSteps.length > 0 && (
                      <div className="space-y-2">
                        <Label htmlFor="insert-at" className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Posição</Label>
                        <Select value={insertAt} onValueChange={setInsertAt}>
                          <SelectTrigger id="insert-at" className="h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold"><SelectValue /></SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="end">Ao final do fluxo</SelectItem>
                            {workflowSteps.map((st, i) => (
                              <SelectItem key={i} value={String(i)}>Antes de "{st.name}" (posição {i + 1})</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <button
                      onClick={addWorkflowStep}
                      disabled={!newWorkflowStep.name.trim() || newWorkflowStep.room_ids.length === 0}
                      className="w-full h-11 flex items-center justify-center gap-2 bg-gradient-to-r from-violet-500 to-indigo-600 text-white font-black rounded-xl shadow-md shadow-indigo-200 hover:-translate-y-0.5 active:scale-95 disabled:opacity-40 disabled:translate-y-0 transition-all"
                    >
                      <Plus className="w-4 h-4" /> Incluir Etapa no Fluxo
                    </button>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Locais Atribuídos</Label>
                    <div className="max-h-72 overflow-y-auto space-y-1.5 p-2 bg-slate-50 rounded-xl border border-slate-200">
                      {workflowServiceRooms.map((room) => {
                        const selected = room.id !== undefined && newWorkflowStep.room_ids.includes(room.id);
                        return (
                          <div
                            key={room.id}
                            onClick={() => room.id !== undefined && toggleWorkflowRoomSelection(room.id)}
                            className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all border ${selected ? 'bg-indigo-50 border-indigo-300 shadow-sm' : 'bg-white border-slate-100 hover:border-slate-300'}`}
                          >
                            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${selected ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-slate-300'}`}>
                              {selected && <Check className="w-3 h-3 text-white" />}
                            </div>
                            <span className="font-bold text-slate-800 text-sm flex-1 truncate">{room.name}</span>
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex-shrink-0">({room.room_type})</span>
                          </div>
                        );
                      })}
                      {workflowServiceRooms.length === 0 && (
                        <div className="py-10 text-center flex flex-col items-center gap-2">
                          <MapPin className="w-10 h-10 text-slate-200" />
                          <p className="text-slate-400 font-bold text-xs max-w-[180px] text-center">
                            Selecione um serviço acima — apenas as salas da mesma unidade serão listadas
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="p-6 border-t bg-white shrink-0">
              <Button variant="outline" onClick={() => { resetWorkflowForm(); setOpenDialog(null); }}>Cancelar</Button>
              <button
                onClick={editingWorkflow ? handleUpdateWorkflow : handleCreateWorkflow}
                disabled={!workflowFormData.name || !workflowFormData.service_id || workflowSteps.length === 0}
                className="px-6 h-11 flex items-center gap-2 bg-gradient-to-r from-violet-500 to-indigo-600 text-white font-black rounded-xl shadow-md shadow-indigo-200 hover:-translate-y-0.5 disabled:opacity-40 disabled:translate-y-0 transition-all"
              >
                {editingWorkflow ? 'Atualizar Fluxo' : 'Criar Novo Fluxo'}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Empty state */}
      {workflows.length === 0 ? (
        <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-indigo-200/60 p-12 text-center">
          <div className="w-20 h-20 mx-auto rounded-full bg-indigo-100 flex items-center justify-center mb-4">
            <GitBranch className="w-10 h-10 text-indigo-600" />
          </div>
          <h3 className="text-xl font-black text-slate-800 mb-2">Nenhum Fluxo Configurado</h3>
          <p className="text-slate-400 text-sm font-medium mb-6">Crie seu primeiro fluxo de atendimento sequencial</p>
          <button
            onClick={() => { resetWorkflowForm(); setOpenDialog('workflow'); }}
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
                    <button onClick={() => openEditWorkflowDialog(workflow)} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-slate-500 hover:text-sky-600 transition-all">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleDeleteWorkflow(workflow.id)} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-500 transition-all">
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
                          <div className="w-7 h-7 rounded-full bg-indigo-600 flex items-center justify-center font-black text-white text-xs shadow-sm">
                            {index + 1}
                          </div>
                          {index < workflow.steps!.length - 1 && (
                            <div className="w-0.5 flex-1 min-h-[24px] bg-indigo-100 my-1" />
                          )}
                        </div>
                        <div className="flex-1 pb-2">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-black text-slate-800 text-sm">{step.name}</span>
                            {step.is_optional === 1 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-600 text-[9px] font-black uppercase border border-amber-200">Opcional</span>
                            )}
                            {step.id !== undefined && (
                              <button
                                onClick={() => setStepEdit({ source: 'card', workflow, step })}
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
      {stepEdit && (() => {
        const initial = stepEdit.source === 'card' ? stepToValues(stepEdit.step) : stepToValues(workflowSteps[stepEdit.index]);
        const serviceId = stepEdit.source === 'card' ? stepEdit.workflow.service_id : workflowFormData.service_id;
        return (
          <WorkflowStepEditDialog
            title={`Editar etapa: ${initial.name}`}
            initial={initial}
            rooms={selectableRooms(allRooms, serviceId, initial.room_ids)}
            saving={savingStep}
            onSave={saveStepEdit}
            onClose={() => setStepEdit(null)}
          />
        );
      })()}
      {alertModal}
    </div>
  );
}
