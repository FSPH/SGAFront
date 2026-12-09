import React from "react";
import sgaLogo from "@/asssets/logos/logo-sga.png";

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

/** Casca das telas de autenticação (login, troca de senha): cartão centralizado no mesmo tom do app. */
export const AuthLayout: React.FC<AuthLayoutProps> = ({ title, subtitle, children }) => (
  <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground">
    <main className="w-full max-w-[420px] rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
      <div className="mb-6 flex items-center gap-2.5">
        <img src={sgaLogo} alt="" className="h-10 w-10 object-contain" />
        <span className="flex flex-col gap-px">
          <span className="text-[22px] font-extrabold leading-none tracking-tight text-primary">SGA</span>
          <span className="text-[10px] font-bold uppercase leading-tight tracking-[0.05em] text-slate-500">Gestão de Atendimento</span>
        </span>
      </div>
      <h1 className="text-2xl font-extrabold">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      <div className="mt-6">{children}</div>
    </main>
  </div>
);

/** Aviso de erro do formulário (aria-live: leitores de tela anunciam ao aparecer). */
export const FormError: React.FC<{ message: string | null; id?: string }> = ({ message, id }) => (
  <div aria-live="assertive" id={id}>
    {message && <p role="alert" tabIndex={-1} className="rounded-lg bg-[#FEF2F2] px-3 py-2 text-[13px] font-semibold text-red-700">{message}</p>}
  </div>
);
