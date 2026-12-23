import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ApiError } from '@/lib/apiClient'
import type { MensagemModelo, MensagemTemplate } from '@/services/estoqueService'

const svc = vi.hoisted(() => ({ getMensagemTemplate: vi.fn(), getMensagemModelo: vi.fn(), patchMensagemTemplate: vi.fn() }))
vi.mock('@/services/estoqueService', async (orig) => ({
  ...(await orig<typeof import('@/services/estoqueService')>()),
  estoqueService: svc,
}))

import { MensagemTemplateEditor } from './MensagemTemplateEditor'

afterEach(cleanup)

// Textos de propósito diferentes dos reais do back: o editor tem que exibir o que o /modelo manda, não uma cópia local.
const SUFIXO_NAO = 'Quer continuar recebendo? [sufixo-nao]'
const SUFIXO_MANTIDA = 'Para sair, mande PARAR. [sufixo-mantida]'
const SUFIXO_BLOQUEIO = 'Você não receberá mais mensagens. [sufixo-bloqueio]'
const MODELO: MensagemModelo = {
  max: 500,
  campos: {
    convocacaoTexto: { vars: ['nome', 'tipo', 'hemocentro'], padrao: 'Olá {nome}, precisamos de {tipo}. [padrao-conv]', sufixoFixo: null, nota: null },
    respostaSimTexto: { vars: ['link'], padrao: 'Agende aqui: {link} [padrao-sim]', sufixoFixo: null, nota: 'Só vale quando há link configurado. [nota-sim]' },
    respostaSimSemAgendaTexto: { vars: ['link'], padrao: 'Escolha outra agenda: {link} [padrao-sim-sem]', sufixoFixo: null, nota: 'Usado sem vitrine. [nota-sem]' },
    respostaNaoTexto: { vars: [], max: 200, padrao: 'Tudo bem. [padrao-nao]', sufixoFixo: SUFIXO_NAO, nota: null },
    permanenciaMantidaTexto: { vars: [], max: 200, padrao: 'Que bom! [padrao-mantida]', sufixoFixo: SUFIXO_MANTIDA, nota: null },
    confirmaBloqueioTexto: { vars: [], max: 200, padrao: 'Entendido. [padrao-bloqueio]', sufixoFixo: SUFIXO_BLOQUEIO, nota: null },
  },
  fixos: { REFORMULE: 'Não entendi, responda SIM ou NÃO. [reformule]', REFORMULE_PERMANENCIA: 'Não entendi a permanência. [reformule-perm]' },
}
const VAZIO: MensagemTemplate = {
  convocacaoTexto: null, respostaSimTexto: null, respostaSimSemAgendaTexto: null,
  respostaNaoTexto: null, permanenciaMantidaTexto: null, confirmaBloqueioTexto: null,
}
const tpl = (over: Partial<MensagemTemplate> = {}): MensagemTemplate => ({ ...VAZIO, ...over })

const L = {
  conv: 'Convocação por estoque crítico',
  sim: 'Resposta ao SIM, com link de agendamento',
  simSem: 'Resposta ao SIM, quando a agenda desta convocação acabou',
  nao: 'Resposta ao NÃO',
  mantida: 'Confirmação de que continua recebendo',
  bloqueio: 'Confirmação de que não será mais contactado',
} as const
const TODOS = Object.values(L)

const campo = (label: string) => screen.getByLabelText(label) as HTMLTextAreaElement
/** Bloco do campo (textarea, final fixo, avisos, status, ações e prévia). */
const grupo = (label: string) => campo(label).closest('[data-campo]') as HTMLElement
const botao = (label: string, nome: 'Salvar' | 'Desfazer' | 'Restaurar padrão') =>
  screen.getByRole('button', { name: `${nome}: ${label}` }) as HTMLButtonElement
const previa = (label: string) => within(grupo(label)).queryByTestId(`${campo(label).id}-previa`)
const carregado = () => screen.findByLabelText(L.conv)

beforeEach(() => {
  svc.getMensagemTemplate.mockReset().mockResolvedValue(tpl())
  svc.getMensagemModelo.mockReset().mockResolvedValue(MODELO)
  svc.patchMensagemTemplate.mockReset()
})

