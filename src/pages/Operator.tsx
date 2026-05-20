import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useWebSocket } from '@/hooks/useWebSocket';
import { apiClient } from '@/lib/apiClient';
import {
  Phone,
  Pause,
  Send,
  UserX,
  CheckCircle,
  Star,
  User,
  Loader2,
  Wifi,
  WifiOff,
  Users,
  TrendingUp,
  Activity,
  Timer,
  PlayCircle,
  Building2,
  Briefcase,
  DoorOpen,
  BookOpen,
  ArrowLeft
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAlert } from '@/hooks/useAlert';
import { getUserFullName, getUserId } from '@/utils/authHelpers';

interface Unit {
  id: number;
  name: string;
}

interface Service {
  id: number;
  name: string;
  unit_id: number;
}

interface Room {
  id: number;
  name: string;
  room_type: string;
  unit_id: number;
  max_capacity?: number;
  is_occupied?: number;
  operator_id?: number | null;
}

interface QueueTicket {
  id: number;
  ticket_number: string;
  service_name: string;
  is_priority: number;
  waiting_time: string;
  color: string;
  createdAt: string;
}

interface CurrentTicket extends QueueTicket {
  status: string;
  started_at: string | null;
  paused_at: string | null;
}

function toFirstTwoNames(value: string): string {
  const parts = value
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length <= 2) return parts.join(' ');
  return `${parts[0]} ${parts[1]}`;
}

