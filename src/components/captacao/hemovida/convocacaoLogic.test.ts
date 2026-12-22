import { describe, it, expect } from 'vitest'
import { ApiError } from '@/lib/apiClient'
import type { HemovidaDoador } from '@/shared/hemovida'
import {
  agendaIndisponivelErro, avisoConviteAntecipado, filtrarPorNome, isWhatsAppDesabilitado, mascararTelefone, normalizarTipo, resumoConvocacao, resumoRespostas,
  semDestinatarioMensagem, separarElegiveis, tiposCompativeis,
} from './convocacaoLogic'

const d = (over: Partial<HemovidaDoador>): HemovidaDoador => ({
  registro: '1', nome: 'Ana', documento: '', idade: 30, tipoSanguineo: 'A+', doacoes: 1, doacoes365: 1,
  ultimaDoacao: null, proximaDoacao: null, diasParaRetorno: null, situacao: 'INTERVALO CUMPRIDO',
  telefoneOriginal: '', telefoneNumero: '', telefoneFormatado: '', telefoneStatus: 'ok', telefoneMotivo: '',
  whatsapp: '5511999999980', contatado: false, contatadoEm: null, ...over,
})

describe('convocacaoLogic', () => {
  it('normaliza tipo (espaços, sinal de menos unicode, caixa)', () => {
    expect(normalizarTipo(' ab− ')).toBe('AB-')
  })

  it('tipos compatíveis começam pelo próprio tipo; O- só recebe O-', () => {
    expect(tiposCompativeis('A+')).toEqual(['A+', 'A-', 'O+', 'O-'])
    expect(tiposCompativeis('O−')).toEqual(['O-'])
    expect(tiposCompativeis('X')).toEqual(['X'])
  })

  // Espelho do mapa do back (SGABack/src/modules/captacao/domain/hemovidaConvocacao.ts): a estimativa da tela
  // precisa bater com quem o back de fato convoca no modo TODOS.
  it.each([
    ['A+', ['A+', 'A-', 'O+', 'O-']],
    ['A-', ['A-', 'O-']],
    ['B+', ['B+', 'B-', 'O+', 'O-']],
    ['B-', ['B-', 'O-']],
    ['AB+', ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']],
    ['AB-', ['A-', 'B-', 'AB-', 'O-']],
    ['O+', ['O+', 'O-']],
    ['O-', ['O-']],
  ])('mapa de compatibilidade igual ao do back: %s', (tipo, esperado) => {
    const r = tiposCompativeis(tipo)
    expect([...r].sort()).toEqual([...esperado].sort())
    expect(r[0]).toBe(tipo)
    expect(new Set(r).size).toBe(r.length)
  })

  it('O- entra para qualquer tipo; AB+ aceita todos; Rh- nunca recebe Rh+', () => {
    for (const t of ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']) expect(tiposCompativeis(t)).toContain('O-')
    expect(tiposCompativeis('AB+')).toHaveLength(8)
    for (const t of ['A-', 'B-', 'AB-', 'O-']) expect(tiposCompativeis(t).some((x) => x.endsWith('+'))).toBe(false)
  })

  it('separarElegiveis: lista vazia e whatsapp nulo', () => {
    expect(separarElegiveis([])).toEqual({ elegiveis: [], semWhatsApp: 0 })
    expect(separarElegiveis([d({ whatsapp: null as unknown as string })]).semWhatsApp).toBe(1)
    // inapto sem WhatsApp não conta como "sem WhatsApp" (nem seria convocado)
    expect(separarElegiveis([d({ situacao: 'PROXIMO DO RETORNO', whatsapp: '' })]).semWhatsApp).toBe(0)
  })

  it('resumo: nada a chamar e sem ignorados', () => {
    expect(resumoConvocacao('SELECIONADOS', { elegiveis: 0, semWhatsApp: 0, selecionados: 0 })).toEqual({ chamados: 0, ignorados: [] })
    expect(resumoConvocacao('SELECIONADOS', { elegiveis: 3, semWhatsApp: 0, selecionados: 3 }).ignorados).toEqual([])
  })

  it('mascara o telefone mostrando só os 4 últimos dígitos', () => {
    expect(mascararTelefone('+55 (11) 99999-9980')).toBe('••••9980')
    expect(mascararTelefone('12')).toBe('••••')
    expect(mascararTelefone(null)).toBe('••••')
  })

  it('separa elegíveis (cumprido + WhatsApp) e conta os sem WhatsApp', () => {
    const r = separarElegiveis([
      d({ registro: '1' }),
      d({ registro: '2', whatsapp: '' }),
      d({ registro: '3', situacao: 'AGUARDANDO INTERVALO' }),
    ])
    expect(r.elegiveis.map((x) => x.registro)).toEqual(['1'])
    expect(r.semWhatsApp).toBe(1)
  })

  it('busca por nome ignora acento e caixa', () => {
    expect(filtrarPorNome([d({ nome: 'José Antônio' }), d({ nome: 'Maria' })], 'jose ANTO')).toHaveLength(1)
    expect(filtrarPorNome([d({})], '  ')).toHaveLength(1)
  })

  it('resumo: TODOS chama os elegíveis; SELECIONADOS lista os não selecionados como ignorados', () => {
    expect(resumoConvocacao('TODOS', { elegiveis: 10, semWhatsApp: 2, selecionados: 0 })).toEqual({
      chamados: 10, ignorados: [{ motivo: 'sem WhatsApp válido no cadastro', quantidade: 2 }],
    })
    expect(resumoConvocacao('SELECIONADOS', { elegiveis: 10, semWhatsApp: 0, selecionados: 3 })).toEqual({
      chamados: 3, ignorados: [{ motivo: 'elegíveis não selecionados', quantidade: 7 }],
    })
  })

  it('WhatsApp desabilitado: código dedicado ou 503; erro de rede não', () => {
    expect(isWhatsAppDesabilitado(new ApiError('x', 409, 'WHATSAPP_DISABLED'))).toBe(true)
    expect(isWhatsAppDesabilitado(new ApiError('x', 503))).toBe(true)
    expect(isWhatsAppDesabilitado(new ApiError('x', 500))).toBe(false)
    expect(isWhatsAppDesabilitado(new Error('rede'))).toBe(false)
  })

  it('resumo: bloqueados aparecem como ignorados (pediram para não receber mensagens)', () => {
    expect(resumoConvocacao('TODOS', { elegiveis: 5, semWhatsApp: 0, selecionados: 0, bloqueados: 2 }).ignorados)
      .toEqual([{ motivo: 'pediram para não receber mensagens', quantidade: 2 }])
    expect(resumoConvocacao('TODOS', { elegiveis: 5, semWhatsApp: 0, selecionados: 0, bloqueados: 0 }).ignorados).toEqual([])
  })

  it('agendaIndisponivelErro: mensagem do campo agendaId, senão a geral; outros erros => null', () => {
    expect(agendaIndisponivelErro(new ApiError('geral', 422, 'AGENDA_INDISPONIVEL', { agendaId: 'Agenda inativa' }))).toBe('Agenda inativa')
    expect(agendaIndisponivelErro(new ApiError('geral', 422, 'AGENDA_INDISPONIVEL'))).toBe('geral')
    expect(agendaIndisponivelErro(new ApiError('', 422, 'AGENDA_INDISPONIVEL'))).toMatch(/não pode receber convocações/)
    expect(agendaIndisponivelErro(new ApiError('x', 422, 'SEM_DESTINATARIOS'))).toBeNull()
    expect(agendaIndisponivelErro(new Error('rede'))).toBeNull()
  })

  it('resumoRespostas: só estados com conversa, na ordem confirmou → recusou → bloqueou → aguardando → expirou → substituída', () => {
    const zero = { AGUARDANDO_RESPOSTA: 0, CONFIRMADA: 0, RECUSADA: 0, BLOQUEADA: 0, EXPIRADA: 0, SUBSTITUIDA: 0 }
    expect(resumoRespostas(zero)).toEqual([])
    expect(resumoRespostas({ ...zero, BLOQUEADA: 1, CONFIRMADA: 12, RECUSADA: 3 }).map((i) => i.texto))
      .toEqual(['12 confirmaram', '3 recusaram', '1 bloqueou'])
    expect(resumoRespostas({ AGUARDANDO_RESPOSTA: 2, CONFIRMADA: 1, RECUSADA: 1, BLOQUEADA: 2, EXPIRADA: 1, SUBSTITUIDA: 2 }).map((i) => i.texto))
      .toEqual(['1 confirmou', '1 recusou', '2 bloquearam', '2 aguardando', '1 expirou', '2 substituídas'])
  })
})

describe('semDestinatarioMensagem', () => {
  const erro = (body: unknown, code = 'SEM_DESTINATARIOS') => new ApiError('Nenhum doador elegível', 422, code, undefined, undefined, body)

  it.each([
    ['COOLDOWN', '1 doador recebeu uma convocação recentemente (aguarde o intervalo entre convocações)'],
    ['BLOQUEADO', '1 doador pediu para não receber mais mensagens'],
    ['SEM_WHATSAPP', '1 doador está sem WhatsApp válido no cadastro'],
    ['NAO_ENCONTRADO', '1 doador não foi encontrado na base de doadores (atualize a lista)'],
  ])('%s (1 doador): texto específico no singular', (motivo, texto) => {
    expect(semDestinatarioMensagem(erro({ ignoradosPorMotivo: { [motivo]: 1 } }))).toBe(`Nenhuma mensagem foi agendada: ${texto}.`)
  })

  it('vários motivos: plural e na ordem fixa (cooldown, bloqueio, sem WhatsApp, fora da base)', () => {
    expect(semDestinatarioMensagem(erro({ ignoradosPorMotivo: { SEM_WHATSAPP: 3, COOLDOWN: 2 } }))).toBe(
      'Nenhuma mensagem foi agendada: 2 doadores receberam uma convocação recentemente (aguarde o intervalo entre convocações); '
      + '3 doadores estão sem WhatsApp válido no cadastro.',
    )
  })

  it.each([
    ['sem corpo', undefined],
    ['sem motivos', { ignoradosPorMotivo: {} }],
    ['só motivos sem texto próprio', { ignoradosPorMotivo: { NAO_APTO: 2, TIPO_INCOMPATIVEL: 1 } }],
    ['contagem inválida', { ignoradosPorMotivo: { COOLDOWN: 'x' } }],
  ])('%s: texto geral', (_l, body) => {
    expect(semDestinatarioMensagem(erro(body))).toBe('Nenhum doador elegível para esta convocação. Nenhuma mensagem foi agendada.')
  })

  it('outro código ou erro que não é da API => null', () => {
    expect(semDestinatarioMensagem(erro({ ignoradosPorMotivo: { COOLDOWN: 1 } }, 'DEMO_MODE'))).toBeNull()
    expect(semDestinatarioMensagem(new Error('x'))).toBeNull()
  })
})

describe('avisoConviteAntecipado', () => {
  it('doador apto => null', () => {
    expect(avisoConviteAntecipado({ situacao: 'INTERVALO CUMPRIDO', proximaDoacao: '2026-01-01' })).toBeNull()
  })

  it.each(['PROXIMO DO RETORNO', 'AGUARDANDO INTERVALO'] as const)('%s com data: informa a partir de quando pode doar', (situacao) => {
    expect(avisoConviteAntecipado({ situacao, proximaDoacao: '2027-01-05' })).toContain('pode doar a partir de 05/01/2027')
  })

  it.each([null, 'lixo'])('sem data utilizável (%s): texto genérico', (proximaDoacao) => {
    const aviso = avisoConviteAntecipado({ situacao: 'AGUARDANDO INTERVALO', proximaDoacao })
    expect(aviso).toBe('Este doador ainda não cumpriu o intervalo entre doações. O convite vai como antecipado.')
  })
})
