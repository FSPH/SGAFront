import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError } from '@/lib/apiClient'
import { cn } from '@/lib/utils'
import { estoqueService } from '@/services/estoqueService'
import type { CampoMensagem, MensagemModelo, MensagemTemplate, MensagemTemplatePatch } from '@/services/estoqueService'
import { errorMessage } from '../captacaoLogic'
import { MensagemCampo, TextoTravado } from './MensagemCampo'
import { CAMPOS_MENSAGEM, TEMPLATE_VAZIO } from './mensagemTemplateLogic'

/** Rótulo e gatilho (em linguagem de quem opera a captação) de cada campo; padrões, variáveis e finais fixos vêm do /modelo. */
const CAMPO_UI: Record<CampoMensagem, { label: string; quando: string; rows: number }> = {
  convocacaoTexto: {
    label: 'Convocação por estoque crítico',
    quando: 'Primeira mensagem: enviada quando o doador é chamado para doar.',
    rows: 4,
  },
  respostaSimTexto: {
    label: 'Resposta ao SIM, com link de agendamento',
    quando: 'Enviada quando o doador quer doar e há link de agendamento disponível.',
    rows: 3,
  },
  respostaSimSemAgendaTexto: {
    label: 'Resposta ao SIM, quando a agenda desta convocação acabou',
    quando: 'Enviada quando o doador quer doar, mas a agenda desta convocação não está mais disponível.',
    rows: 3,
  },
  respostaNaoTexto: {
    label: 'Resposta ao NÃO',
    quando: 'Enviada quando o doador não quer doar agora. Termina com a pergunta se ele quer continuar recebendo convocações.',
    rows: 2,
  },
  permanenciaMantidaTexto: {
    label: 'Confirmação de que continua recebendo',
    quando: 'Enviada quando o doador responde que quer continuar recebendo convocações.',
    rows: 2,
  },
  confirmaBloqueioTexto: {
    label: 'Confirmação de que não será mais contactado',
    quando: 'Enviada quando o doador pede para não ser mais contactado, nesta pergunta ou mandando PARAR a qualquer momento.',
    rows: 2,
  },
}

type Draft = Record<CampoMensagem, string>

const toDraft = (t: MensagemTemplate): Draft =>
  Object.fromEntries(CAMPOS_MENSAGEM.map((c) => [c, t[c] ?? ''])) as Draft

