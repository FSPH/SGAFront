import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useWebSocket } from "@/hooks/useWebSocket";
import { apiClient } from "@/lib/apiClient";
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
  ArrowLeft,
} from "lucide-react";
import { useNavigate } from "react-router";
import { useAlert } from "@/hooks/useAlert";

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
}

interface QueueTicket {
  id: number;
  ticket_number: string;
  service_name: string;
  is_priority: number;
  waiting_time: string;
  color: string;
  createdAt: string;
  customer_name?: string | null;
}

interface CurrentTicket extends QueueTicket {
  status: string;
  started_at: string | null;
  paused_at: string | null;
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
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [serviceTime, setServiceTime] = useState<number>(0);
  const [sessionStats, setSessionStats] = useState({ total: 0, avgTime: 0 });
  const [showResumeDialog, setShowResumeDialog] = useState(false);
  const [resumeReason, setResumeReason] = useState("");
  const { showAlert, alertModal } = useAlert();

  const roomIdRef = useRef(selectedRoom);

  useEffect(() => {
    roomIdRef.current = selectedRoom;
  }, [selectedRoom]);

  const { isConnected } = useWebSocket((message) => {
    if (
      [
        "ticket_created",
        "ticket_called",
        "ticket_finished",
        "ticket_next_step",
        "ticket_started",
      ].includes(message.type)
    ) {
      fetchState();
    }
  });

  // Timer for service time
  useEffect(() => {
    let interval: NodeJS.Timeout;
    const activeTicket = currentTickets.find((t) => t.id === activeTicketId);

    if (activeTicket?.status === "in_service" && activeTicket.started_at) {
      interval = setInterval(() => {
        const start = new Date(activeTicket.started_at!).getTime();
        const now = new Date().getTime();
        setServiceTime(Math.floor((now - start) / 1000));
      }, 1000);
    } else if (
      activeTicket?.status === "paused" &&
      activeTicket.started_at &&
      activeTicket.paused_at
    ) {
      const start = new Date(activeTicket.started_at).getTime();
      const end = new Date(activeTicket.paused_at).getTime();
      setServiceTime(Math.floor((end - start) / 1000));
    } else {
      setServiceTime(0);
    }
    return () => clearInterval(interval);
  }, [currentTickets, activeTicketId]);

