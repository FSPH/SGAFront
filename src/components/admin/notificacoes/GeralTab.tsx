import React from "react";
import { Info, TriangleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { CHANNEL_LIMITS, type NotifChannel } from "@/shared/notificacoesInternas";
import { Card, EmptyState, ErrorState, FormField, LoadingRows, helpCls, labelCls } from "./shared";
import { SaveBar } from "./SaveBar";
import { ConvocacaoAutomaticaCard } from "./ConvocacaoAutomaticaCard";
import { WhatsAppStatus, type EvolutionConfigured } from "./WhatsAppStatus";
import { CHANNEL_INFO } from "./channels";
import type { ConfigForm } from "./useConfigForm";
import type { ConfigDraft } from "./notificacoesLogic";

interface NumberField { key: keyof ConfigDraft; label: string; hint: string; step?: string }

const numberFields = (channel: NotifChannel): NumberField[] => {
  const { batchSize, maxPerHour } = CHANNEL_LIMITS[channel];
  const unit = CHANNEL_INFO[channel].unitPlural;
  return [
    { key: "delayMinS", label: `Espera mínima entre ${unit} (segundos)`, hint: "De 0 a 600 s.", step: "0.1" },
    { key: "delayMaxS", label: `Espera máxima entre ${unit} (segundos)`, hint: "O intervalo real é sorteado entre a mínima e a máxima.", step: "0.1" },
    { key: "batchSize", label: "Tamanho do lote", hint: `De ${batchSize.min} a ${batchSize.max} ${unit} por lote.` },
    { key: "maxPerHour", label: "Teto por hora", hint: `De ${maxPerHour.min} a ${maxPerHour.max} ${unit} por hora.` },
  ];
};

interface Props {
  form: ConfigForm;
  channel?: NotifChannel;
  /** Só no WhatsApp: se a Evolution está configurada no servidor. */
  evolutionConfigured?: EvolutionConfigured;
}

export const GeralTab: React.FC<Props> = ({ form, channel = "email", evolutionConfigured }) => {
  const { draft, errors } = form;
  const whatsapp = channel === "whatsapp";
  if (form.loading) return <LoadingRows />;
  if (form.loadError) return <ErrorState message={form.loadError} onRetry={form.reload} />;
  if (!draft) return <EmptyState>Configuração indisponível.</EmptyState>;
  return (
    <div className="flex flex-col gap-4">
      {whatsapp && <WhatsAppStatus configured={evolutionConfigured ?? null} />}
      <Card>
        <div className="flex items-center gap-3">
          <Switch id="notif-enabled" checked={draft.enabled} onCheckedChange={(v) => form.set("enabled", v)} aria-describedby="notif-enabled-hint" />
          <label htmlFor="notif-enabled" className={labelCls}>{whatsapp ? "Ativar avisos por WhatsApp" : "Ativar avisos por e-mail"}</label>
        </div>
        <p id="notif-enabled-hint" className={`${helpCls} flex items-start gap-2`}>
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {whatsapp ? "Os avisos são enviados pela Evolution API do servidor." : "Os avisos são enviados pelo SMTP do sistema."}{" "}
            Por enquanto só está disponível o alerta de estoque sanguíneo crítico.
          </span>
        </p>
        {whatsapp && draft.enabled && evolutionConfigured === false && (
          <p role="alert" className="flex items-start gap-2 text-[13px] font-bold text-amber-800">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>A Evolution não está configurada no servidor: nenhuma mensagem será enviada até configurá-la (você ainda pode salvar).</span>
          </p>
        )}
      </Card>
      <Card title="Ritmo de envio" description={whatsapp ? "Controla a velocidade para o WhatsApp não bloquear o número." : "Controla a velocidade para não sobrecarregar o servidor de e-mail."}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {numberFields(channel).map((f) => (
            <FormField key={f.key} id={`notif-${f.key}`} label={f.label} hint={f.hint} error={errors[f.key]}>
              {(aria) => <Input {...aria} type="number" inputMode="decimal" min={0} step={f.step ?? "1"} value={draft[f.key] as string} onChange={(e) => form.set(f.key, e.target.value as never)} />}
            </FormField>
          ))}
        </div>
        {whatsapp && (
          <p className={`${helpCls} flex items-start gap-2`}>
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>WhatsApp pode bloquear números que enviam muito rápido: mantenha intervalos longos e lotes pequenos.</span>
          </p>
        )}
      </Card>
      <Card title="Janela de envio" description={`Fora desta janela ${whatsapp ? "as mensagens ficam" : "os e-mails ficam"} na fila até o próximo horário permitido.`}>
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
      {whatsapp && <ConvocacaoAutomaticaCard />}
    </div>
  );
};
