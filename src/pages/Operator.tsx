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
import { FinishDecisionDialog } from "@/components/operator/FinishDecisionDialog";
import { OccupancyPrivacyNotice } from "@/components/OccupancyPrivacyNotice";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useRoomOccupancy } from "@/hooks/useRoomOccupancy";
import {
  applyRoomEvent,
  canEnterRoom,
  getOccupiedCount,
  getRoomOccupancyStatus,
  isRoomOccupancyEvent,
  mergeFetchedRooms,
  type RoomEvent,
  type RoomWithTs,
} from "@/hooks/roomEvents";
import type { Room as SharedRoom } from "@/shared/types";
import { apiClient, ApiError } from "@/lib/apiClient";
import { hasActiveTicketOf, operatorActionErrorMessage } from "@/lib/operatorActions";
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
  BookOpen,
  ArrowLeft,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { useNavigate } from "react-router";
import { useAlert } from "@/hooks/useAlert";
import { getUserId, getUserFullName } from "@/utils/authHelpers";
import { parseServerDate } from "@/utils/serverTime";
import { isAdminUser } from "@/utils/routePermissions";
import { PriorityBadge } from "@/components/PriorityBadge";
import { priorityLabel } from "@/utils/ticketPrint";

interface Unit {
  id: number;
  name: string;
}

interface Service {
  id: number;
  name: string;
  unit_id: number;
}

/** Sala como retornada pela API (fonte única em shared/types), sempre com id. */
type Room = SharedRoom & RoomWithTs & { id: number };

interface WorkflowStep {
  id: number;
  name: string;
  step_order: number;
  rooms: { id: number; name: string; room_type: string }[];
}

interface Workflow {
  id: number;
  service_id: number;
  steps: WorkflowStep[];
}

interface QueueTicket {
  id: number;
  ticket_number: string;
  service_name: string;
  is_priority: number;
  priority_type?: string | null;
  priority_name?: string | null;
  priority_emoji?: string | null;
  waiting_time: string;
  color: string;
  createdAt: string;
  customer_name?: string | null;
  status?: string;
}

interface CurrentTicket extends QueueTicket {
  status: string;
  started_at: string | null;
  paused_at: string | null;
  called_at?: string | null;
  notes?: string | null;
  has_next_step?: boolean;
  operatorId?: number | null;
}

const ROOMS_SAFETY_POLL_MS = 30000;

