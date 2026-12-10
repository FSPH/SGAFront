/**
 * Serviço da tela de assinatura da empresa.
 * Todos os fetches para /api/admin/assinatura/*.
 */
import { apiClient } from "@/lib/apiClient";

// ── Tipos ──────────────────────────────────────────────────────────────────────

export type EstadoAcesso =
  | "ISENTA"
  | "TRIAL"
  | "ATIVA"
  | "AVISO"
  | "RESTRITA"
  | "SUSPENSA"
  | "CORTADA";

export interface ModuloContratado {
  code: string;
  nome: string;
  /** Preço em centavos. */
  precoCentavos: number;
}

export interface AssinaturaEstado {
  estado: EstadoAcesso;
  trial: boolean;
  /** Data ISO de fim do trial (presente quando estado=TRIAL). */
  trialFim?: string;
  /** Dias em atraso (presente quando > 0). */
  diasAtraso?: number;
  /** Mensagem de banner de aviso/restrição (presente quando estado é AVISO/RESTRITA/SUSPENSA/CORTADA). */
  bannerMensagem?: string;
  /** Módulos ativos contratados pela empresa. */
  modulos: ModuloContratado[];
  /** true = empresa já tem assinatura ativa no Stripe. */
  temAssinatura: boolean;
}

export interface Fatura {
  id: string;
  /** Data ISO de vencimento/emissão. */
  data: string;
  /** Valor em centavos. */
  valorCentavos: number;
  /** Status: pago, pendente ou vencido. */
  status: "pago" | "pendente" | "vencido";
  /** URL da fatura no Stripe (hosted_invoice_url). */
  url?: string;
}

export interface ListaFaturasResult {
  items: Fatura[];
}

export interface ModuloCatalogo {
  code: string;
  nome: string;
  descricao?: string;
  /** Preço vigente em centavos. */
  precoCentavos: number;
  is_active: boolean;
}

export interface ListaModulosCatalogoResult {
  items: ModuloCatalogo[];
}

export interface CheckoutBody {
  modulos: string[];
  metodo: "cartao" | "boleto_pix";
}

export interface CheckoutResult {
  url: string;
}

export interface PortalResult {
  url: string;
}

export interface PreviewBody {
  modulos: string[];
}

export interface PreviewResult {
  /** Valor cobrado agora (pró-rata) em centavos. */
  cobrancaImediataCentavos: number;
  /** Novo valor mensal em centavos. */
  novoMensalCentavos: number;
}

export interface UpdateModulosBody {
  modulos: string[];
}

// ── Funções ───────────────────────────────────────────────────────────────────

async function getAssinatura(): Promise<AssinaturaEstado> {
  return apiClient<AssinaturaEstado>("/api/admin/assinatura");
}

async function getFaturas(): Promise<Fatura[]> {
  const res = await apiClient<ListaFaturasResult>("/api/admin/assinatura/faturas");
  return res.items;
}

async function getModulos(): Promise<ModuloCatalogo[]> {
  const res = await apiClient<ListaModulosCatalogoResult>("/api/admin/assinatura/modulos");
  return res.items;
}

async function postCheckout(body: CheckoutBody): Promise<CheckoutResult> {
  return apiClient<CheckoutResult>("/api/admin/assinatura/checkout", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

async function postPortal(): Promise<PortalResult> {
  return apiClient<PortalResult>("/api/admin/assinatura/portal", { method: "POST" });
}

async function previewModulos(body: PreviewBody): Promise<PreviewResult> {
  return apiClient<PreviewResult>("/api/admin/assinatura/modulos?preview=true", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

async function updateModulos(body: UpdateModulosBody): Promise<void> {
  await apiClient<unknown>("/api/admin/assinatura/modulos", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

// ── Export ────────────────────────────────────────────────────────────────────

export const assinaturaService = {
  getAssinatura,
  getFaturas,
  getModulos,
  postCheckout,
  postPortal,
  previewModulos,
  updateModulos,
};
