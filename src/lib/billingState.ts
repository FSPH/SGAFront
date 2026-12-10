/**
 * Estado de cobrança global em memória.
 * Atualizado pelo interceptor 402 do apiClient via cabeçalho X-Billing-State.
 * Lido pela página /admin/assinatura e pelo banner do AppShell.
 */
import type { EstadoAcesso } from "@/pages/assinaturaService";

type Listener = (state: EstadoAcesso | null) => void;

let _state: EstadoAcesso | null = null;
const _listeners: Set<Listener> = new Set();

export function getBillingState(): EstadoAcesso | null {
  return _state;
}

export function setBillingState(state: EstadoAcesso | null): void {
  if (_state === state) return;
  _state = state;
  _listeners.forEach((fn) => fn(_state));
}

export function subscribeBillingState(fn: Listener): () => void {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}
