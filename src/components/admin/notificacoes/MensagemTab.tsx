import React, { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CHANNEL_LIMITS, TEMPLATE_VARIABLES, type NotifChannel } from "@/shared/notificacoesInternas";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, ErrorState, FormField, LoadingRows, helpCls } from "./shared";
import { SaveBar } from "./SaveBar";
import { TestCard } from "./TestCard";
import { MessagePreview } from "./MessagePreview";
import type { EvolutionConfigured } from "./WhatsAppStatus";
import { insertAtCursor } from "./notificacoesLogic";
import type { ConfigForm } from "./useConfigForm";

type Target = "subject" | "body";

interface Props {
  form: ConfigForm;
  channel?: NotifChannel;
  evolutionConfigured?: EvolutionConfigured;
}

export const MensagemTab: React.FC<Props> = ({ form, channel = "email", evolutionConfigured }) => {
  const { draft, errors } = form;
  const whatsapp = channel === "whatsapp";
  const limits = CHANNEL_LIMITS[channel];
  const refs = { subject: useRef<HTMLInputElement>(null), body: useRef<HTMLTextAreaElement>(null) };
  const [target, setTarget] = useState<Target>("body");

  if (form.loading) return <LoadingRows />;
  if (form.loadError) return <ErrorState message={form.loadError} onRetry={form.reload} />;
  if (!draft) return <EmptyState>Configuração indisponível.</EmptyState>;

  const field: Target = whatsapp ? "body" : target;
  const insert = (key: string) => {
    const el = refs[field].current;
    const text = `{{${key}}}`;
    const start = el?.selectionStart ?? draft[field].length;
    const end = el?.selectionEnd ?? start;
    const next = insertAtCursor(draft[field], start, end, text);
    form.set(field, next.value);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(next.cursor, next.cursor); });
  };

  return (
    <div className="flex flex-col gap-4">
      <Card title="Mensagem do alerta" description="Texto enviado quando o estoque de um tipo sanguíneo fica crítico.">
        {!whatsapp && limits.subject && (
          <FormField id="notif-subject" label="Assunto" error={errors.subject} hint={`De ${limits.subject.min} a ${limits.subject.max} caracteres.`}>
            {(aria) => <Input {...aria} ref={refs.subject} value={draft.subject} onFocus={() => setTarget("subject")} onChange={(e) => form.set("subject", e.target.value)} />}
          </FormField>
        )}
        <FormField id="notif-body" label={whatsapp ? "Mensagem" : "Corpo"} error={errors.body} hint={`De ${limits.body.min} a ${limits.body.max} caracteres.`}>
          {(aria) => <Textarea {...aria} ref={refs.body} rows={8} value={draft.body} onFocus={() => setTarget("body")} onChange={(e) => form.set("body", e.target.value)} />}
        </FormField>
        {whatsapp && (
          <p className={helpCls} aria-live="polite" data-testid="body-counter">{draft.body.length}/{limits.body.max} caracteres</p>
        )}
        {whatsapp ? (
          <p className={helpCls}>
            Se mais de um tipo estiver crítico ao mesmo tempo, cada pessoa recebe <strong>uma única mensagem</strong>: o texto se repete para cada tipo (do mais grave ao menos grave).
          </p>
        ) : (
          <p className={helpCls}>
            Se mais de um tipo estiver crítico ao mesmo tempo, cada pessoa recebe <strong>um único e-mail</strong>: o corpo se repete para cada tipo (do mais grave ao menos grave) e,
            no assunto, <code>{"{{tipoSanguineo}}"}</code> lista todos os tipos e <code>{"{{situacao}}"}</code> as situações envolvidas.
          </p>
        )}
        <div role="group" aria-label="Variáveis disponíveis" className="flex flex-col gap-2">
          <span className={helpCls}>Inserir variável no {field === "subject" ? "assunto" : whatsapp ? "texto" : "corpo"}:</span>
          <div className="flex flex-wrap gap-2">
            {TEMPLATE_VARIABLES.map((v) => (
              <Button key={v.key} type="button" size="sm" variant="outline" className="h-10 rounded-[10px] font-mono text-[13px]" title={v.label} onClick={() => insert(v.key)}>
                {`{{${v.key}}}`}
              </Button>
            ))}
          </div>
        </div>
      </Card>
      <MessagePreview channel={channel} subject={draft.subject} body={draft.body} />
      <SaveBar form={form} />
      <TestCard channel={channel} dirty={form.dirty} evolutionConfigured={evolutionConfigured} />
    </div>
  );
};
