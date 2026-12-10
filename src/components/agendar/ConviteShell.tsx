import React, { useEffect } from "react";
import { Link } from "react-router";
import { CalendarCheck, CalendarX2, Link2Off, ShieldCheck } from "lucide-react";
import sgaLogo from "@/asssets/logos/logo-sga.png";
import { initialsOf } from "./conviteLogic";
import { cardCls, primaryBtn, secondaryBtn } from "./styles";

/**
 * Casca das páginas de convite (`/#/convite/:slug`, `/#/c/:code`): cabeçalho branco, conteúdo e rodapé de privacidade.
 * Sem Navbar nem login (rota pública). Não aceita nenhum dado do token: só o nome do parceiro e o conteúdo.
 */
export const ConviteShell: React.FC<{ partnerName?: string | null; docTitle?: string; children: React.ReactNode }> = ({ partnerName, docTitle, children }) => {
  useEffect(() => {
    const previous = document.title;
    document.title = `${docTitle ?? "Campanha"} · Agendamento de doação`;
    return () => { document.title = previous; };
  }, [docTitle]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans">
      <header className="bg-white border-b border-slate-200 print:hidden">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <img src={sgaLogo} alt="SGA" className="h-9 w-auto" />
          <p className="text-xs font-black uppercase tracking-wider text-slate-600">Agendamento online · Página exclusiva de campanha</p>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            {partnerName && (
              <p className="flex items-center gap-2 text-sm text-slate-600">
                Em parceria com
                <span aria-hidden="true" className="w-7 h-7 rounded-full bg-slate-900 text-white text-[11px] font-black flex items-center justify-center">{initialsOf(partnerName)}</span>
                <strong className="text-slate-800">{partnerName}</strong>
              </p>
            )}
            <Link to="/agendar" className={secondaryBtn}>Consultar meu agendamento</Link>
          </div>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-3 sm:px-4 py-6 space-y-6">{children}</main>
      <footer className="max-w-5xl mx-auto px-3 sm:px-4 pb-8 text-xs text-slate-600 flex items-start gap-2 print:hidden">
        <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
        <p>
          <strong className="text-slate-700">Aviso de privacidade.</strong>{" "}
          Seus dados são usados apenas para este agendamento, conforme a Lei Geral de Proteção de Dados (LGPD),
          e o aviso completo é exibido antes de você confirmar.
        </p>
      </footer>
    </div>
  );
};

interface StateProps { kind: "REPLACED" | "CLOSED" }

const COPY = {
  REPLACED: {
    title: "Este convite não está mais disponível",
    text: "O link que você abriu foi substituído por um novo. Peça o link atualizado a quem enviou o convite, ou agende nas agendas abertas.",
  },
  CLOSED: {
    title: "As inscrições desta campanha foram encerradas",
    text: "Esta campanha não recebe mais agendamentos. Você ainda pode agendar nas agendas abertas.",
  },
} as const;

/** Convite trocado/inválido (REPLACED) ou campanha fora do ar (CLOSED). Também usado quando o link curto não existe. */
export const ConviteIndisponivel: React.FC<StateProps> = ({ kind }) => {
  const Icon = kind === "REPLACED" ? Link2Off : CalendarX2;
  return (
    <ConviteShell docTitle={COPY[kind].title}>
      <section aria-labelledby="convite-estado" className={`${cardCls} p-8 text-center space-y-4 max-w-xl mx-auto`}>
        <div className="w-14 h-14 mx-auto rounded-full bg-slate-100 flex items-center justify-center">
          <Icon className="w-7 h-7 text-slate-600" aria-hidden="true" />
        </div>
        <h1 id="convite-estado" className="text-2xl font-extrabold text-slate-900">{COPY[kind].title}</h1>
        <p className="text-sm text-slate-600">{COPY[kind].text}</p>
        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          <Link to="/agendar" className={primaryBtn}><CalendarCheck className="w-4 h-4" aria-hidden="true" /> Ver agendas abertas</Link>
          <Link to="/agendar" className={secondaryBtn}>Consultar meu agendamento</Link>
        </div>
        <p className="text-xs text-slate-500">Já agendou por este convite? Seu agendamento continua valendo.</p>
      </section>
    </ConviteShell>
  );
};
