import { apiClient } from "@/lib/apiClient";
import type { PrintableTicket } from "@/utils/ticketPrint";

/** Corpo do POST /api/tickets (mesmo contrato do totem; `scheduled` é rejeitado pelo back). */
export interface CreateTicketRequest {
  service_id: number;
  unit_id: number;
  is_priority: boolean;
  priority_type?: string;
  totem_id?: number;
  customer_name?: string;
}

interface CreateTicketResponse {
  ticket: { id: number; ticket_number: string };
}

export const ticketService = {
  /** Emite uma senha avulsa. O back responde só id e número: `serviceName` vem de quem chama (já conhece o serviço). */
  async createTicket(req: CreateTicketRequest, serviceName: string): Promise<PrintableTicket> {
    const data = await apiClient<CreateTicketResponse>("/api/tickets", { method: "POST", body: JSON.stringify(req) });
    return {
      id: data.ticket.id,
      ticketNumber: data.ticket.ticket_number,
      isPriority: req.is_priority,
      priorityType: req.is_priority ? (req.priority_type ?? null) : null,
      serviceName,
    };
  },
};
