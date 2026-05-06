import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Trash2, MoveUp, MoveDown, GitBranch, MapPin } from 'lucide-react';
import { useAlert } from '@/hooks/useAlert';

interface Service {
  id: number;
  name: string;
  prefix: string;
  color: string;
}

interface Room {
  id: number;
  name: string;
  unit_id: number;
  room_type: string;
}

interface WorkflowStepRoom {
  id: number;
  name: string;
  room_type: string;
}

interface WorkflowStep {
  id?: number;
  name: string;
  step_order: number;
  is_optional: number;
  room_ids?: number[];
  rooms?: WorkflowStepRoom[];
}

interface Workflow {
  id: number;
  name: string;
  description: string;
  is_active: number;
  service_id: number | null;
  service_name?: string;
  service_color?: string;
  steps?: WorkflowStep[];
}

export default function WorkflowManager() {
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedWorkflow, setSelectedWorkflow] = useState<Workflow | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [editingWorkflow, setEditingWorkflow] = useState(false);
  const { confirm, alertModal } = useAlert();

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    is_active: true,
    service_id: null as number | null,
  });

  const [workflowSteps, setWorkflowSteps] = useState<WorkflowStep[]>([]);
  const [newStep, setNewStep] = useState({
    name: '',
    room_ids: [] as number[],
    is_optional: false,
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [workflowsRes, servicesRes, roomsRes] = await Promise.all([
        fetch('/api/workflows'),
        fetch('/api/services'),
        fetch('/api/rooms'),
      ]);
      const workflowsData = await workflowsRes.json();
      setWorkflows(workflowsData);
      setServices(await servicesRes.json());
      setRooms(await roomsRes.json());
    } catch (error) {
      console.error('Error fetching data:', error);
    }
  };

  const handleCreateWorkflow = async () => {
    try {
      const response = await fetch('/api/workflows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          steps: workflowSteps.map((step, index) => ({
            name: step.name,
            step_order: index + 1,
            is_optional: step.is_optional ? 1 : 0,
            room_ids: step.room_ids || [],
          })),
        }),
      });

      if (response.ok) {
        resetForm();
        setOpenDialog(false);
        fetchData();
      }
    } catch (error) {
      console.error('Error creating workflow:', error);
    }
  };

  const handleUpdateWorkflow = async () => {
    if (!selectedWorkflow) return;

    try {
      const response = await fetch(`/api/workflows/${selectedWorkflow.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          steps: workflowSteps.map((step, index) => ({
            name: step.name,
            step_order: index + 1,
            is_optional: step.is_optional ? 1 : 0,
            room_ids: step.room_ids || [],
          })),
        }),
      });

      if (response.ok) {
        resetForm();
        setOpenDialog(false);
        setEditingWorkflow(false);
        setSelectedWorkflow(null);
        fetchData();
      }
    } catch (error) {
      console.error('Error updating workflow:', error);
    }
  };

  const handleDeleteWorkflow = (id: number) => {
    confirm(
      'Confirmar Exclusão',
      'Tem certeza que deseja excluir este fluxo de atendimento? Esta ação não pode ser desfeita.',
      async () => {
        try {
          await fetch(`/api/workflows/${id}`, { method: 'DELETE' });
          fetchData();
        } catch (error) {
          console.error('Error deleting workflow:', error);
        }
      }
    );
  };

  const handleToggleActive = async (workflow: Workflow) => {
    try {
      await fetch(`/api/workflows/${workflow.id}/toggle`, {
        method: 'POST',
      });
      fetchData();
    } catch (error) {
      console.error('Error toggling workflow:', error);
    }
  };

  const openEditDialog = (workflow: Workflow) => {
    if (selectedWorkflow?.id === workflow.id) {
      setOpenDialog(true);
      return;
    }
    setSelectedWorkflow(workflow);
    setFormData({
      name: workflow.name,
      description: workflow.description || '',
      is_active: workflow.is_active === 1,
      service_id: workflow.service_id,
    });

    // Map existing steps with room_ids
    const mappedSteps = (workflow.steps || []).map(step => ({
      ...step,
      room_ids: step.rooms?.map(r => r.id) || [],
    }));
    setWorkflowSteps(mappedSteps);
    setEditingWorkflow(true);
    setOpenDialog(true);
  };

  const resetForm = () => {
    setFormData({ name: '', description: '', is_active: true, service_id: null });
    setWorkflowSteps([]);
    setNewStep({ name: '', room_ids: [], is_optional: false });
    setSelectedWorkflow(null);
    setEditingWorkflow(false);
  };

  const addStep = () => {
    if (!newStep.name.trim() || newStep.room_ids.length === 0) return;

    const selectedRooms = rooms.filter(r => newStep.room_ids.includes(r.id));

    setWorkflowSteps([
      ...workflowSteps,
      {
        name: newStep.name,
        step_order: workflowSteps.length + 1,
        is_optional: newStep.is_optional ? 1 : 0,
        room_ids: newStep.room_ids,
        rooms: selectedRooms.map(r => ({ id: r.id, name: r.name, room_type: r.room_type })),
      },
    ]);
    setNewStep({ name: '', room_ids: [], is_optional: false });
  };

  const handleDeleteStep = (index: number) => {
    confirm(
      'Remover Passo',
      'Deseja remover este passo do fluxo?',
      () => {
        setWorkflowSteps(prev => prev.filter((_, i) => i !== index));
      }
    );
  };

  const moveStepUp = (index: number) => {
    if (index === 0) return;
    const newSteps = [...workflowSteps];
    [newSteps[index - 1], newSteps[index]] = [newSteps[index], newSteps[index - 1]];
    setWorkflowSteps(newSteps);
  };

  const moveStepDown = (index: number) => {
    if (index === workflowSteps.length - 1) return;
    const newSteps = [...workflowSteps];
    [newSteps[index], newSteps[index + 1]] = [newSteps[index + 1], newSteps[index]];
    setWorkflowSteps(newSteps);
  };

  const toggleRoomSelection = (roomId: number) => {
    setNewStep(prev => ({
      ...prev,
      room_ids: prev.room_ids.includes(roomId)
        ? prev.room_ids.filter(id => id !== roomId)
        : [...prev.room_ids, roomId]
    }));
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-indigo-50 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-4xl font-bold text-gray-800 mb-2">Gestão de Fluxos de Atendimento</h1>
            <p className="text-gray-600">Configure etapas de atendimento vinculadas a serviços, com guichês, salas e mesas configuráveis por etapa</p>
          </div>
          <Dialog open={openDialog} onOpenChange={setOpenDialog}>
            <DialogTrigger asChild>
              <Button className="bg-indigo-600 hover:bg-indigo-700 h-12 px-6" onClick={resetForm}>
                <Plus className="w-5 h-5 mr-2" />
                Novo Fluxo
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingWorkflow ? 'Editar Fluxo' : 'Criar Novo Fluxo'}</DialogTitle>
                <DialogDescription>
                  Configure as etapas sequenciais de atendimento. Em cada etapa, defina quais guichês, salas ou mesas podem atender.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-6 pt-4">
                <div className="space-y-4">
                  <div>
                    <Label>Nome do Fluxo</Label>
                    <Input
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Ex: Atendimento Completo de Abertura de Conta"
                    />
                  </div>

                  <div>
                    <Label>Serviço Vinculado</Label>
                    <Select
                      value={formData.service_id?.toString() || ''}
                      onValueChange={(value) => setFormData({ ...formData, service_id: parseInt(value) })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione o serviço" />
                      </SelectTrigger>
                      <SelectContent>
                        {services.map((service) => (
                          <SelectItem key={service.id} value={service.id.toString()}>
                            <div className="flex items-center gap-2">
                              <div className="w-3 h-3 rounded" style={{ backgroundColor: service.color }} />
                              {service.name} ({service.prefix})
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-gray-500 mt-1">
                      Clientes que emitirem senha deste serviço seguirão este fluxo
                    </p>
                  </div>

                  <div>
                    <Label>Descrição</Label>
                    <Textarea
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Descreva o propósito deste fluxo..."
                      rows={2}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Switch
                      checked={formData.is_active}
                      onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                    />
                    <Label>Fluxo ativo</Label>
                  </div>
                </div>

                <div className="border-t pt-6">
                  <h3 className="font-semibold text-lg mb-4">Etapas do Fluxo</h3>

                  {workflowSteps.length > 0 && (
                    <div className="space-y-3 mb-4">
                      {workflowSteps.map((step, index) => (
                        <div
                          key={index}
                          className="p-4 rounded-lg border-2 bg-white"
                        >
                          <div className="flex items-start gap-3">
                            <div className="flex items-center justify-center w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 font-bold flex-shrink-0">
                              {index + 1}
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="font-semibold text-lg mb-2">{step.name}</div>
                              {step.is_optional === 1 && (
                                <Badge variant="outline" className="mb-2">Etapa Opcional</Badge>
                              )}
                              <div className="flex flex-wrap gap-2">
                                {step.rooms?.map((room) => (
                                  <Badge key={room.id} variant="secondary" className="gap-1">
                                    <MapPin className="w-3 h-3" />
                                    {room.name} ({room.room_type})
                                  </Badge>
                                ))}
                              </div>
                            </div>

                            <div className="flex gap-1 flex-shrink-0">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => moveStepUp(index)}
                                disabled={index === 0}
                              >
                                <MoveUp className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => moveStepDown(index)}
                                disabled={index === workflowSteps.length - 1}
                              >
                                <MoveDown className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleDeleteStep(index)}
                                className="text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-4 p-5 bg-gradient-to-br from-gray-50 to-indigo-50 rounded-lg border-2 border-dashed border-indigo-200">
                    <div>
                      <Label className="text-sm font-semibold">Nome da Etapa</Label>
                      <Input
                        value={newStep.name}
                        onChange={(e) => setNewStep({ ...newStep, name: e.target.value })}
                        placeholder="Ex: Cadastro Inicial, Validação de Documentos, Finalização..."
                        className="mt-1"
                      />
                    </div>

                    <div>
                      <Label className="text-sm font-semibold mb-2 block">
                        Locais que podem atender esta etapa
                      </Label>
                      <p className="text-xs text-gray-600 mb-3">
                        Selecione um ou mais guichês, salas ou mesas. Qualquer local marcado poderá chamar o próximo cliente desta etapa.
                      </p>
                      <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 bg-white rounded border">
                        {rooms.map((room) => (
                          <div
                            key={room.id}
                            onClick={() => toggleRoomSelection(room.id)}
                            className={`
                              p-3 rounded cursor-pointer transition-all border-2
                              ${newStep.room_ids.includes(room.id)
                                ? 'bg-indigo-50 border-indigo-500'
                                : 'bg-white border-gray-200 hover:border-indigo-300'
                              }
                            `}
                          >
                            <div className="flex items-center gap-2">
                              <div className={`
                                w-5 h-5 rounded border-2 flex items-center justify-center
                                ${newStep.room_ids.includes(room.id)
                                  ? 'bg-indigo-600 border-indigo-600'
                                  : 'border-gray-300'
                                }
                              `}>
                                {newStep.room_ids.includes(room.id) && (
                                  <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                  </svg>
                                )}
                              </div>
                              <div className="text-sm">
                                <div className="font-medium">{room.name}</div>
                                <div className="text-xs text-gray-500">{room.room_type}</div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Switch
                        checked={newStep.is_optional}
                        onCheckedChange={(checked) => setNewStep({ ...newStep, is_optional: checked })}
                      />
                      <Label className="text-sm">Esta etapa é opcional</Label>
                    </div>

                    <Button
                      onClick={addStep}
                      disabled={!newStep.name.trim() || newStep.room_ids.length === 0}
                      variant="outline"
                      className="w-full h-11 border-2 border-indigo-300 hover:bg-indigo-50"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Adicionar Etapa ao Fluxo
                    </Button>
                  </div>
                </div>

                <Button
                  onClick={editingWorkflow ? handleUpdateWorkflow : handleCreateWorkflow}
                  disabled={!formData.name || !formData.service_id || workflowSteps.length === 0}
                  className="w-full h-12 text-base"
                >
                  {editingWorkflow ? 'Atualizar Fluxo' : 'Criar Fluxo'}
                </Button>
              </div>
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
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-6">
            {workflows.map((workflow) => (
              <Card key={workflow.id} className="border-2 shadow-lg">
                <CardHeader className="bg-gradient-to-r from-indigo-50 to-purple-50 py-5 px-6 rounded-t-xl">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <CardTitle className="text-2xl">{workflow.name}</CardTitle>
                        {workflow.is_active === 1 ? (
                          <Badge className="bg-green-500">Ativo</Badge>
                        ) : (
                          <Badge variant="outline">Inativo</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mb-2">
                        {workflow.service_name && (
                          <Badge
                            variant="secondary"
                            className="text-sm"
                            style={{
                              backgroundColor: workflow.service_color + '20',
                              color: workflow.service_color,
                              borderColor: workflow.service_color
                            }}
                          >
                            🎫 {workflow.service_name}
                          </Badge>
                        )}
                      </div>
                      <CardDescription className="text-base">
                        {workflow.description || 'Sem descrição'}
                      </CardDescription>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditDialog(workflow)}
                      >
                        Editar
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggleActive(workflow)}
                      >
                        {workflow.is_active === 1 ? 'Desativar' : 'Ativar'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDeleteWorkflow(workflow.id)}
                        className="text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-6">
                  <div className="space-y-4">
                    {workflow.steps && workflow.steps.length > 0 ? (
                      workflow.steps.map((step, index) => (
                        <div key={step.id || index}>
                          <div className="flex items-start gap-3">
                            <div className="flex flex-col items-center flex-shrink-0">
                              <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center font-bold text-white shadow-lg">
                                {index + 1}
                              </div>
                              {index < workflow.steps!.length - 1 && (
                                <div className="w-0.5 h-12 bg-indigo-300 my-2" />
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
                                  step.rooms.map((room) => (
                                    <Badge key={room.id} className="bg-white text-gray-700 border border-gray-300 gap-1">
                                      <MapPin className="w-3 h-3" />
                                      {room.name} <span className="text-xs text-gray-500">({room.room_type})</span>
                                    </Badge>
                                  ))
                                ) : (
                                  <span className="text-sm text-gray-500">Nenhum local configurado</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-gray-500">Nenhuma etapa configurada</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
      {alertModal}
    </div>
  );
}