describe('MensagemTemplateEditor: carga', () => {
  it('mostra skeleton, busca template e modelo em paralelo e depois os seis campos vazios', async () => {
    let soltar!: (m: MensagemModelo) => void
    svc.getMensagemModelo.mockReturnValueOnce(new Promise((r) => { soltar = r }))
    render(<MensagemTemplateEditor />)
    expect(screen.getByLabelText('Carregando textos de WhatsApp')).toBeInTheDocument()
    // os dois GETs saem juntos, sem esperar um pelo outro
    expect(svc.getMensagemTemplate).toHaveBeenCalledTimes(1)
    expect(svc.getMensagemModelo).toHaveBeenCalledTimes(1)
    soltar(MODELO)
    await carregado()
    for (const l of TODOS) expect(campo(l).value).toBe('')
  })

  it('preenche os campos com os textos customizados existentes e marca Personalizado x Texto padrão', async () => {
    svc.getMensagemTemplate.mockResolvedValue(tpl({ convocacaoTexto: 'Fala {nome}!', respostaSimSemAgendaTexto: 'Sem vaga', confirmaBloqueioTexto: 'Ok, parei' }))
    render(<MensagemTemplateEditor />)
    await carregado()
    expect(campo(L.conv).value).toBe('Fala {nome}!')
    expect(campo(L.simSem).value).toBe('Sem vaga')
    expect(campo(L.bloqueio).value).toBe('Ok, parei')
    expect(within(grupo(L.conv)).getByText('Personalizado')).toBeInTheDocument()
    expect(within(grupo(L.sim)).getByText('Texto padrão')).toBeInTheDocument()
  })

  it('usa o limite do /modelo no maxLength e no contador: o do campo, se vier, senão o geral', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    for (const l of [L.conv, L.sim, L.simSem]) expect(campo(l)).toHaveAttribute('maxLength', '500')
    for (const l of [L.nao, L.mantida, L.bloqueio]) expect(campo(l)).toHaveAttribute('maxLength', '200')
    fireEvent.change(campo(L.conv), { target: { value: 'abc' } })
    expect(within(grupo(L.conv)).getByText('3/500')).toBeInTheDocument()
    fireEvent.change(campo(L.nao), { target: { value: 'abc' } })
    expect(within(grupo(L.nao)).getByText('3/200')).toBeInTheDocument()
  })

  it('erro de carga (em qualquer um dos GETs) mostra mensagem e permite tentar de novo', async () => {
    svc.getMensagemModelo.mockRejectedValueOnce(new Error('falhou'))
    render(<MensagemTemplateEditor />)
    expect(await screen.findByRole('alert')).toHaveTextContent('falhou')
    expect(screen.queryByLabelText(L.conv)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await carregado()
    expect(svc.getMensagemTemplate).toHaveBeenCalledTimes(2)
    expect(svc.getMensagemModelo).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['template', () => svc.getMensagemTemplate],
    ['modelo', () => svc.getMensagemModelo],
  ])('403 no GET do %s mostra aviso de acesso, sem "Tentar de novo" e sem os campos', async (_nome, fn) => {
    fn().mockRejectedValueOnce(new ApiError('Sem permissão', 403, 'FORBIDDEN'))
    render(<MensagemTemplateEditor />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Seu perfil não tem acesso aos textos de convocação da Captação.')
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
    expect(screen.queryByLabelText(L.conv)).toBeNull()
    expect(svc.getMensagemTemplate).toHaveBeenCalledTimes(1)
  })
})

describe('MensagemTemplateEditor: estrutura pelo fluxo da conversa', () => {
  it('três etapas na ordem da conversa, com os campos em cada uma', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    const etapas = screen.getAllByRole('region')
    expect(etapas.map((e) => e.getAttribute('aria-labelledby') && document.getElementById(e.getAttribute('aria-labelledby')!)!.textContent)).toEqual([
      'Etapa 1: Convocação',
      'Etapa 2: Resposta à convocação',
      'Etapa 3: Pergunta: quer continuar recebendo convocações?',
    ])
    const [e1, e2, e3] = etapas
    expect(within(e1).getByLabelText(L.conv)).toBeInTheDocument()
    for (const l of [L.sim, L.simSem, L.nao]) expect(within(e2).getByLabelText(l)).toBeInTheDocument()
    for (const l of [L.mantida, L.bloqueio]) expect(within(e3).getByLabelText(l)).toBeInTheDocument()
    expect(within(e2).getByText('Se responder SIM (quer doar)')).toBeInTheDocument()
    expect(within(e2).getByText('Se responder NÃO (não quer doar agora)')).toBeInTheDocument()
    expect(within(e3).getByText('Se responder SIM (quer continuar recebendo)')).toBeInTheDocument()
    expect(within(e3).getByText('Se responder NÃO (não quer mais ser contactado)')).toBeInTheDocument()
    expect(within(e3).getByText(/bloqueado e deixa de receber convocações de todas as empresas/)).toBeInTheDocument()
  })

  it('cada um dos seis campos do contrato aparece exatamente uma vez, na ordem da conversa (nenhum faltando ou duplicado)', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    const campos = [...document.querySelectorAll('[data-campo]')].map((el) => el.getAttribute('data-campo'))
    expect(campos).toEqual(Object.keys(VAZIO))
    for (const l of TODOS) expect(screen.getAllByLabelText(l)).toHaveLength(1)
    // cada textarea tem o id do seu campo (o rótulo aponta para o campo certo, não para um vizinho)
    expect(TODOS.map((l) => campo(l).id)).toEqual(Object.keys(VAZIO).map((c) => `mensagem-template-${c}`))
  })

  it('os textos fixos de "não entendi" vêm do /modelo e ficam na etapa certa, sem campo editável', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    const [, e2, e3] = screen.getAllByRole('region')
    expect(within(e2).getByText(MODELO.fixos.REFORMULE!)).toBeInTheDocument()
    expect(within(e3).getByText(MODELO.fixos.REFORMULE_PERMANENCIA!)).toBeInTheDocument()
    expect(screen.getAllByRole('textbox')).toHaveLength(6)
  })

  it('sem os fixos no /modelo, não mostra o bloco de "não entendi"', async () => {
    svc.getMensagemModelo.mockResolvedValue({ ...MODELO, fixos: {} })
    render(<MensagemTemplateEditor />)
    await carregado()
    expect(screen.queryByText(/Se a resposta não for entendida/)).toBeNull()
  })

  it('a nota do /modelo e as variáveis compõem a descrição acessível; "Sem variáveis" quando a lista é vazia', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    expect(campo(L.sim)).toHaveAccessibleDescription(expect.stringContaining('Só vale quando há link configurado. [nota-sim]'))
    expect(campo(L.sim)).toHaveAccessibleDescription(expect.stringContaining('Variáveis permitidas: {link}'))
    expect(campo(L.simSem)).toHaveAccessibleDescription(expect.stringContaining('Usado sem vitrine. [nota-sem]'))
    expect(campo(L.simSem)).toHaveAccessibleDescription(expect.stringContaining('Variáveis permitidas: {link}'))
    expect(campo(L.nao)).toHaveAccessibleDescription(expect.stringContaining('Sem variáveis'))
    expect(campo(L.conv)).toHaveAccessibleDescription(expect.stringContaining('Variáveis permitidas: {nome}, {tipo}, {hemocentro}'))
    expect(campo(L.conv)).not.toHaveAccessibleDescription(expect.stringContaining('Sem variáveis'))
    const ids = TODOS.map((l) => campo(l).getAttribute('aria-describedby'))
    expect(new Set(ids).size).toBe(6)
  })

  it('campos com final fixo: o sufixo do /modelo aparece travado e entra na descrição acessível só deles', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    for (const [l, sufixo] of [[L.nao, SUFIXO_NAO], [L.mantida, SUFIXO_MANTIDA], [L.bloqueio, SUFIXO_BLOQUEIO]] as const) {
      expect(campo(l)).toHaveAccessibleDescription(expect.stringContaining(sufixo))
      expect(campo(l)).toHaveAccessibleDescription(expect.stringContaining('o sistema sempre completa com o final fixo'))
      expect(within(grupo(l)).getByText('Final fixo, sempre enviado (não editável)')).toBeInTheDocument()
    }
    for (const l of [L.conv, L.sim, L.simSem]) {
      expect(within(grupo(l)).queryByText('Final fixo, sempre enviado (não editável)')).toBeNull()
      expect(campo(l)).not.toHaveAccessibleDescription(expect.stringContaining('final fixo'))
    }
  })
})

