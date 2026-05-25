import React from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DoorOpen } from 'lucide-react';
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
  if (!service) return null;

  const availableRooms = rooms.filter(r => r.unit_id === service.unit_id);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl flex flex-col max-h-[90vh]">
        <DialogHeader className="space-y-3 pb-4 border-b flex-shrink-0">
          <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center mx-auto">
            <DoorOpen className="w-6 h-6 text-green-600" />
          </div>
          <DialogTitle className="text-2xl text-center">Atribuir Salas ao Serviço</DialogTitle>
          <DialogDescription className="text-center text-base">
            Selecione as salas que o serviço <strong>{service.name}</strong> utilizará
          </DialogDescription>
        </DialogHeader>
        
        <div className="py-6 overflow-y-auto flex-1 min-h-0">
          {availableRooms.length === 0 ? (
            <div className="p-6 border-2 border-dashed border-gray-300 rounded-lg text-center bg-gray-50">
              <DoorOpen className="w-8 h-8 text-gray-400 mx-auto mb-2" />
              <p className="text-sm text-gray-600">Nenhuma sala cadastrada para esta unidade</p>
            </div>
          ) : (
            <div className="space-y-2">
              {availableRooms.map(room => (
                <div
                  key={room.id}
                  onClick={() => room.id !== undefined && onToggleRoom(room.id)}
                  className={`p-3 rounded cursor-pointer transition-all border-2 flex items-center gap-3 ${
                    (room.id !== undefined && selectedRoomIds.includes(room.id)) ? 'bg-green-50 border-green-500' : 'bg-white border-gray-200 hover:border-green-300'
                  }`}
                >
                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${
                    (room.id !== undefined && selectedRoomIds.includes(room.id)) ? 'bg-green-600 border-green-600' : 'border-gray-300'
                  }`}>
                    {(room.id !== undefined && selectedRoomIds.includes(room.id)) && (
                      <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </div>
                  <DoorOpen className="w-5 h-5 text-purple-600" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-medium">{room.name}</span>
                      {room.is_active === 0 && <Badge variant="outline" className="text-xs text-gray-500">Inativa</Badge>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex gap-3 pt-4 border-t flex-shrink-0">
          <Button variant="outline" onClick={onClose} className="h-11">Cancelar</Button>
          <Button onClick={onSave} className="h-11 bg-green-600 hover:bg-green-700">Salvar Salas</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
