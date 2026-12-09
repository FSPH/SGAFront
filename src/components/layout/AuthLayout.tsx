import React from "react";
import { AuthBrand, AuthBrandPanel } from "./AuthBrandPanel";

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

/** Casca das telas de autenticação (login, troca de senha): painel institucional à esquerda (>= lg) e formulário centralizado. */
export const AuthLayout: React.FC<AuthLayoutProps> = ({ title, subtitle, children }) => (
  <div className="grid min-h-screen bg-background text-foreground lg:grid-cols-2">
    <AuthBrandPanel />
    <main className="flex items-center justify-center px-5 py-10 sm:px-8">
      <div className="w-full max-w-[400px]">
        <AuthBrand className="mb-8 lg:hidden" />
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-sm font-medium text-slate-600">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </main>
  </div>
);

/** Aviso de erro do formulário (aria-live: leitores de tela anunciam ao aparecer). */
export const FormError: React.FC<{ message: string | null; id?: string }> = ({ message, id }) => (
  <div aria-live="assertive" id={id}>
    {message && <p role="alert" tabIndex={-1} className="rounded-lg bg-[#FEF2F2] px-3 py-2 text-[13px] font-semibold text-red-700">{message}</p>}
  </div>
);
