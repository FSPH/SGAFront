/**
 * useTVNavigation
 * ──────────────────────────────────────────────────────────────────────────
 * Hook de navegação espacial por controle remoto para Android TV / Google TV.
 *
 * Como funciona:
 * 1. Escuta as teclas de seta (ArrowUp/Down/Left/Right) e Enter.
 * 2. Localiza todos os elementos marcados com a classe `focusable-totem`
 *    visíveis no DOM.
 * 3. Ao pressionar uma seta, calcula o vizinho mais próximo do elemento
 *    atualmente focado na direção desejada usando getBoundingClientRect().
 * 4. Move o foco para o vizinho encontrado.
 *
 * Uso:
 *   useTVNavigation();
 *
 * Para habilitar em um elemento: adicione a classe `focusable-totem`
 * e `tabIndex={0}`.
 */

import { useEffect } from 'react';

// Teclas suportadas
const NAV_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

type Direction = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

interface Rect {
  el: HTMLElement;
  cx: number; // centro X
  cy: number; // centro Y
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Retorna todos os elementos focusable-totem visíveis e dentro da viewport. */
function getFocusableElements(): Rect[] {
  const els = Array.from(
    document.querySelectorAll<HTMLElement>('.focusable-totem')
  );
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  return els.flatMap((el) => {
    if (el.offsetParent === null) return []; // elemento invisível (display:none)
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return [];
    // Aceitar elementos parcialmente visíveis
    if (r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh) return [];
    return [{ el, cx: r.left + r.width / 2, cy: r.top + r.height / 2, ...r }];
  });
}

/** Calcula um "score" de adequação direcional — quanto menor, mais adequado. */
function scoreCandidate(from: Rect, to: Rect, dir: Direction): number {
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;

  // Verificar se o candidato está na direção correta
  switch (dir) {
    case 'ArrowUp':
      if (to.bottom > from.top + 8) return Infinity; // não está acima
      break;
    case 'ArrowDown':
      if (to.top < from.bottom - 8) return Infinity; // não está abaixo
      break;
    case 'ArrowLeft':
      if (to.right > from.left + 8) return Infinity; // não está à esquerda
      break;
    case 'ArrowRight':
      if (to.left < from.right - 8) return Infinity; // não está à direita
      break;
  }

  // Distância euclidiana simples entre centros
  return Math.sqrt(dx * dx + dy * dy);
}

export function useTVNavigation() {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Ignorar se estiver digitando em inputs reais (não readOnly)
      const tag = (e.target as HTMLElement).tagName;
      if (
        (tag === 'INPUT' || tag === 'TEXTAREA') &&
        !(e.target as HTMLInputElement).readOnly
      ) {
        return;
      }

      if (!NAV_KEYS.has(e.key)) return;

      e.preventDefault();

      const all = getFocusableElements();
      if (all.length === 0) return;

      // Elemento atualmente focado
      const active = document.activeElement as HTMLElement | null;
      const currentRect = active
        ? all.find((r) => r.el === active) ?? null
        : null;

      if (!currentRect) {
        // Nenhum foco ativo — focar no primeiro elemento
        all[0]?.el.focus();
        return;
      }

      const dir = e.key as Direction;

      // Encontrar o candidato com menor score (mais próximo na direção certa)
      let best: Rect | null = null;
      let bestScore = Infinity;

      for (const candidate of all) {
        if (candidate.el === currentRect.el) continue;
        const score = scoreCandidate(currentRect, candidate, dir);
        if (score < bestScore) {
          bestScore = score;
          best = candidate;
        }
      }

      if (best) {
        best.el.focus();
        // Rolar para garantir visibilidade
        best.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
