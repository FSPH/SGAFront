import { z } from "zod";
import { DisplayPanelSchema, VideoItemSchema, type DisplayPanel, type DisplayPanelPayload, type VideoItem } from "@/shared/displayPanel";
import { WorkflowDiagramSchema, type DiagramPeriod, type WorkflowDiagram } from "@/shared/workflowDiagram";
import { apiClient } from "@/lib/apiClient";
import { Unit, Service, Room, Stats, Ticket, PerformanceData, PriorityType, Workflow, WorkflowStep, SystemSettings, TicketTimelineDTOSchema } from "@/shared/types";
import { ActiveTicketDTOSchema, MoveTicketResponseSchema } from "@/shared/types";
import type { TicketTimelineDTO, ActiveTicketDTO, MoveTicketResponse, MoveTicketRequest } from "@/shared/types";

export type TotemDto = { id: number; name: string; unit_id: number; is_active: number; services?: number[] };

export type ServiceCancelReason = { id: number; label: string; is_active: number; sort_order: number };

export type { Unit, Service, Room, Stats, Ticket, PerformanceData, PriorityType, Workflow, WorkflowStep, SystemSettings };

export { ActiveTicketDTOSchema, MoveTicketResponseSchema };
export type { ActiveTicketDTO, MoveTicketResponse };
export type MoveDirection = MoveTicketRequest["direction"];

