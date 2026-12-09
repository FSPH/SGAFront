import { useSyncExternalStore } from "react";

/**
 * Contador de requisições em andamento do apiClient. A barra de progresso do topo só aparece depois de
 * `SHOW_DELAY_MS` de atividade contínua (requisições rápidas e polling não piscam a tela).
 */
const SHOW_DELAY_MS = 400;

let inflight = 0;
let visible = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

function setVisible(v: boolean) {
  if (visible === v) return;
  visible = v;
  emit();
}

export function requestStarted(): void {
  inflight += 1;
  if (inflight === 1 && !visible && timer === null) {
    timer = setTimeout(() => { timer = null; if (inflight > 0) setVisible(true); }, SHOW_DELAY_MS);
  }
}

export function requestFinished(): void {
  inflight = Math.max(0, inflight - 1);
  if (inflight === 0) {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    setVisible(false);
  }
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** true quando há requisições há mais de ~400 ms. */
export function useRequestsPending(): boolean {
  return useSyncExternalStore(subscribe, () => visible, () => false);
}

/** Só para testes. */
export function resetRequestActivityForTests(): void {
  inflight = 0;
  if (timer !== null) { clearTimeout(timer); timer = null; }
  setVisible(false);
}
