import React from "react";
import { Link } from "react-router";
import { Input } from "@/components/ui/input";
import { inputCls } from "@/components/admin/crud/fieldClasses";
import { Field } from "@/components/admin/crud/fields";
import { ADMIN_ROUTES } from "@/lib/adminRoutes";
import { cn } from "@/lib/utils";
import { PAGE_LIMITS, type BookingPageInput } from "@/shared/captacaoPagina";

interface Props {
  draft: BookingPageInput;
  patch: (p: Partial<BookingPageInput>) => void;
  errors: Record<string, string>;
  confirmTtlMinutes: number;
}

const track = (on: boolean) => cn("flex h-6 w-10 flex-none items-center rounded-full p-[3px] disabled:opacity-60", on ? "justify-end bg-primary" : "justify-start bg-slate-300");

const Row: React.FC<{ name: string; desc: string; on: boolean; onChange?: (v: boolean) => void; fixed?: string }> = ({ name, desc, on, onChange, fixed }) => (
  <div className="flex items-center gap-3 border-t border-slate-100 py-3">
    <span className="flex flex-1 flex-col gap-0.5"><strong className="text-[13.5px]">{name}</strong><span className="text-[12.5px] text-slate-600">{desc}{fixed ? ` ${fixed}` : ""}</span></span>
    <button type="button" role="switch" aria-checked={on} aria-label={name} disabled={!onChange} onClick={() => onChange?.(!on)} className={track(on)}><span className="block size-[18px] rounded-full bg-white" /></button>
  </div>
);

/** Aba "Regras": valem para todas as agendas. Confirmação por e-mail e anti-robô seguem a política de cada agenda (somente leitura). */
export const RegrasTab: React.FC<Props> = ({ draft, patch, confirmTtlMinutes }) => (
  <section className="flex flex-col rounded-[14px] border border-border bg-card p-5">
    <div className="mb-2 flex flex-col gap-0.5"><h2 className="text-base font-extrabold">Regras do agendamento</h2><span className="text-[13px] text-slate-600">Valem para todas as agendas. Os dados pedidos e as perguntas extras são definidos em cada agenda ou campanha.</span></div>
    <Row name="Permitir guardar os dados do usuário" desc="O usuário pode guardar nome, CPF, telefone e e-mail para agendar mais rápido da próxima vez." on={draft.allowSaveData} onChange={(v) => patch({ allowSaveData: v })} />
    <Row name="Recuperar dados pelo e-mail" desc='Mostra "Já agendou antes?" e preenche o formulário depois de um código enviado ao e-mail.' on={draft.allowRecover} onChange={(v) => patch({ allowRecover: v })} />
    <Row name="Permitir cancelar pelo código" desc="Na consulta do agendamento, a pessoa pode cancelar e liberar o horário." on={draft.allowCancel} onChange={(v) => patch({ allowCancel: v })} />
    <Row name="Pedir confirmação por e-mail" desc="Definido em cada agenda, na política de entrega." on fixed="Somente leitura aqui." />
    <Row name="Verificação anti-robô" desc="Sempre ligada: protege o agendamento contra robôs." on fixed="Somente leitura." />
    <div className="flex items-center gap-3 border-t border-slate-100 py-3 text-[13.5px] font-bold">
      <span className="flex flex-1 flex-col gap-0.5">Prazo para confirmar pelo e-mail<span className="text-[12.5px] font-medium text-slate-600">Depois desse prazo, o horário volta a ficar livre. Definido pelo servidor.</span></span>
      <span className="rounded-[10px] bg-slate-100 px-3 py-2 text-[13.5px]">{confirmTtlMinutes >= 120 ? `${Math.round(confirmTtlMinutes / 60)} horas` : `${confirmTtlMinutes} minutos`}</span>
    </div>
  </section>
);

/** Aba "Textos": mensagens da vitrine. O aviso de privacidade é o consentimento global (Configurações). */
export const TextosTab: React.FC<Pick<Props, "draft" | "patch" | "errors">> = ({ draft, patch, errors }) => (
  <section className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-card p-5">
    <div className="flex flex-col gap-0.5"><h2 className="text-base font-extrabold">Textos</h2><span className="text-[13px] text-slate-600">Mensagens que aparecem em momentos específicos do agendamento.</span></div>
    <p role="note" className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-slate-700">
      <strong>Aviso de privacidade:</strong> é o texto de consentimento da captação, o mesmo para todas as agendas. Mudar o texto gera uma nova versão, e quem agendar depois aceita a nova. Edite em{" "}
      <Link to={ADMIN_ROUTES.configuracoes} className="font-bold text-[#1D4ED8] hover:underline">Configurações › Consentimento da captação</Link>.
    </p>
    <Field id="pg-empty" label="Quando não houver agenda aberta" error={errors.emptyMessage}>{(a) => <Input {...a} value={draft.emptyMessage} maxLength={PAGE_LIMITS.message} onChange={(e) => patch({ emptyMessage: e.target.value })} className={inputCls} />}</Field>
    <Field id="pg-receipt" label="Mensagem no comprovante" hint="Aparece no comprovante do agendamento. Vazio não mostra nada." error={errors.receiptMessage}>{(a) => <Input {...a} value={draft.receiptMessage} maxLength={PAGE_LIMITS.message} onChange={(e) => patch({ receiptMessage: e.target.value })} className={inputCls} placeholder="Ex.: Leve um documento com foto no dia do atendimento." />}</Field>
  </section>
);
