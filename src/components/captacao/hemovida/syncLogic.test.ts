import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/apiClient'
import type { HemovidaSyncStatus } from '@/shared/hemovida'
import { avisoSync, mensagemSyncErro, mensagemSyncFim } from './syncLogic'

const sync = (over: Partial<HemovidaSyncStatus> = {}): HemovidaSyncStatus => ({
  atualizadoEm: '2026-12-21T10:00:00.000Z', defasagemSegundos: 60, desatualizado: false, convocacaoBloqueada: false,
  emAndamento: false, ultimoStatus: 'SUCESSO', ultimoErroCodigo: null, totalDoadores: 10, syncManualDisponivelEm: null, ...over,
})

describe('avisoSync', () => {
  it('sem status ou atualizado: sem aviso', () => {
    expect(avisoSync(null)).toBeNull()
    expect(avisoSync(undefined)).toBeNull()
    expect(avisoSync(sync())).toBeNull()
  })

  it('desatualizado: cita a data da última cópia; não grave enquanto a convocação ainda está liberada', () => {
    const a = avisoSync(sync({ desatualizado: true }))!
    expect(a.titulo).toMatch(/possivelmente desatualizados/)
    expect(a.detalhe).toMatch(/última atualização com o Hemovida foi em \d{2}\/12\/2026/)
    expect(a.grave).toBe(false)
  })

  it('bloqueado: grave e explica o bloqueio da convocação; nunca sincronizou tem título próprio', () => {
    const a = avisoSync(sync({ desatualizado: true, convocacaoBloqueada: true }))!
    expect(a.grave).toBe(true)
    expect(a.detalhe).toMatch(/bloqueado/)
    const nunca = avisoSync(sync({ atualizadoEm: null, desatualizado: true, convocacaoBloqueada: true }))!
    expect(nunca.titulo).toBe('Base de doadores ainda não sincronizada')
    expect(nunca.detalhe).toMatch(/ainda não foi copiada/)
  })
})

describe('mensagemSyncErro / mensagemSyncFim', () => {
  it('409 => em andamento; 429 => aguarde N min (Retry-After); outro => genérico', () => {
    expect(mensagemSyncErro(new ApiError('x', 409, 'SYNC_EM_ANDAMENTO'))).toEqual({ texto: expect.stringMatching(/em andamento/), emAndamento: true })
    expect(mensagemSyncErro(new ApiError('x', 429, 'SYNC_COOLDOWN', undefined, 130)).texto).toMatch(/em 3 min/)
    expect(mensagemSyncErro(new ApiError('x', 429, 'SYNC_COOLDOWN')).texto).toMatch(/em instantes/)
    expect(mensagemSyncErro(new Error('rede'))).toEqual({ texto: expect.stringMatching(/Não foi possível/), emAndamento: false })
  })

  it('fim: sucesso ou falha (mostra a última cópia)', () => {
    expect(mensagemSyncFim(sync())).toEqual({ texto: 'Base de doadores atualizada.', erro: false })
    expect(mensagemSyncFim(sync({ ultimoStatus: 'FALHA' })).erro).toBe(true)
  })
})
