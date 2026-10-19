import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { DoorOpen, Plus, Trash2, Pencil, CheckCircle, XCircle, Check, Layers, Ban, ChevronDown, ChevronUp, GripVertical, UserX, AlertTriangle } from 'lucide-react';
import { Room, Unit, Service, adminService } from '@/services/adminService';
import { RoomSchema } from '@/shared/types';
import { useAlert } from '@/hooks/useAlert';
import { getOccupiedCount } from '@/hooks/roomEvents';
import { elapsedSince, formatElapsed } from '@/utils/serverTime';
import { z } from 'zod';

interface CancelReason {
  id: number;
  label: string;
  is_active: number;
  sort_order: number;
}

interface AdminRoomsProps {
  rooms: Room[];
  units: Unit[];
  onRefresh: () => void;
  /** Padrão global de operadores por sala (exibido em "usar padrão global"). */
  defaultMaxOperators?: number;
  /** Relógio local - relógio do servidor (ms), para o tempo ocupado. */
  serverOffsetMs?: number;
}

/** Campos de ocupação/estado calculados que não pertencem ao payload de edição da sala. */
const READ_ONLY_ROOM_FIELDS = [
  'occupants', 'occupants_active', 'occupied_count', 'is_occupied', 'operator_id',
  'max_operators_override', 'active_ticket', 'last_event_ts',
] as const;

const stripReadOnlyFields = (room: Partial<Room>): Partial<Room> => {
  const copy: Record<string, unknown> = { ...room };
  READ_ONLY_ROOM_FIELDS.forEach((k) => delete copy[k]);
  return copy as Partial<Room>;
};

const ROOM_TYPE_LABELS: Record<string, string> = {
  guiche: 'Guiche',
  sala: 'Sala',
  consultorio: 'Consultorio',
};