describe('MensagemTemplateEditor: prévia', () => {
  it('com final fixo: prévia = padrão + sufixo em branco, e rascunho (sem bordas) + sufixo ao digitar', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    expect(previa(L.nao)!.textContent).toBe(`Tudo bem. [padrao-nao]\n${SUFIXO_NAO}`)
    fireEvent.change(campo(L.nao), { target: { value: '  Sem problema!  ' } })
    expect(previa(L.nao)!.textContent).toBe(`Sem problema!\n${SUFIXO_NAO}`)
    fireEvent.change(campo(L.bloqueio), { target: { value: 'Ok.' } })
    expect(previa(L.bloqueio)!.textContent).toBe(`Ok.\n${SUFIXO_BLOQUEIO}`)
  })

  it('sem final fixo: prévia com exemplos em branco e também com texto personalizado (variável desconhecida fica literal)', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    expect(previa(L.conv)).toHaveTextContent('Olá Maria, precisamos de {tipo}. [padrao-conv]')
    expect(previa(L.sim)).toHaveTextContent('Agende aqui: https://exemplo.gov.br/agendar/abc123 [padrao-sim]')
    expect(within(grupo(L.conv)).getByText('Prévia (com dados de exemplo)')).toBeInTheDocument()
    fireEvent.change(campo(L.conv), { target: { value: 'Oi {nome}, {xyz}' } })
    expect(previa(L.conv)!.textContent).toBe('Oi Maria, {xyz}')
  })
})

