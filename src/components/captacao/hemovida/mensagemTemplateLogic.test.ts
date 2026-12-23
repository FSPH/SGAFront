import { describe, it, expect } from 'vitest'
import { avisosTexto, palavrasDeComando, previaMensagem } from './mensagemTemplateLogic'

describe('palavrasDeComando', () => {
  it('acha palavra inteira, com ou sem acento e em qualquer caixa, sem repetir', () => {
    expect(palavrasDeComando('Não, nao! Pode PARAR. stop')).toEqual(['NÃO', 'NAO', 'PARAR', 'STOP'])
    expect(palavrasDeComando('sim sim')).toEqual(['SIM'])
  })

  it('ignora a palavra dentro de outra (Simples, parecer, saída)', () => {
    expect(palavrasDeComando('Simples, parecer, saída, cancelado, assim')).toEqual([])
    expect(palavrasDeComando('Obrigado, Simone! Campanha nacional, uma parada, eles sairam, stopover')).toEqual([])
  })

  it('cada palavra de comando é achada sozinha em minúscula, MAIÚSCULA e Capitalizada; com acento (composto)', () => {
    for (const p of ['sim', 'nao', 'parar', 'pare', 'sair', 'cancelar', 'stop']) {
      for (const v of [p, p.toUpperCase(), p[0].toUpperCase() + p.slice(1)]) expect(palavrasDeComando(`Ok. ${v}.`), v).toEqual([v.toUpperCase()])
    }
    expect(palavrasDeComando('Ok, NÃO, Não, nÃo')).toEqual(['NÃO'])
    expect(palavrasDeComando('sím')).toEqual(['SÍM'])
  })

  it('acento decomposto (NFD) também é achado, como no back, e aparece composto', () => {
    expect(palavrasDeComando('na\u0303o')).toEqual(['NÃO'])
    expect(palavrasDeComando('Tudo bem, NA\u0303O se preocupe')).toEqual(['NÃO'])
  })

  it('mesmo vocabulário do back: S, N, NEGATIVO e NUNCA também são comando', () => {
    expect(palavrasDeComando('Responda s ou n')).toEqual(['S', 'N'])
    expect(palavrasDeComando('Nunca! Negativo.')).toEqual(['NUNCA', 'NEGATIVO'])
    // afirmativas fracas ficam de fora, como no back
    expect(palavrasDeComando('Pode contar, claro, ok, vamos, quero agradecer')).toEqual([])
  })

  it('largura cheia (NFKC) e formatação invisível (hífen suave) não escondem a palavra', () => {
    expect(palavrasDeComando('Obrigado. ＳＩＭ')).toEqual(['SIM'])
    expect(palavrasDeComando('Obrigado. SI\u00ADM')).toEqual(['SIM'])
  })
})

describe('avisosTexto', () => {
  it('link avisa em qualquer campo', () => {
    expect(avisosTexto('convocacaoTexto', 'Veja https://x.org')).toHaveLength(1)
    expect(avisosTexto('respostaNaoTexto', 'tel:123')).toHaveLength(1)
    expect(avisosTexto('convocacaoTexto', 'Olá {nome}')).toEqual([])
  })

  it('palavra de comando só avisa nos finais de permanência e de bloqueio', () => {
    expect(avisosTexto('permanenciaMantidaTexto', 'Mande SAIR')).toHaveLength(1)
    expect(avisosTexto('confirmaBloqueioTexto', 'Cancelar')).toHaveLength(1)
    expect(avisosTexto('respostaNaoTexto', 'Tudo bem, não tem problema')).toEqual([])
    expect(avisosTexto('convocacaoTexto', 'Responda SIM')).toEqual([])
  })

  it('quebras de linha demais (mais de 3, ou mais de 2 seguidas) avisam só nos preâmbulos com final fixo', () => {
    for (const campo of ['respostaNaoTexto', 'permanenciaMantidaTexto', 'confirmaBloqueioTexto'] as const) {
      expect(avisosTexto(campo, 'Oi\n\n\nTchau'), campo).toEqual([expect.stringMatching(/quebras de linha/)])
      expect(avisosTexto(campo, 'Oi\n \n\nTchau'), campo).toHaveLength(1)
      expect(avisosTexto(campo, 'a\nb\nc\nd\ne'), campo).toHaveLength(1)
      expect(avisosTexto(campo, 'a\nb\n\nc'), campo).toEqual([])
      expect(avisosTexto(campo, 'a\r\nb\r\n\r\nc'), campo).toEqual([])
    }
    expect(avisosTexto('convocacaoTexto', 'Oi\n\n\n\n\nTchau')).toEqual([])
    expect(avisosTexto('respostaSimTexto', 'Oi\n\n\n\n\n{link}')).toEqual([])
  })
})

describe('previaMensagem', () => {
  const comSufixo = { vars: [], padrao: 'Padrão.', sufixoFixo: 'Fixo.', nota: null }
  const semSufixo = { ...comSufixo, sufixoFixo: null }

  it('rascunho (sem bordas) ou padrão, mais o sufixo em nova linha quando houver', () => {
    expect(previaMensagem('  Meu texto ', comSufixo)).toBe('Meu texto\nFixo.')
    expect(previaMensagem('   ', comSufixo)).toBe('Padrão.\nFixo.')
    expect(previaMensagem('', semSufixo)).toBe('Padrão.')
    expect(previaMensagem('Oi', semSufixo)).toBe('Oi')
  })

  it('substitui {link} e {nome} por exemplos e mantém variável desconhecida literal', () => {
    expect(previaMensagem('Oi {nome}: {link} {tipo}', semSufixo)).toBe('Oi Maria: https://exemplo.gov.br/agendar/abc123 {tipo}')
    expect(previaMensagem('Oi {nome}', comSufixo)).toBe('Oi Maria\nFixo.')
  })
})

describe('avisosTexto: {link} no SIM', () => {
  it('avisa só em respostaSimTexto não vazio sem {link}', () => {
    expect(avisosTexto('respostaSimTexto', 'Venha doar')).toHaveLength(1)
    expect(avisosTexto('respostaSimTexto', '')).toEqual([])
    expect(avisosTexto('respostaSimTexto', 'Veja {link}')).toEqual([])
    expect(avisosTexto('respostaSimSemAgendaTexto', 'Venha doar')).toEqual([])
  })
})
