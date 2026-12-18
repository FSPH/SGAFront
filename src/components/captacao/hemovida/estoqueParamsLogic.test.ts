import { describe, it, expect } from 'vitest'
import type { EstoqueParam } from '@/services/estoqueService'
import { diffLinha, humanizarErroServidor, labelTipo, ordenarParams, toRowValues, validarLinha } from './estoqueParamsLogic'

const p = (over: Partial<EstoqueParam> = {}): EstoqueParam => ({
  id_param: 1, grupoabo: 'A', fatorrh: 'P', estoque_min: 10,
  estoque_emergencia: 0.5, estoque_critico_min: 1, estoque_critico_max: 2,
  estoque_alerta_min: 2, estoque_alerta_max: 3, estoque_ideal: 4, ...over,
})

describe('estoqueParamsLogic', () => {
  it('rótulo do tipo normaliza P/N e usa o sinal de menos unicode', () => {
    expect(labelTipo(p())).toBe('A+')
    expect(labelTipo(p({ grupoabo: 'AB ', fatorrh: 'N' }))).toBe('AB−')
    expect(labelTipo(p({ fatorrh: '-' }))).toBe('A−')
  })

  it('ordena A+, A-, B+, B-, AB+, AB-, O+, O-', () => {
    const tipos = [['O', 'N'], ['AB', 'P'], ['A', 'N'], ['B', 'P'], ['A', 'P'], ['O', 'P'], ['AB', 'N'], ['B', 'N']]
    const lista = tipos.map(([g, r], i) => p({ id_param: i, grupoabo: g, fatorrh: r }))
    expect(ordenarParams(lista).map(labelTipo)).toEqual(['A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−'])
  })

  it('linha válida não tem erros', () => {
    expect(validarLinha(toRowValues(p()))).toEqual({})
  })

  it('ordem violada marca os dois campos do par', () => {
    const e = validarLinha({ ...toRowValues(p()), estoque_alerta_min: '5' })
    expect(e.estoque_alerta_min).toMatch(/Alerta mín \(5\) deve ser menor ou igual a Alerta máx/)
    expect(e.estoque_alerta_max).toBe(e.estoque_alerta_min)
    expect(e.estoque_critico_max).toBeUndefined()
  })

  it('vazio, negativo e mínimo fracionado são inválidos', () => {
    const e = validarLinha({ ...toRowValues(p()), estoque_ideal: '', estoque_emergencia: '-1', estoque_min: '2.5' })
    expect(e.estoque_ideal).toMatch(/obrigatório/)
    expect(e.estoque_emergencia).toMatch(/maior ou igual a 0/)
    expect(e.estoque_min).toMatch(/inteiro/)
  })

  it('diff envia só os campos alterados, como número', () => {
    expect(diffLinha(p(), toRowValues(p()))).toEqual({})
    expect(diffLinha(p(), { ...toRowValues(p()), estoque_ideal: '6.25' })).toEqual({ estoque_ideal: 6.25 })
  })

  it('troca nomes de coluna da mensagem do back pelos rótulos', () => {
    expect(humanizarErroServidor('estoque_alerta_min (3) deve ser menor ou igual a estoque_alerta_max (2)'))
      .toBe('Alerta mín (3) deve ser menor ou igual a Alerta máx (2)')
  })
})
