import { z } from "zod";
import { apiClient } from "@/lib/apiClient";

/** Cliente validado por zod, compartilhado pelos serviços de notificações do sistema (um por canal). */
export function createRequest(base: string) {
  return async function request<S extends z.ZodTypeAny>(path: string, schema: S, init?: RequestInit): Promise<z.infer<S>> {
    const raw = await apiClient<unknown>(`${base}${path}`, init);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      // Só caminho e código: mensagens podem carregar e-mail/telefone da resposta.
      console.error("Resposta de notificações do sistema fora do contrato:", parsed.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })));
      throw new Error("A resposta do servidor não corresponde ao formato esperado.");
    }
    return parsed.data;
  };
}

export const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});

export const query = (params: Record<string, string | number | undefined>): string => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};
