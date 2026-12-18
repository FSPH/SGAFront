import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/apiClient', () => ({ apiClient: vi.fn() }))

import { apiClient } from '@/lib/apiClient'
import { CONVOCACOES_PAGE_SIZE, hemovidaConvocacaoService } from './hemovidaConvocacaoService'

const api = vi.mocked(apiClient)
const BASE = '/api/admin/captacao/hemovida/convocacoes'

// `mockReset()`/`mockResolvedValue()` devolvem o próprio mock (encadeável); se o hook retornar isso, o
// Vitest o trata como teardown implícito e chama `api()` de novo sozinho depois do teste — daí as chaves.
beforeEach(() => { api.mockReset(); api.mockResolvedValue({}); })

describe('hemovidaConvocacaoService', () => {
  it('convocar: POST na rota admin com só tipo/modo/registros (nunca telefone ou texto)', async () => {
    api.mockResolvedValue({ id: 4, totalDestinatarios: 2 })
    expect(await hemovidaConvocacaoService.convocar({ tipoSanguineo: 'A+', modo: 'SELECIONADOS', registros: ['1', '2'] }))
      .toEqual({ id: 4, totalDestinatarios: 2 })
    const [url, init] = api.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(BASE)
    expect(init.method).toBe('POST')
    const body = JSON.parse(init.body as string)
    expect(body).toEqual({ tipoSanguineo: 'A+', modo: 'SELECIONADOS', registros: ['1', '2'] })
    expect(Object.keys(body)).not.toContain('telefone')
  })

  it('convocar TODOS não manda registros', async () => {
    await hemovidaConvocacaoService.convocar({ tipoSanguineo: 'O-', modo: 'TODOS' })
    expect(JSON.parse((api.mock.calls[0][1] as RequestInit).body as string)).toEqual({ tipoSanguineo: 'O-', modo: 'TODOS' })
  })

  it('listar: page base 0 e pageSize padrão na query', async () => {
    api.mockResolvedValue({ data: [], total: 0 })
    await hemovidaConvocacaoService.listar()
    expect(api).toHaveBeenLastCalledWith(`${BASE}?page=0&pageSize=${CONVOCACOES_PAGE_SIZE}`)
    await hemovidaConvocacaoService.listar(3, 5)
    expect(api).toHaveBeenLastCalledWith(`${BASE}?page=3&pageSize=5`)
  })

  it('detalhe: GET por id', async () => {
    api.mockResolvedValue({
      id: 9, tipoSanguineo: 'O-', situacaoEstoque: 'CRITICO', quantidadeEstoque: 3, modo: 'TODOS',
      totalDestinatarios: 2, createdAt: '2026-01-01T00:00:00.000Z',
      contadores: { PENDING: 1, SENDING: 0, SENT: 1, FAILED: 0 }, envios: [],
    })
    await hemovidaConvocacaoService.detalhe(9)
    expect(api).toHaveBeenLastCalledWith(`${BASE}/9`)
  })
})
