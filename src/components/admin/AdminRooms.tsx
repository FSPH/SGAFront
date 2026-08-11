import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { DoorOpen, Plus, Trash2, Pencil, CheckCircle, XCircle, Check, Layers } from 'lucide-react';
import { Room, Unit, Service, adminService } from '@/services/adminService';
import { RoomSchema } from '@/shared/types';
import { useAlert } from '@/hooks/useAlert';
import { z } from 'zod';

interface AdminRoomsProps {
  rooms: Room[];
  units: Unit[];
  onRefresh: () => void;
}

const ROOM_TYPE_LABELS: Record<string, string> = {
  guiche: 'Guichê',
  sala: 'Sala',
  consultorio: 'Consultório',
};

export const AdminRooms: React.FC<AdminRoomsProps> = ({ rooms, units, onRefresh }) => {
  const [openDialog, setOpenDialog] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [formData, setFormData] = useState<Partial<Room>>({ name: '', room_type: 'guiche', max_capacity: 1, unit_id: 0, can_finalize: 0, priority_alternation_count: 0 });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Serviços vinculados à sala
  const [allServices, setAllServices] = useState<Service[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);
  const [filterServiceId, setFilterServiceId] = useState<number | null>(null);

  const { confirm, alertModal } = useAlert();

  // Carrega todos os serviços uma única vez
  useEffect(() => {
    adminService.getServices()
      .then(setAllServices)
      .catch(err => console.error('Erro ao carregar serviços:', err));
  }, []);

  // Serviços filtrados pela unidade selecionada no formulário
  const unitServices = allServices.filter(
    s => s.is_active === 1 && (!formData.unit_id || s.unit_id === formData.unit_id)
  );

  const handleOpenCreate = () => {
    setEditingRoom(null);
    setFormData({ name: '', room_type: 'guiche', max_capacity: 1, unit_id: units[0]?.id || 0, can_finalize: 0, priority_alternation_count: 0 });
    setSelectedServiceIds([]);
    setErrors({});
    setOpenDialog(true);
  };

  const handleOpenEdit = async (room: Room) => {
    if (editingRoom?.id === room.id) { setOpenDialog(true); return; }
    setEditingRoom(room);
    setFormData(room);
    setErrors({});
    // Pré-carrega os serviços já vinculados à sala usando os dados que já vieram na listagem
    if (room.services && Array.isArray(room.services)) {
      setSelectedServiceIds(room.services.map((s: any) => s.id));
    } else {
      setSelectedServiceIds([]);
    }
    setOpenDialog(true);
  };

  const handleUnitChange = (unitId: number) => {
    // Ao trocar unidade, limpa os serviços selecionados (evita vínculos cruzados)
    setFormData(prev => ({ ...prev, unit_id: unitId }));
    setSelectedServiceIds([]);
  };

  const toggleService = (serviceId: number) => {
    setSelectedServiceIds(prev =>
      prev.includes(serviceId) ? prev.filter(id => id !== serviceId) : [...prev, serviceId]
    );
  };

  const handleSubmit = async () => {
    try {
      setSaving(true);
      setErrors({});
      RoomSchema.parse({ ...formData, id: editingRoom?.id || 0 });

      let roomId: number;
      if (editingRoom && editingRoom.id !== undefined) {
        await adminService.updateRoom(editingRoom.id, formData);
        roomId = editingRoom.id;
      } else {
        const created: any = await adminService.createRoom(formData);
        roomId = created.id;
      }

      // Salva os vínculos com serviços
      await adminService.saveRoomServices(roomId, selectedServiceIds);

      setOpenDialog(false);
      onRefresh();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const newErrors: Record<string, string> = {};
        error.errors.forEach(err => { if (err.path[0]) newErrors[err.path[0].toString()] = err.message; });
        setErrors(newErrors);
      } else {
        console.error('Erro ao salvar sala:', error);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (id: number) => {
    confirm('Confirmar Exclusão', 'Tem certeza que deseja excluir esta sala? Isso pode afetar atendimentos em andamento vinculados a ela.', async () => {
      try { await adminService.deleteRoom(id); onRefresh(); }
      catch (error) { console.error('Error deleting room:', error); }
    });
  };

  const handleToggle = async (id: number) => {
    try { await adminService.toggleRoom(id); onRefresh(); }
    catch (error) { console.error('Error toggling room:', error); }
  };

  const filteredRooms = rooms.filter(room => {
    if (!filterServiceId) return true;
    return room.services?.some((s: any) => s.id === filterServiceId);
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Salas e Guichês</h3>
          <p className="text-xs text-slate-400 font-medium mt-0.5">{rooms.length} sala{rooms.length !== 1 ? 's' : ''} cadastrada{rooms.length !== 1 ? 's' : ''}</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          {/* Filtro por serviço */}
          <Select 
            value={filterServiceId?.toString() || "all"} 
            onValueChange={(v) => setFilterServiceId(v === "all" ? null : parseInt(v))}
          >
            <SelectTrigger className="w-[200px] h-10 rounded-xl border-slate-200 bg-white shadow-sm font-semibold text-xs text-slate-700">
              <SelectValue placeholder="Filtrar por serviço" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all" className="font-semibold text-xs">Todos os Serviços</SelectItem>
              {allServices.map(s => (
                <SelectItem key={s.id} value={s.id?.toString() || ""} className="font-medium text-xs">
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <button
            onClick={handleOpenCreate}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-500 to-indigo-600 text-white text-sm font-black rounded-xl shadow-sm hover:shadow-indigo-200 hover:-translate-y-0.5 active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4" />
            Nova Sala
          </button>
        </div>
      </div>

      {filteredRooms.length === 0 ? (
        <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-indigo-200/60 p-12 text-center">
          <div className="w-20 h-20 mx-auto rounded-full bg-indigo-100 flex items-center justify-center mb-4">
            <DoorOpen className="w-10 h-10 text-indigo-600" />
          </div>
          <h3 className="text-xl font-black text-slate-800 mb-2">Nenhuma Sala Encontrada</h3>
          <p className="text-slate-400 text-sm font-medium mb-6">Não existem salas cadastradas que correspondem ao filtro selecionado.</p>
          <button
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-violet-500 to-indigo-600 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 transition-all"
          >
            <Plus className="w-4 h-4" /> Criar Sala
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRooms.map((room) => (
            <div key={room.id} className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-5 hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className="flex items-start justify-between gap-3">
                {/* Icon + Info */}
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-indigo-100 border border-indigo-200/60 flex items-center justify-center flex-shrink-0">
                    <DoorOpen className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-black text-slate-800 text-base leading-none mb-2 truncate">{room.name}</h4>
                    <div className="flex flex-wrap gap-1.5 mb-1">
                      {room.is_active === 1
                        ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider border border-emerald-200">
                            <CheckCircle className="w-3 h-3" /> Ativo
                          </span>
                        : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-400 text-[10px] font-black uppercase tracking-wider border border-slate-200">
                            <XCircle className="w-3 h-3" /> Inativo
                          </span>
                      }
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-600 text-[10px] font-black uppercase tracking-wider border border-indigo-100">
                        {ROOM_TYPE_LABELS[room.room_type] || room.room_type}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-500 text-[10px] font-bold border border-slate-200">
                        Cap. {room.max_capacity}
                      </span>
                      {room.can_finalize === 1 && (
                        <span className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-700 text-[10px] font-black uppercase tracking-wider border border-amber-200">
                          Finaliza Geral
                        </span>
                      )}
                      {room.priority_alternation_count && room.priority_alternation_count > 0 ? (
                        <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 text-[10px] font-black uppercase tracking-wider border border-blue-200">
                          Alternância: {room.priority_alternation_count}
                        </span>
                      ) : null}
                    </div>
                    
                    {/* Serviços vinculados */}
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {room.services && room.services.length > 0 ? (
                        room.services.map((s: any) => (
                          <span
                            key={s.id}
                            style={{ backgroundColor: s.color + '15', color: s.color, borderColor: s.color + '30' }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[9px] font-black border uppercase tracking-wider"
                          >
                            {s.name}
                          </span>
                        ))
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 text-rose-600 text-[9px] font-bold border border-rose-100 uppercase tracking-wider">
                          ⚠️ Sem Serviço
                        </span>
                      )}
                    </div>

                    <p className="text-[10px] text-slate-450 font-semibold uppercase tracking-wider mt-2">
                      📍 {units.find(u => u.id === room.unit_id)?.name || 'Unidade não encontrada'}
                    </p>
                  </div>
                </div>
                {/* Actions */}
                <div className="flex gap-1.5 flex-shrink-0">
                  <button onClick={() => room.id !== undefined && handleToggle(room.id)} className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wide rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-all">
                    {room.is_active === 1 ? 'Desativar' : 'Ativar'}
                  </button>
                  <button onClick={() => handleOpenEdit(room)} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-slate-500 hover:text-sky-600 transition-all">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => room.id !== undefined && handleDelete(room.id)} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-500 transition-all">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dialog */}
      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-black text-slate-800">{editingRoom ? 'Editar Sala' : 'Nova Sala'}</DialogTitle>
            <DialogDescription>Configure o local de atendimento e os serviços que ele atende.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 max-h-[70vh] overflow-y-auto pr-1">
            {/* Unidade */}
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Unidade *</Label>
              <Select value={formData.unit_id?.toString()} onValueChange={(v) => handleUnitChange(parseInt(v))}>
                <SelectTrigger className="h-11 rounded-xl border-slate-200 bg-slate-50"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  {units.map(u => <SelectItem key={u.id} value={u.id?.toString() || ''}>{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* Nome */}
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Nome da Sala/Guichê *</Label>
              <Input value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Guichê 01, Triagem" className={`h-11 rounded-xl border-slate-200 bg-slate-50 ${errors.name ? 'border-red-400' : ''}`} />
              {errors.name && <p className="text-red-500 text-[10px] ml-1 font-bold uppercase">{errors.name}</p>}
            </div>

            {/* Tipo + Capacidade */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Tipo</Label>
                <Select value={formData.room_type} onValueChange={(v) => setFormData({ ...formData, room_type: v })}>
                  <SelectTrigger className="h-11 rounded-xl border-slate-200 bg-slate-50"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="guiche">Guichê</SelectItem>
                    <SelectItem value="sala">Sala</SelectItem>
                    <SelectItem value="consultorio">Consultório</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Capacidade Máx.</Label>
                <Input type="number" value={formData.max_capacity} onChange={(e) => setFormData({ ...formData, max_capacity: parseInt(e.target.value) || 1 })} className={`h-11 rounded-xl border-slate-200 bg-slate-50 ${errors.max_capacity ? 'border-red-400' : ''}`} />
                {errors.max_capacity && <p className="text-red-500 text-[10px] ml-1 font-bold uppercase">{errors.max_capacity}</p>}
              </div>
            </div>

            {/* Can finalize */}
            <div className="flex items-center space-x-2 pt-1 ml-1">
              <input
                type="checkbox"
                id="can_finalize"
                checked={formData.can_finalize === 1}
                onChange={(e) => setFormData({ ...formData, can_finalize: e.target.checked ? 1 : 0 })}
                className="w-4 h-4 text-indigo-600 border-slate-350 rounded focus:ring-indigo-500 cursor-pointer"
              />
              <Label htmlFor="can_finalize" className="text-xs font-black text-slate-700 uppercase tracking-wider cursor-pointer select-none">
                Permitir Finalizar Atendimento Geral (Paciente Inapto)
              </Label>
            </div>

            {/* Alternancia */}
            <div className="space-y-2 mt-4">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Alternância de Prioridade (Qtd) *</Label>
              <Input type="number" min="0" value={formData.priority_alternation_count || 0} onChange={(e) => setFormData({ ...formData, priority_alternation_count: parseInt(e.target.value) || 0 })} className={`h-11 rounded-xl border-slate-200 bg-slate-50`} />
              <p className="text-[10px] text-slate-400 font-medium ml-1">
                Força a chamada de 1 atendimento normal após N prioridades consecutivas (0 para desativar).
              </p>
            </div>

            {/* ── Serviços vinculados ── */}
            <div className="border-t pt-4 space-y-2">
              <div className="flex items-center gap-2 ml-1 mb-1">
                <Layers className="w-3.5 h-3.5 text-indigo-500" />
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider">Serviços Atendidos</Label>
              </div>
              <p className="text-[11px] text-slate-400 font-medium ml-1 mb-2">
                Selecione quais serviços esta sala pode atender. Apenas serviços da unidade acima são exibidos.
              </p>

              {unitServices.length === 0 ? (
                <div className="py-6 text-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50">
                  <Layers className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
                  <p className="text-slate-400 text-xs font-bold">
                    {formData.unit_id ? 'Nenhum serviço ativo nesta unidade' : 'Selecione uma unidade acima'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto p-1">
                  {unitServices.map(service => {
                    const isSelected = service.id !== undefined && selectedServiceIds.includes(service.id);
                    return (
                      <div
                        key={service.id}
                        onClick={() => service.id !== undefined && toggleService(service.id)}
                        className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-indigo-50 border-indigo-300 shadow-sm'
                            : 'bg-white border-slate-100 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                          isSelected ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-slate-300'
                        }`}>
                          {isSelected && <Check className="w-3 h-3 text-white" />}
                        </div>
                        <div
                          className="w-3 h-3 rounded-full flex-shrink-0"
                          style={{ backgroundColor: service.color || '#6366f1' }}
                        />
                        <span className="font-bold text-slate-800 text-sm flex-1 truncate">{service.name}</span>
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex-shrink-0 bg-slate-100 px-1.5 py-0.5 rounded">
                          {service.prefix}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedServiceIds.length > 0 && (
                <p className="text-[11px] text-indigo-600 font-black ml-1">
                  ✓ {selectedServiceIds.length} serviço{selectedServiceIds.length !== 1 ? 's' : ''} selecionado{selectedServiceIds.length !== 1 ? 's' : ''}
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(false)} disabled={saving}>Cancelar</Button>
            <Button
              onClick={handleSubmit}
              disabled={!formData.name?.trim() || saving}
              className="bg-gradient-to-r from-violet-500 to-indigo-600 text-white font-black"
            >
              {saving ? 'Salvando...' : editingRoom ? 'Atualizar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {alertModal}
    </div>
  );
};
