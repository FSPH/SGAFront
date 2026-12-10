/**
 * Serviço da tela de assinatura da empresa.
 * Todos os fetches para /api/admin/assinatura/*.
 * O backend usa camelCase diferente do front: mapeamos aqui.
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
  /** Mensagem de banner de aviso/restrição. */
  bannerMensagem?: string;
  /** Módulos ativos contratados pela empresa. */
  modulos: ModuloContratado[];
  /** true = empresa já tem assinatura ativa no Stripe. */
  temAssinatura: boolean;
}

export interface Fatura {
  id: string;
  data: string;
  valorCentavos: number;
  status: "pago" | "pendente" | "vencido";
  url?: string;
}

export interface ListaFaturasResult {
  items: Fatura[];
}

export interface ModuloCatalogo {
  code: string;
  nome: string;
  descricao?: string;
  precoCentavos: number;
  is_active: boolean;
}

export interface ListaModulosCatalogoResult {
  items: ModuloCatalogo[];
}

export interface CheckoutBody {
  modulos: string[];
  metodo: "cartao" | "boleto_pix";
  /** Obrigatório para boleto_pix: o Stripe envia a fatura mensal para este e-mail. */
  email?: string;
}

export interface CheckoutResult { url: string; }
export interface PortalResult { url: string; }
export interface PreviewBody { modulos: string[]; }

export interface PreviewResult {
  cobrancaImediataCentavos: number;
  novoMensalCentavos: number;
}

export interface UpdateModulosBody { modulos: string[]; }

// ── Tipos do backend (shape real da API) ──────────────────────────────────────

interface BackendModuloContratado {
  code: string;
  nome: string;
  amountCents: number;
  quantity: number;
  pendingRemovalAt: string | null;
}

interface BackendBanner {
  tipo: string;
  mensagem: string;
  diasAtraso?: number;
}

interface BackendAssinatura {
  exempt: boolean;
  accessState: string;
  accessStateSince: string;
  trialEndsAt: string | null;
  assinatura: { status: string; collectionMethod: string; currentPeriodEnd: string | null; trialEnd: string | null; cancelAtPeriodEnd: boolean; canceledAt: string | null; } | null;
  modulosContratados: BackendModuloContratado[];
  totalMensalCents: number;
  currency: string;
  banner: BackendBanner | null;
  faturaAberta: unknown;
  integracaoDisponivel: boolean;
}

interface BackendFatura {
  stripeInvoiceId?: string;
  id?: string;
  dueDate?: string | null;
  createdAt?: string;
  amountDueCents: number;
  amountPaidCents: number;
  status: string;
  hostedInvoiceUrl?: string | null;
}

interface BackendFaturasResult { items: BackendFatura[]; }

interface BackendModuloCatalogo {
  code: string;
  nome: string;
  descricao: string | null;
  amountCents: number;
  currency: string;
  interval: string;
  contratado: boolean;
  pendingRemovalAt: string | null;
  disponivel: boolean;
}

interface BackendModulosCatalogoResult { items: BackendModuloCatalogo[]; }

// ── Mapeamento backend → front ────────────────────────────────────────────────

function mapFaturaStatus(s: string): Fatura["status"] {
  if (s === "paid") return "pago";
  if (s === "open") return "pendente";
  return "vencido";
}

function mapAssinatura(b: BackendAssinatura): AssinaturaEstado {
  return {
    estado: b.accessState as EstadoAcesso,
    trial: b.accessState === "TRIAL",
    trialFim: b.trialEndsAt ?? undefined,
    diasAtraso: b.banner?.diasAtraso,
    bannerMensagem: b.banner?.mensagem,
    modulos: (b.modulosContratados ?? []).map((m) => ({
      code: m.code,
      nome: m.nome,
      precoCentavos: m.amountCents,
    })),
    temAssinatura: b.assinatura !== null,
  };
}

// ── Funções ───────────────────────────────────────────────────────────────────

async function getAssinatura(): Promise<AssinaturaEstado> {
  const raw = await apiClient<BackendAssinatura>("/api/admin/assinatura");
  return mapAssinatura(raw);
}

async function getFaturas(): Promise<Fatura[]> {
  const res = await apiClient<BackendFaturasResult>("/api/admin/assinatura/faturas");
  return (res.items ?? []).map((f) => ({
    id: f.stripeInvoiceId ?? f.id ?? "",
    data: f.dueDate ?? f.createdAt ?? new Date().toISOString(),
    valorCentavos: f.amountDueCents,
    status: mapFaturaStatus(f.status),
    url: f.hostedInvoiceUrl ?? undefined,
  }));
}

async function getModulos(): Promise<ModuloCatalogo[]> {
  const res = await apiClient<BackendModulosCatalogoResult>("/api/admin/assinatura/modulos");
  return (res.items ?? []).map((m) => ({
    code: m.code,
    nome: m.nome,
    descricao: m.descricao ?? undefined,
    precoCentavos: m.amountCents,
    is_active: m.disponivel,
  }));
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
  const raw = await apiClient<{ totalMensalCents: number; imediatoCents: number }>("/api/admin/assinatura/modulos?preview=true", {
    method: "PUT",
    body: JSON.stringify(body),
  });
  return {
    cobrancaImediataCentavos: raw.imediatoCents ?? 0,
    novoMensalCentavos: raw.totalMensalCents ?? 0,
  };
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