export default function Operator() {
  const navigate = useNavigate();
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedUnit, setSelectedUnit] = useState<number | null>(null);
  const [selectedService, setSelectedService] = useState<number | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<number | null>(null);
  const [currentTickets, setCurrentTickets] = useState<CurrentTicket[]>([]);
  const [activeTicketId, setActiveTicketId] = useState<number | null>(null);
  const [queue, setQueue] = useState<QueueTicket[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [serviceTime, setServiceTime] = useState<number>(0);
  const [sessionStats, setSessionStats] = useState({ total: 0, avgTime: 0 });
  const [showResumeDialog, setShowResumeDialog] = useState(false);
  const [resumeReason, setResumeReason] = useState('');
  const { showAlert, alertModal } = useAlert();
  const operatorUserId = getUserId();
  const operatorUserIdStr = operatorUserId !== null ? String(operatorUserId) : null;
  const operatorName = toFirstTwoNames(getUserFullName() || 'Usuário');

  const requireOperatorUserId = () => {
    if (operatorUserId === null) {
      showAlert({
        title: 'Sessão inválida',
        description: 'Não foi possível identificar o usuário logado.',
        type: 'error',
      });
      return null;
    }
    return operatorUserId;
  };

  const roomIdRef = useRef(selectedRoom);

  const releaseRoom = async (roomId: number) => {
    const userId = getUserId();
    if (!userId) return;
    try {
      await apiClient(`/api/operator/rooms/${roomId}/release`, {
        method: 'POST',
        body: JSON.stringify({ user_id: userId }),
      });
    } catch (e) {
      console.error('Erro ao liberar sala:', e);
    }
  };

  useEffect(() => {
    roomIdRef.current = selectedRoom;
  }, [selectedRoom]);

  // Release room on unmount
  useEffect(() => {
    return () => {
      if (roomIdRef.current) {
        releaseRoom(roomIdRef.current);
      }
    };
  }, []);

  const { isConnected } = useWebSocket((message) => {
    if (['ticket_created', 'ticket_called', 'ticket_finished', 'ticket_next_step', 'ticket_started'].includes(message.type)) {
      fetchState();
    }
  }, { userId: operatorUserIdStr });

  // Timer for service time
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    const activeTicket = currentTickets.find(t => t.id === activeTicketId);

    if (activeTicket?.status === 'in_service' && activeTicket.started_at) {
      interval = setInterval(() => {
        let startedAtStr = activeTicket.started_at!;
        if (!startedAtStr.includes('T') && !startedAtStr.includes('Z')) startedAtStr = startedAtStr.replace(' ', 'T') + 'Z';
        const start = new Date(startedAtStr).getTime();
        const now = new Date().getTime();
        setServiceTime(Math.max(0, Math.floor((now - start) / 1000)));
      }, 1000);
    } else if (activeTicket?.status === 'paused' && activeTicket.started_at && activeTicket.paused_at) {
      let startedAtStr = activeTicket.started_at;
      if (!startedAtStr.includes('T') && !startedAtStr.includes('Z')) startedAtStr = startedAtStr.replace(' ', 'T') + 'Z';
      let pausedAtStr = activeTicket.paused_at;
      if (!pausedAtStr.includes('T') && !pausedAtStr.includes('Z')) pausedAtStr = pausedAtStr.replace(' ', 'T') + 'Z';
      const start = new Date(startedAtStr).getTime();
      const end = new Date(pausedAtStr).getTime();
      setServiceTime(Math.max(0, Math.floor((end - start) / 1000)));
    } else {
      setServiceTime(0);
    }
    return () => clearInterval(interval);
  }, [currentTickets, activeTicketId]);

  // Keyboard shortcuts
  useEffect(() => {
    const activeTicket = currentTickets.find(t => t.id === activeTicketId);
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'n') {
          e.preventDefault();
          handleCallNext();
        } else if (e.key === 'i' && activeTicket?.status === 'called') {
          e.preventDefault();
          handleStartService();
        } else if (e.key === 'f' && activeTicket?.status === 'in_service') {
          e.preventDefault();
          handleFinish();
        }
      }
    };
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [currentTickets, activeTicketId]);

  useEffect(() => {
    fetchUnits();
    fetchServices();
    fetchRooms();
  }, []);

  // Polling para manter as salas atualizadas e sumirem em tempo real caso outro ocupe
  useEffect(() => {
    if (!selectedRoom) {
      const interval = setInterval(() => {
        fetchRooms();
      }, 5000); // Atualiza a lista a cada 5 segundos
      return () => clearInterval(interval);
    }
  }, [selectedRoom]);

  useEffect(() => {
    if (selectedRoom) {
      fetchState();
      const interval = setInterval(() => {
        fetchState();
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [selectedRoom]);

  const fetchUnits = async () => {
    try {
      const data = await apiClient<Unit[]>('/api/admin/units');
      setUnits(data);
    } catch (error) {
      console.error('Error fetching units:', error);
    }
  };

  const fetchServices = async () => {
    try {
      const data = await apiClient<Service[]>('/api/admin/services');
      setServices(data);
    } catch (error) {
      console.error('Error fetching services:', error);
    }
  };

  const fetchRooms = async () => {
    try {
      const data = await apiClient<Room[]>('/api/admin/rooms');
      setRooms(data);
    } catch (error) {
      console.error('Error fetching rooms:', error);
    }
  };


  const fetchState = async () => {
    if (!selectedRoom) return;
    try {
      const params = new URLSearchParams({ room_id: String(selectedRoom) });

      const data = await apiClient<any>(`/api/operator/state?${params.toString()}`);
      const currentTicketsData = Array.isArray(data.currentTickets) ? data.currentTickets : [];

      if (currentTicketsData.length > 0) {
        setCurrentTickets(prev => {
          return currentTicketsData.map((newT: any) => {
            const oldT = prev.find(pt => pt.id === newT.id);
            if (oldT && oldT.status === 'in_service' && newT.status === 'in_service' && !newT.started_at) {
              return { ...newT, started_at: oldT.started_at };
            }
            if (oldT && oldT.status === 'paused' && newT.status === 'paused' && (!newT.paused_at || !newT.started_at)) {
              return { ...newT, started_at: newT.started_at || oldT.started_at, paused_at: newT.paused_at || oldT.paused_at };
            }
            // Protect against timezones if the server sends a timezone-less string we might need to fix it?
            // Actually, just returning what we have is better if server drops it.
            return newT;
          });
        });
        setActiveTicketId(prev => {
          const exists = currentTicketsData.find((ticket: any) => ticket.id === prev);
          return exists ? prev : currentTicketsData[0].id;
        });
      } else {
        setCurrentTickets([]);
        setActiveTicketId(null);
      }
      setQueue(Array.isArray(data.queue) ? data.queue : []);
      setHistory(Array.isArray(data.history) ? data.history : []);
      
      // Update today stats from server
      if (data.stats) {
        setSessionStats({
          total: data.stats.total || 0,
          avgTime: data.stats.avgTime || 0
        });
      }
    } catch (error) {
      console.error('Error fetching operator state:', error);
    }
  };

  const handleRecall = async () => {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

      await apiClient(`/api/operator/tickets/${activeTicketId}/recall`, {
        method: 'POST',
        body: JSON.stringify({ user_id: userId }),
      });
    } catch (error) {
      console.error('Error recalling ticket:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCallSpecific = async (ticketId: number) => {
    if (!selectedRoom) return;
    const roomData = rooms.find(r => r.id === selectedRoom);
    if (roomData && currentTickets.length >= (roomData.max_capacity || 1)) {
      showAlert({
        title: 'Capacidade Máxima',
        description: 'Esta sala atingiu a capacidade máxima de atendimentos simultâneos.',
        type: 'warning'
      });
      return;
    }
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

      const data = await apiClient<any>(`/api/operator/tickets/${ticketId}/call`, {
        method: 'POST',
        body: JSON.stringify({ room_id: selectedRoom, user_id: userId }),
      });
      if (data.success) {
        fetchState();
      } else if (data.error) {
        showAlert({
          title: 'Atenção',
          description: data.error,
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Error calling specific ticket:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCallNext = async () => {
    if (!selectedRoom) return;
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

      const data = await apiClient<any>('/api/operator/call-next', {
        method: 'POST',
        body: JSON.stringify({ room_id: selectedRoom, user_id: userId }),
      });
      if (data.error) {
        showAlert({
          title: 'Atenção',
          description: data.error,
          type: 'error'
        });
        return;
      }
      setNotes('');
      fetchState();
    } catch (error) {
      console.error('Error calling next ticket:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStartService = async () => {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

      await apiClient(`/api/operator/tickets/${activeTicketId}/start`, {
        method: 'POST',
        body: JSON.stringify({ user_id: userId }),
      });
      setCurrentTickets(prev => prev.map(t => t.id === activeTicketId ? { ...t, status: 'in_service', started_at: new Date().toISOString() } : t));
    } catch (error) {
      console.error('Error starting service:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePause = async () => {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      const now = new Date().toISOString();
      const userId = requireOperatorUserId();
      if (userId === null) return;

      await apiClient(`/api/operator/tickets/${activeTicketId}/pause`, {
        method: 'POST',
        body: JSON.stringify({ user_id: userId }),
      });
      setCurrentTickets(prev => prev.map(t => t.id === activeTicketId ? { ...t, status: 'paused', paused_at: now } : t));
    } catch (error) {
      console.error('Error pausing service:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleResume = async () => {
    if (!activeTicketId || !resumeReason.trim()) return;
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

      await apiClient(`/api/operator/tickets/${activeTicketId}/resume`, {
        method: 'POST',
        body: JSON.stringify({ reason: resumeReason, user_id: userId }),
      });
      setShowResumeDialog(false);
      setResumeReason('');
      fetchState();
    } catch (error) {
      console.error('Error resuming service:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAbsent = async () => {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

      await apiClient(`/api/operator/tickets/${activeTicketId}/absent`, {
        method: 'POST',
        body: JSON.stringify({ user_id: userId }),
      });
      setNotes('');
      fetchState();
    } catch (error) {
      console.error('Error marking absent:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFinish = async () => {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

      await apiClient(`/api/operator/tickets/${activeTicketId}/finish`, {
        method: 'POST',
        body: JSON.stringify({ notes, user_id: userId }),
      });
      setNotes('');
      fetchState();
    } catch (error) {
      console.error('Error finishing service:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (!selectedRoom) {
    const filteredServices = selectedUnit ? services.filter(s => s.unit_id === selectedUnit) : [];
   
    const filteredRooms = selectedUnit 
      ? rooms.filter(r => r.unit_id === selectedUnit && (r.is_occupied !== 1 || r.operator_id === operatorUserId)).sort((a, b) => a.name.localeCompare(b.name))
      : [];
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 p-4 md:p-8 flex items-center justify-center relative">
        <button
          onClick={() => navigate('/')}
          className="absolute top-6 left-6 text-white/50 hover:text-white transition-colors flex items-center gap-2 group"
        >
          <div className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center group-hover:bg-white/10 transition-all">
            <ArrowLeft className="w-5 h-5 icon-shrink-0" />
          </div>
          <span className="font-bold text-sm tracking-widest uppercase">Voltar</span>
        </button>
        <div className="max-w-3xl w-full">
          <Card className="border-0 shadow-2xl bg-white/95 backdrop-blur overflow-hidden">
            <CardHeader className="text-center bg-gradient-to-r from-blue-600 via-purple-600 to-blue-600 text-white py-10 px-6 rounded-t-xl">
              <div className="flex justify-center mb-6">
                <div className="w-24 h-24 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center ring-4 ring-white/30">
                  <User className="w-12 h-12" />
                </div>
              </div>
              <CardTitle className="text-4xl font-black mb-3">Dashboard do Operador</CardTitle>
              <p className="text-blue-100/90 text-sm font-semibold mb-2">Operador online: {operatorName}</p>
              <CardDescription className="text-blue-100 text-lg font-medium">Configure seu local de trabalho para iniciar</CardDescription>
            </CardHeader>
            <CardContent className="p-8 md:p-10">
              <div className="space-y-8">
                <div className="space-y-3">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-lg">
                      <span className="text-white font-bold">1</span>
                    </div>
                    <label className="text-lg font-bold text-gray-800 uppercase tracking-wide">Selecione a Unidade</label>
                  </div>
                  <Select
                    value={selectedUnit?.toString() || ''}
                    onValueChange={(value) => {
                      if (selectedRoom) releaseRoom(selectedRoom);
                      setSelectedUnit(parseInt(value));
                      setSelectedService(null);
                      setSelectedRoom(null);
                    }}
                  >
                    <SelectTrigger className="relative h-16 text-lg border-2 border-blue-200 hover:border-blue-400 focus:border-blue-500 transition-all bg-gradient-to-r from-blue-50 to-white shadow-md hover:shadow-lg pl-14">
                      <Building2 className="absolute left-4 w-6 h-6 text-blue-500" />
                      <SelectValue placeholder="Escolha a unidade" />
                    </SelectTrigger>
                    <SelectContent>
                      {units.map((unit) => (
                        <SelectItem key={unit.id} value={unit.id.toString()} className="text-lg py-4 cursor-pointer">
                          {unit.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {selectedUnit && (
                  <div className="animate-in fade-in slide-in-from-top-4 duration-300 space-y-3">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center shadow-lg">
                        <span className="text-white font-bold">2</span>
                      </div>
                      <label className="text-lg font-bold text-gray-800 uppercase tracking-wide">Selecione o Serviço</label>
                    </div>
                    <Select
                      value={selectedService?.toString() || ''}
                      onValueChange={(value) => {
                        if (selectedRoom) releaseRoom(selectedRoom);
                        setSelectedService(parseInt(value));
                        setSelectedRoom(null);
                      }}
                    >
                      <SelectTrigger className="relative h-16 text-lg border-2 border-purple-200 hover:border-purple-400 focus:border-purple-500 transition-all bg-gradient-to-r from-purple-50 to-white shadow-md hover:shadow-lg pl-14">
                        <Briefcase className="absolute left-4 w-6 h-6 text-purple-500" />
                        <SelectValue placeholder="Escolha o serviço" />
                      </SelectTrigger>
                      <SelectContent>
                        {filteredServices.map((service) => (
                          <SelectItem key={service.id} value={service.id.toString()} className="text-lg py-4 cursor-pointer">
                            {service.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {selectedService && (
                  <div className="animate-in fade-in slide-in-from-top-4 duration-300 space-y-3">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center shadow-lg">
                        <span className="text-white font-bold">3</span>
                      </div>
                      <label className="text-lg font-bold text-gray-800 uppercase tracking-wide">Selecione a Sala/Guichê</label>
                    </div>
                    <Select 
                      value={selectedRoom?.toString() || ''}
                      onValueChange={async (value) => {
                        const roomId = parseInt(value);
                        const userId = requireOperatorUserId();
                        if (userId === null) return;
                        
                        try {
                          await apiClient(`/api/operator/rooms/${roomId}/claim`, {
                            method: 'POST',
                            body: JSON.stringify({ user_id: userId }),
                          });
                          setSelectedRoom(roomId);
                        } catch (error: any) {
                          showAlert({
                            title: 'Sala Indisponível',
                            description: error.message || 'Esta sala já está sendo utilizada por outro operador.',
                            type: 'error'
                          });
                          setSelectedRoom(null);
                          
                          fetchRooms();
                        }
                      }}
                    >
                      <SelectTrigger className="relative h-16 text-lg border-2 border-green-200 hover:border-green-400 focus:border-green-500 transition-all bg-gradient-to-r from-green-50 to-white shadow-md hover:shadow-lg pl-14">
                        <DoorOpen className="absolute left-4 w-6 h-6 text-green-500" />
                        <SelectValue placeholder="Escolha seu guichê/sala" />
                      </SelectTrigger>
                      <SelectContent>
                        {filteredRooms.map((room) => (
                          <SelectItem key={room.id} value={room.id.toString()} className="text-lg py-4 cursor-pointer">
                            {room.name} ({room.room_type}) {room.is_occupied === 1 && room.operator_id !== operatorUserId ? '— Ocupada (Visual)' : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
        {alertModal}
      </div>
    );
  }

  const selectedRoomData = rooms.find(r => r.id === selectedRoom);
  const selectedUnitData = units.find(u => u.id === selectedUnit);
  const selectedServiceData = services.find(s => s.id === selectedService);
  const priorityCount = queue.filter(t => t.is_priority === 1).length;

  return (
    <>
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 p-6">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col xl:flex-row items-center justify-between mb-3 bg-white/20 backdrop-blur-xl rounded-2xl p-3 md:p-4 border border-white/30 shadow-2xl gap-3">
            <div className="flex flex-col md:flex-row items-center gap-4 text-center md:text-left">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-lg transform hover:scale-105 transition-all shrink-0">
                <User className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-col md:flex-row items-center gap-1 md:gap-3">
                  <h1 className="text-lg md:text-xl font-black text-white tracking-tight truncate">Painel Operador</h1>
                  {isConnected ? (
                    <div className="flex items-center gap-1.5 bg-emerald-500/30 text-emerald-100 px-3 py-0.5 rounded-full text-[9px] font-black border border-emerald-400/30 shadow-lg shrink-0 uppercase">
                      <Wifi className="w-3 h-3" />
                      Conectado
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 bg-red-500/30 text-red-100 px-3 py-0.5 rounded-full text-[9px] font-black border border-red-400/30 animate-pulse shadow-lg shrink-0 uppercase">
                      <WifiOff className="w-3 h-3" />
                      Offline
                    </div>
                  )}
                </div>
                <div className="text-blue-100 mt-0.5 text-xs md:text-sm flex flex-wrap justify-center md:justify-start items-center gap-x-2 font-medium opacity-90">
                   <span className="font-semibold normal-case text-blue-100/90">{operatorName}</span>
                   <span className="opacity-40">•</span>
                   <span className="font-black truncate max-w-[120px] uppercase">{selectedUnitData?.name}</span>
                   <span className="opacity-40">/</span>
                   <span className="font-black truncate max-w-[120px] uppercase">{selectedServiceData?.name}</span>
                   <Badge className="bg-white/10 text-white border-0 text-[9px] px-2 py-0 font-black h-4 shrink-0">{selectedRoomData?.name}</Badge>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (selectedRoom) releaseRoom(selectedRoom);
                  setSelectedRoom(null);
                  setSelectedService(null);
                  setSelectedUnit(null);
                }}
                className="h-8 md:h-9 px-3 text-[10px] font-black border-2 border-white/20 bg-white/10 hover:bg-white/20 text-white backdrop-blur transition-all active:scale-95 uppercase tracking-wider"
              >
                <Activity className="w-3 h-3 mr-2" /> Trocar Local
              </Button>

              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 md:h-9 md:w-9 rounded-full border-2 border-white/20 bg-white/10 hover:bg-white/20 text-white backdrop-blur group"
                  >
                    <span className="text-xs font-black">?</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="text-2xl font-bold flex items-center gap-2">
                      <BookOpen className="w-6 h-6 text-blue-600" />
                      Manual do Operador
                    </DialogTitle>
                    <DialogDescription>Guia completo para utilizar o sistema de atendimento</DialogDescription>
                  </DialogHeader>
                  <div className="prose prose-sm max-w-none mt-4">
                    <h3 className="text-xl font-bold text-slate-900 mb-3">🎯 Guia Rápido</h3>
                    <div className="space-y-4 mb-6">
                      <div className="bg-white border border-slate-200 rounded-lg p-4">
                        <h4 className="font-bold text-slate-900 mb-2">1. Chamar Próxima Senha</h4>
                        <p className="text-slate-600 text-sm">Clique no botão "Chamar Próximo" para chamar a senha mais prioritária da fila.</p>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-4">
                        <h4 className="font-bold text-slate-900 mb-2">2. Gerenciar Atendimento</h4>
                        <p className="text-slate-600 text-sm">Use "Iniciar" para começar o tempo, "Pausar" para interrupções (requer justificativa ao retomar) e "Finalizar" para concluir.</p>
                      </div>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          {/* Stats Cards - Compactos para Notebooks */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            {[
              { label: 'Em Espera', value: queue.length, icon: Users, color: 'blue', bg: 'bg-blue-100', text: 'text-blue-600' },
              { label: 'Prioritários', value: priorityCount, icon: Star, color: 'yellow', bg: 'bg-amber-100', text: 'text-amber-600' },
              { label: 'Meus Atendimentos', value: sessionStats.total, icon: TrendingUp, color: 'green', bg: 'bg-emerald-100', text: 'text-emerald-600' },
              { label: 'Tempo Médio', value: formatTime(sessionStats.avgTime), icon: Timer, color: 'purple', bg: 'bg-purple-100', text: 'text-purple-600' }
            ].map((stat, idx) => (
              <Card key={idx} className="border-0 shadow-lg bg-white/95 backdrop-blur-sm overflow-hidden group hover:shadow-xl transition-all border-b-4 border-transparent hover:border-indigo-500/20">
                <CardContent className="p-4 flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-2xl ${stat.bg} flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform duration-300`}>
                    <stat.icon className={`w-6 h-6 ${stat.text}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest truncate leading-none mb-1.5 opacity-70">{stat.label}</p>
                    <p className={`text-xl md:text-2xl font-black ${stat.text} leading-none tracking-tight`}>{stat.value}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {currentTickets.length > 0 ? (
                <Card className="border-2 border-white/30 shadow-2xl bg-white/95 backdrop-blur animate-in fade-in slide-in-from-left-4 duration-500">
                  <CardHeader className="bg-gradient-to-r from-green-600 via-emerald-600 to-blue-600 text-white py-4 md:py-5 px-4 md:px-6 rounded-t-xl">
                    <div className="flex flex-col md:flex-row md:items-center justify-between mb-4 gap-3">
                      <CardTitle className="text-xl md:text-2xl flex items-center gap-3">
                        <div className="w-8 h-8 md:w-10 md:h-10 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                          <Phone className="w-4 h-4 md:w-5 md:h-5" />
                        </div>
                        <span className="truncate">Atendimento em Andamento</span>
                      </CardTitle>
                      {activeTicketId && currentTickets.find(t => t.id === activeTicketId)?.status === 'in_service' && (
                        <div className="flex items-center justify-center gap-2 bg-white/20 px-4 py-2 rounded-full shrink-0">
                          <Timer className="w-4 h-4 md:w-5 md:h-5 animate-pulse" />
                          <span className="text-base md:text-lg font-bold">{formatTime(serviceTime)}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar">
                      {currentTickets.map(ticket => (
                        <button
                          key={ticket.id}
                          onClick={() => setActiveTicketId(ticket.id)}
                          className={`px-3 md:px-4 py-2 rounded-t-lg font-black text-[11px] md:text-sm transition-colors flex items-center gap-2 whitespace-nowrap ${activeTicketId === ticket.id ? 'bg-white text-emerald-700 shadow-sm' : 'bg-white/20 text-blue-100 hover:bg-white/30'}`}
                        >
                          <span>{ticket.ticket_number}</span>
                          {ticket.is_priority === 1 && <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />}
                        </button>
                      ))}
                    </div>
                  </CardHeader>
                  <CardContent className="pt-6 md:pt-8 pb-6 px-4 md:px-8">
                    {(() => {
                      const currentTicket = currentTickets.find(t => t.id === activeTicketId);
                      if (!currentTicket) return <div className="text-center p-8">Selecione um atendimento</div>;
                      return (
                        <div className="animate-in fade-in zoom-in-95 duration-300">
                          <div className="flex flex-col md:flex-row items-center md:items-start justify-between mb-8 pb-6 border-b-2 border-gray-100 gap-4">
                            <div className="text-center md:text-left">
                              <div className="flex flex-col md:flex-row items-center gap-4 mb-3">
                                <div className="text-5xl md:text-6xl font-black tracking-tight" style={{ color: currentTicket.color }}>{currentTicket.ticket_number}</div>
                                {currentTicket.status === 'in_service' && (
                                  <div className="flex items-center gap-2 bg-green-100 text-green-700 px-3 py-1 rounded-full text-xs md:text-sm font-bold">
                                    <PlayCircle className="w-4 h-4" /> Em atendimento
                                  </div>
                                )}
                              </div>
                              <div className="text-lg md:text-xl font-bold text-gray-700 mb-2 truncate">{currentTicket.service_name}</div>
                            </div>
                            {currentTicket.is_priority === 1 && (
                              <Badge className="bg-gradient-to-r from-yellow-400 to-amber-500 text-black px-4 py-2 text-sm md:text-base font-black shadow-lg uppercase tracking-wider">
                                <Star className="w-4 h-4 mr-2" fill="currentColor" /> Prioritário
                              </Badge>
                            )}
                          </div>
                          <div className="space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              {currentTicket.status === 'called' && (
                                <>
                                  <Button onClick={handleStartService} disabled={loading} className="h-14 md:h-16 text-base md:text-lg bg-green-600 hover:bg-green-700 text-white font-black shadow-lg transition-all active:scale-95">
                                    <CheckCircle className="mr-3 w-5 h-5 md:w-6 md:h-6" /> Iniciar Atendimento
                                  </Button>
                                  <Button onClick={handleRecall} disabled={loading} variant="outline" className="h-14 md:h-16 text-base md:text-lg border-2 border-blue-400 text-blue-700 font-bold hover:bg-blue-50 transition-all active:scale-95">
                                    <Phone className="mr-3 w-5 h-5 md:w-6 md:h-6" /> Rechamar
                                  </Button>
                                </>
                              )}
                              {currentTicket.status === 'in_service' && (
                                <Button onClick={handlePause} disabled={loading} variant="outline" className="h-14 md:h-16 text-base md:text-lg border-2 border-amber-400 text-amber-700 font-bold hover:bg-amber-50 transition-all active:scale-95">
                                  <Pause className="mr-3 w-5 h-5 md:w-6 md:h-6" /> Pausar Atendimento
                                </Button>
                              )}
                              {currentTicket.status === 'paused' && (
                                <Button onClick={() => setShowResumeDialog(true)} disabled={loading} variant="outline" className="h-14 md:h-16 text-base md:text-lg border-2 border-green-500 text-green-700 font-bold hover:bg-green-50 transition-all active:scale-95">
                                  <PlayCircle className="mr-3 w-5 h-5 md:w-6 md:h-6" /> Retomar Atendimento
                                </Button>
                              )}
                              <Button onClick={handleMarkAbsent} disabled={loading} variant="outline" className="h-14 md:h-16 text-base md:text-lg border-2 border-red-300 text-red-600 font-bold hover:bg-red-50 transition-all active:scale-95">
                                <UserX className="mr-3 w-5 h-5 md:w-6 md:h-6" /> Cliente Ausente
                              </Button>
                            </div>
                            <div className="bg-gray-50 rounded-2xl p-4 md:p-5 border border-gray-100">
                              <label className="block text-xs font-black text-gray-500 mb-3 uppercase tracking-widest">Observações do Atendimento</label>
                              <Textarea 
                                value={notes} 
                                onChange={(e) => setNotes(e.target.value)} 
                                placeholder="Descreva os detalhes importantes aqui..." 
                                className="h-28 md:h-32 resize-none border-2 focus:border-blue-400 rounded-xl" 
                              />
                            </div>
                            <Button onClick={handleFinish} disabled={loading} className="w-full h-16 md:h-20 text-lg md:text-xl font-black bg-gradient-to-r from-blue-600 via-purple-600 to-blue-600 text-white shadow-xl hover:shadow-2xl transition-all active:scale-95">
                              {loading ? <Loader2 className="mr-3 w-6 h-6 md:w-7 md:h-7 animate-spin" /> : <Send className="mr-3 w-6 h-6 md:w-7 md:h-7" />} Finalizar Atendimento
                            </Button>
                          </div>
                        </div>
                      );
                    })()}
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-2 border-white/20 shadow-2xl bg-white/95 backdrop-blur py-12 md:py-20 text-center animate-in fade-in duration-700">
                  <div className="w-24 h-24 md:w-32 md:h-32 mx-auto rounded-full bg-blue-50 flex items-center justify-center mb-6 shadow-inner ring-8 ring-blue-100/50">
                    <Phone className="w-12 h-12 md:w-16 md:h-16 text-blue-500 animate-pulse" />
                  </div>
                  <h3 className="text-2xl md:text-4xl font-black mb-3 text-slate-800">Pronto para Atender?</h3>
                  <p className="text-slate-500 text-base md:text-xl mb-8 font-medium">
                    {queue.length > 0 ? (
                      <span className="flex items-center justify-center gap-2">
                         Há <span className="text-blue-600 font-black">{queue.length}</span> pessoas na fila
                      </span>
                    ) : 'Fila de espera vazia no momento'}
                  </p>
                  <Button 
                    onClick={handleCallNext} 
                    disabled={loading || queue.length === 0} 
                    className="h-16 md:h-20 px-8 md:px-16 text-lg md:text-2xl bg-gradient-to-r from-blue-600 via-purple-600 to-blue-600 text-white font-black rounded-3xl shadow-2xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:grayscale"
                  >
                    <Phone className="mr-3 w-6 h-6 md:w-8 md:h-8" /> Chamar Próximo
                  </Button>
                </Card>
              )}
            </div>

            <div className="lg:col-span-1 flex flex-col gap-6">
              <Card className="border-0 shadow-2xl bg-white/95 backdrop-blur overflow-hidden flex flex-col">
                <CardHeader className="bg-gradient-to-r from-purple-600 to-pink-600 text-white py-4 md:py-5 px-4 md:px-6 shrink-0">
                  <CardTitle className="text-xl flex items-center justify-between">
                    <div className="flex items-center gap-3"><Users className="w-6 h-6" /> <span>Fila de Espera</span></div>
                    <Badge className="bg-white text-purple-600 text-lg font-black">{queue.length}</Badge>
                  </CardTitle>
                </CardHeader>
                <div className="relative flex-1 min-h-0">
                  <div className="absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-white to-transparent z-10 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity" />
                  <CardContent className="p-4 max-h-[480px] overflow-y-auto space-y-4 custom-scrollbar pb-10">
                    {queue.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 text-gray-300">
                        <Users className="w-12 h-12 mb-2 opacity-20" />
                        <p className="text-sm font-black uppercase tracking-widest">Fila vazia</p>
                      </div>
                    ) : queue.map((ticket) => (
                      <div key={ticket.id} className="p-4 md:p-5 rounded-2xl border border-slate-100 bg-white flex items-center justify-between shadow-sm hover:shadow-md transition-all hover:-translate-y-0.5 group" style={{ borderLeft: `6px solid ${ticket.color}` }}>
                        <div className="min-w-0">
                          <div className="text-xl md:text-2xl font-black tracking-tight leading-none mb-1" style={{ color: ticket.color }}>{ticket.ticket_number}</div>
                          <div className="text-[10px] md:text-[11px] font-black text-slate-400 uppercase tracking-wider truncate">{ticket.service_name}</div>
                        </div>
                        <Button 
                          size="icon" 
                          variant="ghost" 
                          onClick={() => handleCallSpecific(ticket.id)} 
                          className="h-10 w-10 md:h-12 md:w-12 rounded-full text-blue-500 hover:bg-blue-50 hover:text-blue-600 shrink-0"
                        >
                          <Phone className="w-5 h-5 md:w-6 md:h-6 group-hover:scale-110 transition-transform" />
                        </Button>
                      </div>
                    ))}
                  </CardContent>
                  <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-white to-transparent z-10 pointer-events-none" />
                </div>
              </Card>

              <Card className="border-0 shadow-2xl bg-white/95 backdrop-blur overflow-hidden flex flex-col">
                <CardHeader className="bg-slate-800 text-white py-4 md:py-5 px-4 md:px-6 shrink-0">
                  <CardTitle className="text-xl flex items-center gap-4">
                    <Activity className="w-5 h-5 text-slate-400" /> 
                    <span>Histórico Recente</span>
                  </CardTitle>
                </CardHeader>
                <div className="relative flex-1 min-h-0">
                  <div className="absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-white to-transparent z-10 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity" />
                  <CardContent className="p-4 max-h-[480px] overflow-y-auto space-y-4 custom-scrollbar pb-10">
                    {history.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 text-gray-300">
                        <Activity className="w-12 h-12 mb-2 opacity-20" />
                        <p className="text-sm font-black uppercase tracking-widest">Sem registros</p>
                      </div>
                    ) : history.map((h, i) => {
                      const historyStatus = String(h.history_status || h.status || '').toLowerCase();
                      const isAbsent = historyStatus === 'absent';

                      return (
                        <div key={i} className="flex items-center justify-between p-4 rounded-xl bg-slate-50/50 border border-slate-100 hover:bg-slate-50 transition-colors">
                          <div className="min-w-0">
                            <div className="font-black text-slate-700 text-lg tracking-tight mb-0.5">{h.ticket_number}</div>
                            <div className="text-[10px] font-bold text-slate-400 uppercase truncate">{h.service_name}</div>
                          </div>
                          <Badge
                            variant="secondary"
                            className={`font-black text-[9px] uppercase px-2 py-1 rounded-md shrink-0 border-0 ${
                              isAbsent
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {isAbsent ? 'Ausente' : 'Finalizado'}
                          </Badge>
                        </div>
                      );
                    })}
                  </CardContent>
                  <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent z-10 pointer-events-none" />
                </div>
              </Card>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={showResumeDialog} onOpenChange={setShowResumeDialog}>
        <DialogContent className="sm:max-w-md bg-white border-2">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-gray-800">
              <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center">
                <PlayCircle className="w-6 h-6 text-green-600" />
              </div> Justificar Retomada
            </DialogTitle>
            <DialogDescription className="text-gray-500 font-medium pt-2">Informe o motivo da pausa. Esta justificativa é obrigatória.</DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <Textarea placeholder="Ex: Fui buscar documentos, consulta técnica..." value={resumeReason} onChange={(e) => setResumeReason(e.target.value)} className="min-h-[120px] text-base border-2 focus:border-green-500" autoFocus />
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setShowResumeDialog(false)} className="font-bold">Cancelar</Button>
              <Button onClick={handleResume} className="bg-green-600 hover:bg-green-700 text-white font-bold h-12" disabled={!resumeReason.trim() || loading}>
                {loading ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <PlayCircle className="w-5 h-5 mr-2" />} Confirmar e Retomar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {alertModal}
    </>
  );
}