/** Uma etapa da conversa (numerada), com o gatilho dela. */
const Etapa: React.FC<{ n: number; titulo: string; descricao: string; children: React.ReactNode }> = ({ n, titulo, descricao, children }) => {
  const tituloId = `mensagem-etapa-${n}`
  return (
    <section aria-labelledby={tituloId} className="space-y-4 rounded-xl border border-slate-200 p-4 sm:p-5">
      <div className="flex gap-3">
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-800 text-sm font-bold text-white">{n}</span>
        <div className="min-w-0 space-y-0.5">
          <h3 id={tituloId} className="text-[15px] font-extrabold text-slate-900">
            <span className="sr-only">Etapa {n}: </span>{titulo}
          </h3>
          <p className="text-[13px] text-slate-600">{descricao}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

/** Um caminho possível dentro da etapa (ex.: "Se responder SIM"); a cor da borda é só reforço, o título diz o caminho. */
const Caminho: React.FC<{ titulo: string; tom: 'sim' | 'nao'; children: React.ReactNode }> = ({ titulo, tom, children }) => (
  <div className={cn('space-y-4 border-l-4 pl-3 sm:pl-4', tom === 'sim' ? 'border-emerald-500' : 'border-amber-500')}>
    <h4 className="text-sm font-extrabold text-slate-800">{titulo}</h4>
    {children}
  </div>
)

/**
 * Textos de WhatsApp da conversa com o doador, organizados pelo fluxo: convocação → resposta (SIM/NÃO) → pergunta de
 * permanência (só para quem disse NÃO). Padrões, variáveis, finais fixos, textos de "não entendi" e o limite vêm do
 * GET /mensagens/modelo (nada disso é copiado no front). Cada campo salva sozinho e, no sucesso, só o rascunho dele é
 * atualizado (os rascunhos não salvos dos outros ficam como estão). Os avisos enquanto digita são antecipação; a validação
 * de verdade é a do servidor (422), que volta como erro no próprio campo.
 */
export const MensagemTemplateEditor: React.FC = () => {
  const [template, setTemplate] = useState<MensagemTemplate>(TEMPLATE_VAZIO)
  const [modelo, setModelo] = useState<MensagemModelo | null>(null)
  const [drafts, setDrafts] = useState<Draft>(() => toDraft(TEMPLATE_VAZIO))
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [semAcesso, setSemAcesso] = useState(false)
  const [saving, setSaving] = useState<Partial<Record<CampoMensagem, boolean>>>({})
  const [fieldError, setFieldError] = useState<Partial<Record<CampoMensagem, string>>>({})
  const [savedAt, setSavedAt] = useState<Partial<Record<CampoMensagem, Date>>>({})
  const [readOnlyMsg, setReadOnlyMsg] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    setSemAcesso(false)
    try {
      const [t, m] = await Promise.all([estoqueService.getMensagemTemplate(), estoqueService.getMensagemModelo()])
      setTemplate(t)
      setModelo(m)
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
    () => Object.fromEntries(CAMPOS_MENSAGEM.map((c) => [c, drafts[c].trim() !== (template[c] ?? '')])) as Record<CampoMensagem, boolean>,
    [drafts, template],
  )

  const limparErro = (field: CampoMensagem) =>
    setFieldError((prev) => { if (!(field in prev)) return prev; const n = { ...prev }; delete n[field]; return n })

  const alterar = (field: CampoMensagem, valor: string) => {
    setDrafts((prev) => ({ ...prev, [field]: valor }))
    limparErro(field)
  }

  const desfazer = (field: CampoMensagem) => {
    setDrafts((prev) => ({ ...prev, [field]: template[field] ?? '' }))
    limparErro(field)
  }

  const salvar = async (field: CampoMensagem) => {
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
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full" />)}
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

  if (loadError || !modelo) {
    return (
      <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
        <p>{loadError ?? 'Não foi possível carregar os textos de WhatsApp.'}</p>
        <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => void carregar()}>Tentar de novo</Button>
      </div>
    )
  }

  const campo = (field: CampoMensagem) => (
    <MensagemCampo
      field={field}
      label={CAMPO_UI[field].label}
      quando={CAMPO_UI[field].quando}
      rows={CAMPO_UI[field].rows}
      modelo={modelo.campos[field]}
      max={modelo.campos[field].max ?? modelo.max}
      valor={drafts[field]}
      personalizado={(template[field] ?? null) !== null}
      dirty={dirty[field]}
      salvo={!!savedAt[field]}
      saving={!!saving[field]}
      readOnly={!!readOnlyMsg}
      error={fieldError[field]}
      onChange={(v) => alterar(field, v)}
      onDesfazer={() => desfazer(field)}
      onSalvar={() => void salvar(field)}
    />
  )

  const naoEntendi = (texto: string | undefined) =>
    texto ? <TextoTravado titulo="Se a resposta não for entendida, o sistema pede para responder de novo (texto fixo)" texto={texto} /> : null

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">
        A conversa com o doador segue as etapas abaixo. Deixe um texto em branco para usar o padrão do sistema; as partes com cadeado são fixas.
      </p>

      {readOnlyMsg && (
        <div role="alert" className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{readOnlyMsg}</span>
        </div>
      )}

      <Etapa n={1} titulo="Convocação" descricao="O doador recebe o convite para doar e responde se quer ou não.">
        {campo('convocacaoTexto')}
      </Etapa>

      <Etapa n={2} titulo="Resposta à convocação" descricao="O que o sistema envia de acordo com a resposta do doador.">
        <Caminho tom="sim" titulo="Se responder SIM (quer doar)">
          {campo('respostaSimTexto')}
          {campo('respostaSimSemAgendaTexto')}
        </Caminho>
        <Caminho tom="nao" titulo="Se responder NÃO (não quer doar agora)">
          {campo('respostaNaoTexto')}
        </Caminho>
        {naoEntendi(modelo.fixos.REFORMULE)}
      </Etapa>

      <Etapa
        n={3}
        titulo="Pergunta: quer continuar recebendo convocações?"
        descricao="Só para quem respondeu NÃO na etapa 2. O doador responde de novo."
      >
        <Caminho tom="sim" titulo="Se responder SIM (quer continuar recebendo)">
          {campo('permanenciaMantidaTexto')}
        </Caminho>
        <Caminho tom="nao" titulo="Se responder NÃO (não quer mais ser contactado)">
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            O contato é bloqueado e deixa de receber convocações de todas as empresas.
          </p>
          {campo('confirmaBloqueioTexto')}
        </Caminho>
        {naoEntendi(modelo.fixos.REFORMULE_PERMANENCIA)}
      </Etapa>
    </div>
  )
}