export const adminService = {
  getTickets: (params?: { page?: number; limit?: number; search?: string; unitId?: number; serviceId?: number; from?: string; to?: string }) => {
    const query = new URLSearchParams();
    if (params?.page) query.append("page", params.page.toString());
    if (params?.limit) query.append("limit", params.limit.toString());
    if (params?.search) query.append("search", params.search);
    if (params?.unitId) query.append("unitId", params.unitId.toString());
    if (params?.serviceId) query.append("serviceId", params.serviceId.toString());
    if (params?.from) query.append("from", params.from);
    if (params?.to) query.append("to", params.to);
    return apiClient<{ tickets: Ticket[]; total: number; pages: number }>(`/api/admin/tickets?${query.toString()}`);
  },

  /** Linha do tempo/rastreabilidade de uma senha. Valida o contrato; resposta fora do formato vira erro (tratado no modal). */
  getTicketTimeline: async (id: number): Promise<TicketTimelineDTO> => {
    const raw = await apiClient<unknown>(`/api/admin/tickets/${id}/timeline`);
    const parsed = TicketTimelineDTOSchema.safeParse(raw);
    if (!parsed.success) throw new Error("Resposta inválida da linha do tempo");
    return parsed.data;
  },

  /** Senhas ativas da unidade (waiting/called/in_service/paused) com etapa anterior/próxima. */
  getActiveTickets: async (unitId: number): Promise<ActiveTicketDTO[]> => {
    const raw = await apiClient<unknown>(`/api/admin/tickets/active?unitId=${encodeURIComponent(String(unitId))}`);
    const parsed = z.object({ tickets: z.array(ActiveTicketDTOSchema) }).safeParse(raw);
    if (!parsed.success) throw new Error("Resposta inválida da lista de senhas ativas");
    return parsed.data.tickets;
  },

  /** Move a senha ±1 etapa. Erros chegam como ApiError (status/code) para mensagem amigável na tela. */
  moveTicketStep: async (id: number, direction: MoveDirection, fromStep: number, reason: string): Promise<MoveTicketResponse> => {
    const raw = await apiClient<unknown>(`/api/admin/tickets/${id}/move`, {
      method: "POST",
      body: JSON.stringify({ direction, from_step: fromStep, reason }),
    });
    const parsed = MoveTicketResponseSchema.safeParse(raw);
    if (!parsed.success) throw new Error("Resposta inválida da movimentação");
    return parsed.data;
  },

  getUnits: () => apiClient<Unit[]>("/api/admin/units"),
  getServices: () => apiClient<Service[]>("/api/admin/services"),
  getRooms: () => apiClient<Room[]>("/api/admin/rooms"),
  getPriorityTypes: () => apiClient<PriorityType[]>("/api/admin/priority-types"),
  getWorkflows: () => apiClient<Workflow[]>("/api/workflows"),
  getServiceRooms: (serviceId: number) => apiClient<Room[]>(`/api/admin/services/${serviceId}/rooms`),
  saveServiceRooms: (serviceId: number, roomIds: number[]) =>
    apiClient(`/api/admin/services/${serviceId}/rooms`, { method: 'POST', body: JSON.stringify({ room_ids: roomIds }) }),
  getRoomServices: (roomId: number) => apiClient<Service[]>(`/api/admin/rooms/${roomId}/services`),
  saveRoomServices: (roomId: number, serviceIds: number[]) =>
    apiClient(`/api/admin/rooms/${roomId}/services`, { method: 'POST', body: JSON.stringify({ service_ids: serviceIds }) }),
  
  createUnit: (data: Partial<Unit>) => apiClient("/api/admin/units", { method: "POST", body: JSON.stringify(data) }),
  updateUnit: (id: number, data: Partial<Unit>) => apiClient(`/api/admin/units/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  toggleUnit: (id: number) => apiClient(`/api/admin/units/${id}/toggle`, { method: "POST" }),
  deleteUnit: (id: number) => apiClient(`/api/admin/units/${id}`, { method: "DELETE" }),
  
  createRoom: (data: Partial<Room>) => apiClient("/api/admin/rooms", { method: "POST", body: JSON.stringify(data) }),
  updateRoom: (id: number, data: Partial<Room>) => apiClient(`/api/admin/rooms/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  toggleRoom: (id: number) => apiClient(`/api/admin/rooms/${id}/toggle`, { method: "POST" }),
  deleteRoom: (id: number) => apiClient(`/api/admin/rooms/${id}`, { method: "DELETE" }),
  releaseRoomOccupant: (roomId: number, operatorId?: number) =>
    apiClient(`/api/admin/rooms/${roomId}/release-occupant`, {
      method: "POST",
      body: JSON.stringify(operatorId != null ? { operator_id: operatorId } : {}),
    }),
  
  // Parâmetros globais de ocupação/ociosidade (PUT parcial)
  getSettings: () => apiClient<SystemSettings>("/api/admin/settings"),
  updateSettings: (data: Partial<Omit<SystemSettings, "heartbeat_interval_s" | "updated_at">>) =>
    apiClient<SystemSettings>("/api/admin/settings", { method: "PUT", body: JSON.stringify(data) }),

  createService: (data: Partial<Service>) => apiClient("/api/admin/services", { method: "POST", body: JSON.stringify(data) }),
  updateService: (id: number, data: Partial<Service>) => apiClient(`/api/admin/services/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  toggleService: (id: number) => apiClient(`/api/admin/services/${id}/toggle`, { method: "POST" }),
  deleteService: (id: number) => apiClient(`/api/admin/services/${id}`, { method: "DELETE" }),

  createPriorityType: (data: Partial<PriorityType>) => apiClient("/api/admin/priority-types", { method: "POST", body: JSON.stringify(data) }),
  updatePriorityType: (id: number, data: Partial<PriorityType>) => apiClient(`/api/admin/priority-types/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deletePriorityType: (id: number) => apiClient(`/api/admin/priority-types/${id}`, { method: "DELETE" }),
  togglePriorityType: (id: number) => apiClient(`/api/admin/priority-types/${id}/toggle`, { method: "POST" }),

  createWorkflow: (data: any) => apiClient("/api/workflows", { method: "POST", body: JSON.stringify(data) }),
  updateWorkflow: (id: number, data: any) => apiClient(`/api/workflows/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteWorkflow: (id: number) => apiClient(`/api/workflows/${id}`, { method: "DELETE" }),
  /** Diagrama do fluxo no período (espera, atendimento, saídas e fila ao vivo por etapa). Resposta fora do formato vira erro. */
  getWorkflowDiagram: async (id: number, period: DiagramPeriod): Promise<WorkflowDiagram> => {
    const raw = await apiClient<unknown>(`/api/admin/workflows/${id}/diagram?period=${period}`);
    const parsed = WorkflowDiagramSchema.safeParse(raw);
    if (!parsed.success) throw new Error("Resposta inválida do diagrama do fluxo");
    return parsed.data;
  },
  toggleWorkflow: (id: number) => apiClient(`/api/workflows/${id}/toggle`, { method: "POST" }),

  // Painéis de TV
  getDisplayPanels: async (): Promise<DisplayPanel[]> => {
    const parsed = z.array(DisplayPanelSchema).safeParse(await apiClient<unknown>("/api/admin/display-panels"));
    if (!parsed.success) throw new Error("Resposta inválida da lista de painéis");
    return parsed.data;
  },
  createDisplayPanel: (data: DisplayPanelPayload) => apiClient<{ id: number }>("/api/admin/display-panels", { method: "POST", body: JSON.stringify(data) }),
  updateDisplayPanel: (id: number, data: DisplayPanelPayload) => apiClient(`/api/admin/display-panels/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  toggleDisplayPanel: (id: number) => apiClient(`/api/admin/display-panels/${id}/toggle`, { method: "POST" }),
  deleteDisplayPanel: (id: number) => apiClient(`/api/admin/display-panels/${id}`, { method: "DELETE" }),
  getPanelVideos: async (): Promise<VideoItem[]> => {
    const parsed = z.array(VideoItemSchema).safeParse(await apiClient<unknown>("/api/admin/display-panels/videos/list"));
    return parsed.success ? parsed.data : [];
  },
  /** Envio multipart (o apiClient fixa JSON): usa fetch direto com a sessão. Só painéis já salvos aceitam vídeo. */
  uploadPanelVideo: async (panelId: number, file: File): Promise<void> => {
    const form = new FormData();
    form.append("video", file);
    const res = await fetch(`/api/admin/display-panels/${panelId}/upload-video`, { method: "POST", body: form, credentials: "include" });
    if (!res.ok) throw new Error(res.status === 413 ? "O vídeo é grande demais." : "Não foi possível enviar o vídeo.");
  },
  deletePanelVideo: (url: string) => apiClient("/api/admin/display-panels/videos/delete", { method: "DELETE", body: JSON.stringify({ path: url }) }),

  // Totens (a lista vazia de serviços = todos os serviços da unidade)
  getTotems: () => apiClient<TotemDto[]>("/api/admin/totems"),
  createTotem: (data: { unit_id: number; name: string; service_ids: number[] }) => apiClient<TotemDto>("/api/admin/totems", { method: "POST", body: JSON.stringify(data) }),
  updateTotem: (id: number, data: { unit_id: number; name: string }) => apiClient(`/api/admin/totems/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  setTotemServices: (id: number, serviceIds: number[]) => apiClient(`/api/admin/totems/${id}/services`, { method: "POST", body: JSON.stringify({ service_ids: serviceIds }) }),
  toggleTotem: (id: number) => apiClient(`/api/admin/totems/${id}/toggle`, { method: "POST" }),
  deleteTotem: (id: number) => apiClient(`/api/admin/totems/${id}`, { method: "DELETE" }),

  // Motivos de finalização por serviço (o operador vê os do serviço da senha). PUT substitui a lista inteira, na ordem enviada.
  getServiceCancelReasons: (serviceId: number) => apiClient<ServiceCancelReason[]>(`/api/admin/services/${serviceId}/cancel-reasons`),
  saveServiceCancelReasons: (serviceId: number, reasons: { id?: number; label: string }[]) =>
    apiClient<ServiceCancelReason[]>(`/api/admin/services/${serviceId}/cancel-reasons`, { method: "PUT", body: JSON.stringify({ reasons }) }),

  // Motivos de cancelamento por sala (catálogo antigo, só leitura de compatibilidade)
  getCancelReasons: (roomId: number) => apiClient<{ id: number; label: string; is_active: number; sort_order: number }[]>(`/api/admin/rooms/${roomId}/cancel-reasons`),
  createCancelReason: (roomId: number, data: { label: string; sort_order?: number }) =>
    apiClient(`/api/admin/rooms/${roomId}/cancel-reasons`, { method: "POST", body: JSON.stringify(data) }),
  updateCancelReason: (id: number, data: { label?: string; sort_order?: number; is_active?: number }) =>
    apiClient(`/api/admin/rooms/cancel-reasons/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteCancelReason: (id: number) =>
    apiClient(`/api/admin/rooms/cancel-reasons/${id}`, { method: "DELETE" }),
};
