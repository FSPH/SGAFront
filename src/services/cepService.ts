/**
 * Consulta de CEP no ViaCEP (https://viacep.com.br, base de dados dos Correios). A API oficial dos Correios exige contrato
 * e token (segredo que não pode ir ao navegador), por isso usamos o ViaCEP, público e com CORS. Só o CEP sai do SGA;
 * nada é registrado em log. Resposta validada com zod, cache em memória por CEP e timeout via AbortController.
 */
import { z } from "zod";

export const CEP_TIMEOUT_MS = 5000;

/** Só dígitos, no máximo 8. */
export const cepDigits = (v: string): string => v.replace(/\D/g, "").slice(0, 8);

/** CEP em exibição: 12345-678 (só dígitos, até 8). */
export const formatCep = (v: string): string => {
  const d = cepDigits(v);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

export const isValidCep = (v: string): boolean => /^\d{8}$/.test(v.replace(/\D/g, ""));

/** O ViaCEP responde `{"erro": true}` (ou a string "true", em versões antigas) para CEP inexistente. */
const ViaCepSchema = z.object({
  cep: z.string().optional(),
  logradouro: z.string().optional(),
  bairro: z.string().optional(),
  localidade: z.string().optional(),
  uf: z.string().optional(),
  erro: z.union([z.boolean(), z.string()]).optional(),
});

export interface CepAddress {
  /** 8 dígitos. */
  zip: string;
  /** Logradouro (vazio em CEP genérico de cidade). */
  street: string;
  district: string;
  city: string;
  /** UF em maiúsculas (2 letras) ou "". */
  state: string;
}

export type CepResult =
  | { status: "ok"; address: CepAddress }
  | { status: "invalid" }
  | { status: "not_found" }
  | { status: "error" };

const cache = new Map<string, CepResult>();

/** Esvazia o cache (testes). */
export const clearCepCache = (): void => cache.clear();

export interface LookupCepOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

/**
 * Busca o endereço do CEP. Nunca lança: CEP inválido => `invalid` (sem rede); `{erro:true}` => `not_found`; falha de
 * rede, HTTP != 2xx, JSON fora do formato ou timeout => `error`. Sucesso e "não encontrado" ficam em cache; erro não.
 */
export async function lookupCep(cep: string, { signal, timeoutMs = CEP_TIMEOUT_MS }: LookupCepOptions = {}): Promise<CepResult> {
  const zip = cepDigits(cep);
  if (!isValidCep(zip)) return { status: "invalid" };
  const cached = cache.get(zip);
  if (cached) return cached;

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (signal?.aborted) return { status: "error" };
  signal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://viacep.com.br/ws/${zip}/json/`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      credentials: "omit",
      referrerPolicy: "strict-origin-when-cross-origin",
    });
    // 400 = CEP malformado para o ViaCEP; tratamos como não encontrado.
    if (res.status === 400) return remember(zip, { status: "not_found" });
    if (!res.ok) return { status: "error" };
    const parsed = ViaCepSchema.safeParse(await res.json());
    if (!parsed.success) return { status: "error" };
    const d = parsed.data;
    if (d.erro === true || d.erro === "true") return remember(zip, { status: "not_found" });
    return remember(zip, {
      status: "ok",
      address: {
        zip,
        street: (d.logradouro ?? "").trim(),
        district: (d.bairro ?? "").trim(),
        city: (d.localidade ?? "").trim(),
        state: (d.uf ?? "").trim().toUpperCase().slice(0, 2),
      },
    });
  } catch {
    return { status: "error" };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

function remember(zip: string, result: CepResult): CepResult {
  cache.set(zip, result);
  return result;
}
