import { useState, useEffect } from 'react';
import { adminService, Workflow, WorkflowStep, Room, Service } from '@/services/adminService';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Plus, Trash2, MoveUp, MoveDown, GitBranch, MapPin, Check } from 'lucide-react';
import { useAlert } from '@/hooks/useAlert';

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

  useEffect(() => {
    fetchInternalData();
  }, []);

  const handleWorkflowServiceChange = (serviceId: number) => {
    const service = services.find(s => s.id === serviceId);
    setWorkflowFormData(prev => ({ ...prev, service_id: serviceId }));
    
    if (service) {
      // Filtrar todas as salas que pertencem à mesma unidade do serviço
      // Se o serviço for global (unit_id nulo), mostra todas as salas
      const availableRooms = allRooms.filter(room => 
        !service.unit_id || room.unit_id === service.unit_id
      );
      setWorkflowServiceRooms(availableRooms);
    } else {
      setWorkflowServiceRooms([]);
    }
  };

  const resetWorkflowForm = () => {
    setWorkflowFormData({ name: '', description: '', is_active: true, service_id: null });
    setWorkflowSteps([]);
    setNewWorkflowStep({ name: '', room_ids: [], is_optional: false });
    setWorkflowServiceRooms([]);
    setEditingWorkflow(false);
    setEditingId(null);
  };

  const handleCreateWorkflow = async () => {
    try {
      const payload = {
        name: workflowFormData.name,
        description: workflowFormData.description,
        is_active: workflowFormData.is_active,
        service_id: workflowFormData.service_id,
        steps: workflowSteps.map((step, index) => ({
          name: step.name,
          step_order: index + 1,
          is_optional: step.is_optional,
          room_ids: step.room_ids
        }))
      };
      await adminService.createWorkflow(payload);
      resetWorkflowForm();
      setOpenDialog(null);
      onRefresh();
    } catch (error) {
      console.error('Error creating workflow:', error);
    }
  };

  const handleUpdateWorkflow = async () => {
    if (!editingId) return;
    try {
      const payload = {
        name: workflowFormData.name,
        description: workflowFormData.description,
        is_active: workflowFormData.is_active,
        service_id: workflowFormData.service_id,
        steps: workflowSteps.map((step, index) => ({
          id: step.id,
          name: step.name,
          step_order: index + 1,
          is_optional: step.is_optional ? 1 : 0,
          room_ids: step.room_ids
        }))
      };
      await adminService.updateWorkflow(editingId, payload);
      resetWorkflowForm();
      setOpenDialog(null);
      onRefresh();
    } catch (error) {
      console.error('Error updating workflow:', error);
    }
  };

  const handleDeleteWorkflow = (id: number) => {
    confirm(
      'Confirmar Exclusão',
      'Tem certeza que deseja excluir este fluxo de atendimento? Esta ação removerá o fluxo de todos os serviços vinculados.',
      async () => {
        try {
          await adminService.deleteWorkflow(id);
          onRefresh();
        } catch (error) {
          console.error('Error deleting workflow:', error);
        }
      }
    );
  };

  const handleToggleWorkflowActive = async (workflow: Workflow) => {
    try {
      await adminService.toggleWorkflow(workflow.id);
      onRefresh();
    } catch (error) {
      console.error('Error toggling workflow:', error);
    }
  };

  const openEditWorkflowDialog = async (workflow: Workflow) => {
    if (editingId === workflow.id) {
      setOpenDialog('workflow');
      return;
    }
    setEditingWorkflow(true);
    setEditingId(workflow.id);
    setWorkflowFormData({
      name: workflow.name,
      description: workflow.description || '',
      is_active: workflow.is_active === 1,
      service_id: workflow.service_id,
    });
    
    // Load steps mapping room_types to ID
    if (workflow.steps) {
      setWorkflowSteps(workflow.steps.map(step => ({
        ...step,
        is_optional: step.is_optional ? 1 : 0,
        room_ids: step.rooms?.map(r => r.id) || []
      })));
    } else {
      setWorkflowSteps([]);
    }
    
    if (workflow.service_id) {
      const service = services.find(s => s.id === workflow.service_id);
      if (service) {
        const availableRooms = allRooms.filter(room => 
          !service.unit_id || room.unit_id === service.unit_id
        );
        setWorkflowServiceRooms(availableRooms);
      } else {
        setWorkflowServiceRooms([]);
      }
    }
    
    setOpenDialog('workflow');
  };

  const addWorkflowStep = () => {
    if (!newWorkflowStep.name || newWorkflowStep.room_ids.length === 0) return;
    
    const selectedRooms = workflowServiceRooms
      .filter(r => r.id !== undefined && newWorkflowStep.room_ids.includes(r.id))
      .map(r => ({ id: r.id as number, name: r.name, room_type: r.room_type }));
      
    setWorkflowSteps(prev => [
      ...prev,
      {
        name: newWorkflowStep.name,
        step_order: prev.length + 1,
        is_optional: newWorkflowStep.is_optional ? 1 : 0,
        room_ids: [...newWorkflowStep.room_ids],
        rooms: selectedRooms
      }
    ]);
    
    setNewWorkflowStep({ name: '', room_ids: [], is_optional: false });
  };

  const handleDeleteStep = (index: number) => {
    confirm(
      'Confirmar Exclusão do Passo',
      'Tem certeza que deseja remover este passo do fluxo?',
      () => {
        const updated = [...workflowSteps];
        updated.splice(index, 1);
        updated.forEach((step, i) => { step.step_order = i + 1; });
        setWorkflowSteps(updated);
      }
    );
  };

  const moveStepUp = (index: number) => {
    if (index === 0) return;
    setWorkflowSteps(prev => {
      const updated = [...prev];
      const temp = updated[index - 1];
      updated[index - 1] = updated[index];
      updated[index] = temp;
      updated.forEach((step, i) => { step.step_order = i + 1; });
      return updated;
    });
  };

  const moveStepDown = (index: number) => {
    if (index === workflowSteps.length - 1) return;
    setWorkflowSteps(prev => {
      const updated = [...prev];
      const temp = updated[index + 1];
      updated[index + 1] = updated[index];
      updated[index] = temp;
      updated.forEach((step, i) => { step.step_order = i + 1; });
      return updated;
    });
  };

  const toggleWorkflowRoomSelection = (roomId: number) => {
    setNewWorkflowStep(prev => ({
      ...prev,
      room_ids: prev.room_ids.includes(roomId)
        ? prev.room_ids.filter(id => id !== roomId)
        : [...prev.room_ids, roomId]
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Fluxos de Atendimento</h2>
          <p className="text-muted-foreground">Configure etapas sequenciais de atendimento vinculadas a serviços</p>
        </div>
        <Dialog open={openDialog === 'workflow'} onOpenChange={(open) => {
          setOpenDialog(open ? 'workflow' : null);
        }}>
          <DialogTrigger asChild>
            <Button className="bg-indigo-600 hover:bg-indigo-700 text-white" onClick={() => {
              resetWorkflowForm();
              setOpenDialog('workflow');
            }}>
              <Plus className="w-4 h-4 mr-2" />
              Novo Fluxo
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-6xl max-h-[95vh] p-0 flex flex-col overflow-hidden">
            <DialogHeader className="p-6 border-b shrink-0">
              <DialogTitle className="text-2xl">{editingWorkflow ? 'Editar Fluxo' : 'Criar Novo Fluxo'}</DialogTitle>
              <DialogDescription>
                Configure as etapas sequenciais de atendimento. Em cada etapa, defina quais guichês, salas ou mesas podem atender.
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 overflow-y-auto p-6 space-y-10 custom-scrollbar">
              <div className="flex flex-col gap-10">
                {/* Seção 1: Configurações Básicas */}
                <div className="space-y-6 bg-slate-50/50 p-6 rounded-xl border border-slate-100">
                  <h3 className="font-semibold text-lg border-b pb-2 text-slate-700 flex items-center gap-2">
                    <div className="w-2 h-6 bg-indigo-600 rounded-full" />
                    Configurações Básicas
                  </h3>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label className="text-base font-semibold">Nome do Fluxo</Label>
                      <Input
                        value={workflowFormData.name}
                        onChange={(e) => setWorkflowFormData(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="Ex: Atendimento Completo de Abertura de Conta"
                        className="h-11 bg-white"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-base font-semibold">Serviço Vinculado</Label>
                      <Select
                        value={workflowFormData.service_id?.toString() || ""}
                        onValueChange={(value) => {
                          const id = parseInt(value);
                          if (!isNaN(id)) handleWorkflowServiceChange(id);
                        }}
                      >
                        <SelectTrigger className="h-11 bg-white">
                          <SelectValue placeholder="Selecione o serviço" />
                        </SelectTrigger>
                        <SelectContent>
                          {services.map((service) => (
                            <SelectItem key={service.id} value={service.id?.toString() || ""}>
                              <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded" style={{ backgroundColor: service.color || undefined }} />
                                {service.name} ({service.prefix})
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2 md:col-span-2">
                      <Label className="text-base font-semibold">Descrição</Label>
                      <Textarea
                        value={workflowFormData.description}
                        onChange={(e) => setWorkflowFormData(prev => ({ ...prev, description: e.target.value }))}
                        placeholder="Descreva o propósito deste fluxo..."
                        rows={2}
                        className="resize-none bg-white"
                      />
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                      <Switch
                        checked={workflowFormData.is_active}
                        onCheckedChange={(checked) => setWorkflowFormData(prev => ({ ...prev, is_active: checked }))}
                      />
                      <Label className="text-base font-medium">Fluxo ativo</Label>
                    </div>
                  </div>
                </div>

                {/* Seção 2: Gerenciar Etapas */}
                <div className="space-y-6 bg-indigo-50/30 p-6 rounded-xl border border-indigo-100">
                   <h3 className="font-semibold text-lg border-b pb-2 text-indigo-900 flex items-center gap-2">
                    <GitBranch className="w-5 h-5 text-indigo-600" />
                    Gerenciar Etapas do Fluxo
                  </h3>
                  
                   {workflowSteps.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4">
                      {workflowSteps.map((step, index) => (
                        <div
                          key={index}
                          className="p-4 rounded-xl border-2 bg-white shadow-sm hover:shadow-md transition-all border-indigo-100 overflow-hidden"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-4 flex-1 min-w-0">
                                <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-indigo-600 text-white font-bold flex-shrink-0 shadow-lg shadow-indigo-100">
                                  {index + 1}
                                </div>

                                <div className="flex-1 min-w-0">
                                  <h4 className="font-bold text-slate-800 truncate text-base leading-tight" title={step.name}>
                                    {step.name}
                                  </h4>
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {step.rooms?.slice(0, 3).map((room: any) => (
                                      <Badge key={room.id} variant="secondary" className="text-[10px] py-0 px-2 h-5 bg-slate-100 text-slate-600 border-0 truncate max-w-[120px]">
                                        {room.name}
                                      </Badge>
                                    ))}
                                    {step.rooms && step.rooms.length > 3 && (
                                      <Badge variant="outline" className="text-[10px] py-0 px-2 h-5 flex-shrink-0">+{step.rooms.length - 3}</Badge>
                                    )}
                                  </div>
                                </div>
                            </div>
                            
                            <div className="flex items-center gap-1 bg-slate-50 p-1.5 rounded-xl border border-slate-100 shrink-0">
                              <Button variant="ghost" size="icon" className="h-9 w-9 hover:bg-white hover:shadow-sm" onClick={() => moveStepUp(index)} disabled={index === 0}>
                                <MoveUp className="w-4 h-4 text-slate-600" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-9 w-9 hover:bg-white hover:shadow-sm" onClick={() => moveStepDown(index)} disabled={index === workflowSteps.length - 1}>
                                <MoveDown className="w-4 h-4 text-slate-600" />
                              </Button>
                              <div className="w-px h-6 bg-slate-200 mx-1" />
                              <Button variant="ghost" size="icon" className="h-9 w-9 text-red-500 hover:text-red-600 hover:bg-red-50" onClick={() => handleDeleteStep(index)}>
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-12 bg-white rounded-xl border-2 border-dashed border-indigo-200">
                       <GitBranch className="w-12 h-12 text-indigo-100 mx-auto mb-3" />
                       <p className="text-indigo-400 font-medium">Nenhuma etapa configurada para este fluxo</p>
                       <p className="text-indigo-300 text-sm">Adicione uma etapa abaixo para começar</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t pt-8">
                <h3 className="font-semibold text-lg mb-6 flex items-center gap-2">
                   <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                      <Plus className="w-5 h-5" />
                   </div>
                   Adicionar Nova Etapa
                </h3>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 p-6 bg-slate-50 rounded-xl border-2 border-slate-100">
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label className="text-base font-semibold">Nome da Etapa</Label>
                      <Input
                        value={newWorkflowStep.name}
                        onChange={(e) => setNewWorkflowStep(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="Ex: Cadastro Inicial, Triagem..."
                        className="h-11 bg-white"
                      />
                    </div>
                    
                    <div className="flex items-center gap-3 pt-2">
                      <Switch
                        checked={newWorkflowStep.is_optional}
                        onCheckedChange={(checked) => setNewWorkflowStep(prev => ({ ...prev, is_optional: checked }))}
                      />
                      <Label className="text-base font-medium">Esta etapa é opcional</Label>
                    </div>

                    <Button
                      onClick={addWorkflowStep}
                      disabled={!newWorkflowStep.name.trim() || newWorkflowStep.room_ids.length === 0}
                      className="w-full h-11 bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-200"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Incluir Etapa no Fluxo
                    </Button>
                  </div>

                  <div className="space-y-4">
                    <Label className="text-base font-semibold">Locais Atribuídos</Label>
                    <div className="grid grid-cols-1 gap-2 max-h-72 overflow-y-auto p-3 bg-white rounded-xl border-2 border-slate-200">
                      {workflowServiceRooms.map((room) => (
                        <div
                          key={room.id}
                          onClick={() => room.id !== undefined && toggleWorkflowRoomSelection(room.id)}
                          className={`
                            p-3 px-4 rounded-xl cursor-pointer transition-all border-2 flex items-center justify-between
                            ${(room.id !== undefined && newWorkflowStep.room_ids.includes(room.id))
                              ? 'bg-indigo-50 border-indigo-500 shadow-sm ring-2 ring-indigo-500/10'
                              : 'bg-white border-slate-100 hover:border-slate-300'
                            }
                          `}
                        >
                          <div className="flex items-center gap-4 flex-1 min-w-0">
                            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${(room.id !== undefined && newWorkflowStep.room_ids.includes(room.id)) ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-slate-300'}`}>
                              {(room.id !== undefined && newWorkflowStep.room_ids.includes(room.id)) && <Check className="w-4 h-4 text-white" />}
                            </div>
                            <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                               <span className="text-base font-bold text-slate-800 break-words leading-tight">{room.name}</span>
                               <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider whitespace-nowrap">({room.room_type})</span>
                            </div>
                          </div>
                          {(room.id !== undefined && newWorkflowStep.room_ids.includes(room.id)) && (
                            <div className="flex-shrink-0 animate-in zoom-in-50 duration-200">
                               <div className="w-5 h-5 rounded-full bg-indigo-600 flex items-center justify-center shadow-lg">
                                 <Check className="w-3 h-3 text-white" />
                               </div>
                            </div>
                          )}
                        </div>
                      ))}
                      {workflowServiceRooms.length === 0 && (
                        <div className="py-12 text-center flex flex-col items-center gap-3">
                           <MapPin className="w-12 h-12 text-slate-200" />
                           <p className="text-slate-400 font-medium max-w-[200px] mx-auto">Escolha um serviço acima para listar as salas disponíveis</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="p-6 border-t bg-slate-50 shrink-0 sm:flex-none">
              <Button
                onClick={editingWorkflow ? handleUpdateWorkflow : handleCreateWorkflow}
                disabled={!workflowFormData.name || !workflowFormData.service_id || workflowSteps.length === 0}
                className="w-full h-12 text-lg font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-xl"
              >
                {editingWorkflow ? 'Atualizar Fluxo de Atendimento' : 'Criar Novo Fluxo'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {workflows.length === 0 ? (
        <Card className="border-2">
          <CardContent className="pt-12 pb-12 text-center">
            <div className="mb-6">
              <div className="w-24 h-24 mx-auto rounded-full bg-indigo-100 flex items-center justify-center mb-4">
                <GitBranch className="w-12 h-12 text-indigo-600" />
              </div>
              <h3 className="text-2xl font-bold mb-2">Nenhum Fluxo Configurado</h3>
              <p className="text-gray-600 mb-6">Crie seu primeiro fluxo de atendimento sequencial</p>
              <Button 
                onClick={() => {
                  resetWorkflowForm();
                  setOpenDialog('workflow');
                }}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                <Plus className="w-4 h-4 mr-2" />
                Criar Primeiro Fluxo
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {workflows.map((workflow: Workflow) => (
            <Card key={workflow.id} className="border-2 shadow-lg">
              <CardHeader className="bg-gradient-to-r from-indigo-50 to-purple-50 py-5 px-6 rounded-t-xl border-b">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2 min-w-0">
                      <CardTitle className="text-xl truncate" title={workflow.name}>{workflow.name}</CardTitle>
                      {workflow.is_active === 1 ? (
                        <Badge className="bg-green-500 hover:bg-green-600 text-white border-0 flex-shrink-0">Ativo</Badge>
                      ) : (
                        <Badge variant="outline" className="flex-shrink-0">Inativo</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mb-3 min-w-0">
                      {workflow.service_name && (
                        <Badge
                          variant="secondary"
                          className="text-sm max-w-[200px] truncate"
                          title={workflow.service_name}
                          style={{
                            backgroundColor: workflow.service_color ? workflow.service_color + '20' : undefined,
                            color: workflow.service_color,
                            borderColor: workflow.service_color
                          }}
                        >
                          🎫 {workflow.service_name}
                        </Badge>
                      )}
                    </div>
                    <CardDescription className="text-sm line-clamp-2" title={workflow.description || ''}>
                      {workflow.description || 'Sem descrição'}
                    </CardDescription>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditWorkflowDialog(workflow)}
                      className="flex-shrink-0"
                    >
                      Editar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleWorkflowActive(workflow)}
                      className="flex-shrink-0"
                    >
                      {workflow.is_active === 1 ? 'Desativar' : 'Ativar'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteWorkflow(workflow.id)}
                      className="text-red-600 hover:bg-red-50 hover:text-red-700 flex-shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="space-y-4">
                  {workflow.steps && workflow.steps.length > 0 ? (
                    workflow.steps.map((step: WorkflowStep, index: number) => (
                      <div key={step.id || index}>
                        <div className="flex items-start gap-3">
                          <div className="flex flex-col items-center flex-shrink-0 relative top-1">
                            <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center font-bold text-white shadow">
                              {index + 1}
                            </div>
                            {index < workflow.steps!.length - 1 && (
                              <div className="w-0.5 h-full min-h-[40px] bg-indigo-200 my-1" />
                            )}
                          </div>
                          <div className="flex-1 pb-4">
                            <div className="flex items-center gap-2 mb-2">
                              <h4 className="font-semibold text-lg">{step.name}</h4>
                              {step.is_optional === 1 && (
                                <Badge variant="outline" className="text-xs">Opcional</Badge>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {step.rooms && step.rooms.length > 0 ? (
                                step.rooms.map((room: any) => (
                                  <Badge key={room.id} variant="outline" className="bg-slate-50 gap-1 border-slate-200">
                                    <MapPin className="w-3 h-3 text-indigo-500" />
                                    {room.name} <span className="text-xs text-slate-500 ml-1">({room.room_type})</span>
                                  </Badge>
                                ))
                              ) : (
                                <span className="text-sm text-slate-500 italic">Nenhum local configurado</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-slate-500 italic">Nenhuma etapa configurada neste fluxo.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {alertModal}
    </div>
  );
}
