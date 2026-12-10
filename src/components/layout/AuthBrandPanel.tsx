import type React from "react";
import sgaLogo from "@/asssets/logos/logo-sga.png";

/** Logo + nome do sistema (mesma marca do Navbar). */
export const AuthBrand: React.FC<{ className?: string }> = ({ className }) => (
  <div className={`flex items-center gap-2.5 ${className ?? ""}`}>
    <img src={sgaLogo} alt="" className="h-10 w-10 object-contain" />
    <span className="flex flex-col gap-px">
      <span className="text-[22px] font-extrabold leading-none tracking-tight text-primary">SIGA</span>
      <span className="text-[10px] font-bold uppercase leading-tight tracking-[0.05em] text-slate-600">Gestão de Atendimento</span>
    </span>
  </div>
);

/** Cartão ilustrativo: só formas abstratas (sem dados reais). */
const FlowCard: React.FC = () => (
  <div className="auth-float w-64 rounded-2xl border border-border bg-card p-4 shadow-lg shadow-primary/10">
    <div className="flex items-center justify-between">
      <span className="text-xs font-bold text-slate-700">Fluxo de atendimento</span>
      <span className="size-2 rounded-full bg-primary/40" />
    </div>
    <svg viewBox="0 0 220 56" className="mt-3 h-14 w-full" fill="none" aria-hidden="true">
      <path d="M22 28h58M110 28h58" className="stroke-border" strokeWidth="3" strokeLinecap="round" />
      <path d="M22 28h58" className="stroke-primary" strokeWidth="3" strokeLinecap="round" />
      <circle cx="22" cy="28" r="12" className="fill-primary" />
      <circle cx="95" cy="28" r="12" className="fill-card stroke-primary" strokeWidth="3" />
      <circle cx="168" cy="28" r="12" className="fill-secondary stroke-border" strokeWidth="3" />
      <path d="M17 28l4 4 7-8" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
    <div className="mt-2 flex gap-2">
      <span className="h-1.5 flex-1 rounded-full bg-primary/25" />
      <span className="h-1.5 w-8 rounded-full bg-muted" />
    </div>
  </div>
);

const ProgressCard: React.FC = () => (
  <div className="auth-float-b ml-auto w-60 rounded-2xl border border-border bg-card p-4 shadow-lg shadow-primary/10">
    <div className="flex items-center gap-2">
      <span className="relative flex size-2.5">
        <span className="auth-glow absolute inline-flex size-full rounded-full bg-success" />
        <span className="relative inline-flex size-2.5 rounded-full bg-success" />
      </span>
      <span className="text-xs font-bold text-slate-700">Atendimento em andamento</span>
    </div>
    <div className="mt-3 flex items-center gap-3">
      <span className="size-9 flex-none rounded-full bg-secondary" />
      <span className="flex flex-1 flex-col gap-1.5">
        <span className="h-2 w-3/4 rounded-full bg-muted" />
        <span className="h-2 w-1/2 rounded-full bg-muted" />
      </span>
    </div>
    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
      <div className="h-full w-3/5 rounded-full bg-primary" />
    </div>
  </div>
);

/** Painel institucional (esquerda no desktop). Decorativo: escondido de leitores de tela exceto o texto. */
export const AuthBrandPanel: React.FC = () => (
  <aside className="relative hidden overflow-hidden bg-secondary lg:flex lg:flex-col lg:justify-between lg:gap-10 lg:p-12 xl:p-16">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="auth-glow absolute -left-24 -top-24 size-96 rounded-full bg-primary/20 blur-3xl" />
      <div className="auth-glow absolute -bottom-32 right-0 size-96 rounded-full bg-chart-3/15 blur-3xl [animation-delay:-4s]" />
      <div className="auth-drift absolute right-24 top-24 size-24 rounded-3xl bg-primary/10" />
      <div className="auth-drift absolute bottom-40 left-16 size-14 rounded-full bg-chart-3/15 [animation-delay:-8s]" />
      <svg className="auth-spin absolute -right-40 top-1/3 size-[30rem] text-primary/15" viewBox="0 0 100 100" fill="none">
        <circle cx="50" cy="50" r="48" stroke="currentColor" strokeWidth="0.4" strokeDasharray="2 3" />
        <circle cx="50" cy="50" r="36" stroke="currentColor" strokeWidth="0.4" />
      </svg>
      <svg className="auth-spin-rev absolute -left-32 bottom-0 size-[24rem] text-chart-3/15" viewBox="0 0 100 100" fill="none">
        <circle cx="50" cy="50" r="46" stroke="currentColor" strokeWidth="0.4" strokeDasharray="1 3" />
      </svg>
    </div>

    <AuthBrand className="relative" />

    <div className="relative flex flex-col gap-10">
      <div className="max-w-md">
        <h2 className="text-4xl font-extrabold leading-tight tracking-tight text-foreground xl:text-[42px]">Organização que aproxima pessoas.</h2>
        <p className="mt-4 text-base font-medium leading-relaxed text-slate-700">
          Uma plataforma integrada para acompanhar atendimentos, organizar fluxos e apoiar o trabalho das equipes.
        </p>
      </div>
      <div aria-hidden="true" className="flex max-w-md flex-col gap-5">
        <FlowCard />
        <ProgressCard />
      </div>
    </div>

  </aside>
);
