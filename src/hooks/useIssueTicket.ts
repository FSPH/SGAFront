import { useCallback, useRef, useState } from "react";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { ticketService, type CreateTicketRequest } from "@/services/ticketService";
import type { PrintableTicket } from "@/utils/ticketPrint";

/** Emissão de senha avulsa: bloqueia duplo clique (ref síncrona) e expõe estado de geração, erro e senha emitida. */
export function useIssueTicket() {
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<PrintableTicket | null>(null);
  const busy = useRef(false);

  const issue = useCallback(async (req: CreateTicketRequest, serviceName: string): Promise<PrintableTicket | null> => {
    if (busy.current) return null;
    busy.current = true;
    setGenerating(true);
    setError(null);
    try {
      const issued = await ticketService.createTicket(req, serviceName);
      setTicket(issued);
      return issued;
    } catch (e) {
      setError(errorMessage(e, "Não foi possível gerar a senha. Tente novamente."));
      return null;
    } finally {
      busy.current = false;
      setGenerating(false);
    }
  }, []);

  const clearTicket = useCallback(() => setTicket(null), []);

  return { issue, generating, error, ticket, clearTicket };
}
