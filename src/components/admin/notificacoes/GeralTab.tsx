import React from "react";
import { Info } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Card, EmptyState, ErrorState, FormField, LoadingRows, helpCls, labelCls } from "./shared";
import { SaveBar } from "./SaveBar";
import type { ConfigForm } from "./useConfigForm";
import type { ConfigDraft } from "./notificacoesLogic";

const NUMBER_FIELDS: { key: keyof ConfigDraft; label: string; hint: string; step?: string }[] = [
  { key: "delayMinS", label: "Espera mínima entre e-mails (segundos)", hint: "De 0 a 600 s.", step: "0.1" },
  { key: "delayMaxS", label: "Espera máxima entre e-mails (segundos)", hint: "O intervalo real é sorteado entre a mínima e a máxima.", step: "0.1" },
  { key: "batchSize", label: "Tamanho do lote", hint: "De 1 a 200 e-mails por lote." },
  { key: "maxPerHour", label: "Teto por hora", hint: "De 1 a 5000 e-mails por hora." },
];

export const GeralTab: React.FC<{ form: ConfigForm }> = ({ form }) => {
  const { draft, errors } = form;
  if (form.loading) return <LoadingRows />;
  if (form.loadError) return <ErrorState message={form.loadError} onRetry={form.reload} />;
  if (!draft) return <EmptyState>Configuração indisponível.</EmptyState>;
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex items-center gap-3">
          <Switch id="notif-enabled" checked={draft.enabled} onCheckedChange={(v) => form.set("enabled", v)} aria-describedby="notif-enabled-hint" />
          <label htmlFor="notif-enabled" className={labelCls}>Ativar avisos por e-mail</label>
        </div>
        <p id="notif-enabled-hint" className={`${helpCls} flex items-start gap-2`}>
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>Os avisos são enviados pelo SMTP do sistema. Por enquanto só está disponível o alerta de estoque sanguíneo crítico.</span>
        </p>
      </Card>
      <Card title="Ritmo de envio" description="Controla a velocidade para não sobrecarregar o servidor de e-mail.">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {NUMBER_FIELDS.map((f) => (
            <FormField key={f.key} id={`notif-${f.key}`} label={f.label} hint={f.hint} error={errors[f.key]}>
              {(aria) => <Input {...aria} type="number" inputMode="decimal" min={0} step={f.step ?? "1"} value={draft[f.key] as string} onChange={(e) => form.set(f.key, e.target.value as never)} />}
            </FormField>
          ))}
        </div>
      </Card>
      <Card title="Janela de envio" description="Fora desta janela os e-mails ficam na fila até o próximo horário permitido.">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField id="notif-windowStart" label="Início" error={errors.windowStart}>
            {(aria) => <Input {...aria} type="time" value={draft.windowStart} onChange={(e) => form.set("windowStart", e.target.value)} />}
          </FormField>
          <FormField id="notif-windowEnd" label="Fim" error={errors.windowEnd}>
            {(aria) => <Input {...aria} type="time" value={draft.windowEnd} onChange={(e) => form.set("windowEnd", e.target.value)} />}
          </FormField>
          <FormField id="notif-timezone" label="Fuso horário" hint="Ex.: America/Sao_Paulo." error={errors.timezone}>
            {(aria) => <Input {...aria} value={draft.timezone} onChange={(e) => form.set("timezone", e.target.value)} />}
          </FormField>
        </div>
      </Card>
      <SaveBar form={form} />
    </div>
  );
};
