import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ApiError } from '@/lib/apiClient'
import { estoqueService } from './estoqueService'

/**
 * Textos de WhatsApp aos doadores com o apiClient REAL e só o `fetch` simulado: confere as rotas/métodos que realmente vão
 * à rede (o editor mocka o service inteiro, então um erro de URL aqui não seria pego lá) e que o 403 chega como ApiError 403,
 * que é o que o editor usa para mostrar "sem acesso" sem botão de tentar de novo.
 */
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

let fetchMock: ReturnType<typeof vi.fn>
const ultima = () => fetchMock.mock.calls.at(-1) as [string, RequestInit | undefined]

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('estoqueService: textos de WhatsApp (fetch real)', () => {
  it('getMensagemModelo: GET /hemovida/mensagens/modelo e devolve o corpo', async () => {
    const modelo = { max: 1000, campos: {}, fixos: { REFORMULE_PERMANENCIA: 'x' } }
    fetchMock.mockResolvedValue(json(modelo))
    expect(await estoqueService.getMensagemModelo()).toEqual(modelo)
    const [url, init] = ultima()
    expect(url).toMatch(/\/api\/admin\/captacao\/hemovida\/mensagens\/modelo$/)
    expect(init?.method ?? 'GET').toBe('GET')
  })

  it('getMensagemTemplate: GET /hemovida/mensagens (sem /modelo)', async () => {
    fetchMock.mockResolvedValue(json({ convocacaoTexto: null }))
    await estoqueService.getMensagemTemplate()
    expect(ultima()[0]).toMatch(/\/api\/admin\/captacao\/hemovida\/mensagens$/)
  })

  it('patchMensagemTemplate: PATCH com só o campo enviado no corpo', async () => {
    fetchMock.mockResolvedValue(json({ permanenciaMantidaTexto: 'Que bom!' }))
    await estoqueService.patchMensagemTemplate({ permanenciaMantidaTexto: 'Que bom!' })
    const [url, init] = ultima()
    expect(url).toMatch(/\/api\/admin\/captacao\/hemovida\/mensagens$/)
    expect(init?.method).toBe('PATCH')
    expect(JSON.parse(String(init?.body))).toEqual({ permanenciaMantidaTexto: 'Que bom!' })
  })

  it('403 no /modelo vira ApiError com status 403', async () => {
    fetchMock.mockResolvedValue(json({ error: 'Sem permissão', code: 'FORBIDDEN' }, 403))
    const err = await estoqueService.getMensagemModelo().catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 403 })
  })

  it('422 no PATCH vira ApiError 422 com o código TEMPLATE_INVALIDO', async () => {
    fetchMock.mockResolvedValue(
      json({ error: 'Não use palavras de comando', code: 'TEMPLATE_INVALIDO', fields: { confirmaBloqueioTexto: 'x' } }, 422),
    )
    await expect(estoqueService.patchMensagemTemplate({ confirmaBloqueioTexto: 'SAIR' })).rejects.toMatchObject({
      status: 422,
      code: 'TEMPLATE_INVALIDO',
    })
  })
})