describe('MensagemTemplateEditor: começar do padrão e aviso do {link}', () => {
  const comecar = (l: string) => screen.queryByRole('button', { name: `Começar do padrão: ${l}` }) as HTMLButtonElement | null

  it('botão só com rascunho vazio; preenche o preâmbulo (sem sufixo), fica dirty e não salva', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    fireEvent.click(comecar(L.nao)!)
    expect(campo(L.nao).value).toBe('Tudo bem. [padrao-nao]')
    expect(previa(L.nao)!.textContent).toBe(`Tudo bem. [padrao-nao]\n${SUFIXO_NAO}`)
    expect(botao(L.nao, 'Salvar')).toBeEnabled()
    expect(comecar(L.nao)).toBeNull()
    expect(svc.patchMensagemTemplate).not.toHaveBeenCalled()
    fireEvent.change(campo(L.conv), { target: { value: 'x' } })
    expect(comecar(L.conv)).toBeNull()
  })

  it('aviso não bloqueante quando o texto do SIM não tem {link}', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    expect(within(grupo(L.sim)).queryByText(/precisa conter \{link\}/)).toBeNull()
    fireEvent.change(campo(L.sim), { target: { value: 'Venha doar' } })
    expect(within(grupo(L.sim)).getByText(/precisa conter \{link\}/)).toBeInTheDocument()
    expect(botao(L.sim, 'Salvar')).toBeEnabled()
    fireEvent.change(campo(L.sim), { target: { value: 'Venha: {link}' } })
    expect(within(grupo(L.sim)).queryByText(/precisa conter \{link\}/)).toBeNull()
  })
})

