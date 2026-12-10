import type React from "react";
import sgaLogo from "@/asssets/logos/logo-sga.png";
import { cn } from "@/lib/utils";

interface PageLoaderProps {
  /** Texto lido por leitores de tela (e exibido discretamente abaixo da marca). */
  label?: string;
  /** `page` ocupa a tela toda (abertura/sessão); `inline` preenche só a área de conteúdo. */
  variant?: "page" | "inline";
  className?: string;
}

/**
 * Carregamento único do app: logo SGA + anel discreto em CSS. A animação só roda sem `prefers-reduced-motion`
 * (com ele, o anel fica estático e o texto continua visível). Anuncia "Carregando" via role=status.
 */
export const PageLoader: React.FC<PageLoaderProps> = ({ label = "Carregando", variant = "page", className }) => (
  <div
    role="status"
    aria-live="polite"
    aria-busy="true"
    data-testid="page-loader"
    className={cn(
      "flex flex-col items-center justify-center gap-4 bg-background text-foreground",
      variant === "page" ? "h-screen w-screen" : "min-h-[40vh] w-full",
      className,
    )}
  >
    <div className="relative flex size-20 items-center justify-center">
      <span aria-hidden="true" className="absolute inset-0 rounded-full border-[3px] border-primary/15" />
      <span aria-hidden="true" className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-primary motion-safe:animate-spin" />
      <img src={sgaLogo} alt="" className="size-10 object-contain motion-safe:animate-pulse" />
    </div>
    <p className="text-sm font-bold text-slate-600">{label}<span aria-hidden="true">…</span></p>
  </div>
);