export default function Operator() {
  const navigate = useNavigate();
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedUnit, setSelectedUnit] = useState<number | null>(null);
  const [selectedService, setSelectedService] = useState<number | null>(null);
  const [currentTickets, setCurrentTickets] = useState<CurrentTicket[]>([]);
  const [activeTicketId, setActiveTicketId] = useState<number | null>(null);
  const [queue, setQueue] = useState<QueueTicket[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [serviceTime, setServiceTime] = useState<number>(0);
  const [now, setNow] = useState<number>(Date.now());
  const [sessionStats, setSessionStats] = useState({ total: 0, avgTime: 0 });
  // Offset entre o relógio local e o relógio do servidor (local - server), em ms
  const [serverTimeOffset, setServerTimeOffset] = useState<number>(0);
  // Workflow do serviço selecionado para agrupar salas
  const [serviceWorkflow, setServiceWorkflow] = useState<Workflow | null>(null);
  const [showResumeDialog, setShowResumeDialog] = useState(false);
  const [resumeReason, setResumeReason] = useState("");
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [showFinishDecision, setShowFinishDecision] = useState(false);
  // Motivos de cancelamento parametrizados por sala
  const [cancelReasons, setCancelReasons] = useState<{ id: number; label: string }[]>([]);
  const [selectedCancelReasonId, setSelectedCancelReasonId] = useState<number | null>(null);
  const [cancelReasonOther, setCancelReasonOther] = useState("");
  const { showAlert, alertModal } = useAlert();
  const operatorUserId = getUserId();
  const operatorUserIdStr = operatorUserId !== null ? String(operatorUserId) : null;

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

  const roomsRef = useRef<Room[]>([]);
  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  // UMA única assinatura de WebSocket na página: os eventos de sala vão para o reducer
  // (sem refetch) e os que afetam a minha ocupação para o hook de ocupação.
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
    if (isRoomOccupancyEvent(message.type)) {
      const event = message as RoomEvent;
      const roomKnown = roomsRef.current.some((r) => r.id === Number(event.room_id));
      if (roomKnown) {
        setRooms((prev) => applyRoomEvent(prev, event));
      } else {
        fetchRooms(); // sala nova/desconhecida: reconcilia com o servidor
      }
    }
    // rooms_updated continua como fallback (mudança estrutural de salas)
    if (message.type === "rooms_updated") {
      fetchRooms();
    }
    occupancy.handleWsMessage(message);
  }, { userId: operatorUserIdStr });

  const occupancy = useRoomOccupancy({
    userId: operatorUserId,
    operatorName: getUserFullName(),
    isConnected,
    showAlert,
    // Quem está atendendo sem mexer no mouse não pode ser derrubado por ociosidade
    suspendIdle: hasActiveTicketOf(currentTickets, operatorUserId),
    onLeaveRoom: () => {
      setCurrentTickets([]);
      setQueue([]);
      setHistory([]);
    },
  });
  const { selectedRoom, claimRoom, leaveRoom, idleWarning, confirmPresence, connectionWarning } = occupancy;

  const handleSelectRoom = async (roomId: number) => {
    const result = await claimRoom(roomId);
    // Sala cheia/inativa/inexistente: a lista local está desatualizada, reconcilia.
    if (result === "full" || result === "inactive" || result === "not_found") fetchRooms();
  };

  // Ao reconectar o WebSocket (não na primeira conexão), um único refetch das salas
  // recupera eventos perdidos durante a queda.
  const hasConnectedOnceRef = useRef(false);
  useEffect(() => {
    if (!isConnected) return;
    if (hasConnectedOnceRef.current) fetchRooms();
    hasConnectedOnceRef.current = true;
  }, [isConnected]);

  // Na tela de seleção, recarrega a lista de salas periodicamente como garantia
  // caso alguma notificação do WebSocket se perca.
  useEffect(() => {
    if (selectedRoom != null) return;
    fetchRooms();
    // Rede de segurança lenta: o tempo real vem dos eventos de WebSocket (applyRoomEvent).
    const interval = setInterval(fetchRooms, ROOMS_SAFETY_POLL_MS);
    return () => clearInterval(interval);
  }, [selectedRoom]);

  // Timer for service time — usa serverTimeOffset para corrigir diferença entre relógio local e servidor
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const activeTicket = currentTickets.find((t) => t.id === activeTicketId);

    if (activeTicket?.status === "in_service" && activeTicket.started_at) {
      interval = setInterval(() => {
        const start = parseServerDate(activeTicket.started_at!);
        // Hora local corrigida pelo offset em relação ao servidor
        const serverNow = Date.now() - serverTimeOffset;
        setServiceTime(Math.max(0, Math.floor((serverNow - start) / 1000)));
      }, 1000);
    } else if (
      activeTicket?.status === "paused" &&
      activeTicket.started_at &&
      activeTicket.paused_at
    ) {
      const start = parseServerDate(activeTicket.started_at);
      const end = parseServerDate(activeTicket.paused_at);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setServiceTime(Math.floor((end - start) / 1000));
    } else {
      setServiceTime(0);
    }
    return () => clearInterval(interval);
  }, [currentTickets, activeTicketId, serverTimeOffset]);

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
          setShowFinishDecision(true);
        }
      }
    };
    window.addEventListener("keydown", handleKeyPress);
    return () => window.removeEventListener("keydown", handleKeyPress);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTickets, activeTicketId]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    fetchUnits();
    fetchServices();
    fetchRooms();
  }, []);

  // Busca o workflow do serviço selecionado para agrupar salas por etapa
  useEffect(() => {
    if (!selectedService) {
      setServiceWorkflow(null);
      return;
    }
    apiClient<Workflow[]>('/api/workflows')
      .then((workflows) => {
        const found = workflows.find((w) => w.service_id === selectedService && (w as any).is_active !== 0);
        setServiceWorkflow(found ?? null);
      })
      .catch(() => setServiceWorkflow(null));
  }, [selectedService]);

  useEffect(() => {
    if (selectedRoom) {
      fetchState();
      const interval = setInterval(() => {
        fetchState();
      }, 5000);
      return () => clearInterval(interval);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
      setRooms((prev) => mergeFetchedRooms(prev, data));
    } catch (error) {
      console.error("Error fetching rooms:", error);
    }
  }

  async function fetchState() {
    if (!selectedRoom) return;
    try {
      const data = await apiClient<any & { currentTickets?: any[]; server_time?: string }>(
        `/api/operator/state?room_id=${selectedRoom}`,
      );

      // Calcula o offset entre horário local e horário do servidor para sincronizar o cronômetro
      if (data.server_time) {
        const serverTs = new Date(data.server_time).getTime();
        const localTs = Date.now();
        setServerTimeOffset(localTs - serverTs);
      }

      if (data.currentTickets && Array.isArray(data.currentTickets)) {
        setCurrentTickets(data.currentTickets);
        setActiveTicketId((prev) => {
          if (data.currentTickets.length === 0) return null;
          const exists = data.currentTickets.find((t: any) => t.id === prev);
          if (exists) {
            // Se o ticket já é o ativo, não sobrescrevemos o "notes" com o valor do backend 
            // para não apagar o que o usuário está digitando durante o polling.
            return prev;
          }
          const first = data.currentTickets[0];
          setNotes(""); // Limpa o campo de anotação para o novo ticket
          return first.id;
        });
      } else {
        setCurrentTickets([]);
        setActiveTicketId(null);
        setNotes("");
      }
      setQueue(Array.isArray(data.queue) ? data.queue : []);
      setHistory(Array.isArray(data.history) ? data.history : []);

      if (data.stats) {
        setSessionStats({
          total: data.stats.total || 0,
          avgTime: data.stats.avgTime || 0,
        });
      }
    } catch (error) {
      // 403: já não ocupo a sala (o heartbeat me tira dela e avisa). Sem alerta aqui, para não gerar
      // uma enxurrada deles a cada evento de WebSocket.
      if (error instanceof ApiError && error.status === 403) return;
      console.error("Error fetching operator state:", error);
    }
  }


  /**
   * Falha em ação sobre senha (409 INVALID_TICKET_STATUS, 403, rede...): avisa o operador e
   * ressincroniza a tela, que estava desatualizada em relação ao servidor.
   */
  function handleActionError(context: string, error: unknown) {
    console.error(`Error ${context}:`, error);
    showAlert({ title: "Ação não realizada", description: operatorActionErrorMessage(error), type: "error" });
    fetchState();
  }

  // Rechamar o ticket ativo (status === "absent" no currentTickets)
  async function handleRecall() {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      await apiClient(`/api/operator/tickets/${activeTicketId}/recall`, {
        method: "POST",
      });
      fetchState();
    } catch (error) {
      handleActionError("recalling ticket", error);
    } finally {
      setLoading(false);
    }
  }

  // Rechamar qualquer ticket pelo ID (fila ou histórico)
  async function handleRecallTicket(ticketId: number) {
    setLoading(true);
    try {
      await apiClient(`/api/operator/tickets/${ticketId}/recall`, {
        method: "POST",
      });
      fetchState();
    } catch (error) {
      handleActionError("recalling ticket", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleCallSpecific(ticketId: number) {
    if (!selectedRoom) return;
    const roomData = rooms.find((r) => r.id === selectedRoom);
    // Como no servidor: só senhas em curso (chamada/em atendimento) contam; pausadas não ocupam a capacidade
    const inProgress = currentTickets.filter((t) => t.status !== "paused").length;
    if (roomData && inProgress >= (roomData.max_capacity || 1)) {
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
      handleActionError("calling specific ticket", error);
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
      handleActionError("calling next ticket", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleStartService() {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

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
      handleActionError("starting service", error);
    } finally {
      setLoading(false);
    }
  }

  async function handlePause() {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      const now = new Date().toISOString();
      const userId = requireOperatorUserId();
      if (userId === null) return;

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
      handleActionError("pausing service", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleResume() {
    if (!activeTicketId || !resumeReason.trim()) return;
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

      await apiClient(`/api/operator/tickets/${activeTicketId}/resume`, {
        method: "POST",
        body: JSON.stringify({ reason: resumeReason }),
      });
      setShowResumeDialog(false);
      setResumeReason("");
      fetchState();
    } catch (error) {
      handleActionError("resuming service", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleMarkAbsent() {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

      await apiClient(`/api/operator/tickets/${activeTicketId}/absent`, {
        method: "POST",
      });
      setNotes("");
      fetchState();
    } catch (error) {
      handleActionError("marking absent", error);
    } finally {
      setLoading(false);
    }
  }

  // Único caminho para cancelar: chamado pelo diálogo de decisão ao finalizar.
  async function openCancelDialog() {
    setShowFinishDecision(false);
    // Carrega motivos da sala antes de abrir o dialog
    setSelectedCancelReasonId(null);
    setCancelReasonOther("");
    setCancelReasons([]);
    if (selectedRoom) {
      try {
        const reasons = await apiClient<{ id: number; label: string }[]>(
          `/api/operator/rooms/${selectedRoom}/cancel-reasons`
        );
        setCancelReasons(Array.isArray(reasons) ? reasons : []);
        if (Array.isArray(reasons) && reasons.length > 0) {
          setSelectedCancelReasonId(reasons[0].id);
        } else {
          setSelectedCancelReasonId(-1); // -1 = Outros
        }
      } catch {
        setCancelReasons([]);
        setSelectedCancelReasonId(-1);
      }
    }
    setShowCancelDialog(true);
  }

  async function handleFinish() {
    setShowFinishDecision(false);
    if (!activeTicketId) return;
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

      await apiClient(`/api/operator/tickets/${activeTicketId}/finish`, {
        method: "POST",
        body: JSON.stringify({ notes, operator_name: getUserFullName() }),
      });
      setNotes("");
      fetchState();
    } catch (error) {
      handleActionError("finishing service", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleCancel() {
    if (!activeTicketId) return;
    setLoading(true);
    try {
      const userId = requireOperatorUserId();
      if (userId === null) return;

      // Determina o motivo: razao pre-definida ou texto livre
      const isOther = selectedCancelReasonId === -1;
      const finalNotes = isOther || cancelReasons.length === 0
        ? cancelReasonOther
        : cancelReasons.find(r => r.id === selectedCancelReasonId)?.label || cancelReasonOther;

      await apiClient(`/api/operator/tickets/${activeTicketId}/cancel`, {
        method: "POST",
        body: JSON.stringify({
          notes: finalNotes,
          cancel_reason_id: (!isOther && selectedCancelReasonId) ? selectedCancelReasonId : undefined,
          operator_name: getUserFullName(),
        }),
      });
      setShowCancelDialog(false);
      setSelectedCancelReasonId(null);
      setCancelReasonOther("");
      fetchState();
    } catch (error) {
      handleActionError("cancelling service", error);
    } finally {
      setLoading(false);
    }
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // ---- Tela de configuração inicial ----
  if (!selectedRoom) {
    const filteredServices = selectedUnit
      ? services.filter((s) => s.unit_id === selectedUnit)
      : [];

    const filteredRooms = selectedUnit
      ? rooms
        .filter((r) => r.unit_id === selectedUnit)
        .filter((r) => (!selectedService || !r.services || r.services.length === 0 || r.services.some((s) => s.id === selectedService)))
        .sort((a, b) => a.name.localeCompare(b.name))
      : [];

    // Agrupa as salas pelas etapas do workflow do serviço (quando houver workflow)
    type RoomGroup = { label: string; rooms: typeof filteredRooms };
    const roomGroups: RoomGroup[] = [];
    if (serviceWorkflow && serviceWorkflow.steps.length > 0) {
      // Salas que fazem parte do workflow
      const roomsInWorkflow = new Set<number>();
      serviceWorkflow.steps
        .slice()
        .sort((a, b) => a.step_order - b.step_order)
        .forEach((step) => {
          const stepRoomIds = new Set(step.rooms.map((r) => r.id));
          const stepRooms = filteredRooms.filter((r) => stepRoomIds.has(r.id));
          stepRooms.forEach((r) => roomsInWorkflow.add(r.id));
          if (stepRooms.length > 0) {
            roomGroups.push({ label: `Etapa ${step.step_order}: ${step.name}`, rooms: stepRooms });
          }
        });
      // Salas do serviço que não estão em nenhuma etapa do workflow
      const ungrouped = filteredRooms.filter((r) => !roomsInWorkflow.has(r.id));
      if (ungrouped.length > 0) {
        roomGroups.push({ label: 'Outras Salas', rooms: ungrouped });
      }
    } else {
      // Sem workflow, exibe todas as salas em um único grupo sem label
      roomGroups.push({ label: '', rooms: filteredRooms });
    }

    return (
      <div className="fixed inset-0 bg-slate-50 text-slate-800 font-sans overflow-y-auto select-none flex items-center justify-center p-3 sm:p-6 md:p-8">
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
          <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
          <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
        </div>

        <button
          onClick={() => navigate("/")}
          className="absolute top-3 left-3 sm:top-6 sm:left-6 text-slate-500 hover:text-blue-600 transition-colors flex items-center gap-2 z-50 px-3 py-2 bg-white/60 hover:bg-white border border-slate-200/50 rounded-xl backdrop-blur-sm shadow-sm"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="font-black text-[10px] tracking-widest uppercase">
            Voltar
          </span>
        </button>

        <div className="max-w-2xl w-full my-auto relative z-10">
          <Card className="border border-slate-200/55 shadow-2xl bg-white/70 backdrop-blur-md overflow-visible rounded-3xl">
            <CardHeader className="text-center bg-gradient-to-r from-blue-50/80 to-indigo-50/80 border-b border-slate-200/50 py-6 sm:py-8 px-4 sm:px-6 rounded-t-3xl">
              <div className="flex justify-center mb-3 sm:mb-4">
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-blue-50/60 border border-blue-200/40 flex items-center justify-center shadow-sm">
                  <User className="w-6 h-6 sm:w-8 sm:h-8 text-blue-600" />
                </div>
              </div>
              <CardTitle className="text-xl sm:text-2xl font-black tracking-tight text-slate-800">
                Painel do Operador
              </CardTitle>
              <CardDescription className="text-slate-500 text-xs font-bold uppercase tracking-wider mt-1">
                Configure seu local de trabalho para iniciar
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6 md:p-8 space-y-6">
              {/* STEP 1 - Unidade */}
              <div className="space-y-3 bg-blue-50/40 p-4 rounded-xl border border-blue-100/50">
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
                  }}
                >
                  <SelectTrigger className="relative h-12 text-sm w-full border border-blue-200/80 hover:border-blue-400 focus:border-blue-500 transition-all bg-white/60 pl-12 rounded-xl">
                    <Building2 className="absolute left-4 w-5 h-5 text-blue-500" />
                    <SelectValue placeholder="Escolha a unidade" />
                  </SelectTrigger>
                  <SelectContent>
                    {units.map((unit) => (
                      <SelectItem key={unit.id} value={unit.id.toString()} className="text-sm py-3 cursor-pointer">
                        {unit.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* STEP 2 - Serviço */}
              {selectedUnit && (
                <div className="animate-in fade-in slide-in-from-top-4 duration-300 space-y-3 bg-indigo-50/40 p-4 rounded-xl border border-indigo-100/50">
                  <div className="flex items-center gap-3 mb-1">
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
                    }}
                  >
                    <SelectTrigger className="relative h-12 text-sm w-full border border-indigo-200/80 hover:border-indigo-400 focus:border-indigo-500 transition-all bg-white/60 pl-12 rounded-xl">
                      <Briefcase className="absolute left-4 w-5 h-5 text-indigo-500" />
                      <SelectValue placeholder="Escolha o serviço" />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredServices.map((service) => (
                        <SelectItem key={service.id} value={service.id.toString()} className="text-sm py-3 cursor-pointer">
                          {service.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* STEP 3 - Sala */}
              {selectedService && (
                <div className="animate-in fade-in slide-in-from-top-4 duration-300 space-y-3 bg-emerald-50/40 p-4 rounded-xl border border-emerald-100/50">
                  <div className="flex items-center gap-3 mb-1">
                    <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-md">
                      <span className="text-sm font-black">3</span>
                    </div>
                    <label className="text-sm font-black text-slate-700 uppercase tracking-wider">
                      Selecione a Sala/Guichê
                    </label>
                  </div>
                  {filteredRooms.length === 0 ? (
                    <p className="text-sm text-slate-500 italic mt-4 text-center">Nenhuma sala configurada para este serviço.</p>
                  ) : (
                    <div className="mt-4 space-y-5">
                      {roomGroups.map((group, gi) => (
                        <div key={gi}>
                          {group.label && (
                            <div className="text-[10px] font-black text-emerald-700 uppercase tracking-widest mb-2 flex items-center gap-2">
                              <span className="h-px flex-1 bg-emerald-200/60" />
                              {group.label}
                              <span className="h-px flex-1 bg-emerald-200/60" />
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {group.rooms.map((room) => {
                              const maxOperators = room.max_operators ?? 1;
                              // Apenas ocupantes que ainda detêm a vaga (online ou reconectando)
                              const occupants = (room.occupants ?? []).filter((o) => o.active ?? o.online);
                              const activeCount = getOccupiedCount(room);
                              const isMeOccupant = occupants.some(
                                (o) => String(o.operator_id) === String(operatorUserId)
                              );
                              const occupancyStatus = getRoomOccupancyStatus(room);
                              const isInactive = occupancyStatus === 'inactive';
                              const isFull = occupancyStatus === 'full' && !isMeOccupant;
                              const adminOverride = isFull && canEnterRoom(occupancyStatus, isFull, isAdminUser());
                              const isWaiting = room.active_ticket?.status === 'called';
                              const inService = room.active_ticket?.status === 'in_service';

                              let statusColor = "bg-white border-emerald-200 text-emerald-700 hover:border-emerald-500 hover:bg-emerald-50 hover:shadow-md";
                              let statusText = "🟢 Livre";
                              let serviceText = room.services && room.services.length > 0
                                ? room.services.map((s: any) => s.name).join(", ")
                                : "Qualquer serviço";

                              const occupantNames = occupants
                                .map((o) =>
                                  o.operator_name
                                    ? o.operator_name.trim().split(' ').slice(0, 2).join(' ')
                                    : `Operador #${o.operator_id}`
                                )
                                .filter(Boolean);

                              if (isInactive) {
                                statusColor = "bg-slate-100 border-slate-200 text-slate-500 opacity-70 cursor-not-allowed";
                                statusText = "⚫ Inativa";
                              } else if (isFull) {
                                if (inService) {
                                  statusColor = "bg-rose-50 border-rose-200 text-rose-700 opacity-70 cursor-not-allowed";
                                  statusText = "🔴 Em Atendimento";
                                } else if (isWaiting) {
                                  statusColor = "bg-amber-50 border-amber-200 text-amber-700 opacity-70 cursor-not-allowed";
                                  statusText = "🟡 Aguardando Iniciar";
                                } else {
                                  statusColor = "bg-rose-50 border-rose-200 text-rose-700 opacity-70 cursor-not-allowed";
                                  statusText = maxOperators > 1 ? `🔴 Cheia (${activeCount}/${maxOperators})` : "🔴 Ocupada";
                                }

                                if (room.active_ticket?.service_name) {
                                  serviceText = `Servindo: ${room.active_ticket.service_name}`;
                                }
                              } else if (activeCount > 0) {
                                statusColor = "bg-amber-50/80 border-amber-200 text-amber-800 hover:border-amber-400 hover:bg-amber-50 hover:shadow-md";
                                statusText = maxOperators > 1
                                  ? `🟡 ${activeCount}/${maxOperators} ocupando`
                                  : "🟡 Em uso";
                              }

                              if (adminOverride) statusColor = statusColor.replace(" cursor-not-allowed", "");

                              return (
                                <button
                                  key={room.id}
                                  disabled={!canEnterRoom(occupancyStatus, isFull, isAdminUser())}
                                  onClick={() => handleSelectRoom(room.id!)}
                                  className={`flex flex-col items-start p-3 sm:p-4 rounded-xl border-2 transition-all text-left group ${statusColor}`}
                                >
                                  <span className="font-black text-sm sm:text-base mb-1">{room.name}</span>
                                  <span className="text-xs font-bold">{statusText}</span>
                                  {adminOverride && (
                                    <span className="text-[10px] font-black text-indigo-700 mt-0.5">Entrar como administrador</span>
                                  )}
                                  {occupantNames.length > 0 && (
                                    <span className="text-[10px] font-semibold text-slate-600 mt-0.5 truncate max-w-full">
                                      👤 {occupantNames.join(', ')}
                                    </span>
                                  )}
                                  <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider opacity-80 mt-auto pt-2 line-clamp-2">
                                    {serviceText}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        {alertModal}
      </div>
    );
  }

  // ---- Tela principal do operador ----
  const selectedRoomData = rooms.find((r) => r.id === selectedRoom);
  const selectedUnitData = units.find((u) => u.id === selectedUnit);
  const selectedServiceData = services.find((s) => s.id === selectedService);
  const priorityCount = queue.filter((t) => t.is_priority === 1).length;

  return (
    // Layout responsivo — rola em telas menores / notebooks com DPI alto e fixa em monitores amplos
    <div className="fixed inset-0 bg-slate-50 text-slate-800 font-sans select-none flex flex-col overflow-y-auto lg:overflow-hidden custom-scrollbar">
      {/* Gradientes de fundo */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-sky-100/40 rounded-full blur-[130px]" />
        <div className="absolute top-[25%] right-[-10%] w-[45%] h-[45%] bg-teal-50/30 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[20%] w-[50%] h-[50%] bg-indigo-100/30 rounded-full blur-[140px]" />
      </div>

      {/* Container principal — flex coluna */}
      <div className="relative z-10 flex flex-col min-h-full lg:h-full p-2 sm:p-3 gap-2 sm:gap-3">
        <div className="max-w-7xl w-full mx-auto flex flex-col gap-2 sm:gap-3 flex-1 min-h-0">

          {/* ── Header ── */}
          <div className="flex flex-col xl:flex-row items-center justify-between bg-white/70 backdrop-blur-md rounded-2xl p-2.5 sm:p-3 border border-slate-200/50 shadow-sm gap-2 shrink-0">
            <div className="flex flex-col md:flex-row items-center gap-2.5 sm:gap-3 text-center md:text-left">
              <div className="w-8 h-8 rounded-lg bg-blue-50/60 border border-blue-200/40 flex items-center justify-center shrink-0">
                <User className="w-4 h-4 text-blue-600" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-col md:flex-row items-center gap-1 md:gap-2">
                  <h1 className="text-sm sm:text-base md:text-lg font-black text-slate-800 tracking-tight truncate">
                    Painel Operador {getUserFullName() ? `- ${getUserFullName()}` : ''}
                  </h1>
                  {isConnected ? (
                    <div className="flex items-center gap-1 bg-emerald-500/10 text-emerald-600 px-2 py-0.5 rounded-full text-[8px] font-black border border-emerald-200 shadow-sm shrink-0 uppercase">
                      <Wifi className="w-2.5 h-2.5" /> Conectado
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 bg-red-500/10 text-red-600 px-2 py-0.5 rounded-full text-[8px] font-black border border-red-200 animate-pulse shadow-sm shrink-0 uppercase">
                      <WifiOff className="w-2.5 h-2.5" /> Offline
                    </div>
                  )}
                </div>
                <div className="text-slate-500 mt-0.5 text-[10px] sm:text-[11px] md:text-xs flex flex-wrap justify-center md:justify-start items-center gap-x-1.5 font-bold opacity-90 uppercase">
                  <span className="text-blue-700">{selectedUnitData?.name}</span>
                  <span className="opacity-40">/</span>
                  <span className="text-indigo-700">{selectedServiceData?.name}</span>
                  <Badge className="bg-indigo-50 border border-indigo-200/40 text-indigo-700 text-[8px] px-1.5 py-0.5 font-bold h-auto shrink-0 shadow-sm">
                    {selectedRoomData?.name}
                  </Badge>
                </div>
                <OccupancyPrivacyNotice className="mt-1 max-w-xl justify-center md:justify-start text-left" />
              </div>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void leaveRoom().then((left) => {
                    if (left) navigate('/quick-access');
                  });
                }}
                className="h-7.5 px-2.5 text-[9px] font-black border border-slate-200/50 bg-white/60 hover:bg-slate-100 text-slate-600 transition-all active:scale-95 uppercase tracking-wider shadow-sm rounded-lg"
                title="Voltar para a tela anterior"
              >
                <ArrowLeft className="w-3 h-3 mr-1.5" /> Voltar
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void leaveRoom().then((left) => {
                    if (!left) return; // senha em atendimento: segue na sala
                    setSelectedService(null);
                    setSelectedUnit(null);
                  });
                }}
                className="h-7.5 px-2.5 text-[9px] font-black border border-slate-200/50 bg-white/60 hover:bg-white text-slate-600 transition-all active:scale-95 uppercase tracking-wider shadow-sm rounded-lg"
              >
                <Activity className="w-3 h-3 mr-1.5" /> Trocar Local
              </Button>

              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7.5 w-7.5 rounded-full border border-slate-200/50 bg-white/60 hover:bg-white text-slate-600"
                  >
                    <span className="text-[10px] font-black">?</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="text-2xl font-bold flex items-center gap-2">
                      <BookOpen className="w-6 h-6 text-blue-600" /> Manual do Operador
                    </DialogTitle>
                    <DialogDescription>
                      Guia completo para utilizar o sistema de atendimento
                    </DialogDescription>
                  </DialogHeader>
                  <div className="prose prose-sm max-w-none mt-4">
                    <h3 className="text-xl font-bold text-slate-900 mb-3">🎯 Guia Rápido</h3>
                    <div className="space-y-4 mb-6">
                      <div className="bg-white border border-slate-200 rounded-lg p-4">
                        <h4 className="font-bold text-slate-900 mb-2">1. Chamar Próxima Senha</h4>
                        <p className="text-slate-600 text-sm">
                          Clique em "Chamar Próximo" para chamar a senha mais prioritária da fila.
                        </p>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-lg p-4">
                        <h4 className="font-bold text-slate-900 mb-2">2. Gerenciar Atendimento</h4>
                        <p className="text-slate-600 text-sm">
                          Use "Iniciar" para começar o tempo, "Pausar" para interrupções (requer
                          justificativa ao retomar) e "Finalizar" para concluir.
                        </p>
                      </div>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          {/* ── Stats Cards ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
            {[
              { label: "Em Espera", value: queue.length, icon: Users, bg: "bg-blue-100", text: "text-blue-600" },
              { label: "Prioritários", value: priorityCount, icon: Star, bg: "bg-amber-100", text: "text-amber-600" },
              { label: "Meus Atendimentos", value: sessionStats.total, icon: TrendingUp, bg: "bg-emerald-100", text: "text-emerald-600" },
              { label: "Tempo Médio", value: formatTime(sessionStats.avgTime), icon: Timer, bg: "bg-purple-100", text: "text-purple-600" },
            ].map((stat, idx) => (
              <Card key={idx} className="border border-slate-200/50 shadow-sm bg-white/70 backdrop-blur-md rounded-xl">
                <CardContent className="p-2.5 flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl ${stat.bg} flex items-center justify-center shrink-0`}>
                    <stat.icon className={`w-5 h-5 ${stat.text}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest truncate leading-none mb-1">
                      {stat.label}
                    </p>
                    <p className={`text-base font-black ${stat.text} leading-none tracking-tight`}>
                      {stat.value}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* ── Corpo principal: atendimento + fila/histórico ── */}
          {/* min-h-0 + flex-1 fazem este bloco ocupar o espaço restante sem crescer além */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 flex-1 min-h-0 overflow-hidden">

            {/* Coluna esquerda — Atendimento */}
            <div className="lg:col-span-2 flex flex-col min-h-0 overflow-hidden">
              {currentTickets.length > 0 ? (
                <Card className="border border-slate-200/60 shadow-md bg-white/70 backdrop-blur-md rounded-2xl flex flex-col flex-1 min-h-0 overflow-hidden">
                  <CardHeader className="bg-white/50 border-b border-slate-200/50 py-2 px-3 md:px-4 shrink-0">
                    <div className="flex flex-col md:flex-row md:items-center justify-between mb-1 gap-1.5">
                      <CardTitle className="text-base flex items-center gap-2 text-slate-800 font-black">
                        <div className="w-7 h-7 rounded-lg bg-blue-50/60 border border-blue-200/40 flex items-center justify-center shrink-0">
                          <Phone className="w-4 h-4 text-blue-600" />
                        </div>
                        <span className="truncate">Atendimento em Andamento</span>
                      </CardTitle>
                      {activeTicketId &&
                        currentTickets.find((t) => t.id === activeTicketId)?.status === "in_service" && (
                          <div className="flex items-center justify-center gap-1 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-full shrink-0">
                            <Timer className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                            <span className="text-xs font-bold text-emerald-700">
                              {formatTime(serviceTime)}
                            </span>
                          </div>
                        )}
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto pb-1">
                      {currentTickets.map((ticket) => (
                        <button
                          key={ticket.id}
                          onClick={() => setActiveTicketId(ticket.id)}
                          className={`px-2.5 py-1.5 rounded-t-lg font-black text-[10px] md:text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap ${activeTicketId === ticket.id
                            ? "bg-white text-emerald-700 border border-slate-200/50"
                            : "bg-slate-100/50 text-slate-500 hover:bg-slate-100"
                            }`}
                        >
                          <span>{ticket.ticket_number}</span>
                          {ticket.is_priority === 1 && (
                            <Star
                              className="w-3 h-3 fill-amber-500 text-amber-500"
                              aria-label={priorityLabel({ isPriority: true, priorityType: ticket.priority_type ?? null, priorityName: ticket.priority_name }) ?? undefined}
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  </CardHeader>

                  {/* Área de conteúdo do atendimento — sem scroll, tudo comprimido */}
                  <CardContent className="pt-2 pb-2 px-3 bg-white/40 flex-1 min-h-0 overflow-hidden">
                    {(() => {
                      const currentTicket = currentTickets.find((t) => t.id === activeTicketId);
                      if (!currentTicket)
                        return (
                          <div className="flex items-center justify-center h-full text-slate-400 font-bold">
                            Selecione um atendimento
                          </div>
                        );

                      // Cooldown de 15s do "Rechamar" calculado com o horário do servidor
                      // (called_at + offset), sem persistir nada no navegador.
                      let timeUntilRecall = 0;
                      if (currentTicket.called_at) {
                        const diff = now - serverTimeOffset - parseServerDate(currentTicket.called_at);
                        if (diff >= 0 && diff < 15000) {
                          timeUntilRecall = Math.ceil((15000 - diff) / 1000);
                        }
                      }
                      const isRecallDisabled = loading || timeUntilRecall > 0;

                      return (
                        <div className="h-full flex flex-col gap-2">

                          {/* ── Cabeçalho compacto do ticket ── */}
                          <div className="flex items-center justify-between pb-2 border-b border-slate-200/50 shrink-0 gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {/* Número + badge de status inline */}
                              <div
                                className="text-3xl md:text-4xl font-black tracking-tight shrink-0"
                                style={{ color: currentTicket.color }}
                              >
                                {currentTicket.ticket_number}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm md:text-base font-black text-slate-700 truncate leading-tight">
                                  {currentTicket.service_name}
                                </div>
                                {currentTicket.customer_name && (
                                  <div className="text-[11px] font-bold text-slate-500 truncate mt-0.5">
                                    {currentTicket.customer_name}
                                  </div>
                                )}
                                {/* Status badge inline */}
                                <div className="flex gap-1.5 mt-1 flex-wrap">
                                  {currentTicket.status === "in_service" && (
                                    <span className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 px-2.5 py-0.5 rounded-full text-[10px] font-black">
                                      <PlayCircle className="w-3.5 h-3.5" /> Em atendimento
                                    </span>
                                  )}
                                  {currentTicket.status === "absent" && (
                                    <span className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 text-rose-700 px-2.5 py-0.5 rounded-full text-[10px] font-black">
                                      <UserX className="w-3.5 h-3.5" /> Ausente
                                    </span>
                                  )}
                                  {currentTicket.status === "paused" && (
                                    <span className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-700 px-2.5 py-0.5 rounded-full text-[10px] font-black">
                                      <Pause className="w-3.5 h-3.5" /> Pausado
                                    </span>
                                  )}
                                  {currentTicket.status === "called" && (
                                    <span className="inline-flex items-center gap-1.5 bg-blue-50 border border-blue-200 text-blue-700 px-2.5 py-0.5 rounded-full text-[10px] font-black">
                                      <Phone className="w-3.5 h-3.5" /> Chamado
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <PriorityBadge ticket={currentTicket} size="md" className="shrink-0" />
                          </div>

                          {/* ── Botões de ação — sempre 3 colunas alinhadas ── */}
                          <div className="shrink-0">
                            <div className="grid grid-cols-3 gap-1.5">
                              {/* Coluna 1: Ação Principal (Iniciar / Pausar / Retomar) */}
                              {currentTicket.status === "called" || currentTicket.status === "absent" ? (
                                <Button
                                  onClick={handleStartService}
                                  disabled={loading}
                                  className="h-10 text-[9px] md:text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-md transition-all active:scale-95 rounded-xl px-1.5 flex flex-col items-center justify-center gap-0.5"
                                >
                                  <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate leading-tight">Iniciar</span>
                                </Button>
                              ) : currentTicket.status === "in_service" ? (
                                <Button
                                  onClick={handlePause}
                                  disabled={loading}
                                  variant="outline"
                                  className="h-10 text-[9px] md:text-[10px] border border-amber-200 hover:border-amber-400 text-amber-700 font-black hover:bg-amber-50 bg-white/60 transition-all active:scale-95 rounded-xl px-1.5 flex flex-col items-center justify-center gap-0.5"
                                >
                                  <Pause className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate leading-tight">Pausar</span>
                                </Button>
                              ) : currentTicket.status === "paused" ? (
                                <Button
                                  onClick={() => setShowResumeDialog(true)}
                                  disabled={loading}
                                  variant="outline"
                                  className="h-10 text-[9px] md:text-[10px] border border-emerald-300 hover:border-emerald-500 text-emerald-700 font-black hover:bg-emerald-50 bg-white/60 transition-all active:scale-95 rounded-xl px-1.5 flex flex-col items-center justify-center gap-0.5"
                                >
                                  <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate leading-tight">Retomar</span>
                                </Button>
                              ) : (
                                <Button
                                  onClick={handleStartService}
                                  disabled={loading}
                                  className="h-10 text-[9px] md:text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-black shadow-md transition-all active:scale-95 rounded-xl px-1.5 flex flex-col items-center justify-center gap-0.5"
                                >
                                  <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate leading-tight">Iniciar</span>
                                </Button>
                              )}

                              {/* Coluna 2: Rechamar */}
                              <Button
                                onClick={handleRecall}
                                disabled={isRecallDisabled || currentTicket.status === "in_service" || currentTicket.status === "paused"}
                                variant="outline"
                                className="h-10 text-[9px] md:text-[10px] border border-blue-200 hover:border-blue-400 text-blue-700 font-black hover:bg-blue-50 bg-white/60 transition-all active:scale-95 rounded-xl px-1.5 flex flex-col items-center justify-center gap-0.5 disabled:opacity-40"
                              >
                                <Phone className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate leading-tight">
                                  {timeUntilRecall > 0 ? `${timeUntilRecall}s` : "Rechamar"}
                                </span>
                              </Button>

                              {/* Coluna 3: Ausente */}
                              <Button
                                onClick={handleMarkAbsent}
                                disabled={loading || currentTicket.status === "absent"}
                                variant="outline"
                                className="h-10 text-[9px] md:text-[10px] border border-red-200 hover:border-red-400 text-red-600 font-black hover:bg-red-50 bg-white/60 transition-all active:scale-95 rounded-xl px-1.5 flex flex-col items-center justify-center gap-0.5 disabled:opacity-40"
                              >
                                <UserX className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate leading-tight">Ausente</span>
                              </Button>
                            </div>
                          </div>

                          {/* ── Observações (Histórico e Nova Anotação) ── */}
                          <div className="bg-white/60 rounded-xl p-2.5 border border-slate-200/50 flex flex-col h-[300px] shrink-0 gap-2">
                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest shrink-0">
                              Histórico de Observações
                            </label>
                            
                            <div className="flex-1 overflow-y-auto text-xs text-slate-600 bg-slate-50/50 rounded-lg p-2 border border-slate-100 whitespace-pre-wrap">
                              {currentTicket.notes ? currentTicket.notes : <span className="italic text-slate-400">Nenhuma observação anterior.</span>}
                            </div>
                            
                            <label className="block text-[10px] font-black text-slate-400 mt-1 uppercase tracking-widest shrink-0">
                              Nova Observação
                            </label>
                            <Textarea
                              value={notes}
                              onChange={(e) => setNotes(e.target.value)}
                              placeholder="Digite sua anotação aqui..."
                              className="h-[80px] shrink-0 resize-none border border-slate-200 focus:border-blue-400 bg-white/80 rounded-xl text-xs py-1.5 px-2.5"
                            />
                          </div>

                          {/* Espaçador flexível para empurrar o botão Finalizar para o rodapé */}
                          <div className="flex-1 min-h-0" />

                          {/* ── Finalizar / Encaminhar — botão robusto ── */}
                          <Button
                            onClick={() => setShowFinishDecision(true)}
                            disabled={loading || (currentTicket.status !== "in_service" && currentTicket.status !== "paused")}
                            className="w-full h-11 text-sm font-black bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg transition-all active:scale-95 rounded-xl shrink-0 disabled:opacity-50 disabled:grayscale"
                          >
                            {loading ? (
                              <Loader2 className="mr-2 w-5 h-5 animate-spin" />
                            ) : (
                              <Send className="mr-2 w-5 h-5" />
                            )}
                            {currentTicket.has_next_step ? "Encaminhar Atendimento" : "Finalizar Atendimento"}
                          </Button>
                        </div>
                      );
                    })()}
                  </CardContent>
                </Card>
              ) : (
                /* Estado vazio — nenhum ticket em atendimento */
                <Card className="border border-slate-200/50 shadow-md bg-white/70 backdrop-blur-md rounded-2xl flex-1 flex flex-col items-center justify-center text-center">
                  <div className="w-20 h-20 rounded-2xl bg-blue-50/60 border border-blue-200/40 flex items-center justify-center mb-6 shadow-sm">
                    <Phone className="w-10 h-10 text-blue-500 animate-pulse" />
                  </div>
                  <h3 className="text-2xl md:text-3xl font-black mb-3 text-slate-800 tracking-tight">
                    Pronto para Atender?
                  </h3>
                  <p className="text-slate-500 text-base md:text-lg mb-8 font-medium">
                    {queue.length > 0 ? (
                      <span className="flex items-center justify-center gap-2 text-slate-500 font-bold uppercase tracking-wider text-xs">
                        Há{" "}
                        <span className="text-blue-600 font-black text-lg">{queue.length}</span>{" "}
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

            {/* Coluna direita — Fila + Histórico */}
            <div className="lg:col-span-1 flex flex-col gap-3 min-h-0 overflow-hidden">

              {/* Fila de Espera — flex-1, scroll interno */}
              <Card className="border border-slate-200/50 shadow-md bg-white/70 backdrop-blur-md rounded-2xl flex flex-col flex-1 min-h-0 overflow-hidden">
                <CardHeader className="bg-white/50 border-b border-slate-200/50 py-2.5 px-4 shrink-0">
                  <CardTitle className="text-sm font-black flex items-center justify-between text-slate-800 uppercase tracking-wider">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-500" />
                      <span>Fila de Espera</span>
                    </div>
                    <Badge className="bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold shadow-sm px-2 py-0.5">
                      {queue.length}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                {/* overflow-y-auto aqui — apenas esta área rola */}
                <CardContent className="p-2.5 overflow-y-auto space-y-2 flex-1 min-h-0">
                  {queue.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full py-8 text-slate-300">
                      <Users className="w-12 h-12 mb-2 opacity-20" />
                      <p className="text-sm font-black uppercase tracking-widest text-slate-400">Fila vazia</p>
                    </div>
                  ) : (
                    queue.map((ticket) => (
                      <div
                        key={ticket.id}
                        className="p-3 rounded-xl border border-slate-200/60 bg-white/50 hover:bg-white flex items-center justify-between shadow-sm hover:shadow-md transition-all"
                        style={{ borderLeft: `4px solid ${ticket.color}` }}
                      >
                        <div className="min-w-0">
                          <div className="text-lg font-black tracking-tight leading-none mb-1" style={{ color: ticket.color }}>
                            {ticket.ticket_number}
                          </div>
                          {ticket.customer_name && (
                            <div className="text-[11px] font-black text-slate-700 uppercase tracking-tight truncate max-w-[130px] mb-0.5">
                              {ticket.customer_name}
                            </div>
                          )}
                          <div className="text-[10px] font-black text-slate-400 uppercase tracking-wider truncate">
                            {ticket.service_name}
                          </div>
                          <PriorityBadge ticket={ticket} size="sm" className="mt-1" />
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {ticket.status !== "absent" && (
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleCallSpecific(ticket.id)}
                              disabled={loading}
                              aria-label={`Chamar senha ${ticket.ticket_number}`}
                              className="h-9 w-9 rounded-full text-blue-500 hover:bg-blue-50 hover:text-blue-600 border border-slate-200/50"
                            >
                              <Phone className="w-4 h-4" />
                            </Button>
                          )}
                          {ticket.status === "absent" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRecallTicket(ticket.id)}
                              disabled={loading}
                              className="h-8 px-2.5 text-[10px] font-black text-blue-700 border-blue-200 hover:bg-blue-50 rounded-lg"
                            >
                              Rechamar
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {/* Histórico Recente — flex-1, scroll interno */}
              <Card className="border border-slate-200/50 shadow-md bg-white/70 backdrop-blur-md rounded-2xl flex flex-col flex-1 min-h-0 overflow-hidden">
                <CardHeader className="bg-white/50 border-b border-slate-200/50 py-2.5 px-4 shrink-0">
                  <CardTitle className="text-sm font-black flex items-center gap-2 text-slate-800 uppercase tracking-wider">
                    <Activity className="w-4 h-4 text-slate-400" />
                    <span>Histórico Recente</span>
                  </CardTitle>
                </CardHeader>
                {/* overflow-y-auto aqui — apenas esta área rola */}
                <CardContent className="p-2.5 overflow-y-auto space-y-2 flex-1 min-h-0">
                  {history.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full py-8 text-slate-300">
                      <Activity className="w-12 h-12 mb-2 opacity-20" />
                      <p className="text-sm font-black uppercase tracking-widest text-slate-400">Sem registros</p>
                    </div>
                  ) : (
                    history.map((h, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between p-3 rounded-xl bg-white/50 border border-slate-200/50 hover:bg-white transition-colors shadow-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-black text-slate-700 text-base tracking-tight leading-none mb-0.5">
                            {h.ticket_number}
                          </div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase truncate">
                            {h.service_name}
                          </div>
                          <PriorityBadge ticket={h} size="sm" className="mt-1" />
                        </div>
                        <div className="text-right shrink-0 flex flex-col items-end gap-1">
                          {h.status === "absent" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRecallTicket(h.id)}
                              disabled={loading}
                              className="h-7 px-2 text-[10px] font-black text-blue-700 border-blue-200 hover:bg-blue-50 rounded-md"
                            >
                              Rechamar
                            </Button>
                          )}
                          <Badge
                            variant="secondary"
                            className={`font-black text-[9px] uppercase px-2 py-0.5 rounded-md border-0 ${
                              (h._display_status || h.status) === "finished" || (h._display_status || h.status) === "step_done"
                                ? "bg-emerald-50 text-emerald-700"
                                : (h._display_status || h.status) === "unfit"
                                  ? "bg-amber-50 text-amber-700"
                                  : (h._display_status || h.status) === "cancelled"
                                    ? "bg-slate-100 text-slate-600"
                                    : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {(h._display_status || h.status) === "finished" || (h._display_status || h.status) === "step_done"
                              ? "Concluído"
                              : (h._display_status || h.status) === "unfit"
                                ? "Inapto"
                                : (h._display_status || h.status) === "cancelled"
                                  ? "Cancelado"
                                  : "Ausente"}
                          </Badge>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
          <div className="text-[9px] text-slate-400 font-bold uppercase tracking-widest text-center shrink-0 leading-none pb-2">
            &copy; 2026 Alltech Sistemas. Todos os direitos reservados.
          </div>

        </div>
      </div>

      {/* Dialog de justificativa para retomar */}
      <Dialog open={showResumeDialog} onOpenChange={setShowResumeDialog}>
        <DialogContent className="sm:max-w-md bg-white border border-slate-200 shadow-2xl p-6 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-gray-800">
              <div className="w-10 h-10 rounded-lg bg-green-50 border border-green-200 flex items-center justify-center">
                <PlayCircle className="w-5 h-5 text-green-600" />
              </div>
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
                )}
                Confirmar e Retomar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog de decisão ao finalizar: passar para frente ou cancelar */}
      <FinishDecisionDialog
        open={showFinishDecision}
        onOpenChange={setShowFinishDecision}
        ticketNumber={currentTickets.find((t) => t.id === activeTicketId)?.ticket_number}
        hasNextStep={currentTickets.find((t) => t.id === activeTicketId)?.has_next_step}
        loading={loading}
        onProceed={handleFinish}
        onCancel={openCancelDialog}
      />

      {/* Dialog de justificativa para cancelar */}
      <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <DialogContent className="sm:max-w-md bg-white border border-slate-200 shadow-2xl p-6 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-rose-600">
              <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center">
                <UserX className="w-5 h-5 text-rose-600" />
              </div>
              Cancelar Atendimento
            </DialogTitle>
            <DialogDescription className="text-slate-500 font-bold uppercase tracking-wider text-[10px] pt-2">
              {cancelReasons.length > 0
                ? "Selecione o motivo do cancelamento."
                : "Informe o motivo do cancelamento deste atendimento."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {/* Lista de motivos pre-definidos */}
            {cancelReasons.length > 0 && (
              <div className="space-y-2">
                {cancelReasons.map((reason) => (
                  <label
                    key={reason.id}
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      selectedCancelReasonId === reason.id
                        ? "bg-rose-50 border-rose-300"
                        : "bg-white border-slate-100 hover:border-rose-200 hover:bg-rose-50/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name="cancel_reason"
                      value={reason.id}
                      checked={selectedCancelReasonId === reason.id}
                      onChange={() => setSelectedCancelReasonId(reason.id)}
                      className="w-4 h-4 text-rose-600 border-rose-300 focus:ring-rose-500 shrink-0"
                    />
                    <span className="text-sm font-semibold text-slate-700">{reason.label}</span>
                  </label>
                ))}
                {/* Opcao Outros */}
                <label
                  className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    selectedCancelReasonId === -1
                      ? "bg-rose-50 border-rose-300"
                      : "bg-white border-slate-100 hover:border-rose-200 hover:bg-rose-50/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="cancel_reason"
                    value="-1"
                    checked={selectedCancelReasonId === -1}
                    onChange={() => setSelectedCancelReasonId(-1)}
                    className="w-4 h-4 text-rose-600 border-rose-300 focus:ring-rose-500 shrink-0"
                  />
                  <span className="text-sm font-semibold text-slate-500 italic">Outros...</span>
                </label>
              </div>
            )}
            {/* Campo livre: aparece quando nao ha motivos ou quando Outros e selecionado */}
            {(cancelReasons.length === 0 || selectedCancelReasonId === -1) && (
              <Textarea
                placeholder="Descreva o motivo do cancelamento..."
                value={cancelReasonOther}
                onChange={(e) => setCancelReasonOther(e.target.value)}
                className="min-h-[90px] text-sm border-rose-200 focus:border-rose-400 bg-rose-50/50 rounded-xl text-rose-900 placeholder:text-rose-300"
                autoFocus
              />
            )}
            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="ghost"
                onClick={() => setShowCancelDialog(false)}
                className="font-bold text-xs uppercase tracking-wider text-slate-600 hover:bg-slate-100"
              >
                Voltar
              </Button>
              <Button
                onClick={handleCancel}
                className="bg-rose-600 hover:bg-rose-700 text-white font-black h-12 rounded-xl text-xs uppercase tracking-wider shadow-md"
                disabled={(
                  (cancelReasons.length === 0 || selectedCancelReasonId === -1) && !cancelReasonOther.trim()
                ) || selectedCancelReasonId === null || loading}
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <UserX className="w-4 h-4 mr-2" />
                )}
                Confirmar Cancelamento
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {idleWarning && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-1.5rem)] max-w-md flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 shadow-xl"
        >
          <Clock className="w-6 h-6 text-amber-600 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black text-amber-900">Você ainda está aí?</p>
            <p className="text-xs font-medium text-amber-800">Sua vaga nesta sala será liberada por inatividade.</p>
          </div>
          <Button
            size="sm"
            onClick={confirmPresence}
            className="bg-amber-600 hover:bg-amber-700 text-white font-black text-xs rounded-lg shrink-0"
          >
            Estou aqui
          </Button>
        </div>
      )}
      {connectionWarning && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-1.5rem)] max-w-md flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 shadow-lg"
        >
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" aria-hidden="true" />
          <p className="text-xs font-bold text-red-800">
            Conexão instável com o servidor. Sua vaga na sala pode expirar se a conexão não voltar.
          </p>
        </div>
      )}

      {alertModal}
    </div>
  );
}