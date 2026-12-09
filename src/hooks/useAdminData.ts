import { useCallback, useEffect, useRef, useState } from 'react';
import { useWebSocket } from '@/hooks/useWebSocket';
import { adminService, type Unit, type Service, type Room, type PriorityType, type Workflow, type SystemSettings } from '@/services/adminService';
import { applyRoomEvent, isRoomOccupancyEvent, mergeFetchedRooms, parseEventTs, type RoomEvent, type RoomWithTs } from '@/hooks/roomEvents';

/**
 * Dados estruturais das telas de administração (unidades, serviços, salas, prioridades, fluxos e configurações),
 * mantidos em tempo real por WebSocket. Antes ficavam dentro do Admin; agora cada tela usa este hook.
 */
export function useAdminData() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [rooms, setRooms] = useState<(Room & RoomWithTs)[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [priorities, setPriorities] = useState<PriorityType[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  // Offset relógio local - relógio do servidor (ms), estimado pelo ts dos eventos de WebSocket
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  // false até a primeira carga terminar (com sucesso ou erro): as telas mostram skeleton em vez do estado vazio.
  const [loaded, setLoaded] = useState(false);
  const roomsRef = useRef<(Room & RoomWithTs)[]>([]);

  const refresh = useCallback(async () => {
    try {
      const [unitsData, servicesData, roomsData, priorityData, workflowsData] = await Promise.all([
        adminService.getUnits(),
        adminService.getServices(),
        adminService.getRooms(),
        adminService.getPriorityTypes(),
        adminService.getWorkflows(),
      ]);
      setUnits(unitsData);
      setServices(servicesData);
      setRooms((prev) => mergeFetchedRooms(prev, roomsData));
      setPriorities(priorityData);
      setWorkflows(workflowsData);
    } catch (error) {
      console.error('Error fetching base data:', error);
    } finally {
      setLoaded(true);
    }
  }, []);

  const { isConnected } = useWebSocket((message) => {
    if (isRoomOccupancyEvent(message.type)) {
      // Ocupação em tempo real: aplica o evento direto na lista, sem refetch.
      const event = message as RoomEvent;
      const ts = parseEventTs(event.ts);
      if (ts !== null) setServerOffsetMs(Date.now() - ts);
      if (roomsRef.current.some((r) => r.id === Number(event.room_id))) {
        setRooms((prev) => applyRoomEvent(prev, event));
      } else {
        void refresh();
      }
      return;
    }
    if (message.type === 'settings_updated' && message.settings) {
      setSettings(message.settings as SystemSettings);
      return;
    }
    if (['units_updated', 'services_updated', 'rooms_updated', 'priorities_updated', 'workflows_updated', 'ticket_called', 'ticket_finished'].includes(message.type)) {
      void refresh();
    }
  });

  // Ao reconectar o WebSocket (não na primeira vez), um único refetch recupera eventos perdidos.
  const hasConnectedOnceRef = useRef(false);
  useEffect(() => {
    if (!isConnected) return;
    if (hasConnectedOnceRef.current) void refresh();
    hasConnectedOnceRef.current = true;
  }, [isConnected, refresh]);

  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  useEffect(() => {
    adminService.getSettings().then(setSettings).catch((error) => console.error('Error fetching settings:', error));
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial dos dados estruturais (padrão do projeto)
    void refresh();
  }, [refresh]);

  return { units, services, rooms, settings, setSettings, priorities, workflows, serverOffsetMs, isConnected, loaded, refresh };
}
