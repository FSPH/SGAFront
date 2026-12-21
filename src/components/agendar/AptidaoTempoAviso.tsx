import React from "react";
import type { AptidaoTempo } from "@/shared/captacao";
import { formatDateKey } from "./aptidaoTempoFormat";

const box = "rounded-xl border px-3 py-2 text-sm leading-relaxed";

/** Avisos informativos (não são erro e nunca bloqueiam o agendamento). Sem resultado, ou sem nada a dizer, não renderiza. */
export const AptidaoTempoAviso: React.FC<{ result: AptidaoTempo | null }> = ({ result }) => {
  if (!result) return null;
  const inapto = result.status === "INAPTO_TEMPO" && result.proximaDoacao;
  const apto = result.status === "APTO";
  const mae = result.found && result.semCpfNoBanco ? result.maeMascarada : null;
  if (!inapto && !apto && !result.semCpfNoBanco && !mae) return null;

  return (
    <div role="status" aria-live="polite" data-testid="aptidao-tempo" className="space-y-2">
      {inapto && (
        <p className={`${box} border-amber-300 bg-amber-50 text-amber-950`}>
          Pelo cadastro do hemocentro, sua última doação foi recente: você poderá doar novamente a partir de {formatDateKey(result.proximaDoacao!)}.
          Você pode continuar o agendamento, escolhendo uma data a partir desse dia.
        </p>
      )}
      {apto && (
        <p className={`${box} border-emerald-200 bg-emerald-50 text-emerald-900`}>
          Seu cadastro foi encontrado e você já está apto(a) a doar por tempo.
        </p>
      )}
      {result.semCpfNoBanco && (
        <p className={`${box} border-sky-200 bg-sky-50 text-sky-950`}>
          Não encontramos CPF cadastrado para você no banco de doadores. Você pode continuar o agendamento; ao chegar ao local, peça ao cadastro (recepção) que inclua o seu CPF no seu cadastro.
        </p>
      )}
      {mae && (
        <div className={`${box} border-slate-300 bg-slate-50 text-slate-900`} data-testid="aptidao-mae">
          <p>Confirme se esse é o nome da sua mãe:</p>
          <p className="my-1 font-mono text-base font-bold tracking-wide" data-testid="aptidao-mae-nome">{mae}</p>
          <p className="text-xs text-slate-600">Se não for, confira seus dados (nome e data de nascimento).</p>
        </div>
      )}
    </div>
  );
};