  // Keyboard shortcuts
  useEffect(() => {
    const activeTicket = currentTickets.find((t) => t.id === activeTicketId);
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === "n") {
          e.preventDefault();
          handleCallNext();
        } else if (e.key === "i" && activeTicket?.status === "called") {
          e.preventDefault();
          handleStartService();
        } else if (e.key === "f" && activeTicket?.status === "in_service") {
          e.preventDefault();
          handleFinish();
        }
      }
    };
    window.addEventListener("keydown", handleKeyPress);
    return () => window.removeEventListener("keydown", handleKeyPress);
  }, [currentTickets, activeTicketId]);

  useEffect(() => {
    fetchUnits();
    fetchServices();
    fetchRooms();
  }, []);

  useEffect(() => {
    if (selectedRoom) {
      fetchState();
      const interval = setInterval(() => {
        fetchState();
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [selectedRoom]);

  async function fetchUnits() {
    try {
      const data = await apiClient<Unit[]>("/api/admin/units");
      setUnits(data);
    } catch (error) {
      console.error("Error fetching units:", error);
    }
  }

  async function fetchServices() {
    try {
      const data = await apiClient<Service[]>("/api/admin/services");
      setServices(data);
    } catch (error) {
      console.error("Error fetching services:", error);
    }
  }

  async function fetchRooms() {
    try {
      const data = await apiClient<Room[]>("/api/admin/rooms");
      setRooms(data);
    } catch (error) {
      console.error("Error fetching rooms:", error);
    }
  }

  async function fetchState() {
    if (!selectedRoom) return;
    try {
      const data = await apiClient<any>(
        `/api/operator/state?room_id=${selectedRoom}`,
      );
      if (data.currentTickets && Array.isArray(data.currentTickets)) {
        setCurrentTickets(data.currentTickets);
        setActiveTicketId((prev) => {
          if (data.currentTickets.length === 0) return null;
          const exists = data.currentTickets.find((t: any) => t.id === prev);
          return exists ? prev : data.currentTickets[0].id;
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
          avgTime: data.stats.avgTime || 0,
        });
      }
    } catch (error) {
      console.error("Error fetching operator state:", error);
    }
  }

  async function handleRecall() {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      await apiClient(`/api/operator/tickets/${activeTicketId}/recall`, {
        method: "POST",
      });
    } catch (error) {
      console.error("Error recalling ticket:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleCallSpecific(ticketId: number) {
    if (!selectedRoom) return;
    const roomData = rooms.find((r) => r.id === selectedRoom);
    if (roomData && currentTickets.length >= (roomData.max_capacity || 1)) {
      showAlert({
        title: "Capacidade Máxima",
        description:
          "Esta sala atingiu a capacidade máxima de atendimentos simultâneos.",
        type: "warning",
      });
      return;
    }
    setLoading(true);
    try {
      const data = await apiClient<any>(
        `/api/operator/tickets/${ticketId}/call`,
        {
          method: "POST",
          body: JSON.stringify({ room_id: selectedRoom }),
        },
      );
      if (data.success) {
        fetchState();
      } else if (data.error) {
        showAlert({
          title: "Atenção",
          description: data.error,
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error calling specific ticket:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleCallNext() {
    if (!selectedRoom) return;
    setLoading(true);
    try {
      const data = await apiClient<any>("/api/operator/call-next", {
        method: "POST",
        body: JSON.stringify({ room_id: selectedRoom }),
      });
      if (data.error) {
        showAlert({
          title: "Atenção",
          description: data.error,
          type: "error",
        });
        return;
      }
      setNotes("");
      fetchState();
    } catch (error) {
      console.error("Error calling next ticket:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleStartService() {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      await apiClient(`/api/operator/tickets/${activeTicketId}/start`, {
        method: "POST",
      });
      setCurrentTickets((prev) =>
        prev.map((t) =>
          t.id === activeTicketId
            ? {
                ...t,
                status: "in_service",
                started_at: new Date().toISOString(),
              }
            : t,
        ),
      );
    } catch (error) {
      console.error("Error starting service:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handlePause() {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      const now = new Date().toISOString();
      await apiClient(`/api/operator/tickets/${activeTicketId}/pause`, {
        method: "POST",
      });
      setCurrentTickets((prev) =>
        prev.map((t) =>
          t.id === activeTicketId
            ? { ...t, status: "paused", paused_at: now }
            : t,
        ),
      );
    } catch (error) {
      console.error("Error pausing service:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleResume() {
    if (!activeTicketId || !resumeReason.trim()) return;
    setLoading(true);
    try {
      await apiClient(`/api/operator/tickets/${activeTicketId}/resume`, {
        method: "POST",
        body: JSON.stringify({ reason: resumeReason }),
      });
      setShowResumeDialog(false);
      setResumeReason("");
      fetchState();
    } catch (error) {
      console.error("Error resuming service:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleMarkAbsent() {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      await apiClient(`/api/operator/tickets/${activeTicketId}/absent`, {
        method: "POST",
      });
      setNotes("");
      fetchState();
    } catch (error) {
      console.error("Error marking absent:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleFinish() {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      await apiClient(`/api/operator/tickets/${activeTicketId}/finish`, {
        method: "POST",
        body: JSON.stringify({ notes }),
      });
      setNotes("");
      fetchState();
    } catch (error) {
      console.error("Error finishing service:", error);
    } finally {
      setLoading(false);
    }
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // --- INÍCIO DO TRECHO REVISADO ---
  if (!selectedRoom) {
    // 1. Definição das listas filtradas (essencial para os selects funcionarem)
    const filteredServices = selectedUnit
      ? services.filter((s) => s.unit_id === selectedUnit)
      : [];
    
    const filteredRooms = selectedUnit
      ? rooms
          .filter((r) => r.unit_id === selectedUnit)
          .sort((a, b) => a.name.localeCompare(b.name))
      : [];

    return (
<div className="fixed inset-0 bg-slate-50 text-slate-800 font-sans overflow-y-auto select-none flex items-center justify-center p-4 md:p-8">
        {/* Background gradients */}
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
          <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
          <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
        </div>

        {/* Botão Voltar */}
        <button
          onClick={() => navigate("/")}
          className="absolute top-6 left-6 text-slate-500 hover:text-blue-600 transition-colors flex items-center gap-2 group z-50 px-3 py-2 bg-white/60 hover:bg-white border border-slate-200/50 rounded-xl backdrop-blur-sm shadow-sm"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="font-black text-[10px] tracking-widest uppercase">
            Voltar
          </span>
        </button>

        <div className="max-w-2xl w-full my-auto relative z-10">
          {/* Card com overflow-visible para o Select não cortar */}
          <Card className="border border-slate-200/55 shadow-2xl bg-white/70 backdrop-blur-md overflow-visible rounded-2xl">
            <CardHeader className="text-center bg-gradient-to-r from-blue-50/80 to-indigo-50/80 border-b border-slate-200/50 py-8 px-6 rounded-t-2xl">
              <div className="flex justify-center mb-4">
                <div className="w-16 h-16 rounded-xl bg-blue-50/60 border border-blue-200/40 flex items-center justify-center shadow-[0_2px_10px_rgba(59,130,246,0.03)]">
                  <User className="w-8 h-8 text-blue-600" />
                </div>
              </div>
              <CardTitle className="text-2xl font-black tracking-tight text-slate-800">
                Painel do Operador
              </CardTitle>
              <CardDescription className="text-slate-500 text-xs font-bold uppercase tracking-wider mt-1">
                Configure seu local de trabalho para iniciar
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6 md:p-8 space-y-6">
              
              {/* STEP 1 - Unidade (Z-index 40) */}
              <div className="space-y-3 bg-blue-50/40 p-4 rounded-xl border border-blue-100/50 relative z-[40]">
                <div className="flex items-center gap-3 mb-1">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-md">
                    <span className="text-sm font-black">1</span>
                  </div>
                  <label className="text-sm font-black text-slate-700 uppercase tracking-wider">
                    Selecione a Unidade
                  </label>
                </div>
                <Select
                  value={selectedUnit?.toString() || ""}
                  onValueChange={(value) => {
                    setSelectedUnit(parseInt(value));
                    setSelectedService(null);
                    setSelectedRoom(null);
                  }}
                >
                  <SelectTrigger className="relative h-12 text-sm border border-blue-200/80 hover:border-blue-400 focus:border-blue-500 transition-all bg-white/60 pl-12 rounded-xl">
                    <Building2 className="absolute left-4 w-5 h-5 text-blue-500" />
                    <SelectValue placeholder="Escolha a unidade" />
                  </SelectTrigger>
                  <SelectContent className="z-[100]">
                    {units.map((unit) => (
                      <SelectItem key={unit.id} value={unit.id.toString()} className="text-sm py-3 cursor-pointer">
                        {unit.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* STEP 2 - Serviço (Z-index 30) */}
              {selectedUnit && (
                <div className="animate-in fade-in slide-in-from-top-4 duration-300 space-y-3 bg-indigo-50/40 p-4 rounded-xl border border-indigo-100/50 relative z-[30]">
                  <div className="flex items-center gap-3 mb-1">
                    {/* Corrigido para Purple-600 (Roxo real) */}
                    <div className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center shadow-md">
                      <span className="text-sm font-black">2</span>
                    </div>
                    <label className="text-sm font-black text-slate-700 uppercase tracking-wider">
                      Selecione o Serviço
                    </label>
                  </div>
                  <Select
                    value={selectedService?.toString() || ""}
                    onValueChange={(value) => {
                      setSelectedService(parseInt(value));
                      setSelectedRoom(null);
                    }}
                  >
                    <SelectTrigger className="relative h-12 text-sm border border-indigo-200/80 hover:border-indigo-400 focus:border-indigo-500 transition-all bg-white/60 pl-12 rounded-xl">
                      <Briefcase className="absolute left-4 w-5 h-5 text-indigo-500" />
                      <SelectValue placeholder="Escolha o serviço" />
                    </SelectTrigger>
                    <SelectContent className="z-[100]">
                      {filteredServices.map((service) => (
                        <SelectItem key={service.id} value={service.id.toString()} className="text-sm py-3 cursor-pointer">
                          {service.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* STEP 3 - Sala (Z-index 20) */}
              {selectedService && (
                <div className="animate-in fade-in slide-in-from-top-4 duration-300 space-y-3 bg-emerald-50/40 p-4 rounded-xl border border-emerald-100/50 relative z-[20]">
                  <div className="flex items-center gap-3 mb-1">
                    <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-md">
                      <span className="text-sm font-black">3</span>
                    </div>
                    <label className="text-sm font-black text-slate-700 uppercase tracking-wider">
                      Selecione a Sala/Guichê
                    </label>
                  </div>
                  <Select onValueChange={(value) => setSelectedRoom(parseInt(value))}>
                    <SelectTrigger className="relative h-12 text-sm border border-emerald-200/80 hover:border-emerald-400 focus:border-emerald-500 transition-all bg-white/60 pl-12 rounded-xl">
                      <DoorOpen className="absolute left-4 w-5 h-5 text-emerald-500" />
                      <SelectValue placeholder="Escolha seu guichê/sala" />
                    </SelectTrigger>
                    <SelectContent className="z-[100]">
                      {filteredRooms.map((room) => (
                        <SelectItem key={room.id} value={room.id.toString()} className="text-sm py-3 cursor-pointer">
                          {room.name} ({room.room_type})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const selectedRoomData = rooms.find((r) => r.id === selectedRoom);
  const selectedUnitData = units.find((u) => u.id === selectedUnit);
  const selectedServiceData = services.find((s) => s.id === selectedService);
  const priorityCount = queue.filter((t) => t.is_priority === 1).length;

  return (
    <div className="fixed inset-0 bg-slate-50 text-slate-800 font-sans overflow-hidden select-none">
      {/* Background gradients */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
        <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
      </div>

      <div className="relative z-10 flex flex-col h-full p-4 md:p-6 overflow-y-auto custom-scrollbar">
        <div className="max-w-7xl w-full mx-auto space-y-4 pb-8">
          {/* Header */}
          <div className="flex flex-col xl:flex-row items-center justify-between bg-white/70 backdrop-blur-md rounded-2xl p-3 md:p-4 border border-slate-200/50 shadow-sm gap-3">
            <div className="flex flex-col md:flex-row items-center gap-4 text-center md:text-left">
              <div className="w-10 h-10 rounded-xl bg-blue-50/60 border border-blue-200/40 flex items-center justify-center shadow-[0_2px_10px_rgba(59,130,246,0.03)] transform hover:scale-105 transition-all shrink-0">
                <User className="w-5 h-5 text-blue-600" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-col md:flex-row items-center gap-1 md:gap-3">
                  <h1 className="text-lg md:text-xl font-black text-slate-800 tracking-tight truncate">
                    Painel Operador
                  </h1>
                  {isConnected ? (
                    <div className="flex items-center gap-1.5 bg-emerald-500/10 text-emerald-600 px-3 py-0.5 rounded-full text-[9px] font-black border border-emerald-200 shadow-sm shrink-0 uppercase">
                      <Wifi className="w-3 h-3" />
                      Conectado
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 bg-red-500/10 text-red-650 px-3 py-0.5 rounded-full text-[9px] font-black border border-red-200 animate-pulse shadow-sm shrink-0 uppercase">
                      <WifiOff className="w-3 h-3" />
                      Offline
                    </div>
                  )}
                </div>
                <div className="text-slate-500 mt-0.5 text-xs md:text-sm flex flex-wrap justify-center md:justify-start items-center gap-x-2 font-bold opacity-90 uppercase">
                  <span className="text-blue-700">
                    {selectedUnitData?.name}
                  </span>
                  <span className="opacity-40">/</span>
                  <span className="text-indigo-700">
                    {selectedServiceData?.name}
                  </span>
                  <Badge className="bg-indigo-50 border border-indigo-200/40 text-indigo-700 text-[9px] px-2 py-0.5 font-bold h-auto shrink-0 shadow-sm">
                    {selectedRoomData?.name}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedRoom(null);
                  setSelectedService(null);
                  setSelectedUnit(null);
                }}
                className="h-8 md:h-9 px-3 text-[10px] font-black border border-slate-200/50 bg-white/60 hover:bg-white text-slate-600 transition-all active:scale-95 uppercase tracking-wider shadow-sm rounded-xl"
              >
                <Activity className="w-3 h-3 mr-2" /> Trocar Local
              </Button>

              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 md:h-9 md:w-9 rounded-full border border-slate-200/50 bg-white/60 hover:bg-white text-slate-655 backdrop-blur group"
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
                    <DialogDescription>
                      Guia completo para utilizar o sistema de atendimento
                    </DialogDescription>
                  </DialogHeader>
                  <div className="prose prose-sm max-w-none mt-4">
                    <h3 className="text-xl font-bold text-slate-900 mb-3">
                      🎯 Guia Rápido
                    </h3>
                    <div className="space-y-4 mb-6">
                      <div className="bg-white border border-slate-200 rounded-lg p-4">
                        <h4 className="font-bold text-slate-900 mb-2">
                          1. Chamar Próxima Senha
                        </h4>
                        <p className="text-slate-600 text-sm">
                          Clique no botão "Chamar Próximo" para chamar a senha
                          mais prioritária da fila.
                        </p>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-4">
                        <h4 className="font-bold text-slate-900 mb-2">
                          2. Gerenciar Atendimento
                        </h4>
                        <p className="text-slate-600 text-sm">
                          Use "Iniciar" para começar o tempo, "Pausar" para
                          interrupções (requer justificativa ao retomar) e
                          "Finalizar" para concluir.
                        </p>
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
              {
                label: "Em Espera",
                value: queue.length,
                icon: Users,
                color: "blue",
                bg: "bg-blue-100",
                text: "text-blue-600",
              },
              {
                label: "Prioritários",
                value: priorityCount,
                icon: Star,
                color: "yellow",
                bg: "bg-amber-100",
                text: "text-amber-600",
              },
              {
                label: "Meus Atendimentos",
                value: sessionStats.total,
                icon: TrendingUp,
                color: "green",
                bg: "bg-emerald-100",
                text: "text-emerald-600",
              },
              {
                label: "Tempo Médio",
                value: formatTime(sessionStats.avgTime),
                icon: Timer,
                color: "purple",
                bg: "bg-purple-100",
                text: "text-purple-600",
              },
            ].map((stat, idx) => (
              <Card
                key={idx}
                className="border border-slate-200/50 shadow-sm bg-white/70 backdrop-blur-md overflow-hidden group hover:shadow-md transition-all rounded-2xl"
              >
                <CardContent className="p-4 flex items-center gap-4">
                  <div
                    className={`w-12 h-12 rounded-xl ${stat.bg} flex items-center justify-center shrink-0 shadow-inner group-hover:scale-105 transition-transform duration-300`}
                  >
                    <stat.icon className={`w-6 h-6 ${stat.text}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black text-slate-450 uppercase tracking-widest truncate leading-none mb-1.5 opacity-70">
                      {stat.label}
                    </p>
                    <p
                      className={`text-xl md:text-2xl font-black ${stat.text} leading-none tracking-tight`}
                    >
                      {stat.value}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {currentTickets.length > 0 ? (
                <Card className="border border-slate-200/60 shadow-md bg-white/70 backdrop-blur-md animate-in fade-in slide-in-from-left-4 duration-500 rounded-2xl overflow-hidden">
                  <CardHeader className="bg-white/50 border-b border-slate-200/50 py-4 md:py-5 px-4 md:px-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between mb-4 gap-3">
                      <CardTitle className="text-xl md:text-2xl flex items-center gap-3 text-slate-800 font-black">
                        <div className="w-8 h-8 md:w-10 md:h-10 rounded-xl bg-blue-50/60 border border-blue-200/40 flex items-center justify-center shrink-0">
                          <Phone className="w-4 h-4 md:w-5 md:h-5 text-blue-600" />
                        </div>
                        <span className="truncate">
                          Atendimento em Andamento
                        </span>
                      </CardTitle>
                      {activeTicketId &&
                        currentTickets.find((t) => t.id === activeTicketId)
                          ?.status === "in_service" && (
                          <div className="flex items-center justify-center gap-2 bg-emerald-50 border border-emerald-250 px-4 py-2 rounded-full shrink-0">
                            <Timer className="w-4 h-4 md:w-5 md:h-5 text-emerald-650 animate-pulse" />
                            <span className="text-base md:text-lg font-bold text-emerald-700">
                              {formatTime(serviceTime)}
                            </span>
                          </div>
                        )}
                    </div>
                    <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar">
                      {currentTickets.map((ticket) => (
                        <button
                          key={ticket.id}
                          onClick={() => setActiveTicketId(ticket.id)}
                          className={`px-3 md:px-4 py-2 rounded-t-lg font-black text-[11px] md:text-sm transition-colors flex items-center gap-2 whitespace-nowrap ${activeTicketId === ticket.id ? "bg-white text-emerald-700 border border-slate-200/50 border-b-white" : "bg-slate-100/50 text-slate-500 hover:bg-slate-100"}`}
                        >
                          <span>{ticket.ticket_number}</span>
                          {ticket.is_priority === 1 && (
                            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                          )}
                        </button>
                      ))}
                    </div>
                  </CardHeader>
                  <CardContent className="pt-6 md:pt-8 pb-6 px-4 md:px-8 bg-white/40">
                    {(() => {
                      const currentTicket = currentTickets.find(
                        (t) => t.id === activeTicketId,
                      );
                      if (!currentTicket)
                        return (
                          <div className="text-center p-8 text-slate-400 font-bold">
                            Selecione um atendimento
                          </div>
                        );
                      return (
                        <div className="animate-in fade-in zoom-in-95 duration-300">
                          <div className="flex flex-col md:flex-row items-center md:items-start justify-between mb-8 pb-6 border-b border-slate-200/50 gap-4">
                            <div className="text-center md:text-left">
                              <div className="flex flex-col md:flex-row items-center gap-4 mb-3">
                                <div
                                  className="text-5xl md:text-6xl font-black tracking-tight"
                                  style={{ color: currentTicket.color }}
                                >
                                  {currentTicket.ticket_number}
                                </div>
                                {currentTicket.status === "in_service" && (
                                  <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-1 rounded-full text-xs md:text-sm font-black shadow-sm">
                                    <PlayCircle className="w-4 h-4 text-emerald-555" />{" "}
                                    Em atendimento
                                  </div>
                                )}
                              </div>
                              <div className="text-lg md:text-xl font-black text-slate-700 mb-2 truncate">
                                {currentTicket.service_name}
                              </div>
                              {currentTicket.customer_name && (
                                <div className="text-lg font-black text-slate-800 uppercase tracking-tight mt-2 flex items-center gap-2 bg-slate-50 border border-slate-200/60 p-2 rounded-xl">
                                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest bg-white border border-slate-200/50 px-2 py-1 rounded-md shrink-0 shadow-sm">
                                    Nome:
                                  </span>
                                  <span className="truncate">
                                    {currentTicket.customer_name}
                                  </span>
                                </div>
                              )}
                            </div>
                            {currentTicket.is_priority === 1 && (
                              <Badge className="bg-amber-50 border border-amber-200 text-amber-700 px-4 py-2 text-sm md:text-base font-black shadow-sm uppercase tracking-wider">
                                <Star
                                  className="w-4 h-4 mr-2 text-amber-500"
                                  fill="currentColor"
                                />{" "}
                                Prioritário
                              </Badge>
                            )}
                          </div>
                          <div className="space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              {currentTicket.status === "called" && (
                                <>
                                  <Button
                                    onClick={handleStartService}
                                    disabled={loading}
                                    className="h-14 md:h-16 text-base md:text-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-md hover:shadow-emerald-500/10 transition-all active:scale-95 rounded-xl"
                                  >
                                    <CheckCircle className="mr-3 w-5 h-5 md:w-6 md:h-6" />{" "}
                                    Iniciar Atendimento
                                  </Button>
                                  <Button
                                    onClick={handleRecall}
                                    disabled={loading}
                                    variant="outline"
                                    className="h-14 md:h-16 text-base md:text-lg border border-blue-200 hover:border-blue-400 text-blue-700 font-black hover:bg-blue-50 bg-white/60 transition-all active:scale-95 rounded-xl"
                                  >
                                    <Phone className="mr-3 w-5 h-5 md:w-6 md:h-6" />{" "}
                                    Rechamar
                                  </Button>
                                </>
                              )}
                              {currentTicket.status === "in_service" && (
                                <Button
                                  onClick={handlePause}
                                  disabled={loading}
                                  variant="outline"
                                  className="h-14 md:h-16 text-base md:text-lg border border-amber-200 hover:border-amber-400 text-amber-705 font-black hover:bg-amber-50 bg-white/60 transition-all active:scale-95 rounded-xl"
                                >
                                  <Pause className="mr-3 w-5 h-5 md:w-6 md:h-6" />{" "}
                                  Pausar Atendimento
                                </Button>
                              )}
                              {currentTicket.status === "paused" && (
                                <Button
                                  onClick={() => setShowResumeDialog(true)}
                                  disabled={loading}
                                  variant="outline"
                                  className="h-14 md:h-16 text-base md:text-lg border border-emerald-300 hover:border-emerald-500 text-emerald-700 font-black hover:bg-emerald-50 bg-white/60 transition-all active:scale-95 rounded-xl"
                                >
                                  <PlayCircle className="mr-3 w-5 h-5 md:w-6 md:h-6" />{" "}
                                  Retomar Atendimento
                                </Button>
                              )}
                              <Button
                                onClick={handleMarkAbsent}
                                disabled={loading}
                                variant="outline"
                                className="h-14 md:h-16 text-base md:text-lg border border-red-200 hover:border-red-400 text-red-600 font-black hover:bg-red-50 bg-white/60 transition-all active:scale-95 rounded-xl"
                              >
                                <UserX className="mr-3 w-5 h-5 md:w-6 md:h-6" />{" "}
                                Cliente Ausente
                              </Button>
                            </div>
                            <div className="bg-white/60 rounded-xl p-4 md:p-5 border border-slate-200/50">
                              <label className="block text-xs font-black text-slate-450 mb-3 uppercase tracking-widest">
                                Observações do Atendimento
                              </label>
                              <Textarea
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="Descreva os detalhes importantes aqui..."
                                className="h-28 md:h-32 resize-none border border-slate-200 focus:border-blue-400 bg-white/80 rounded-xl"
                              />
                            </div>
                            <Button
                              onClick={handleFinish}
                              disabled={loading}
                              className="w-full h-16 md:h-20 text-lg md:text-xl font-black bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg hover:shadow-blue-500/10 transition-all active:scale-95 rounded-xl"
                            >
                              {loading ? (
                                <Loader2 className="mr-3 w-6 h-6 md:w-7 md:h-7 animate-spin" />
                              ) : (
                                <Send className="mr-3 w-6 h-6 md:w-7 md:h-7" />
                              )}{" "}
                              Finalizar Atendimento
                            </Button>
                          </div>
                        </div>
                      );
                    })()}
                  </CardContent>
                </Card>
              ) : (
                <Card className="border border-slate-200/50 shadow-md bg-white/70 backdrop-blur-md py-12 md:py-20 text-center animate-in fade-in duration-700 rounded-2xl">
                  <div className="w-20 h-20 mx-auto rounded-2xl bg-blue-50/60 border border-blue-200/40 flex items-center justify-center mb-6 shadow-sm">
                    <Phone className="w-10 h-10 text-blue-500 animate-pulse" />
                  </div>
                  <h3 className="text-2xl md:text-3xl font-black mb-3 text-slate-800 tracking-tight">
                    Pronto para Atender?
                  </h3>
                  <p className="text-slate-500 text-base md:text-lg mb-8 font-medium">
                    {queue.length > 0 ? (
                      <span className="flex items-center justify-center gap-2 text-slate-500 font-bold uppercase tracking-wider text-xs">
                        Há{" "}
                        <span className="text-blue-600 font-black text-lg">
                          {queue.length}
                        </span>{" "}
                        pessoas na fila
                      </span>
                    ) : (
                      "Fila de espera vazia no momento"
                    )}
                  </p>
                  <Button
                    onClick={handleCallNext}
                    disabled={loading || queue.length === 0}
                    className="h-16 px-8 md:px-12 text-lg bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-black rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:grayscale"
                  >
                    <Phone className="mr-3 w-5 h-5" /> Chamar Próximo
                  </Button>
                </Card>
              )}
            </div>

            <div className="lg:col-span-1 flex flex-col gap-6">
              <Card className="border border-slate-200/50 shadow-md bg-white/70 backdrop-blur-md overflow-hidden flex flex-col h-full rounded-2xl">
                <CardHeader className="bg-white/50 border-b border-slate-200/50 py-4 px-6 shrink-0">
                  <CardTitle className="text-lg flex items-center justify-between text-slate-800 font-black uppercase tracking-wider">
                    <div className="flex items-center gap-3">
                      <Users className="w-5 h-5 text-indigo-500" />{" "}
                      <span>Fila de Espera</span>
                    </div>
                    <Badge className="bg-indigo-50 border border-indigo-200 text-indigo-700 text-sm font-bold shadow-sm px-2.5 py-0.5">
                      {queue.length}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <div className="relative flex-1 min-h-0">
                  <div className="absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-white to-transparent z-10 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity" />
                  <CardContent className="p-4 max-h-[480px] overflow-y-auto space-y-4 custom-scrollbar pb-10">
                    {queue.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 text-slate-300">
                        <Users className="w-12 h-12 mb-2 opacity-20" />
                        <p className="text-sm font-black uppercase tracking-widest text-slate-400">
                          Fila vazia
                        </p>
                      </div>
                    ) : (
                      queue.map((ticket) => (
                        <div
                          key={ticket.id}
                          className="p-4 rounded-xl border border-slate-200/60 bg-white/50 hover:bg-white flex items-center justify-between shadow-sm hover:shadow-md transition-all group"
                          style={{ borderLeft: `4px solid ${ticket.color}` }}
                        >
                          <div className="min-w-0">
                            <div
                              className="text-xl font-black tracking-tight leading-none mb-1.5"
                              style={{ color: ticket.color }}
                            >
                              {ticket.ticket_number}
                            </div>
                            {ticket.customer_name && (
                              <div className="text-xs font-black text-slate-700 uppercase tracking-tight mb-1 truncate max-w-[150px]">
                                {ticket.customer_name}
                              </div>
                            )}
                            <div className="text-[10px] font-black text-slate-400 uppercase tracking-wider truncate">
                              {ticket.service_name}
                            </div>
                          </div>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleCallSpecific(ticket.id)}
                            className="h-10 w-10 rounded-full text-blue-500 hover:bg-blue-55/80 hover:text-blue-600 shrink-0 border border-slate-200/50"
                          >
                            <Phone className="w-4 h-4 group-hover:scale-110 transition-transform" />
                          </Button>
                        </div>
                      ))
                    )}
                  </CardContent>
                  <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-white to-transparent z-10 pointer-events-none" />
                </div>
              </Card>

              <Card className="border border-slate-200/50 shadow-md bg-white/70 backdrop-blur-md overflow-hidden flex flex-col rounded-2xl">
                <CardHeader className="bg-white/50 border-b border-slate-200/50 py-4 px-6 shrink-0">
                  <CardTitle className="text-lg flex items-center gap-3 text-slate-800 font-black uppercase tracking-wider">
                    <Activity className="w-5 h-5 text-slate-450" />
                    <span>Histórico Recente</span>
                  </CardTitle>
                </CardHeader>
                <div className="relative flex-1 min-h-0">
                  <div className="absolute inset-x-0 top-0 h-4 bg-gradient-to-b from-white to-transparent z-10 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity" />
                  <CardContent className="p-4 max-h-[480px] overflow-y-auto space-y-3 custom-scrollbar pb-12">
                    {history.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 text-slate-350">
                        <Activity className="w-12 h-12 mb-2 opacity-20" />
                        <p className="text-sm font-black uppercase tracking-widest text-slate-400">
                          Sem registros
                        </p>
                      </div>
                    ) : (
                      history.map((h, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between p-4 rounded-xl bg-white/50 border border-slate-200/50 hover:bg-white transition-colors shadow-sm"
                        >
                          <div className="min-w-0">
                            <div className="font-black text-slate-700 text-lg tracking-tight mb-0.5">
                              {h.ticket_number}
                            </div>
                            <div className="text-[10px] font-bold text-slate-400 uppercase truncate">
                              {h.service_name}
                            </div>
                          </div>
                          <Badge
                            variant="secondary"
                            className={`font-black text-[9px] uppercase px-2 py-1 rounded-md shrink-0 border-0 ${h.status === "finished" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}
                          >
                            {h.status === "finished" ? "Concluído" : "Ausente"}
                          </Badge>
                        </div>
                      ))
                    )}
                  </CardContent>
                  <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent z-10 pointer-events-none" />
                </div>
              </Card>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={showResumeDialog} onOpenChange={setShowResumeDialog}>
        <DialogContent className="sm:max-w-md bg-white border border-slate-200 shadow-2xl p-6 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-gray-800">
              <div className="w-10 h-10 rounded-lg bg-green-50 border border-green-200 flex items-center justify-center">
                <PlayCircle className="w-5 h-5 text-green-600" />
              </div>{" "}
              Justificar Retomada
            </DialogTitle>
            <DialogDescription className="text-slate-400 font-bold uppercase tracking-wider text-[10px] pt-2">
              Informe o motivo da pausa. Esta justificativa é obrigatória.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Textarea
              placeholder="Ex: Fui buscar documentos, consulta técnica..."
              value={resumeReason}
              onChange={(e) => setResumeReason(e.target.value)}
              className="min-h-[100px] text-sm border focus:border-green-500 rounded-xl"
              autoFocus
            />
            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="ghost"
                onClick={() => setShowResumeDialog(false)}
                className="font-bold text-xs uppercase tracking-wider"
              >
                Cancelar
              </Button>
              <Button
                onClick={handleResume}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black h-12 rounded-xl text-xs uppercase tracking-wider"
                disabled={!resumeReason.trim() || loading}
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <PlayCircle className="w-4 h-4 mr-2" />
                )}{" "}
                Confirmar e Retomar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {alertModal}
    </div>
  );
}
