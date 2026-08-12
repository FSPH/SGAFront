import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DoorOpen, Layers } from 'lucide-react';
import { Service, Room } from '@/services/adminService';

interface ServiceRoomsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  service: Service | null;
  rooms: Room[];
  selectedRoomIds: number[];
  onToggleRoom: (roomId: number) => void;
  onSave: () => void;
}

export const ServiceRoomsDialog: React.FC<ServiceRoomsDialogProps> = ({
  isOpen, onClose, service, rooms, selectedRoomIds, onToggleRoom, onSave
}) => {
  const [filterServiceId, setFilterServiceId] = useState<number | 'all' | 'none'>('all');

  // Set default filter to current service on open
  useEffect(() => {
    if (service && service.id !== undefined) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFilterServiceId(service.id);
    } else {
      setFilterServiceId('all');
    }
  }, [service, isOpen]);

  // Extract all unique services from all rooms in this unit
  const allRoomServices = useMemo(() => {
    const serviceMap = new Map<number, { id: number; name: string }>();
    rooms.forEach(r => {
      r.services?.forEach((s: any) => {
        serviceMap.set(s.id, { id: s.id, name: s.name });
      });
    });
    // Ensure the current service is in the list
    if (service && service.id !== undefined) {
      serviceMap.set(service.id, { id: service.id, name: service.name });
    }
    return Array.from(serviceMap.values());
  }, [rooms, service]);

  const unitRooms = service ? rooms.filter(r => r.unit_id === service.unit_id) : [];

  const filteredRooms = unitRooms.filter(room => {
    if (filterServiceId === 'all') return true;
    if (filterServiceId === 'none') return !room.services || room.services.length === 0;
    return room.services?.some((s: any) => s.id === filterServiceId);
  });

  if (!service) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl flex flex-col max-h-[90vh]">
        <DialogHeader className="space-y-3 pb-4 border-b flex-shrink-0">
          <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center mx-auto">
            <DoorOpen className="w-6 h-6 text-green-600" />
          </div>
          <DialogTitle className="text-2xl text-center font-black text-slate-800">Atribuir Salas ao Serviço</DialogTitle>
          <DialogDescription className="text-center text-base">
            Selecione as salas que o serviço <strong>{service.name}</strong> utilizará
          </DialogDescription>
        </DialogHeader>

        {/* Filter Toolbar */}
        <div className="pt-4 px-1 flex-shrink-0">
          <div className="flex items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/50">
            <span className="text-xs font-black text-slate-550 uppercase tracking-wider flex items-center gap-1.5 ml-1">
              <Layers className="w-3.5 h-3.5 text-indigo-500" /> Filtrar Salas:
            </span>
            <Select 
              value={filterServiceId.toString()} 
              onValueChange={(v) => setFilterServiceId(v === 'all' ? 'all' : v === 'none' ? 'none' : parseInt(v))}
            >
              <SelectTrigger className="w-[240px] h-10 rounded-xl border-slate-200 bg-white shadow-sm font-semibold text-xs text-slate-700">
                <SelectValue placeholder="Filtrar por serviço" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all" className="font-semibold text-xs">Todos os Locais</SelectItem>
                <SelectItem value="none" className="font-semibold text-xs text-amber-600">Sem Serviço Vinculado</SelectItem>
                {allRoomServices.map(s => (
                  <SelectItem key={s.id} value={s.id.toString()} className="font-medium text-xs">
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        
        <div className="py-4 overflow-y-auto flex-1 min-h-0">
          {filteredRooms.length === 0 ? (
            <div className="p-8 border-2 border-dashed border-slate-200 rounded-2xl text-center bg-slate-50/50">
              <DoorOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-400">Nenhuma sala correspondente ao filtro</p>
            </div>
          ) : (
            <div className="space-y-2 pr-1">
              {filteredRooms.map(room => {
                const isSelected = room.id !== undefined && selectedRoomIds.includes(room.id);
                return (
                  <div
                    key={room.id}
                    onClick={() => room.id !== undefined && onToggleRoom(room.id)}
                    className={`p-4 rounded-xl cursor-pointer transition-all border-2 flex items-center gap-3 ${
                      isSelected ? 'bg-green-50 border-green-500 shadow-sm' : 'bg-white border-slate-100 hover:border-green-300'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                      isSelected ? 'bg-green-600 border-green-600' : 'border-slate-350 bg-white'
                    }`}>
                      {isSelected && (
                        <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3.5} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                    <DoorOpen className="w-5 h-5 text-purple-600 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base font-black text-slate-800 truncate">{room.name}</span>
                        {room.is_active === 0 && <Badge variant="outline" className="text-[9px] font-black uppercase text-slate-400 border-slate-200">Inativa</Badge>}
                      </div>
                      
                      {/* Badge list of currently assigned services */}
                      <div className="mt-1 flex flex-wrap gap-1">
                        {room.services && room.services.length > 0 ? (
                          room.services.map((s: any) => (
                            <span 
                              key={s.id} 
                              className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200"
                            >
                              {s.name}
                            </span>
                          ))
                        ) : (
                          <span className="text-[9px] font-medium text-slate-400 italic">Nenhum serviço</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex gap-3 pt-4 border-t flex-shrink-0">
          <Button variant="outline" onClick={onClose} className="h-11 rounded-xl font-bold flex-1 md:flex-initial">Cancelar</Button>
          <Button onClick={onSave} className="h-11 bg-green-600 hover:bg-green-700 font-black text-white rounded-xl flex-1 md:flex-initial">Salvar Salas</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
