import React, { useEffect, useState } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { TopProgressBar } from "@/components/layout/TopProgressBar";
import { PageHeader } from "@/components/layout/PageHeader";
import { getBillingState, subscribeBillingState } from "@/lib/billingState";
import { hasRoutePermission } from "@/utils/routePermissions";
import type { EstadoAcesso } from "@/pages/assinaturaService";

interface AppShellProps {
  title: string;
  /** Esconde o cabeçalho padrão quando a própria tela desenha o seu (ex.: edição de agenda). */
  hideHeader?: boolean;
  subtitle?: string;
  /** Conteúdo opcional no canto superior direito do cabeçalho (filtros, relógio, botões). */
  actions?: React.ReactNode;
  /** Conteúdo ao lado do título (ex.: selo de contagem). */
  titleAside?: React.ReactNode;
  children: React.ReactNode;
}

const BILLING_PROBLEMA: ReadonlySet<EstadoAcesso> = new Set(["AVISO", "RESTRITA", "SUSPENSA", "CORTADA"]);

const BILLING_BANNER_CLS: Partial<Record<EstadoAcesso, string>> = {
  AVISO: "bg-yellow-50 border-yellow-200 text-yellow-800",
  RESTRITA: "bg-orange-50 border-orange-200 text-orange-800",
  SUSPENSA: "bg-red-50 border-red-200 text-red-700",
  CORTADA: "bg-red-100 border-red-300 text-red-900",
};

function BillingBanner() {
  const [estado, setEstado] = useState<EstadoAcesso | null>(getBillingState);

  useEffect(() => subscribeBillingState(setEstado), []);

  if (!estado || !BILLING_PROBLEMA.has(estado)) return null;
  if (!hasRoutePermission("/admin/assinatura")) return null;

  const cls = BILLING_BANNER_CLS[estado] ?? "bg-yellow-50 border-yellow-200 text-yellow-800";

  return (
    <div role="alert" className={`sticky top-0 z-50 flex items-center justify-center gap-2 border-b px-4 py-2 text-xs font-semibold ${cls}`}>
      <span>Acesso limitado. Regularize sua assinatura.</span>
      <a href="#/admin/assinatura" className="underline underline-offset-2 font-bold">
        Ver assinatura
      </a>
    </div>
  );
}

/** Casca das telas com menu lateral: fundo #F4F6FA, menu de 240px e cabeçalho do protótipo. */
export const AppShell: React.FC<AppShellProps> = ({ title, hideHeader, subtitle, actions, titleAside, children }) => (
  <div className="min-h-screen bg-background md:pl-[var(--sidebar-w,15rem)] pt-16 md:pt-0 text-foreground">
    <TopProgressBar />
    <BillingBanner />
    <Navbar />
    <main className="max-w-[1400px] mx-auto px-3 sm:px-8 py-6 space-y-5">
      {!hideHeader && <PageHeader title={title} subtitle={subtitle} actions={actions} titleAside={titleAside} />}
      {children}
    </main>
  </div>
);
