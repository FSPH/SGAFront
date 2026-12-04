import { z } from "zod";

/** Resposta pública de GET /api/tickets/:id (acompanhamento no celular). Só números de senha: nada de dado de cliente. */
export const TicketTrackingSchema = z.object({
  id: z.number(),
  ticket_number: z.string(),
  status: z.string(),
  service_name: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
  room_name: z.string().nullable().optional(),
  unit_name: z.string().nullable().optional(),
  is_priority: z.number().optional(),
  priority_name: z.string().nullable().optional(),
  createdAt: z.string(),
  queue: z.object({
    ahead: z.number(),
    line: z.array(z.object({ position: z.number(), ticketNumber: z.string(), mine: z.boolean() })),
    more: z.number(),
    waiting_total: z.number(),
    current: z.object({ ticket_number: z.string(), room_name: z.string().nullable() }).nullable(),
  }),
});
export type TicketTracking = z.infer<typeof TicketTrackingSchema>;
