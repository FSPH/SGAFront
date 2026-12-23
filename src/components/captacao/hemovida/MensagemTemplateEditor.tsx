import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError } from '@/lib/apiClient'
import { estoqueService } from '@/services/estoqueService'
import type { MensagemTemplate, MensagemTemplatePatch } from '@/services/estoqueService'
import { errorMessage } from '../captacaoLogic'

interface FieldConfig {
  field: keyof MensagemTemplate
  label: string
  vars: readonly string[]
  placeholder: string
  rows: number
  /** Orientação extra exibida abaixo do label (ligada ao textarea via aria-describedby). */
  aviso?: string
}

/** Espelha SUFIXO_RESPOSTA_NAO_FIXO do back (domain/convocacaoRespostaTexto.ts): sempre acrescentado ao preâmbulo, não editável. */
const PERGUNTA_PERMANENCIA_FIXA =
  'Você quer continuar recebendo nossas convocações? Responda SIM para continuar ou NÃO para parar de receber.'

const FIELDS: readonly FieldConfig[] = [
  {
    field: 'convocacaoTexto',
    label: 'Convocação por estoque crítico',
    vars: ['nome', 'tipo', 'hemocentro'],
    placeholder: 'Texto padrão do sistema (usa {nome}, {tipo} e {hemocentro}).',
    rows: 4,
  },
  {
    field: 'respostaSimTexto',
    label: 'Resposta ao "sim" (com o link de agendamento)',
    vars: ['link'],
    placeholder: 'Texto padrão do sistema (usa {link}).',
    rows: 3,
  },
  {
    field: 'respostaNaoTexto',
    label: 'Preâmbulo da resposta ao "não" (antes da pergunta de permanência)',
    vars: [],
    placeholder: 'Texto padrão do sistema: "Tudo bem, obrigado por responder."',
    rows: 3,
    aviso:
      `Você edita só o início da mensagem. O sistema sempre completa com a pergunta fixa: "${PERGUNTA_PERMANENCIA_FIXA}" (o NÃO bloqueia o contato). Não use links.`,
  },
]

const MAX = 1000

const VAZIO: MensagemTemplate = { convocacaoTexto: null, respostaSimTexto: null, respostaNaoTexto: null }

type Draft = Record<keyof MensagemTemplate, string>

const toDraft = (t: MensagemTemplate): Draft =>
  Object.fromEntries(FIELDS.map((f) => [f.field, t[f.field] ?? ''])) as Draft

/**
 * Edição dos textos de WhatsApp personalizados pela empresa (um campo por item de FIELDS: convocação,
 * resposta ao SIM com link e preâmbulo da resposta ao NÃO; a pergunta de permanência é fixa). Cada campo salva
 * sozinho e, no sucesso, só o rascunho dele é atualizado (os rascunhos não salvos dos outros campos ficam como estão);
 * a validação de conteúdo (variáveis, links) é do servidor e volta como erro no próprio campo.
 */
