import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Trash2, DoorOpen, Pencil, CheckCircle, XCircle } from 'lucide-react';
import { Service, Unit, Room, PriorityType, adminService } from '@/services/adminService';
import { ServiceSchema } from '@/shared/types';
import { ServiceRoomsDialog } from './ServiceRoomsDialog';
import { Switch } from '@/components/ui/switch';
import { useAlert } from '@/hooks/useAlert';
import { isInUse } from '@/lib/inUseError';
import { z } from 'zod';

interface AdminServicesProps {
  services: Service[];
  units: Unit[];
  onRefresh: () => void;
}

export const AdminServices: React.FC<AdminServicesProps> = ({ services, units, onRefresh }) => {
  const [openDialog, setOpenDialog] = useState<string | null>(null);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [formData, setFormData] = useState<Partial<Service>>({
    name: '', prefix: '', color: '#3b82f6', sla_minutes: 30, priority_criteria: '', unit_id: 0, allow_normal: true
  });
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [serviceRoomIds, setServiceRoomIds] = useState<number[]>([]);
  const [priorityTypes, setPriorityTypes] = useState<PriorityType[]>([]);
  const [selectedPriorities, setSelectedPriorities] = useState<string[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { confirm, showAlert, alertModal } = useAlert();

  useEffect(() => {
    const loadPriorities = async () => {
      try {
        const data = await adminService.getPriorityTypes();
        setPriorityTypes(data.filter(p => p.is_active === 1));
      } catch (err) {
        console.error('Error fetching priority types:', err);
      }
    };
    loadPriorities();
  }, []);

  const handleOpenCreate = () => {
    setEditingService(null);
    setFormData({ name: '', prefix: '', color: '#3b82f6', sla_minutes: 30, priority_criteria: '', unit_id: units[0]?.id || 0, allow_normal: true });
    setSelectedPriorities([]);
    setErrors({});
    setOpenDialog('service');
  };

  const handleOpenEdit = (service: Service) => {
    if (editingService?.id === service.id) { setOpenDialog('service'); return; }
    setEditingService(service);
    setFormData(service);
    if (service.priority_criteria) {
      setSelectedPriorities(service.priority_criteria.split(',').map(c => c.trim()));
    } else {
      setSelectedPriorities([]);
    }
    setOpenDialog('service');
  };

  const handleTogglePriority = (code: string) => {
    setSelectedPriorities(prev =>
      prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]
    );
  };

  const handleSubmit = async () => {
    try {
      setErrors({});
      const payload = {
        ...formData,
        priority_criteria: selectedPriorities.length > 0 ? selectedPriorities.join(',') : null,
        id: editingService?.id || 0
      };
      ServiceSchema.parse(payload);
      if (editingService && editingService.id !== undefined) {
        await adminService.updateService(editingService.id, payload);
      } else {
        await adminService.createService(payload);
      }
      setOpenDialog(null);
      onRefresh();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const newErrors: Record<string, string> = {};
        error.errors.forEach((err) => { if (err.path[0]) newErrors[err.path[0].toString()] = err.message; });
        setErrors(newErrors);
      } else {
        console.error('Error saving service:', error);
      }
    }
  };

  const handleDelete = (id: number) => {
    confirm('Confirmar Exclusão', 'Tem certeza que deseja excluir este serviço? Esta ação removerá o vínculo com todas as salas.', async () => {
      try { await adminService.deleteService(id); onRefresh(); }
      catch (error) {
        // 409 IN_USE: tem histórico/vínculos (o banco barra a exclusão); a mensagem do servidor orienta a desativar.
        console.error('Error deleting service:', error);
        showAlert({
          title: 'Não foi possível excluir',
          description: isInUse(error) ? error.message : 'Erro ao excluir serviço.',
          type: 'error',
        });
      }
    });
  };

  const handleToggleActive = async (id: number) => {
    try { await adminService.toggleService(id); onRefresh(); }
    catch (error) { console.error('Error toggling service:', error); }
  };

  const onManageRooms = async (service: Service) => {
    setSelectedService(service);
    try {
      const [allRooms, assignedRooms] = await Promise.all([
        adminService.getRooms(),
        adminService.getServiceRooms(service.id as number)
      ]);
      // Exibir apenas salas da mesma unidade do serviço — previne vínculo entre unidades
      const unitRooms = allRooms.filter(r => !service.unit_id || r.unit_id === service.unit_id);
      setRooms(unitRooms);
      setServiceRoomIds(assignedRooms.map((r: Room) => r.id).filter((id): id is number => id !== undefined));
    } catch (error) {
      console.error('Error fetching service rooms:', error);
      setServiceRoomIds([]);
    }
    setOpenDialog('rooms');
  };

  const handleSaveServiceRooms = async () => {
    if (!selectedService || selectedService.id === undefined) return;
    try {
      await adminService.saveServiceRooms(selectedService.id, serviceRoomIds);
      setOpenDialog(null);
      setSelectedService(null);
      setServiceRoomIds([]);
      onRefresh();
    } catch (error) {
      console.error('Error saving service rooms:', error);
    }
  };

  const toggleServiceRoom = (roomId: number) => {
    setServiceRoomIds(prev => prev.includes(roomId) ? prev.filter(id => id !== roomId) : [...prev, roomId]);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Catálogo de Serviços</h3>
          <p className="text-xs text-slate-400 font-medium mt-0.5">{services.length} serviço{services.length !== 1 ? 's' : ''} cadastrado{services.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-black rounded-xl shadow-sm hover:shadow-emerald-200 hover:-translate-y-0.5 active:scale-95 transition-all"
        >
          <Plus className="w-4 h-4" />
          Novo Serviço
        </button>
      </div>

      {services.length === 0 ? (
        <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-emerald-200/60 p-12 text-center">
          <div className="w-20 h-20 mx-auto rounded-full bg-emerald-100 flex items-center justify-center mb-4">
            <Plus className="w-10 h-10 text-emerald-600" />
          </div>
          <h3 className="text-xl font-black text-slate-800 mb-2">Nenhum Serviço Configurado</h3>
          <p className="text-slate-400 text-sm font-medium mb-6">Cadastre seus serviços de atendimento para começar a gerar senhas</p>
          <button
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 transition-all"
          >
            <Plus className="w-4 h-4" /> Criar Primeiro Serviço
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {services.map((service) => (
            <div key={service.id} className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-5 hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4">
              <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
                {/* Prefix badge + Info */}
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div
                    className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center text-white font-black text-base sm:text-lg shrink-0 shadow-sm"
                    style={{ backgroundColor: service.color || '#3b82f6' }}
                  >
                    {service.prefix}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-black text-slate-800 text-sm sm:text-base leading-none mb-2 truncate">{service.name}</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {service.is_active === 1
                        ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider border border-emerald-200">
                            <CheckCircle className="w-3 h-3" /> Ativo
                          </span>
                        : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-400 text-[10px] font-black uppercase tracking-wider border border-slate-200">
                            <XCircle className="w-3 h-3" /> Inativo
                          </span>
                      }
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-600 text-[10px] font-black uppercase tracking-wider border border-indigo-100 truncate max-w-[140px]">
                        {units.find(u => u.id === service.unit_id)?.name || 'Unidade não encontrada'}
                      </span>
                    </div>

                    {/* Prioridades vinculadas ao serviço */}
                    <div className="mt-2">
                      {service.priority_criteria ? (
                        <div className="flex flex-wrap gap-1">
                          {service.priority_criteria.split(',').map(code => {
                            const p = priorityTypes.find(pt => pt.code === code.trim());
                            return p ? (
                              <span
                                key={code}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-50 text-sky-700 text-[10px] font-black border border-sky-100"
                                title={`Prioridade: ${p.name}`}
                              >
                                <span>{p.emoji}</span>
                                <span className="truncate max-w-[80px]">{p.name}</span>
                              </span>
                            ) : null;
                          })}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 text-slate-400 text-[10px] font-medium border border-slate-100">
                          ✅ Todas as prioridades habilitadas
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Actions row */}
              <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-slate-100/80 flex-wrap">
                <button onClick={() => service.id !== undefined && handleToggleActive(service.id)} className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wide rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-all">
                  {service.is_active === 1 ? 'Desativar' : 'Ativar'}
                </button>
                <button onClick={() => onManageRooms(service)} className="p-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 transition-all" title="Gerenciar Salas">
                  <DoorOpen className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => handleOpenEdit(service)} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-slate-500 hover:text-sky-600 transition-all">
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => service.id !== undefined && handleDelete(service.id)} aria-label={`Excluir ${service.name}`} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-500 transition-all">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Service Dialog */}
      <Dialog open={openDialog === 'service'} onOpenChange={(open) => setOpenDialog(open ? 'service' : null)}>
        <DialogContent className="w-[94vw] sm:w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 custom-scrollbar">
          <DialogHeader>
            <DialogTitle className="font-black text-slate-800">{editingService ? 'Editar Serviço' : 'Criar Novo Serviço'}</DialogTitle>
            <DialogDescription>Configure os detalhes do serviço de atendimento.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Unidade Responsável *</Label>
              <Select value={formData.unit_id?.toString()} onValueChange={(v) => setFormData({ ...formData, unit_id: parseInt(v) })}>
                <SelectTrigger className="h-12 rounded-xl border-slate-200 bg-slate-50 font-semibold">
                  <SelectValue placeholder="Selecione a unidade..." />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-slate-100 shadow-xl">
                  {units.map(u => <SelectItem key={u.id} value={u.id?.toString() || ''} className="font-medium">{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Nome do Serviço *</Label>
              <Input value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Financeiro, Recepção..." className={`h-12 rounded-xl border-slate-200 bg-slate-50 font-semibold ${errors.name ? 'border-red-400' : ''}`} />
              {errors.name && <p className="text-red-500 text-[10px] ml-1 font-bold uppercase">{errors.name}</p>}
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Sigla da Senha *</Label>
              <Input value={formData.prefix || ''} onChange={(e) => setFormData({ ...formData, prefix: e.target.value.toUpperCase() })} maxLength={3} className={`h-12 rounded-xl border-slate-200 bg-slate-50 text-center font-black text-xl tracking-widest uppercase ${errors.prefix ? 'border-red-400' : ''}`} />
              {errors.prefix && <p className="text-red-500 text-[10px] ml-1 font-bold uppercase">{errors.prefix}</p>}
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">SLA Estimado (min)</Label>
              <Input type="number" value={formData.sla_minutes || 0} onChange={(e) => setFormData({ ...formData, sla_minutes: parseInt(e.target.value) || 0 })} className={`h-12 rounded-xl border-slate-200 bg-slate-50 font-bold ${errors.sla_minutes ? 'border-red-400' : ''}`} />
              {errors.sla_minutes && <p className="text-red-500 text-[10px] ml-1 font-bold uppercase">{errors.sla_minutes}</p>}
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Cor de Exibição</Label>
              <div className={`flex items-center gap-3 p-3 bg-slate-50 rounded-xl border transition-all ${errors.color ? 'border-red-400' : 'border-slate-200 hover:border-sky-200'}`}>
                <div className="relative overflow-hidden w-12 h-12 rounded-xl shadow-inner border-2 border-white flex-shrink-0">
                  <Input type="color" value={formData.color || '#3b82f6'} onChange={(e) => setFormData({ ...formData, color: e.target.value })} className="absolute -inset-2 w-[150%] h-[150%] cursor-pointer p-0 border-none bg-transparent" />
                </div>
                <div className="flex-1">
                  <Input value={formData.color || '#3b82f6'} onChange={(e) => setFormData({ ...formData, color: e.target.value })} className="bg-transparent border-none focus-visible:ring-0 font-mono text-lg font-bold text-slate-700 h-8 p-0" placeholder="#000000" />
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none">Hex Code</p>
                </div>
              </div>
            </div>
            <div className={`flex items-center justify-between p-4 rounded-2xl border-2 transition-all ${formData.allow_normal !== false ? 'bg-sky-50/50 border-sky-100' : 'bg-slate-50 border-slate-100 grayscale'}`}>
              <div className="space-y-0.5">
                <Label className="text-sm font-black text-slate-800">Atendimento Normal</Label>
                <p className="text-xs text-slate-400 font-medium max-w-[180px]">Permitir geração de senhas comuns no Totem.</p>
              </div>
              <Switch checked={formData.allow_normal !== false} onCheckedChange={(v) => setFormData({ ...formData, allow_normal: v })} className="data-[state=checked]:bg-sky-500 scale-110" />
            </div>

            {/* Tipos de Prioridade Aceitos */}
            <div className="col-span-1 md:col-span-2 space-y-2 border-t pt-4">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Tipos de Prioridade Aceitos</Label>
              <p className="text-[11px] text-slate-400 font-medium ml-1 mb-2">Marque quais prioridades são atendidas por este serviço no Totem.</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {priorityTypes.map(p => {
                  const isChecked = selectedPriorities.includes(p.code);
                  return (
                    <div
                      key={p.id}
                      onClick={() => handleTogglePriority(p.code)}
                      className={`flex items-center gap-2 p-3 rounded-xl border cursor-pointer transition-all ${
                        isChecked 
                          ? 'bg-sky-50/50 border-sky-300 text-sky-900 font-bold' 
                          : 'bg-slate-50 border-slate-200 hover:border-sky-100 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}} // Lógica controlada no clique da div
                        className="w-4 h-4 text-sky-600 border-slate-350 rounded focus:ring-sky-500 cursor-pointer"
                      />
                      <span className="text-base">{p.emoji}</span>
                      <span className="text-xs truncate">{p.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(null)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={!formData.name?.trim() || !formData.prefix?.trim()} className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black">
              {editingService ? 'Atualizar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ServiceRoomsDialog
        isOpen={openDialog === 'rooms'}
        onClose={() => setOpenDialog(null)}
        service={selectedService}
        rooms={rooms}
        selectedRoomIds={serviceRoomIds}
        onToggleRoom={toggleServiceRoom}
        onSave={handleSaveServiceRooms}
      />
      {alertModal}
    </div>
  );
};
