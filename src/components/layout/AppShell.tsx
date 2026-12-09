import React from "react";
import { Navbar } from "@/components/layout/Navbar";
import { TopProgressBar } from "@/components/layout/TopProgressBar";
import { PageHeader } from "@/components/layout/PageHeader";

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

/** Casca das telas com menu lateral: fundo #F4F6FA, menu de 240px e cabeçalho do protótipo. */
export const AppShell: React.FC<AppShellProps> = ({ title, hideHeader, subtitle, actions, titleAside, children }) => (
  <div className="min-h-screen bg-background md:pl-[var(--sidebar-w,15rem)] pt-16 md:pt-0 text-foreground">
    <TopProgressBar />
    <Navbar />
    <main className="max-w-[1400px] mx-auto px-3 sm:px-8 py-6 space-y-5">
      {!hideHeader && <PageHeader title={title} subtitle={subtitle} actions={actions} titleAside={titleAside} />}
      {children}
    </main>
  </div>
);
