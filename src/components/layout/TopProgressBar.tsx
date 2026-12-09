import type React from "react";
import { useRequestsPending } from "@/lib/requestActivity";

/** Barra fina no topo (azul primário) enquanto há requisições demoradas; decorativa (aria-hidden), o feedback acessível fica no PageLoader/estados. */
export const TopProgressBar: React.FC = () => {
  const pending = useRequestsPending();
  if (!pending) return null;
  return (
    <div aria-hidden="true" data-testid="top-progress" className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px] overflow-hidden bg-primary/15">
      <div className="top-progress-bar h-full w-2/5 rounded-full bg-primary" />
    </div>
  );
};