export const MensagemTemplateEditor: React.FC = () => {
  const [template, setTemplate] = useState<MensagemTemplate>(VAZIO)
  const [drafts, setDrafts] = useState<Draft>(() => toDraft(VAZIO))
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [semAcesso, setSemAcesso] = useState(false)
  const [saving, setSaving] = useState<Partial<Record<keyof MensagemTemplate, boolean>>>({})
  const [fieldError, setFieldError] = useState<Partial<Record<keyof MensagemTemplate, string>>>({})
  const [savedAt, setSavedAt] = useState<Partial<Record<keyof MensagemTemplate, Date>>>({})
  const [readOnlyMsg, setReadOnlyMsg] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    setSemAcesso(false)
    try {
      const t = await estoqueService.getMensagemTemplate()
      setTemplate(t)
      setDrafts(toDraft(t))
    } catch (e) {
      // 403: o perfil acessa a tela que hospeda o editor, mas não a permissão da Captação por trás da rota; tentar de novo não resolve.
      if (e instanceof ApiError && e.status === 403) setSemAcesso(true)
      else setLoadError(errorMessage(e, 'Não foi possível carregar os textos de WhatsApp.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void carregar() }, [carregar])

  const dirty = useMemo(
    () => Object.fromEntries(FIELDS.map((f) => [f.field, drafts[f.field].trim() !== (template[f.field] ?? '')])) as Record<keyof MensagemTemplate, boolean>,
    [drafts, template],
  )

  const alterar = (field: keyof MensagemTemplate, valor: string) => {
    setDrafts((prev) => ({ ...prev, [field]: valor }))
    setFieldError((prev) => { if (!(field in prev)) return prev; const n = { ...prev }; delete n[field]; return n })
  }

  const desfazer = (field: keyof MensagemTemplate) => {
    setDrafts((prev) => ({ ...prev, [field]: template[field] ?? '' }))
    setFieldError((prev) => { if (!(field in prev)) return prev; const n = { ...prev }; delete n[field]; return n })
  }

  const salvar = async (field: keyof MensagemTemplate) => {
    if (!dirty[field] || saving[field] || readOnlyMsg) return
    setSaving((s) => ({ ...s, [field]: true }))
    try {
      const valor = drafts[field].trim()
      const patch: MensagemTemplatePatch = { [field]: valor === '' ? null : valor }
      const atualizado = await estoqueService.patchMensagemTemplate(patch)
      setTemplate(atualizado)
      // só o campo salvo: sobrescrever todos apagaria o que foi digitado e ainda não salvo nos outros campos
      setDrafts((prev) => ({ ...prev, [field]: atualizado[field] ?? '' }))
      setSavedAt((s) => ({ ...s, [field]: new Date() }))
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        setReadOnlyMsg(e.message || 'Você não pode alterar estes textos.')
      } else {
        setFieldError((s) => ({ ...s, [field]: errorMessage(e, 'Não foi possível salvar.') }))
      }
    } finally {
      setSaving((s) => ({ ...s, [field]: false }))
    }
  }

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Carregando textos de WhatsApp" className="space-y-3">
        {FIELDS.map((f) => <Skeleton key={f.field} className="h-24 w-full" />)}
      </div>
    )
  }

  if (semAcesso) {
    return (
      <div role="alert" className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>Seu perfil não tem acesso aos textos de convocação da Captação.</span>
      </div>
    )
  }

  if (loadError) {
    return (
      <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
        <p>{loadError}</p>
        <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => void carregar()}>Tentar de novo</Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        Textos enviados pelo WhatsApp aos doadores. Deixe em branco para usar o texto padrão do sistema.
      </p>

      {readOnlyMsg && (
        <div role="alert" className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{readOnlyMsg}</span>
        </div>
      )}

      {FIELDS.map((f) => {
        const valor = drafts[f.field]
        const err = fieldError[f.field]
        const salvo = savedAt[f.field]
        const emAndamento = !!saving[f.field]
        const descId = `mensagem-template-${f.field}-desc`
        return (
          <div key={f.field} className="space-y-1.5">
            <label htmlFor={`mensagem-template-${f.field}`} className="block text-sm font-bold text-slate-800">
              {f.label}
            </label>
            <div id={descId} className="space-y-1 text-xs text-slate-500">
              {f.aviso && <p className="text-slate-600">{f.aviso}</p>}
              <p>{f.vars.length > 0 ? `Variáveis permitidas: ${f.vars.map((v) => `{${v}}`).join(', ')}` : 'Sem variáveis'}</p>
            </div>
            <Textarea
              id={`mensagem-template-${f.field}`}
              rows={f.rows}
              maxLength={MAX}
              value={valor}
              placeholder={f.placeholder}
              disabled={!!readOnlyMsg || emAndamento}
              aria-describedby={descId}
              aria-invalid={!!err || undefined}
              onChange={(e) => alterar(f.field, e.target.value)}
              className={err ? 'border-red-400' : undefined}
            />
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1 text-xs">
                {err ? (
                  <p role="alert" className="font-semibold text-red-700">{err}</p>
                ) : salvo && !dirty[f.field] ? (
                  <p className="flex items-center gap-1 font-semibold text-green-800">
                    <Check className="size-3.5" aria-hidden="true" />
                    Salvo
                  </p>
                ) : (
                  <span className="text-slate-400">{valor.length}/{MAX}</span>
                )}
              </div>
              <div className="flex shrink-0 gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!dirty[f.field] || emAndamento || !!readOnlyMsg}
                  onClick={() => desfazer(f.field)}
                >
                  Desfazer
                </Button>
                <Button
                  type="button"
                  size="sm"
                  loading={emAndamento}
                  disabled={!dirty[f.field] || !!readOnlyMsg}
                  onClick={() => void salvar(f.field)}
                >
                  Salvar
                </Button>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
