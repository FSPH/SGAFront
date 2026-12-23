import React from 'react'
import { AlertTriangle, Check, Lock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { CampoMensagem, CampoModelo } from '@/services/estoqueService'
import { avisosTexto, previaMensagem } from './mensagemTemplateLogic'

interface Props {
  field: CampoMensagem
  label: string
  /** Quando a mensagem é enviada, em linguagem simples. */
  quando: string
  modelo: CampoModelo
  max: number
  rows?: number
  valor: string
  /** Há texto personalizado salvo no servidor (senão, vai o padrão). */
  personalizado: boolean
  dirty: boolean
  salvo: boolean
  saving: boolean
  readOnly: boolean
  error?: string
  onChange: (valor: string) => void
  onDesfazer: () => void
  onSalvar: () => void
}

/** Bloco fixo (não editável), com cadeado: o final das mensagens com sufixo e as respostas de "não entendi". */
export const TextoTravado: React.FC<{ id?: string; titulo: string; texto: string; className?: string }> = ({ id, titulo, texto, className }) => (
  <div id={id} className={cn('rounded-lg border border-dashed border-slate-300 bg-slate-100 px-3 py-2', className)}>
    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
      <Lock className="size-3.5 shrink-0" aria-hidden="true" />
      {titulo}
    </p>
    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{texto}</p>
  </div>
)

/** Balão de WhatsApp com o texto final (mesmo visual da pré-visualização do alerta da equipe). */
const Previa: React.FC<{ titulo: string; texto: string; testId: string }> = ({ titulo, texto, testId }) => (
  <div className="space-y-1">
    <p className="text-xs font-semibold text-slate-600">{titulo}</p>
    <div className="rounded-xl bg-emerald-50 p-3">
      <p
        data-testid={testId}
        className="ml-auto w-fit max-w-md whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-emerald-200 px-4 py-2.5 text-sm text-slate-900 shadow-sm"
      >
        {texto}
      </p>
    </div>
  </div>
)

/**
 * Um texto editável da conversa com o doador: rótulo + quando é enviado, textarea com contador, final fixo travado
 * (se houver), avisos antecipados, prévia e as ações (restaurar padrão, desfazer, salvar). Estado fica no editor.
 */
export const MensagemCampo: React.FC<Props> = ({
  field, label, quando, modelo, max, rows = 3, valor, personalizado, dirty, salvo, saving, readOnly, error,
  onChange, onDesfazer, onSalvar,
}) => {
  const id = `mensagem-template-${field}`
  const descId = `${id}-desc`
  const sufixoId = `${id}-sufixo`
  const avisoId = `${id}-aviso`
  const avisos = avisosTexto(field, valor)
  const travado = readOnly || saving
  const describedBy = [descId, modelo.sufixoFixo ? sufixoId : '', avisos.length > 0 ? avisoId : ''].filter(Boolean).join(' ')
  const pertoDoLimite = valor.length >= max * 0.9

  return (
    <div data-campo={field} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-sm font-bold text-slate-800">{label}</label>
        <Badge variant={personalizado ? 'outline' : 'secondary'}>{personalizado ? 'Personalizado' : 'Texto padrão'}</Badge>
      </div>
      <div id={descId} className="space-y-0.5 text-xs text-slate-600">
        <p>{quando}</p>
        {modelo.nota && <p>{modelo.nota}</p>}
        {modelo.sufixoFixo && <p>Você edita só o início da mensagem; o sistema sempre completa com o final fixo abaixo. Não use links.</p>}
        <p>{modelo.vars.length > 0 ? `Variáveis permitidas: ${modelo.vars.map((v) => `{${v}}`).join(', ')}` : 'Sem variáveis'}</p>
      </div>
      <Textarea
        id={id}
        rows={rows}
        maxLength={max}
        value={valor}
        placeholder="Em branco: usa o texto padrão do sistema."
        disabled={travado}
        aria-describedby={describedBy}
        aria-invalid={!!error || undefined}
        onChange={(e) => onChange(e.target.value)}
        className={error ? 'border-red-400' : undefined}
      />
      {modelo.sufixoFixo && (
        <TextoTravado id={sufixoId} titulo="Final fixo, sempre enviado (não editável)" texto={modelo.sufixoFixo} />
      )}
      {avisos.length > 0 && (
        <div id={avisoId} aria-live="polite" className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {avisos.map((a) => (
            <p key={a} className="flex gap-1.5">
              <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              <span>{a}</span>
            </p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 text-xs">
          {error ? (
            <p role="alert" className="font-semibold text-red-700">{error}</p>
          ) : salvo && !dirty ? (
            <p className="flex items-center gap-1 font-semibold text-green-800">
              <Check className="size-3.5" aria-hidden="true" />
              Salvo
            </p>
          ) : (
            <span className={pertoDoLimite ? 'font-semibold text-amber-800' : 'text-slate-500'}>{valor.length}/{max}</span>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {valor === '' && !readOnly && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-[44px] sm:min-h-8"
              disabled={travado}
              aria-label={`Começar do padrão: ${label}`}
              onClick={() => onChange(modelo.padrao)}
            >
              Começar do padrão
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-[44px] sm:min-h-8"
            disabled={valor === '' || travado}
            aria-label={`Restaurar padrão: ${label}`}
            onClick={() => onChange('')}
          >
            Restaurar padrão
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-[44px] sm:min-h-8"
            disabled={!dirty || travado}
            aria-label={`Desfazer: ${label}`}
            onClick={onDesfazer}
          >
            Desfazer
          </Button>
          <Button
            type="button"
            size="sm"
            className="min-h-[44px] sm:min-h-8"
            loading={saving}
            disabled={!dirty || readOnly}
            aria-label={`Salvar: ${label}`}
            onClick={onSalvar}
          >
            Salvar
          </Button>
        </div>
      </div>
      <Previa titulo="Prévia (com dados de exemplo)" texto={previaMensagem(valor, modelo)} testId={`${id}-previa`} />
    </div>
  )
}
