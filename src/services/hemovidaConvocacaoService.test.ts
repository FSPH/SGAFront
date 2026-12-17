import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/apiClient', () => ({ apiClient: vi.fn() }))

import { apiClient } from '@/lib/apiClient'
import { CONVOCACOES_PAGE_SIZE, hemovidaConvocacaoService } from './hemovidaConvocacaoService'

const api = vi.mocked(apiClient)
const BASE = '/api/admin/captacao/hemovida/convocacoes'

beforeEach(() => api.mockReset().mockResolvedValue({}))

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
    await hemovidaConvocacaoService.listar()
    expect(api).toHaveBeenLastCalledWith(`${BASE}?page=0&pageSize=${CONVOCACOES_PAGE_SIZE}`)
    await hemovidaConvocacaoService.listar(3, 5)
    expect(api).toHaveBeenLastCalledWith(`${BASE}?page=3&pageSize=5`)
  })

  it('detalhe: GET por id', async () => {
    await hemovidaConvocacaoService.detalhe(9)
    expect(api).toHaveBeenLastCalledWith(`${BASE}/9`)
  })
})
