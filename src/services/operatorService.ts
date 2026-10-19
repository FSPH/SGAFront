import { apiClient } from "@/lib/apiClient";
import type { HeartbeatResponse, Room } from "@/shared/types";

export const operatorService = {
  /** A identidade do operador vem do token; apenas o nome de exibição é enviado. */
  claimRoom: (roomId: number, operatorName?: string) =>
    apiClient<{ success: boolean; room: Room }>(`/api/operator/rooms/${roomId}/claim`, {
      method: "POST",
      body: JSON.stringify(operatorName ? { operator_name: operatorName } : {}),
    }),

  /** keepalive: sobrevive a pagehide/fechamento de aba e a navegações SPA. */
  releaseRoom: (roomId: number) =>
    apiClient<{ success: boolean; was_occupant: boolean }>(`/api/operator/rooms/${roomId}/release`, {
      method: "POST",
      body: JSON.stringify({}),
      keepalive: true,
    }),

  /** Nunca faz claim: apenas renova a vaga e informa se ainda sou ocupante. */
  heartbeat: (roomId: number, idle: boolean) =>
    apiClient<HeartbeatResponse>(`/api/operator/rooms/${roomId}/heartbeat`, {
      method: "POST",
      body: JSON.stringify({ idle }),
    }),
};