export const AdminRooms: React.FC<AdminRoomsProps> = ({ rooms, units, onRefresh, defaultMaxOperators, serverOffsetMs = 0 }) => {
  const [openDialog, setOpenDialog] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [formData, setFormData] = useState<Partial<Room>>({ name: '', room_type: 'guiche', max_capacity: 1, max_operators: null, unit_id: 0, can_finalize: 0, priority_alternation_count: 0 });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [allServices, setAllServices] = useState<Service[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);
  const [filterServiceId, setFilterServiceId] = useState<number | null>(null);

  const [cancelReasons, setCancelReasons] = useState<CancelReason[]>([]);
  const [showCancelReasons, setShowCancelReasons] = useState(false);
  const [newReasonLabel, setNewReasonLabel] = useState('');
  const [savingReason, setSavingReason] = useState(false);
  const [editingReasonId, setEditingReasonId] = useState<number | null>(null);
  const [editingReasonLabel, setEditingReasonLabel] = useState('');

  const { confirm, showAlert, alertModal } = useAlert();

  // Relógio para "tempo ocupado" / "último sinal"
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 10000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    adminService.getServices()
      .then(setAllServices)
      .catch(err => console.error('Erro ao carregar servicos:', err));
  }, []);

  const unitServices = allServices.filter(
    s => s.is_active === 1 && (!formData.unit_id || s.unit_id === formData.unit_id)
  );

  const handleOpenCreate = () => {
    setEditingRoom(null);
    setFormData({ name: '', room_type: 'guiche', max_capacity: 1, max_operators: null, unit_id: units[0]?.id || 0, can_finalize: 0, priority_alternation_count: 0 });
    setSelectedServiceIds([]);
    setCancelReasons([]);
    setShowCancelReasons(false);
    setNewReasonLabel('');
    setErrors({});
    setOpenDialog(true);
  };

  const handleOpenEdit = async (room: Room) => {
    if (editingRoom?.id === room.id) { setOpenDialog(true); return; }
    setEditingRoom(room);
    // max_operators no formulário = override da sala (null = usar padrão global)
    setFormData({ ...room, max_operators: room.max_operators_override ?? null });
    setErrors({});
    setShowCancelReasons(false);
    setNewReasonLabel('');
    setEditingReasonId(null);
    if (room.services && Array.isArray(room.services)) {
      setSelectedServiceIds(room.services.map((s: any) => s.id as number));
    } else {
      setSelectedServiceIds([]);
    }
    if (room.id) {
      try {
        const reasons = await adminService.getCancelReasons(room.id);
        setCancelReasons(reasons);
      } catch {
        setCancelReasons([]);
      }
    }
    setOpenDialog(true);
  };

  const handleUnitChange = (unitId: number) => {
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
      const payload = stripReadOnlyFields(formData);

      let roomId: number;
      if (editingRoom && editingRoom.id !== undefined) {
        await adminService.updateRoom(editingRoom.id, payload);
        roomId = editingRoom.id;
      } else {
        const created: any = await adminService.createRoom(payload);
        roomId = created.id;
      }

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
    confirm('Confirmar Exclusao', 'Tem certeza que deseja excluir esta sala?', async () => {
      try { await adminService.deleteRoom(id); onRefresh(); }
      catch (error) { console.error('Error deleting room:', error); }
    });
  };

  const handleToggle = async (id: number) => {
    try { await adminService.toggleRoom(id); onRefresh(); }
    catch (error) { console.error('Error toggling room:', error); }
  };

  const handleAddReason = async () => {
    if (!newReasonLabel.trim() || !editingRoom?.id) return;
    setSavingReason(true);
    try {
      const created = await adminService.createCancelReason(editingRoom.id, {
        label: newReasonLabel.trim(),
        sort_order: cancelReasons.length,
      }) as any;
      setCancelReasons(prev => [...prev, { id: created.id, label: created.label, is_active: 1, sort_order: created.sort_order }]);
      setNewReasonLabel('');
    } catch (err) {
      console.error('Erro ao criar motivo:', err);
    } finally {
      setSavingReason(false);
    }
  };

  const handleSaveReasonEdit = async (id: number) => {
    if (!editingReasonLabel.trim()) return;
    try {
      await adminService.updateCancelReason(id, { label: editingReasonLabel.trim() });
      setCancelReasons(prev => prev.map(r => r.id === id ? { ...r, label: editingReasonLabel.trim() } : r));
      setEditingReasonId(null);
    } catch (err) {
      console.error('Erro ao editar motivo:', err);
    }
  };

  const handleDeleteReason = async (id: number) => {
    try {
      await adminService.deleteCancelReason(id);
      setCancelReasons(prev => prev.filter(r => r.id !== id));
    } catch (err) {
      console.error('Erro ao deletar motivo:', err);
    }
  };

  const handleReleaseOccupant = (roomId: number, operatorId?: number, operatorName?: string | null) => {
    const label = operatorId != null
      ? (operatorName || `Operador #${operatorId}`)
      : 'todos os operadores';
    confirm(
      operatorId != null ? 'Derrubar operador' : 'Derrubar todos',
      operatorId != null
        ? `Deseja derrubar ${label} desta sala? Ele(a) será removido(a) imediatamente e poderá ocupar a sala novamente.`
        : 'Deseja derrubar todos os operadores desta sala? Eles serão removidos imediatamente e poderão ocupar a sala novamente.',
      async () => {
        try {
          await adminService.releaseRoomOccupant(roomId, operatorId);
          showAlert({
            title: 'Sala liberada',
            description: operatorId != null
              ? `${label} foi removido(a) da sala.`
              : 'Todos os operadores foram removidos da sala.',
            type: 'success',
          });
          onRefresh();
        } catch (err) {
          console.error('Erro ao derrubar ocupante:', err);
          showAlert({
            title: 'Erro',
            description: 'Não foi possível derrubar o ocupante.',
            type: 'error',
          });
        }
      },
      'Derrubar',
      'Cancelar'
    );
  };

  const filteredRooms = rooms.filter(room => {
    if (!filterServiceId) return true;
    return room.services?.some((s: any) => s.id === filterServiceId);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Salas e Guiches</h3>
          <p className="text-xs text-slate-400 font-medium mt-0.5">{rooms.length} sala{rooms.length !== 1 ? 's' : ''} cadastrada{rooms.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Select value={filterServiceId?.toString() || "all"} onValueChange={(v) => setFilterServiceId(v === "all" ? null : parseInt(v))}>
            <SelectTrigger className="w-[200px] h-10 rounded-xl border-slate-200 bg-white shadow-sm font-semibold text-xs text-slate-700">
              <SelectValue placeholder="Filtrar por servico" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all" className="font-semibold text-xs">Todos os Servicos</SelectItem>
              {allServices.map(s => (
                <SelectItem key={s.id} value={s.id?.toString() || ""} className="font-medium text-xs">{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button onClick={handleOpenCreate} className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-500 to-indigo-600 text-white text-sm font-black rounded-xl shadow-sm hover:shadow-indigo-200 hover:-translate-y-0.5 active:scale-95 transition-all">
            <Plus className="w-4 h-4" />Nova Sala
          </button>
        </div>
      </div>

      {filteredRooms.length === 0 ? (
        <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-indigo-200/60 p-12 text-center">
          <div className="w-20 h-20 mx-auto rounded-full bg-indigo-100 flex items-center justify-center mb-4">
            <DoorOpen className="w-10 h-10 text-indigo-600" />
          </div>
          <h3 className="text-xl font-black text-slate-800 mb-2">Nenhuma Sala Encontrada</h3>
          <p className="text-slate-400 text-sm font-medium mb-6">Nao existem salas cadastradas que correspondem ao filtro selecionado.</p>
          <button onClick={handleOpenCreate} className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-violet-500 to-indigo-600 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 transition-all">
            <Plus className="w-4 h-4" /> Criar Sala
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRooms.map((room) => (
            <div key={room.id} className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-5 hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-indigo-100 border border-indigo-200/60 flex items-center justify-center shrink-0">
                    <DoorOpen className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-black text-slate-800 text-sm sm:text-base leading-none mb-2 truncate">{room.name}</h4>
                    <div className="flex flex-wrap gap-1.5 mb-1">
                      {room.is_active === 1
                        ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider border border-emerald-200"><CheckCircle className="w-3 h-3" /> Ativo</span>
                        : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-400 text-[10px] font-black uppercase tracking-wider border border-slate-200"><XCircle className="w-3 h-3" /> Inativo</span>
                      }
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-600 text-[10px] font-black uppercase tracking-wider border border-indigo-100">{ROOM_TYPE_LABELS[room.room_type] || room.room_type}</span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-500 text-[10px] font-bold border border-slate-200">Cap. {room.max_capacity}</span>
                      {(room.max_operators ?? 1) > 1 && (
                        <span className="px-2 py-0.5 rounded-lg bg-violet-50 text-violet-700 text-[10px] font-black uppercase tracking-wider border border-violet-200">Op. {room.max_operators}</span>
                      )}
                      {getOccupiedCount(room) > (room.max_operators ?? 1) && (
                        <span role="status" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 text-[10px] font-black uppercase tracking-wider border border-rose-200">
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" /> acima do limite ({getOccupiedCount(room)}/{room.max_operators ?? 1})
                        </span>
                      )}
                      {room.can_finalize === 1 && <span className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-700 text-[10px] font-black uppercase tracking-wider border border-amber-200">Finaliza Geral</span>}
                      {room.priority_alternation_count && room.priority_alternation_count > 0 ? <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 text-[10px] font-black uppercase tracking-wider border border-blue-200">Alternancia: {room.priority_alternation_count}</span> : null}
                    </div>
                    {room.occupants && room.occupants.length > 0 && (
                      <div className="mt-2 space-y-1.5">
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Ocupantes</p>
                        {room.occupants.map((occ) => {
                          const displayName = occ.operator_name?.trim() || `Operador #${occ.operator_id}`;
                          const occupiedFor = elapsedSince(occ.claimed_at, nowMs, serverOffsetMs);
                          const lastSeen = elapsedSince(occ.last_seen_at, nowMs, serverOffsetMs);
                          const isOnline = occ.connected ?? occ.online;
                          return (
                            <div key={occ.operator_id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isOnline ? 'bg-emerald-500' : 'bg-slate-300'}`} aria-hidden="true" />
                                  <span className="text-[11px] font-bold text-slate-700 truncate">{displayName}</span>
                                  <span className="text-[9px] text-slate-400 font-semibold">ID {occ.operator_id}</span>
                                  <span className="text-[9px] text-slate-400 font-semibold uppercase">{isOnline ? 'online' : 'offline'}</span>
                                  {occ.idle && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-black uppercase tracking-wide">ocioso</span>
                                  )}
                                </div>
                                <p className="text-[9px] text-slate-400 font-medium mt-0.5">
                                  {occupiedFor !== null && <>Ocupando há {formatElapsed(occupiedFor)}</>}
                                  {occupiedFor !== null && lastSeen !== null && ' · '}
                                  {lastSeen !== null && <>Último sinal {lastSeen < 5000 ? 'agora' : `há ${formatElapsed(lastSeen)}`}</>}
                                </p>
                              </div>
                              <button
                                type="button"
                                aria-label={`Derrubar ${displayName}`}
                                onClick={() => room.id !== undefined && handleReleaseOccupant(room.id, occ.operator_id, occ.operator_name)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[9px] font-black uppercase tracking-wide rounded-md border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 transition-all shrink-0"
                              >
                                <UserX className="w-3 h-3" aria-hidden="true" /> Derrubar
                              </button>
                            </div>
                          );
                        })}
                        {room.occupants.length > 1 && room.id !== undefined && (
                          <button
                            type="button"
                            onClick={() => handleReleaseOccupant(room.id!)}
                            className="text-[9px] font-black uppercase tracking-wide text-rose-500 hover:text-rose-700"
                          >
                            Derrubar todos
                          </button>
                        )}
                      </div>
                    )}
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {room.services && room.services.length > 0 ? (
                        room.services.map((s: any) => (
                          <span key={s.id} style={{ backgroundColor: s.color + '15', color: s.color, borderColor: s.color + '30' }} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[9px] font-black border uppercase tracking-wider">{s.name}</span>
                        ))
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 text-rose-600 text-[9px] font-bold border border-rose-100 uppercase tracking-wider">Sem Servico</span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-450 font-semibold uppercase tracking-wider mt-2">
                      {units.find(u => u.id === room.unit_id)?.name || 'Unidade nao encontrada'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-slate-100/80 flex-wrap">
                <button onClick={() => room.id !== undefined && handleToggle(room.id)} className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wide rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-all">{room.is_active === 1 ? 'Desativar' : 'Ativar'}</button>
                <button onClick={() => handleOpenEdit(room)} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-slate-500 hover:text-sky-600 transition-all"><Pencil className="w-3.5 h-3.5" /></button>
                <button onClick={() => room.id !== undefined && handleDelete(room.id)} className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-500 transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="w-[94vw] sm:w-full sm:max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6 custom-scrollbar">
          <DialogHeader>
            <DialogTitle className="font-black text-slate-800">{editingRoom ? 'Editar Sala' : 'Nova Sala'}</DialogTitle>
            <DialogDescription>Configure o local de atendimento e os servicos que ele atende.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 max-h-[70vh] overflow-y-auto pr-1">
            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Unidade *</Label>
              <Select value={formData.unit_id?.toString()} onValueChange={(v) => handleUnitChange(parseInt(v))}>
                <SelectTrigger className="h-11 rounded-xl border-slate-200 bg-slate-50"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent className="rounded-xl">{units.map(u => <SelectItem key={u.id} value={u.id?.toString() || ''}>{u.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Nome da Sala/Guiche *</Label>
              <Input value={formData.name || ''} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Guiche 01, Triagem" className={`h-11 rounded-xl border-slate-200 bg-slate-50 ${errors.name ? 'border-red-400' : ''}`} />
              {errors.name && <p className="text-red-500 text-[10px] ml-1 font-bold uppercase">{errors.name}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Tipo</Label>
                <Select value={formData.room_type} onValueChange={(v) => setFormData({ ...formData, room_type: v })}>
                  <SelectTrigger className="h-11 rounded-xl border-slate-200 bg-slate-50"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="guiche">Guiche</SelectItem>
                    <SelectItem value="sala">Sala</SelectItem>
                    <SelectItem value="consultorio">Consultorio</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Capacidade Max.</Label>
                <Input type="number" min={1} value={formData.max_capacity} onChange={(e) => setFormData({ ...formData, max_capacity: parseInt(e.target.value) || 1 })} className={`h-11 rounded-xl border-slate-200 bg-slate-50 ${errors.max_capacity ? 'border-red-400' : ''}`} />
                {errors.max_capacity && <p className="text-red-500 text-[10px] ml-1 font-bold uppercase">{errors.max_capacity}</p>}
                <p className="text-[10px] text-slate-400 font-medium ml-1">Atendimentos simultaneos por operador.</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="room-max-operators" className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Max. Operadores</Label>
              <div className="flex items-center gap-2 ml-1">
                <Checkbox
                  id="room-use-default-max"
                  checked={formData.max_operators == null}
                  onCheckedChange={(checked) =>
                    setFormData({ ...formData, max_operators: checked === true ? null : (defaultMaxOperators ?? 1) })
                  }
                />
                <Label htmlFor="room-use-default-max" className="text-xs font-semibold text-slate-600 cursor-pointer">
                  Usar padrão global{defaultMaxOperators != null ? ` (${defaultMaxOperators})` : ''}
                </Label>
              </div>
              {formData.max_operators != null && (
                <Input
                  id="room-max-operators"
                  type="number"
                  min={1}
                  step={1}
                  value={formData.max_operators}
                  onChange={(e) => setFormData({ ...formData, max_operators: parseInt(e.target.value) || 1 })}
                  aria-invalid={errors.max_operators ? true : undefined}
                  className={`h-11 rounded-xl border-slate-200 bg-slate-50 ${errors.max_operators ? 'border-red-400' : ''}`}
                />
              )}
              {errors.max_operators && <p role="alert" className="text-red-500 text-[10px] ml-1 font-bold uppercase">{errors.max_operators}</p>}
              <p className="text-[10px] text-slate-400 font-medium ml-1">Quantos operadores podem ocupar esta sala ao mesmo tempo (ex.: 2 para coleta).</p>
            </div>


            <div className="space-y-2 mt-4">
              <Label className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">Alternancia de Prioridade (Qtd)</Label>
              <Input type="number" min="0" value={formData.priority_alternation_count || 0} onChange={(e) => setFormData({ ...formData, priority_alternation_count: parseInt(e.target.value) || 0 })} className="h-11 rounded-xl border-slate-200 bg-slate-50" />
              <p className="text-[10px] text-slate-400 font-medium ml-1">Forca a chamada de 1 atendimento normal apos N prioridades consecutivas (0 para desativar).</p>
            </div>

            <div className="border-t pt-4 space-y-2">
              <div className="flex items-center gap-2 ml-1 mb-1">
                <Layers className="w-3.5 h-3.5 text-indigo-500" />
                <Label className="text-xs font-black text-slate-600 uppercase tracking-wider">Servicos Atendidos</Label>
              </div>
              <p className="text-[11px] text-slate-400 font-medium ml-1 mb-2">Selecione quais servicos esta sala pode atender.</p>

              {unitServices.length === 0 ? (
                <div className="py-6 text-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50">
                  <Layers className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
                  <p className="text-slate-400 text-xs font-bold">{formData.unit_id ? 'Nenhum servico ativo nesta unidade' : 'Selecione uma unidade acima'}</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto p-1">
                  {unitServices.map(service => {
                    const isSelected = service.id !== undefined && selectedServiceIds.includes(service.id);
                    return (
                      <div key={service.id} onClick={() => service.id !== undefined && toggleService(service.id)} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${isSelected ? 'bg-indigo-50 border-indigo-300 shadow-sm' : 'bg-white border-slate-100 hover:border-slate-300 hover:bg-slate-50'}`}>
                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${isSelected ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-slate-300'}`}>
                          {isSelected && <Check className="w-3 h-3 text-white" />}
                        </div>
                        <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: service.color || '#6366f1' }} />
                        <span className="font-bold text-slate-800 text-sm flex-1 truncate">{service.name}</span>
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex-shrink-0 bg-slate-100 px-1.5 py-0.5 rounded">{service.prefix}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedServiceIds.length > 0 && (
                <p className="text-[11px] text-indigo-600 font-black ml-1">
                  {selectedServiceIds.length} servico{selectedServiceIds.length !== 1 ? 's' : ''} selecionado{selectedServiceIds.length !== 1 ? 's' : ''}
                </p>
              )}
            </div>

            {editingRoom && (
              <div className="border-t pt-4 space-y-3">
                <button type="button" onClick={() => setShowCancelReasons(v => !v)} className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-rose-50 border border-rose-200/60 hover:bg-rose-100/60 transition-colors">
                  <div className="flex items-center gap-2">
                    <Ban className="w-4 h-4 text-rose-600" />
                    <span className="text-xs font-black text-rose-700 uppercase tracking-wider">Motivos de Cancelamento</span>
                    {cancelReasons.length > 0 && <span className="bg-rose-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full">{cancelReasons.length}</span>}
                  </div>
                  {showCancelReasons ? <ChevronUp className="w-4 h-4 text-rose-500" /> : <ChevronDown className="w-4 h-4 text-rose-500" />}
                </button>

                {showCancelReasons && (
                  <div className="space-y-2 pl-1">
                    <p className="text-[11px] text-slate-400 font-medium">Motivos pre-definidos para o operador selecionar ao cancelar. Se nenhum existir, o operador digitara livremente.</p>

                    {cancelReasons.length > 0 && (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {cancelReasons.map(reason => (
                          <div key={reason.id} className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-slate-100 group">
                            <GripVertical className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                            {editingReasonId === reason.id ? (
                              <>
                                <Input value={editingReasonLabel} onChange={e => setEditingReasonLabel(e.target.value)} className="h-7 text-xs flex-1 rounded-lg border-slate-200" autoFocus onKeyDown={e => { if (e.key === 'Enter') handleSaveReasonEdit(reason.id); if (e.key === 'Escape') setEditingReasonId(null); }} />
                                <button onClick={() => handleSaveReasonEdit(reason.id)} className="p-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-600 hover:bg-emerald-100 transition-colors shrink-0"><Check className="w-3.5 h-3.5" /></button>
                                <button onClick={() => setEditingReasonId(null)} className="p-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-400 hover:bg-slate-100 transition-colors shrink-0"><XCircle className="w-3.5 h-3.5" /></button>
                              </>
                            ) : (
                              <>
                                <span className="flex-1 text-xs font-semibold text-slate-700 truncate">{reason.label}</span>
                                <button onClick={() => { setEditingReasonId(reason.id); setEditingReasonLabel(reason.label); }} className="p-1 rounded-lg border border-transparent hover:border-sky-200 hover:bg-sky-50 text-slate-300 hover:text-sky-600 transition-colors shrink-0 opacity-0 group-hover:opacity-100"><Pencil className="w-3.5 h-3.5" /></button>
                                <button onClick={() => handleDeleteReason(reason.id)} className="p-1 rounded-lg border border-transparent hover:border-red-200 hover:bg-red-50 text-slate-300 hover:text-red-500 transition-colors shrink-0 opacity-0 group-hover:opacity-100"><Trash2 className="w-3.5 h-3.5" /></button>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {cancelReasons.length === 0 && (
                      <div className="py-4 text-center rounded-xl border-2 border-dashed border-rose-200 bg-rose-50/30">
                        <Ban className="w-6 h-6 text-rose-300 mx-auto mb-1" />
                        <p className="text-rose-400 text-xs font-bold">Nenhum motivo cadastrado</p>
                        <p className="text-rose-300 text-[10px]">O operador digitara o motivo livremente</p>
                      </div>
                    )}

                    <div className="flex gap-2 pt-1">
                      <Input placeholder="Ex: Paciente desistiu, Erro de cadastro..." value={newReasonLabel} onChange={e => setNewReasonLabel(e.target.value)} className="h-9 text-xs rounded-xl border-slate-200 flex-1" onKeyDown={e => { if (e.key === 'Enter') handleAddReason(); }} />
                      <Button type="button" onClick={handleAddReason} disabled={!newReasonLabel.trim() || savingReason} className="h-9 px-3 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs rounded-xl shrink-0"><Plus className="w-3.5 h-3.5" /></Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDialog(false)} disabled={saving}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={!formData.name?.trim() || saving} className="bg-gradient-to-r from-violet-500 to-indigo-600 text-white font-black">
              {saving ? 'Salvando...' : editingRoom ? 'Atualizar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {alertModal}
    </div>
  );
};