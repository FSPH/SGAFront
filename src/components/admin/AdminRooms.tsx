import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { DoorOpen, Plus, Trash2 } from 'lucide-react';
import { Room, Unit, adminService } from '@/services/adminService';
import { RoomSchema } from '@/shared/types';
import { useAlert } from '@/hooks/useAlert';
import { z } from 'zod';

interface AdminRoomsProps {
  rooms: Room[];
  units: Unit[];
  onRefresh: () => void;
}

export const AdminRooms: React.FC<AdminRoomsProps> = ({ rooms, units, onRefresh }) => {
  const [openDialog, setOpenDialog] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [formData, setFormData] = useState<Partial<Room>>({
    name: '', room_type: 'guiche', max_capacity: 1, unit_id: 0
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { confirm, alertModal } = useAlert();

  const handleOpenCreate = () => {
    setEditingRoom(null);
    setFormData({ name: '', room_type: 'guiche', max_capacity: 1, unit_id: units[0]?.id || 0 });
    setErrors({});
    setOpenDialog(true);
  };

  const handleOpenEdit = (room: Room) => {
    if (editingRoom?.id === room.id) {
      setOpenDialog(true);
      return;
    }
    setEditingRoom(room);
    setFormData(room);
    setOpenDialog(true);
  };

  const handleSubmit = async () => {
    try {
      setErrors({});
      // Validate with Zod
      RoomSchema.parse({ ...formData, id: editingRoom?.id || 0 });

      if (editingRoom && editingRoom.id !== undefined) {
        await adminService.updateRoom(editingRoom.id, formData);
      } else {
        await adminService.createRoom(formData);
      }
      setOpenDialog(false);
      onRefresh();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const newErrors: Record<string, string> = {};
        error.errors.forEach((err) => {
          if (err.path[0]) newErrors[err.path[0].toString()] = err.message;
        });
        setErrors(newErrors);
      } else {
        console.error('Error saving room:', error);
      }
    }
  };

  const handleDelete = (id: number) => {
    confirm(
      'Confirmar Exclusão',
      'Tem certeza que deseja excluir esta sala? Isso pode afetar atendimentos em andamento vinculados a ela.',
      async () => {
        try {
          await adminService.deleteRoom(id);
          onRefresh();
        } catch (error) {
          console.error('Error deleting room:', error);
        }
      }
    );
  };

  const handleToggle = async (id: number) => {
    try {
      await adminService.toggleRoom(id);
      onRefresh();
    } catch (error) {
      console.error('Error toggling room:', error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-xl font-bold">Salas e Guichês</h3>
        <Button onClick={handleOpenCreate} className="bg-purple-600 hover:bg-purple-700">
          <Plus className="w-4 h-4 mr-2" />
          Nova Sala
        </Button>
      </div>

      {rooms.length === 0 ? (
        <Card className="border-2 border-dashed">
          <CardContent className="pt-12 pb-12 text-center">
            <div className="mb-6">
              <div className="w-24 h-24 mx-auto rounded-full bg-purple-100 flex items-center justify-center mb-4">
                <DoorOpen className="w-12 h-12 text-purple-600" />
              </div>
              <h3 className="text-2xl font-bold mb-2">Nenhuma Sala Configurada</h3>
              <p className="text-gray-600 mb-6">Cadastre as salas, guichês ou mesas de atendimento da sua unidade</p>
              <Button onClick={handleOpenCreate} className="bg-purple-600 hover:bg-purple-700">
                <Plus className="w-4 h-4 mr-2" />
                Criar Primeira Sala
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rooms.map((room) => (
            <Card key={room.id} className="border-2">
              <CardContent className="pt-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
                      <DoorOpen className="w-6 h-6 text-purple-600" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-lg leading-none mb-2">{room.name}</h4>
                      <div className="flex gap-2 mb-2">
                        {room.is_active === 1 ? (
                          <Badge className="bg-green-500 hover:bg-green-600 text-white border-0">Ativo</Badge>
                        ) : (
                          <Badge variant="outline">Inativo</Badge>
                        )}
                        <Badge variant="outline">{room.room_type}</Badge>
                        <Badge variant="secondary">Capadidade: {room.max_capacity}</Badge>
                      </div>
                      <p className="text-xs text-gray-500">Unidade: {units.find(u => u.id === room.unit_id)?.name}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => room.id !== undefined && handleToggle(room.id)}>
                      {room.is_active === 1 ? 'Desativar' : 'Ativar'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleOpenEdit(room)}>Editar</Button>
                    <Button variant="outline" size="sm" onClick={() => room.id !== undefined && handleDelete(room.id)} className="text-red-600 hover:bg-red-50">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingRoom ? 'Editar Sala' : 'Nova Sala'}</DialogTitle>
            <DialogDescription>Configure o local de atendimento físico.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Unidade *</Label>
              <Select value={formData.unit_id?.toString()} onValueChange={(v) => setFormData({ ...formData, unit_id: parseInt(v) })}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {units.map(u => <SelectItem key={u.id} value={u.id?.toString() || ''}>{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Nome da Sala/Guichê *</Label>
              <Input 
                value={formData.name || ''} 
                onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
                placeholder="Ex: Guichê 01, Triagem" 
                className={errors.name ? 'border-red-500' : ''}
              />
              {errors.name && <p className="text-red-500 text-xs">{errors.name}</p>}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select value={formData.room_type} onValueChange={(v) => setFormData({ ...formData, room_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="guiche">Guichê</SelectItem>
                    <SelectItem value="sala">Sala</SelectItem>
                    <SelectItem value="consultorio">Consultório</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Capacidade Máx.</Label>
                <Input 
                  type="number" 
                  value={formData.max_capacity} 
                  onChange={(e) => setFormData({ ...formData, max_capacity: parseInt(e.target.value) || 1 })} 
                  className={errors.max_capacity ? 'border-red-500' : ''}
                />
                {errors.max_capacity && <p className="text-red-500 text-xs">{errors.max_capacity}</p>}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={!formData.name?.trim()} className="bg-purple-600">
              {editingRoom ? 'Atualizar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {alertModal}
    </div>
  );
};