describe('MensagemTemplateEditor: avisos antes de salvar (não bloqueiam)', () => {
  it('link em qualquer campo gera aviso ligado ao campo, sem travar o Salvar nem marcar erro', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    fireEvent.change(campo(L.conv), { target: { value: 'Veja www.x.org' } })
    expect(campo(L.conv)).toHaveAccessibleDescription(expect.stringContaining('Links não são aceitos neste texto'))
    expect(campo(L.conv)).not.toHaveAttribute('aria-invalid')
    expect(botao(L.conv, 'Salvar')).not.toBeDisabled()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('palavra de comando (palavra inteira, com ou sem acento) avisa só nos finais de permanência/bloqueio', async () => {
    render(<MensagemTemplateEditor />)
    await carregado()
    fireEvent.change(campo(L.mantida), { target: { value: 'Ótimo, não esqueça de nós' } })
    expect(campo(L.mantida)).toHaveAccessibleDescription(expect.stringContaining('"NÃO"'))
    fireEvent.change(campo(L.bloqueio), { target: { value: 'Simples assim, sem parar' } })
    expect(campo(L.bloqueio)).toHaveAccessibleDescription(expect.stringContaining('"PARAR"'))
    expect(campo(L.bloqueio)).not.toHaveAccessibleDescription(expect.stringContaining('"SIMPLES"'))
    // na resposta ao NÃO o servidor aceita essas palavras: sem aviso
    fireEvent.change(campo(L.nao), { target: { value: 'Tudo bem, não tem problema' } })
    expect(campo(L.nao)).not.toHaveAccessibleDescription(expect.stringContaining('palavras de resposta'))
    expect(botao(L.bloqueio, 'Salvar')).not.toBeDisabled()
  })
})

describe('MensagemTemplateEditor: edição e salvamento', () => {
  it('editar um campo habilita Salvar e Desfazer; salvar chama o PATCH só daquele campo', async () => {
    svc.patchMensagemTemplate.mockResolvedValue(tpl({ convocacaoTexto: 'Novo texto {nome}' }))
    render(<MensagemTemplateEditor />)
    await carregado()
    expect(botao(L.conv, 'Salvar')).toBeDisabled()
    fireEvent.change(campo(L.conv), { target: { value: 'Novo texto {nome}' } })
    expect(botao(L.conv, 'Salvar')).not.toBeDisabled()
    expect(botao(L.conv, 'Desfazer')).not.toBeDisabled()
    fireEvent.click(botao(L.conv, 'Salvar'))
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ convocacaoTexto: 'Novo texto {nome}' }))
    expect(await within(grupo(L.conv)).findByText('Salvo')).toBeInTheDocument()
    expect(within(grupo(L.conv)).getByText('Personalizado')).toBeInTheDocument()
  })

  it.each([
    ['respostaSimSemAgendaTexto', L.simSem],
    ['permanenciaMantidaTexto', L.mantida],
    ['confirmaBloqueioTexto', L.bloqueio],
  ] as const)('campo novo %s salva sozinho, sem as bordas', async (field, label) => {
    svc.patchMensagemTemplate.mockResolvedValue(tpl({ [field]: 'Texto novo' }))
    render(<MensagemTemplateEditor />)
    await carregado()
    fireEvent.change(campo(label), { target: { value: '  Texto novo  ' } })
    fireEvent.click(botao(label, 'Salvar'))
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledTimes(1))
    expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ [field]: 'Texto novo' })
    await within(grupo(label)).findByText('Salvo')
    expect(screen.getAllByText('Salvo')).toHaveLength(1)
    expect(campo(label).value).toBe('Texto novo')
    expect(botao(label, 'Salvar')).toBeDisabled()
  })

  it('desfazer volta ao valor salvo sem chamar a API', async () => {
    svc.getMensagemTemplate.mockResolvedValue(tpl({ respostaNaoTexto: 'Salvo antes' }))
    render(<MensagemTemplateEditor />)
    await carregado()
    fireEvent.change(campo(L.nao), { target: { value: 'rascunho' } })
    fireEvent.click(botao(L.nao, 'Desfazer'))
    expect(campo(L.nao).value).toBe('Salvo antes')
    expect(botao(L.nao, 'Desfazer')).toBeDisabled()
    expect(svc.patchMensagemTemplate).not.toHaveBeenCalled()
  })

  it('restaurar padrão limpa o rascunho (prévia volta ao padrão) e salvar envia null', async () => {
    svc.getMensagemTemplate.mockResolvedValue(tpl({ permanenciaMantidaTexto: 'Antigo' }))
    svc.patchMensagemTemplate.mockResolvedValue(tpl())
    render(<MensagemTemplateEditor />)
    await carregado()
    expect(botao(L.conv, 'Restaurar padrão')).toBeDisabled() // já está no padrão
    fireEvent.click(botao(L.mantida, 'Restaurar padrão'))
    expect(campo(L.mantida).value).toBe('')
    expect(previa(L.mantida)!.textContent).toBe(`Que bom! [padrao-mantida]\n${SUFIXO_MANTIDA}`)
    expect(svc.patchMensagemTemplate).not.toHaveBeenCalled() // só salva quando o usuário confirmar
    fireEvent.click(botao(L.mantida, 'Salvar'))
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ permanenciaMantidaTexto: null }))
    await within(grupo(L.mantida)).findByText('Texto padrão')
  })

  it('texto só com espaços envia null (volta ao padrão)', async () => {
    svc.getMensagemTemplate.mockResolvedValue(tpl({ convocacaoTexto: 'Algo' }))
    svc.patchMensagemTemplate.mockResolvedValue(tpl())
    render(<MensagemTemplateEditor />)
    await carregado()
    fireEvent.change(campo(L.conv), { target: { value: '  \n ' } })
    fireEvent.click(botao(L.conv, 'Salvar'))
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ convocacaoTexto: null }))
    await waitFor(() => expect(campo(L.conv).value).toBe(''))
  })

  it('salvar um campo não apaga o rascunho não salvo dos outros (regressão)', async () => {
    svc.getMensagemTemplate.mockResolvedValue(tpl({ convocacaoTexto: 'Conv salva {nome}', respostaNaoTexto: 'Preâmbulo salvo' }))
    // o servidor devolve os valores SALVOS de todos os campos (os rascunhos não foram enviados)
    svc.patchMensagemTemplate.mockResolvedValue(tpl({ convocacaoTexto: 'Conv salva {nome}', respostaSimTexto: 'Agende: {link}', respostaNaoTexto: 'Preâmbulo salvo' }))
    render(<MensagemTemplateEditor />)
    await carregado()
    fireEvent.change(campo(L.conv), { target: { value: 'Rascunho A {nome}' } })
    fireEvent.change(campo(L.bloqueio), { target: { value: 'Rascunho F' } })
    fireEvent.change(campo(L.sim), { target: { value: 'Agende: {link}' } })
    fireEvent.click(botao(L.sim, 'Salvar'))
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ respostaSimTexto: 'Agende: {link}' }))
    await within(grupo(L.sim)).findByText('Salvo')
    expect(campo(L.conv).value).toBe('Rascunho A {nome}')
    expect(campo(L.bloqueio).value).toBe('Rascunho F')
    expect(botao(L.conv, 'Salvar')).not.toBeDisabled()
    expect(botao(L.bloqueio, 'Salvar')).not.toBeDisabled()
    expect(botao(L.sim, 'Salvar')).toBeDisabled()
  })
})

