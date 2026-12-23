import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Navbar } from "@/components/layout/Navbar";
import { FinishDecisionDialog } from "@/components/operator/FinishDecisionDialog";
import { RoomPicker, type RoomGroupVM, type RoomCardVM } from "@/components/operator/RoomPicker";
import { OperatorTopbar, OperatorKpis } from "@/components/operator/OperatorTopbar";
import { ActiveTicketCard, EmptyAttendance } from "@/components/operator/ActiveTicketCard";
import { QueuePanel } from "@/components/operator/QueuePanel";
import { OutOfOrderDialog } from "@/components/operator/OutOfOrderDialog";
import { CancelReasonDialog } from "@/components/operator/CancelReasonDialog";
import { OUT_OF_ORDER_OPTIONS, type HistoryItem, type OutOfOrderCode } from "@/components/operator/operatorView";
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
  Loader2,
  PlayCircle,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { useAlert } from "@/hooks/useAlert";
import { getUserId, getUserFullName } from "@/utils/authHelpers";
import { parseServerDate } from "@/utils/serverTime";
import { isAdminUser } from "@/utils/routePermissions";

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
  priority_icon?: string | null;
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
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedUnit, setSelectedUnit] = useState<number | null>(null);
  const [selectedService, setSelectedService] = useState<number | null>(null);
  const [currentTickets, setCurrentTickets] = useState<CurrentTicket[]>([]);
  const [activeTicketId, setActiveTicketId] = useState<number | null>(null);
  const [queue, setQueue] = useState<QueueTicket[]>([]);
  const [nextTicketId, setNextTicketId] = useState<number | null>(null);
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
  const [pickedRoomId, setPickedRoomId] = useState<number | null>(null);
  const [outOfOrderId, setOutOfOrderId] = useState<number | null>(null);
  const [outOfOrderNotice, setOutOfOrderNotice] = useState("");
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
      setNextTicketId(null);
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
      setUnits(data.filter((u: any) => u.is_active !== 0));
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
      setNextTicketId(typeof data.next_ticket_id === "number" ? data.next_ticket_id : null);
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

  async function handleCallSpecific(ticketId: number, outOfOrderReason?: string) {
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
          body: JSON.stringify({ room_id: selectedRoom, ...(outOfOrderReason ? { out_of_order_reason: outOfOrderReason } : {}) }),
        },
      );
      if (data.success) {
        if (outOfOrderReason) {
          const label = OUT_OF_ORDER_OPTIONS.find((o) => o.code === outOfOrderReason)?.label ?? "";
          setOutOfOrderNotice(`${data.ticket?.ticket_number ?? "Senha"} chamada fora da ordem (${label}). A chamada foi registrada no histórico.`);
        }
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
      // A senha recém-chamada passa a ser a ativa (uma pausada não fica selecionada).
      if (typeof data?.ticket?.id === "number") setActiveTicketId(data.ticket.id);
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
          `/api/operator/rooms/${selectedRoom}/cancel-reasons${activeTicketId ? `?ticketId=${activeTicketId}` : ""}`
        );
        setCancelReasons(Array.isArray(reasons) ? reasons : []);
        // Com motivos catalogados o operador precisa escolher um; sem catálogo só existe "Outros" (-1).
        setSelectedCancelReasonId(Array.isArray(reasons) && reasons.length > 0 ? null : -1);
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
          // Observação digitada em "Nova observação": vai separada do motivo para não se perder ao finalizar.
          observation: notes.trim() || undefined,
          cancel_reason_id: (!isOther && selectedCancelReasonId) ? selectedCancelReasonId : undefined,
          operator_name: getUserFullName(),
        }),
      });
      setShowCancelDialog(false);
      setSelectedCancelReasonId(null);
      setCancelReasonOther("");
      setNotes("");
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

  const handleEnterRoom = (asAdmin: boolean) => {
    if (pickedRoomId == null) return;
    void handleSelectRoom(pickedRoomId);
    if (asAdmin) setPickedRoomId(null);
  };

  // ---- Tela de escolha do local ----
  if (!selectedRoom) {
    const filteredServices = selectedUnit ? services.filter((s) => s.unit_id === selectedUnit) : [];
    const filteredRooms = selectedUnit
      ? rooms
        .filter((r) => r.unit_id === selectedUnit)
        .filter((r) => (!selectedService || !r.services || r.services.length === 0 || r.services.some((s) => s.id === selectedService)))
        .sort((a, b) => a.name.localeCompare(b.name))
      : [];

    const cardFor = (room: Room): RoomCardVM => {
      const maxOperators = room.max_operators ?? 1;
      // Apenas ocupantes que ainda detêm a vaga (online ou reconectando)
      const occupants = (room.occupants ?? []).filter((o) => o.active ?? o.online);
      const activeCount = getOccupiedCount(room);
      const isMeOccupant = occupants.some((o) => String(o.operator_id) === String(operatorUserId));
      const status = getRoomOccupancyStatus(room);
      const isInactive = status === "inactive";
      const isFull = status === "full" && !isMeOccupant;
      const enterable = canEnterRoom(status, isFull, isAdminUser());
      const names = occupants
        .map((o) => (o.operator_name ? o.operator_name.trim().split(" ").slice(0, 2).join(" ") : `Operador #${o.operator_id}`))
        .filter(Boolean);
      const waitingStart = room.active_ticket?.status === "called";
      const inService = room.active_ticket?.status === "in_service";

      let badge = "Livre";
      let tone: RoomCardVM["tone"] = "livre";
      if (isInactive) { badge = "Inativa"; tone = "inat"; }
      else if (isFull) {
        tone = waitingStart ? "uso" : "ocup";
        badge = inService ? "Em atendimento" : waitingStart ? "Aguardando iniciar" : maxOperators > 1 ? `Cheia (${activeCount}/${maxOperators})` : "Ocupada";
      } else if (activeCount > 0) { badge = "Em uso"; tone = "uso"; }

      const ticketNumber = room.active_ticket && "ticket_number" in room.active_ticket ? String((room.active_ticket as { ticket_number?: string }).ticket_number ?? "") : "";
      return {
        id: room.id,
        name: room.name,
        badge,
        tone,
        services: room.services && room.services.length > 0 ? room.services.map((sv: { name: string }) => sv.name).join(", ") : "Qualquer serviço",
        extra: ticketNumber ? `Senha ${ticketNumber}` : names.join(", "),
        occupancy: `${activeCount}/${maxOperators}`,
        blocked: !enterable,
        override: isFull && enterable,
      };
    };

    // Agrupa as salas pelas etapas do fluxo do serviço (quando houver)
    const groups: RoomGroupVM[] = [];
    if (serviceWorkflow && serviceWorkflow.steps.length > 0) {
      const inWorkflow = new Set<number>();
      serviceWorkflow.steps.slice().sort((a, b) => a.step_order - b.step_order).forEach((step) => {
        const ids = new Set(step.rooms.map((r) => r.id));
        const stepRooms = filteredRooms.filter((r) => ids.has(r.id));
        stepRooms.forEach((r) => inWorkflow.add(r.id));
        if (stepRooms.length > 0) groups.push({ label: `Etapa ${step.step_order}: ${step.name}`, rooms: stepRooms.map(cardFor) });
      });
      const rest = filteredRooms.filter((r) => !inWorkflow.has(r.id));
      if (rest.length > 0) groups.push({ label: "Outras salas", rooms: rest.map(cardFor) });
    } else {
      groups.push({ label: "", rooms: filteredRooms.map(cardFor) });
    }

    return (
      <div className="min-h-screen bg-background text-foreground md:pl-[var(--sidebar-w,15rem)] pt-16 md:pt-0">
        <Navbar />
        <main className="mx-auto max-w-[1400px] px-3 py-7 sm:px-8">
          <RoomPicker
            units={units}
            services={filteredServices}
            unitId={selectedUnit}
            serviceId={selectedService}
            onUnit={(id) => { setSelectedUnit(id); setSelectedService(null); setPickedRoomId(null); }}
            onService={(id) => { setSelectedService(id); setPickedRoomId(null); }}
            groups={groups}
            pickedId={pickedRoomId}
            onPick={setPickedRoomId}
            isAdmin={isAdminUser()}
            onEnter={() => handleEnterRoom(false)}
            onEnterAsAdmin={() => handleEnterRoom(true)}
          />
        </main>
        {alertModal}
      </div>
    );
  }

  // ---- Tela principal do operador ----
  const selectedRoomData = rooms.find((r) => r.id === selectedRoom);
  const selectedUnitData = units.find((u) => u.id === selectedUnit);
  const selectedServiceData = services.find((s) => s.id === selectedService);
  const priorityCount = queue.filter((t) => t.is_priority === 1).length;
  const absentCount = (history as HistoryItem[]).filter((h) => h.status === "absent").length;
  const avgLabel = sessionStats.avgTime > 0 ? `${Math.max(1, Math.round(sessionStats.avgTime / 60))} min` : "—";
  const serverNow = now - serverTimeOffset;
  const stepName = serviceWorkflow?.steps.find((st) => st.rooms.some((r) => r.id === selectedRoom))?.name ?? null;
  const active = currentTickets.find((t) => t.id === activeTicketId);
  const outOfOrderTicket = queue.find((t) => t.id === outOfOrderId) ?? null;
  const nextTicket = queue.find((t) => t.id === nextTicketId) ?? null;

  // Cooldown de 15s do "Rechamar" (called_at + offset do servidor), sem persistir nada no navegador.
  let recallSeconds = 0;
  if (active?.called_at) {
    const diff = serverNow - parseServerDate(active.called_at);
    if (diff >= 0 && diff < 15000) recallSeconds = Math.ceil((15000 - diff) / 1000);
  }
  // Cronômetro: em atendimento/pausa usa o tempo do serviço; chamada, o tempo desde a chamada.
  const elapsedSeconds = active?.status === "called" && active.called_at ? Math.max(0, Math.floor((serverNow - parseServerDate(active.called_at)) / 1000)) : serviceTime;
  const primaryAction = () => {
    if (!active) return;
    if (active.status === "in_service") void handlePause();
    else if (active.status === "paused") setShowResumeDialog(true);
    else void handleStartService();
  };

  return (
    <div className="min-h-screen bg-background text-foreground md:pl-[var(--sidebar-w,15rem)] pt-16 md:pt-0">
      <Navbar />
      <main className="mx-auto flex max-w-[1400px] flex-col gap-4 px-3 py-6 sm:px-8">
        <OperatorTopbar
          roomName={selectedRoomData?.name ?? "Atendimento"}
          context={[selectedServiceData?.name, selectedUnitData?.name].filter(Boolean).join(" · ")}
          connected={isConnected}
          notice={<OccupancyPrivacyNotice className="mt-1 max-w-xl text-left" />}
          onChangeRoom={() => {
            void leaveRoom().then((left) => {
              if (!left) return; // senha em atendimento: segue na sala
              setSelectedService(null);
              setSelectedUnit(null);
              setPickedRoomId(null);
            });
          }}
        />

        <OperatorKpis waiting={queue.length} priority={priorityCount} mine={sessionStats.total} avg={avgLabel} absent={absentCount} />

        <div className="flex flex-col items-stretch gap-4 lg:flex-row">
          {currentTickets.length > 0 ? (
            <ActiveTicketCard
              tickets={currentTickets}
              activeId={activeTicketId}
              onActive={setActiveTicketId}
              stepName={stepName}
              elapsed={formatTime(elapsedSeconds)}
              recallSeconds={recallSeconds}
              loading={loading}
              notes={notes}
              onNotes={setNotes}
              onPrimary={primaryAction}
              onRecall={handleRecall}
              onAbsent={handleMarkAbsent}
              onForward={() => setShowFinishDecision(true)}
            />
          ) : (
            <EmptyAttendance waiting={queue.length} />
          )}

          <QueuePanel
            queue={queue}
            nextId={nextTicketId}
            history={history as HistoryItem[]}
            nowMs={serverNow}
            loading={loading}
            notice={outOfOrderNotice}
            onCallNext={handleCallNext}
            onCallOutOfOrder={setOutOfOrderId}
            onRecall={handleRecallTicket}
          />
        </div>
      </main>

      <OutOfOrderDialog
        open={outOfOrderTicket !== null}
        ticket={outOfOrderTicket ? { number: outOfOrderTicket.ticket_number, name: outOfOrderTicket.customer_name } : null}
        next={nextTicket ? { number: nextTicket.ticket_number, name: nextTicket.customer_name, priorityName: nextTicket.priority_name } : null}
        loading={loading}
        onCancel={() => setOutOfOrderId(null)}
        onConfirm={(reason: OutOfOrderCode) => {
          const id = outOfOrderId;
          setOutOfOrderId(null);
          if (id !== null) void handleCallSpecific(id, reason);
        }}
      />

      {/* Dialog de justificativa para retomar */}
      <Dialog open={showResumeDialog} onOpenChange={setShowResumeDialog}>
        <DialogContent className="rounded-[20px] p-6 sm:max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-center gap-2 text-[19px] font-extrabold">
              <PlayCircle className="size-5 text-primary" aria-hidden="true" /> Justificar retomada
            </DialogTitle>
            <DialogDescription className="text-[13px]">Informe o motivo da pausa. Esta justificativa é obrigatória.</DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Ex: Fui buscar documentos, consulta técnica..."
            value={resumeReason}
            onChange={(e) => setResumeReason(e.target.value)}
            className="min-h-[100px] rounded-xl text-sm"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowResumeDialog(false)} className="h-10 rounded-full border border-input bg-white px-[18px] text-[13px] font-bold">Cancelar</button>
            <button type="button" onClick={handleResume} disabled={!resumeReason.trim() || loading}
              className="flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-[13.5px] font-extrabold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">
              {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Confirmar e retomar
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Passo 1 ao encaminhar: passar para frente ou finalizar */}
      <FinishDecisionDialog
        open={showFinishDecision}
        onOpenChange={setShowFinishDecision}
        ticketNumber={active?.ticket_number}
        hasNextStep={active?.has_next_step}
        loading={loading}
        onProceed={handleFinish}
        onCancel={openCancelDialog}
      />

      {/* Passo 2: motivo da finalização */}
      <CancelReasonDialog
        open={showCancelDialog}
        ticketLabel={active ? `Senha ${active.ticket_number}${active.customer_name ? ` · ${active.customer_name}` : ""}` : undefined}
        reasons={cancelReasons}
        selectedId={selectedCancelReasonId}
        other={cancelReasonOther}
        loading={loading}
        onSelect={setSelectedCancelReasonId}
        onOther={setCancelReasonOther}
        onBack={() => { setShowCancelDialog(false); setShowFinishDecision(true); }}
        onConfirm={handleCancel}
      />

      {idleWarning && (
        <div role="alert" aria-live="assertive" className="fixed top-3 left-1/2 z-[60] flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 shadow-xl">
          <Clock className="size-6 shrink-0 text-amber-600" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black text-amber-900">Você ainda está aí?</p>
            <p className="text-xs font-medium text-amber-800">Sua vaga nesta sala será liberada por inatividade.</p>
          </div>
          <Button size="sm" onClick={confirmPresence} className="shrink-0 rounded-lg bg-amber-600 text-xs font-black text-white hover:bg-amber-700">
            Estou aqui
          </Button>
        </div>
      )}
      {connectionWarning && (
        <div role="status" aria-live="polite" className="fixed bottom-3 left-1/2 z-[60] flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 shadow-lg">
          <AlertTriangle className="size-5 shrink-0 text-red-600" aria-hidden="true" />
          <p className="text-xs font-bold text-red-800">Conexão instável com o servidor. Sua vaga na sala pode expirar se a conexão não voltar.</p>
        </div>
      )}

      {alertModal}
    </div>
  );
}
