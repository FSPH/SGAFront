import React from "react";
import { Navbar } from "@/components/layout/Navbar";
import { PageHeader } from "@/components/layout/PageHeader";

interface CaptacaoShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  /** Conteúdo opcional no canto superior direito do cabeçalho (ex.: relógio). */
  actions?: React.ReactNode;
}

/** Casca das telas do módulo Captação: sidebar + fundo #F4F6FA + cabeçalho do protótipo. */
export const CaptacaoShell: React.FC<CaptacaoShellProps> = ({ title, subtitle, children, actions }) => (
  <div className="min-h-screen bg-background md:pl-64 pt-16 md:pt-0 text-foreground">
    <Navbar />
    <main className="max-w-7xl mx-auto px-3 sm:px-8 py-6 space-y-5">
      <PageHeader title={title} subtitle={subtitle} actions={actions} />
      {children}
    </main>
  </div>
);
