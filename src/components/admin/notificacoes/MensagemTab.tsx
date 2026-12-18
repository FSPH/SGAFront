import React, { useRef, useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { notificacoesInternasService } from "@/services/notificacoesInternasService";
import { TEMPLATE_VARIABLES } from "@/shared/notificacoesInternas";
import { Card, EmptyState, ErrorState, FormField, LoadingRows, btnCls, errCls, helpCls } from "./shared";
import { SaveBar } from "./SaveBar";
import { insertAtCursor, notifErrorMessage, renderPreview } from "./notificacoesLogic";
import type { ConfigForm } from "./useConfigForm";

type Target = "subject" | "body";

const TestCard: React.FC<{ dirty: boolean }> = ({ dirty }) => {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const send = async () => {
    if (!email.trim()) { setResult({ ok: false, text: "Informe o e-mail de destino." }); return; }
    setSending(true);
    setResult(null);
    try {
      await notificacoesInternasService.sendTest(email.trim());
      setResult({ ok: true, text: "E-mail de teste enviado." });
    } catch (e) {
      setResult({ ok: false, text: notifErrorMessage(e, "Não foi possível enviar o teste.") });
    } finally {
      setSending(false);
    }
  };

  return (
    <Card title="Enviar e-mail de teste" description="Usa o SMTP do sistema. O teste usa a mensagem já salva.">
      <div className="flex flex-wrap items-end gap-3">
        <FormField id="notif-test-email" label="E-mail de destino" className="min-w-64 flex-1">
          {(aria) => <Input {...aria} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@exemplo.com" />}
        </FormField>
        <Button className={btnCls} variant="outline" onClick={() => void send()} disabled={sending}><Send /> {sending ? "Enviando..." : "Enviar e-mail de teste"}</Button>
      </div>
      {dirty && <p className={helpCls}>Há alterações não salvas: salve antes para testar a nova mensagem.</p>}
      {result && <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-[13px] font-bold text-green-700" : errCls}>{result.text}</p>}
    </Card>
  );
};

export const MensagemTab: React.FC<{ form: ConfigForm }> = ({ form }) => {
  const { draft, errors } = form;
  const refs = { subject: useRef<HTMLInputElement>(null), body: useRef<HTMLTextAreaElement>(null) };
  const [target, setTarget] = useState<Target>("body");

  if (form.loading) return <LoadingRows />;
  if (form.loadError) return <ErrorState message={form.loadError} onRetry={form.reload} />;
  if (!draft) return <EmptyState>Configuração indisponível.</EmptyState>;

  const insert = (key: string) => {
    const el = refs[target].current;
    const text = `{{${key}}}`;
    const start = el?.selectionStart ?? draft[target].length;
    const end = el?.selectionEnd ?? start;
    const next = insertAtCursor(draft[target], start, end, text);
    form.set(target, next.value);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(next.cursor, next.cursor); });
  };

  return (
    <div className="flex flex-col gap-4">
      <Card title="Mensagem do alerta" description="Texto enviado quando o estoque de um tipo sanguíneo fica crítico.">
        <FormField id="notif-subject" label="Assunto" error={errors.subject} hint="De 3 a 150 caracteres.">
          {(aria) => <Input {...aria} ref={refs.subject} value={draft.subject} onFocus={() => setTarget("subject")} onChange={(e) => form.set("subject", e.target.value)} />}
        </FormField>
        <FormField id="notif-body" label="Corpo" error={errors.body} hint="De 3 a 5000 caracteres.">
          {(aria) => <Textarea {...aria} ref={refs.body} rows={8} value={draft.body} onFocus={() => setTarget("body")} onChange={(e) => form.set("body", e.target.value)} />}
        </FormField>
        <p className={helpCls}>
          Se mais de um tipo estiver crítico ao mesmo tempo, cada pessoa recebe <strong>um único e-mail</strong>: o corpo se repete para cada tipo (do mais grave ao menos grave) e,
          no assunto, <code>{"{{tipoSanguineo}}"}</code> lista todos os tipos e <code>{"{{situacao}}"}</code> as situações envolvidas.
        </p>
        <div role="group" aria-label="Variáveis disponíveis" className="flex flex-col gap-2">
          <span className={helpCls}>Inserir variável no {target === "subject" ? "assunto" : "corpo"}:</span>
          <div className="flex flex-wrap gap-2">
            {TEMPLATE_VARIABLES.map((v) => (
              <Button key={v.key} type="button" size="sm" variant="outline" className="rounded-[10px] font-mono text-[13px]" title={v.label} onClick={() => insert(v.key)}>
                {`{{${v.key}}}`}
              </Button>
            ))}
          </div>
        </div>
      </Card>
      <Card title="Pré-visualização" description="Com dados fictícios. Quem tem nome cadastrado recebe o e-mail começando com “Olá, <nome>!”.">
        <div aria-live="polite" className="flex flex-col gap-2 rounded-xl bg-slate-50 p-4">
          <p data-testid="preview-subject" className="text-sm font-extrabold">{renderPreview(draft.subject)}</p>
          <p data-testid="preview-greeting" className="text-sm text-slate-800">Olá, Maria Souza!</p>
          <p data-testid="preview-body" className="whitespace-pre-wrap text-sm text-slate-800">{renderPreview(draft.body)}</p>
        </div>
      </Card>
      <SaveBar form={form} />
      <TestCard dirty={form.dirty} />
    </div>
  );
};
