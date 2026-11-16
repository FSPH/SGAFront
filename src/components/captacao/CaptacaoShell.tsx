import React from "react";
import { Navbar } from "@/components/layout/Navbar";

interface CaptacaoShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  /** Conteúdo opcional no canto superior direito do cabeçalho (ex.: relógio). */
  actions?: React.ReactNode;
}

/** Casca das telas do módulo Captação (mesmo visual do /admin: sidebar + fundo + cabeçalho). */
export const CaptacaoShell: React.FC<CaptacaoShellProps> = ({ title, subtitle, children, actions }) => (
  <div className="min-h-screen bg-slate-50 md:pl-64 pt-16 md:pt-0 text-slate-800 font-sans relative overflow-hidden">
    <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-emerald-100/40 rounded-full blur-[130px]" />
      <div className="absolute bottom-[-10%] right-[10%] w-[45%] h-[45%] bg-teal-50/40 rounded-full blur-[120px]" />
    </div>
    <Navbar />
    <main className="max-w-7xl mx-auto px-3 sm:px-4 py-6 sm:py-8 relative z-10 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight">{title}</h1>
          <p className="text-slate-500 text-xs sm:text-sm font-bold uppercase tracking-wider mt-0.5">{subtitle}</p>
        </div>
        {actions}
      </header>
      {children}
    </main>
  </div>
);
