import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/apiClient', async (orig) => ({ ...(await orig<typeof import('@/lib/apiClient')>()), apiClient: vi.fn() }))

import { ApiError, apiClient } from '@/lib/apiClient'
import { CONVOCACOES_PAGE_SIZE, hemovidaConvocacaoService } from './hemovidaConvocacaoService'

const api = vi.mocked(apiClient)
const BASE = '/api/admin/captacao/hemovida/convocacoes'

// `mockReset()`/`mockResolvedValue()` devolvem o próprio mock (encadeável); se o hook retornar isso, o
// Vitest o trata como teardown implícito e chama `api()` de novo sozinho depois do teste — daí as chaves.
beforeEach(() => { api.mockReset(); api.mockResolvedValue({}); })

describe('hemovidaConvocacaoService', () => {
  it('convocar: POST na rota admin com só tipo/modo/registros/agenda (nunca telefone ou texto)', async () => {
    api.mockResolvedValue({ id: 4, totalDestinatarios: 2 })
    expect(await hemovidaConvocacaoService.convocar({ tipoSanguineo: 'A+', modo: 'SELECIONADOS', registros: ['1', '2'], agendaId: 3 }))
      .toEqual({ id: 4, totalDestinatarios: 2 })
    const [url, init] = api.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(BASE)
    expect(init.method).toBe('POST')
    const body = JSON.parse(init.body as string)
    expect(body).toEqual({ tipoSanguineo: 'A+', modo: 'SELECIONADOS', registros: ['1', '2'], agendaId: 3 })
    expect(Object.keys(body)).not.toContain('telefone')
  })

  it('convocar TODOS não manda registros (a agenda vai sempre)', async () => {
    await hemovidaConvocacaoService.convocar({ tipoSanguineo: 'O-', modo: 'TODOS', agendaId: 8 })
    expect(JSON.parse((api.mock.calls[0][1] as RequestInit).body as string)).toEqual({ tipoSanguineo: 'O-', modo: 'TODOS', agendaId: 8 })
  })

  it('convocar: o 422 AGENDA_INDISPONIVEL do back chega como ApiError com o campo agendaId', async () => {
    api.mockRejectedValue(new ApiError('A agenda escolhida não pode receber convocações agora', 422, 'AGENDA_INDISPONIVEL', { agendaId: 'Agenda inativa' }))
    await expect(hemovidaConvocacaoService.convocar({ tipoSanguineo: 'O-', modo: 'TODOS', agendaId: 8 }))
      .rejects.toMatchObject({ status: 422, code: 'AGENDA_INDISPONIVEL', fields: { agendaId: 'Agenda inativa' } })
  })

  it('listarAgendasConvocaveis: GET /agendas e devolve a lista de `data`', async () => {
    const agendas = [{ id: 3, slug: 'doacao', name: 'Doação Centro', unidade: 'Centro', campanha: { nome: 'Verão' } }]
    api.mockResolvedValue({ data: agendas })
    expect(await hemovidaConvocacaoService.listarAgendasConvocaveis()).toEqual(agendas)
    expect(api).toHaveBeenLastCalledWith(`${BASE}/agendas`)
  })

  it('listar: page base 0 e pageSize padrão na query', async () => {
    api.mockResolvedValue({ data: [], total: 0 })
    await hemovidaConvocacaoService.listar()
    expect(api).toHaveBeenLastCalledWith(`${BASE}?page=0&pageSize=${CONVOCACOES_PAGE_SIZE}`)
    await hemovidaConvocacaoService.listar(3, 5)
    expect(api).toHaveBeenLastCalledWith(`${BASE}?page=3&pageSize=5`)
  })

  const raw = {
    id: 9, tipoSanguineo: 'O-', situacaoEstoque: 'CRITICO', quantidadeEstoque: 3, modo: 'TODOS',
    totalDestinatarios: 4, createdAt: '2026-01-01T00:00:00.000Z', agenda: { id: 3, name: 'Doação Centro' },
    contadores: { PENDING: 1, SENDING: 1, SENT: 1, FAILED: 0, CANCELED: 1 },
    respostas: { AGUARDANDO_RESPOSTA: 0, CONFIRMADA: 1, RECUSADA: 0, BLOQUEADA: 0, EXPIRADA: 0, SUBSTITUIDA: 0 },
  }

  it('listar: adapta createdAt, soma SENDING em PENDING, mantém CANCELED, agenda e respostas', async () => {
    api.mockResolvedValue({ data: [raw], total: 1 })
    const { itens } = await hemovidaConvocacaoService.listar()
    expect(itens[0]).toMatchObject({
      id: 9, criadoEm: '2026-01-01T00:00:00.000Z', agenda: { id: 3, name: 'Doação Centro' },
      contadores: { PENDING: 2, SENT: 1, FAILED: 0, CANCELED: 1 },
      respostas: { CONFIRMADA: 1, AGUARDANDO_RESPOSTA: 0 },
    })
  })

  it('listar: convocação antiga (sem agenda/respostas/CANCELED) vira agenda null e contadores zerados', async () => {
    const antiga: Record<string, unknown> = { ...raw, contadores: { PENDING: 0, SENDING: 0, SENT: 2, FAILED: 0 } }
    delete antiga.agenda
    delete antiga.respostas
    api.mockResolvedValue({ data: [antiga], total: 1 })
    const [c] = (await hemovidaConvocacaoService.listar()).itens
    expect(c.agenda).toBeNull()
    expect(c.contadores.CANCELED).toBe(0)
    expect(c.respostas).toEqual({ AGUARDANDO_RESPOSTA: 0, CONFIRMADA: 0, RECUSADA: 0, BLOQUEADA: 0, EXPIRADA: 0, SUBSTITUIDA: 0 })
  })

  it('detalhe: GET por id; envios só com os campos da whitelist (tipo e estado da conversa, nunca texto)', async () => {
    api.mockResolvedValue({
      ...raw,
      template: 'CONVOCACAO_V1',
      envios: [
        { id: 1, registro: 'R1', tipo: 'CONVOCACAO', conversaEstado: 'CONFIRMADA', status: 'SENT', attempts: 1, lastError: null, sentAt: '2026-01-01T00:01:00.000Z', createdAt: '2026-01-01T00:00:00.000Z', texto: 'Olá' },
        { id: 2, registro: 'R1', tipo: 'RESPOSTA_SIM', conversaEstado: null, status: 'PENDING', attempts: 0, lastError: null, sentAt: null, createdAt: '2026-01-01T00:02:00.000Z' },
      ],
    })
    const d = await hemovidaConvocacaoService.detalhe(9)
    expect(api).toHaveBeenLastCalledWith(`${BASE}/9`)
    expect(d.convocacao.contadores.CANCELED).toBe(1)
    expect(d.envios).toEqual([
      { id: 1, registro: 'R1', tipo: 'CONVOCACAO', conversaEstado: 'CONFIRMADA', status: 'SENT', sentAt: '2026-01-01T00:01:00.000Z', lastError: null },
      { id: 2, registro: 'R1', tipo: 'RESPOSTA_SIM', conversaEstado: null, status: 'PENDING', sentAt: null, lastError: null },
    ])
  })
})
