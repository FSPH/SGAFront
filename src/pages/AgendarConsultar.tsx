import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { PublicShell } from "@/components/agendar/PublicShell";
import { cardCls, inputCls, labelCls, primaryBtn, secondaryBtn } from "@/components/agendar/styles";
import { MANAGE_TOKEN_RE } from "@/shared/captacao";

/** Aceita o código puro ou o link inteiro do comprovante/e-mail (o token vai no fim). */
export function extractManageToken(raw: string): string | null {
  const tail = raw.trim().split(/[/#?\s]/).filter(Boolean).pop() ?? "";
  return MANAGE_TOKEN_RE.test(tail) ? tail : null;
}

/** /#/agendar/consultar: a pessoa informa o código do agendamento e segue para consultar, confirmar ou cancelar. */
export default function AgendarConsultarPage() {
  const navigate = useNavigate();
  const apagar = useSearchParams()[0].get("acao") === "apagar";
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const token = extractManageToken(code);
    if (!token) { setError("Código inválido. Cole o código de consulta que aparece no comprovante ou no e-mail."); return; }
    navigate(`/agendar/agendamento/${token}`);
  };

  return (
    <PublicShell title="Consultar meu agendamento" subtitle="Informe o código do agendamento para consultar, confirmar ou cancelar.">
      {apagar && (
        <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Para apagar seu cadastro, informe o código do seu agendamento. Na tela seguinte use a opção de apagar o cadastro (pedimos CPF e e-mail e enviamos um código de confirmação).
        </p>
      )}
      <form onSubmit={submit} noValidate className={`${cardCls} flex flex-col gap-3 p-5`}>
        <label htmlFor="consulta-codigo" className={labelCls}>Código do agendamento</label>
        <input id="consulta-codigo" className={inputCls} value={code} onChange={(e) => { setCode(e.target.value); setError(null); }} autoComplete="off" spellCheck={false}
          aria-invalid={error ? true : undefined} aria-describedby={error ? "consulta-erro" : "consulta-dica"} />
        <p id="consulta-dica" className="text-xs text-slate-600">É o código de consulta mostrado uma vez no comprovante e enviado por e-mail. Você pode colar o link inteiro.</p>
        {error && <p id="consulta-erro" role="alert" className="text-sm font-bold text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primaryBtn}>Consultar</button>
          <Link to="/agendar" className={secondaryBtn}>Voltar às agendas</Link>
        </div>
      </form>
    </PublicShell>
  );
}