describe('MensagemTemplateEditor: erro do servidor', () => {
  it('422: erro e aria-invalid só no campo salvo; valor rejeitado fica no rascunho; editar limpa o erro', async () => {
    const msg = 'Não use palavras de comando neste texto'
    svc.patchMensagemTemplate.mockRejectedValueOnce(
      new ApiError(msg, 422, 'TEMPLATE_INVALIDO', undefined, undefined, { erro: 'TEMPLATE_INVALIDO', campo: 'confirmaBloqueioTexto' }),
    )
    render(<MensagemTemplateEditor />)
    await carregado()
    fireEvent.change(campo(L.bloqueio), { target: { value: 'Mande SAIR' } })
    fireEvent.click(botao(L.bloqueio, 'Salvar'))
    const erro = await screen.findByText(msg)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(grupo(L.bloqueio)).toContainElement(erro)
    expect(campo(L.bloqueio)).toHaveAttribute('aria-invalid', 'true')
    for (const l of TODOS.filter((x) => x !== L.bloqueio)) {
      expect(grupo(l)).not.toContainElement(erro)
      expect(campo(l)).not.toHaveAttribute('aria-invalid')
      expect(campo(l)).not.toBeDisabled()
    }
    expect(campo(L.bloqueio).value).toBe('Mande SAIR')
    expect(botao(L.bloqueio, 'Salvar')).not.toBeDisabled()
    fireEvent.change(campo(L.bloqueio), { target: { value: 'Tudo certo.' } })
    expect(screen.queryByText(msg)).not.toBeInTheDocument()
    expect(campo(L.bloqueio)).not.toHaveAttribute('aria-invalid')
  })

  it('403 no salvar trava a edição com aviso e desabilita os botões de todos os campos', async () => {
    svc.patchMensagemTemplate.mockRejectedValue(new ApiError('Sem permissão', 403, 'FORBIDDEN'))
    render(<MensagemTemplateEditor />)
    await carregado()
    fireEvent.change(campo(L.conv), { target: { value: 'x' } })
    fireEvent.click(botao(L.conv, 'Salvar'))
    await screen.findByText('Sem permissão')
    for (const l of TODOS) {
      expect(campo(l)).toBeDisabled()
      expect(botao(l, 'Salvar')).toBeDisabled()
      expect(botao(l, 'Restaurar padrão')).toBeDisabled()
    }
  })
})
