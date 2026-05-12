import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Trash2, DoorOpen } from 'lucide-react';
import { Service, Unit, Room, adminService } from '@/services/adminService';
import { ServiceSchema } from '@/shared/types';
import { ServiceRoomsDialog } from './ServiceRoomsDialog';
import { Switch } from '@/components/ui/switch';
import { useAlert } from '@/hooks/useAlert';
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
  const [rooms, setRooms] = useState<Room[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { confirm, alertModal } = useAlert();

  const handleOpenCreate = () => {
    setEditingService(null);
    setFormData({ name: '', prefix: '', color: '#3b82f6', sla_minutes: 30, priority_criteria: '', unit_id: units[0]?.id || 0, allow_normal: true });
    setErrors({});
    setOpenDialog('service');
  };

  const handleOpenEdit = (service: Service) => {
    if (editingService?.id === service.id) {
      setOpenDialog('service');
      return;
    }
    setEditingService(service);
    setFormData(service);
    setOpenDialog('service');
  };

  const handleSubmit = async () => {
    try {
      setErrors({});
      // Validate with Zod
      ServiceSchema.parse({ ...formData, id: editingService?.id || 0 });

      if (editingService && editingService.id !== undefined) {
        await adminService.updateService(editingService.id, formData);
      } else {
        await adminService.createService(formData);
      }
      setOpenDialog(null);
      onRefresh();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const newErrors: Record<string, string> = {};
        error.errors.forEach((err) => {
          if (err.path[0]) newErrors[err.path[0].toString()] = err.message;
        });
        setErrors(newErrors);
      } else {
        console.error('Error saving service:', error);
      }
    }
  };

  const handleDelete = (id: number) => {
    confirm(
      'Confirmar Exclusão',
      'Tem certeza que deseja excluir este serviço? Esta ação removerá o vínculo com todas as salas.',
      async () => {
        try {
          await adminService.deleteService(id);
          onRefresh();
        } catch (error) {
          console.error('Error deleting service:', error);
        }
      }
    );
  };

  const handleToggleActive = async (id: number) => {
    try {
      await adminService.toggleService(id);
      onRefresh();
    } catch (error) {
      console.error('Error toggling service:', error);
    }
  };


  const onManageRooms = async (service: Service) => {
    setSelectedService(service);
    try {
      const [allRooms, assignedRooms] = await Promise.all([
        adminService.getRooms(),
        adminService.getServiceRooms(service.id as number)
      ]);
      setRooms(allRooms);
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
      await fetch(`/api/admin/services/${selectedService.id}/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room_ids: serviceRoomIds }),
      });
      setOpenDialog(null);
      setSelectedService(null);
      setServiceRoomIds([]);
      onRefresh();
    } catch (error) {
      console.error('Error saving service rooms:', error);
    }
  };

  const toggleServiceRoom = (roomId: number) => {
    setServiceRoomIds(prev =>
      prev.includes(roomId)
        ? prev.filter(id => id !== roomId)
        : [...prev, roomId]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-xl font-bold">Catálogo de Serviços</h3>
        <Button onClick={handleOpenCreate} className="bg-green-600 hover:bg-green-700 text-white">
          <Plus className="w-4 h-4 mr-2" />
          Novo Serviço
        </Button>
      </div>

      {services.length === 0 ? (
        <Card className="border-2 border-dashed">
          <CardContent className="pt-12 pb-12 text-center">
            <div className="mb-6">
              <div className="w-24 h-24 mx-auto rounded-full bg-green-100 flex items-center justify-center mb-4">
                <Plus className="w-12 h-12 text-green-600" />
              </div>
              <h3 className="text-2xl font-bold mb-2">Nenhum Serviço Configurado</h3>
              <p className="text-gray-600 mb-6">Cadastre seus serviços de atendimento para começar a gerar senhas</p>
              <Button onClick={handleOpenCreate} className="bg-green-600 hover:bg-green-700 text-white">
                <Plus className="w-4 h-4 mr-2" />
                Criar Primeiro Serviço
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {services.map((service) => (
            <Card key={service.id} className="border-2">
              <CardContent className="pt-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold" style={{ backgroundColor: service.color || undefined }}>
                      {service.prefix}
                    </div>
                    <div>
                      <h4 className="font-semibold text-lg leading-none mb-2">{service.name}</h4>
                      <div className="flex gap-2">
                        {service.is_active === 1 ? (
                          <Badge className="bg-green-500 hover:bg-green-600 text-white border-0">Ativo</Badge>
                        ) : (
                          <Badge variant="outline">Inativo</Badge>
                        )}
                        <Badge variant="outline">{units.find(u => u.id === service.unit_id)?.name || 'Unidade não encontrada'}</Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => service.id !== undefined && handleToggleActive(service.id)}>
                      {service.is_active === 1 ? 'Desativar' : 'Ativar'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onManageRooms(service)} className="text-purple-600 border-purple-200 hover:bg-purple-50">
                      <DoorOpen className="w-4 h-4 mr-1" />
                      Salas
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleOpenEdit(service)}>Editar</Button>
                    <Button variant="outline" size="sm" onClick={() => service.id !== undefined && handleDelete(service.id)} className="text-red-600 hover:bg-red-50">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={openDialog === 'service'} onOpenChange={(open) => setOpenDialog(open ? 'service' : null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingService ? 'Editar Serviço' : 'Criar Novo Serviço'}</DialogTitle>
            <DialogDescription>Configure os detalhes do serviço de atendimento.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
            <div className="space-y-2">
              <Label className="text-sm font-bold text-slate-600 ml-1">Unidade Responsável *</Label>
              <Select value={formData.unit_id?.toString()} onValueChange={(v) => setFormData({ ...formData, unit_id: parseInt(v) })}>
                <SelectTrigger className="h-14 rounded-2xl border-slate-200 bg-slate-50 focus:ring-blue-500 font-semibold">
                  <SelectValue placeholder="Selecione a unidade..." />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-slate-100 shadow-xl">
                  {units.map(u => <SelectItem key={u.id} value={u.id?.toString() || ''} className="font-medium">{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-bold text-slate-600 ml-1">Nome do Serviço *</Label>
              <Input 
                value={formData.name || ''} 
                onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
                placeholder="Ex: Financeiro, Recepção..." 
                className={`h-14 rounded-2xl border-slate-200 bg-slate-50 focus:ring-blue-500 font-semibold ${errors.name ? 'border-red-500' : ''}`}
              />
              {errors.name && <p className="text-red-500 text-[10px] ml-2 font-bold uppercase">{errors.name}</p>}
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-bold text-slate-600 ml-1">Sigla da Senha *</Label>
              <Input 
                value={formData.prefix || ''} 
                onChange={(e) => setFormData({ ...formData, prefix: e.target.value.toUpperCase() })} 
                maxLength={3} 
                className={`h-14 rounded-2xl border-slate-200 bg-slate-50 focus:ring-blue-500 text-center font-black text-xl tracking-widest uppercase ${errors.prefix ? 'border-red-500' : ''}`} 
              />
              {errors.prefix && <p className="text-red-500 text-[10px] ml-2 font-bold uppercase">{errors.prefix}</p>}
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-bold text-slate-600 ml-1">SLA Estimado (Minutos)</Label>
              <Input 
                type="number" 
                value={formData.sla_minutes || 0} 
                onChange={(e) => setFormData({ ...formData, sla_minutes: parseInt(e.target.value) || 0 })} 
                className={`h-14 rounded-2xl border-slate-200 bg-slate-50 focus:ring-blue-500 font-bold ${errors.sla_minutes ? 'border-red-500' : ''}`}
              />
              {errors.sla_minutes && <p className="text-red-500 text-[10px] ml-2 font-bold uppercase">{errors.sla_minutes}</p>}
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-bold text-slate-600 ml-1">Cor de Exibição</Label>
              <div className={`flex items-center gap-3 p-3 bg-slate-50 rounded-2xl border transition-all duration-300 ${errors.color ? 'border-red-500' : 'border-slate-100 group hover:border-blue-200'}`}>
                <div className="relative group/color overflow-hidden w-12 h-12 rounded-xl shadow-inner border-2 border-white flex-shrink-0">
                  <Input 
                    type="color" 
                    value={formData.color || '#3b82f6'} 
                    onChange={(e) => setFormData({ ...formData, color: e.target.value })} 
                    className="absolute -inset-2 w-[150%] h-[150%] cursor-pointer p-0 border-none bg-transparent" 
                  />
                </div>
                <div className="flex-1">
                  <Input 
                    value={formData.color || '#3b82f6'} 
                    onChange={(e) => setFormData({ ...formData, color: e.target.value })} 
                    className="bg-transparent border-none focus-visible:ring-0 font-mono text-lg font-bold text-slate-700 h-8 p-0"
                    placeholder="#000000"
                  />
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none">Hex Code</p>
                </div>
              </div>
              {errors.color && <p className="text-red-500 text-[10px] ml-2 font-bold uppercase">{errors.color}</p>}
            </div>

            <div className={`flex items-center justify-between p-5 rounded-3xl border-2 transition-all duration-500 ${formData.allow_normal !== false ? 'bg-blue-50/50 border-blue-100' : 'bg-slate-50 border-slate-100 grayscale'}`}>
              <div className="space-y-1">
                <Label className="text-base font-black text-slate-800 tracking-tight">Atendimento Normal</Label>
                <p className="text-xs text-slate-500 font-medium leading-relaxed max-w-[200px]">
                  Permitir a geração de senhas comuns para este serviço no Totem.
                </p>
              </div>
              <Switch 
                checked={formData.allow_normal !== false} 
                onCheckedChange={(v) => setFormData({ ...formData, allow_normal: v })} 
                className="data-[state=checked]:bg-blue-600 scale-125"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(null)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={!formData.name?.trim() || !formData.prefix?.trim()} className="bg-green-600 text-white">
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
