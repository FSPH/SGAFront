import React, { useEffect } from "react";
import { ShieldCheck } from "lucide-react";
import sgaLogo from "@/asssets/logos/logo-sga.png";

interface PublicShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

/**
 * Casca das páginas públicas do doador (`/#/agendar`): sem Navbar/sidebar e sem login. Visual de `TicketView`
 * com o tom emerald/teal da Captação; mobile-first e usável dentro de um iframe do portal.
 */
export const PublicShell: React.FC<PublicShellProps> = ({ title, subtitle, children }) => {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} · Agendamento de doação`;
    return () => { document.title = previous; };
  }, [title]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-teal-50 text-slate-800 font-sans relative overflow-x-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-emerald-100/40 rounded-full blur-[130px]" />
        <div className="absolute bottom-[-10%] right-[10%] w-[45%] h-[45%] bg-teal-50/60 rounded-full blur-[120px]" />
      </div>
      <div className="relative z-10 max-w-3xl mx-auto px-3 sm:px-4 py-5 sm:py-8 space-y-5">
        <header className="flex items-center gap-3 print:hidden">
          <img src={sgaLogo} alt="" className="h-9 w-auto" />
          <div className="min-w-0">
            <p className="text-xs font-black uppercase tracking-wider text-emerald-800">Agendamento de doação</p>
          </div>
        </header>
        <main className="space-y-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight break-words">{title}</h1>
            {subtitle && <p className="text-slate-600 text-sm font-medium mt-1">{subtitle}</p>}
          </div>
          {children}
        </main>
        <footer className="pt-2 pb-4 text-xs text-slate-600 flex items-start gap-2 print:hidden">
          <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
          <p>
            Seus dados são usados apenas para este agendamento, conforme a Lei Geral de Proteção de Dados (LGPD),
            e o aviso de privacidade completo é exibido antes de você confirmar.
          </p>
        </footer>
      </div>
    </div>
  );
};
