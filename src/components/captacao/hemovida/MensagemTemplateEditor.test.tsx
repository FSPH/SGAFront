import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ApiError } from '@/lib/apiClient'

const svc = vi.hoisted(() => ({ getMensagemTemplate: vi.fn(), patchMensagemTemplate: vi.fn() }))
vi.mock('@/services/estoqueService', async (orig) => ({
  ...(await orig<typeof import('@/services/estoqueService')>()),
  estoqueService: svc,
}))

import { MensagemTemplateEditor } from './MensagemTemplateEditor'

afterEach(cleanup)

const convocacao = () => screen.getByLabelText('Convocação por estoque crítico') as HTMLTextAreaElement
const resposta = () => screen.getByLabelText('Resposta ao "sim" (com o link de agendamento)') as HTMLTextAreaElement
const respostaNao = () => screen.getByLabelText('Preâmbulo da resposta ao "não" (antes da pergunta de permanência)') as HTMLTextAreaElement
const saveBtnFor = (field: HTMLElement) => field.closest('div.space-y-1\\.5')!.querySelector('button:last-of-type') as HTMLButtonElement

beforeEach(() => {
  svc.getMensagemTemplate.mockReset().mockResolvedValue({ convocacaoTexto: null, respostaSimTexto: null, respostaNaoTexto: null })
  svc.patchMensagemTemplate.mockReset()
})

describe('MensagemTemplateEditor: carga', () => {
  it('mostra skeleton e depois os três campos vazios (sem template customizado)', async () => {
    render(<MensagemTemplateEditor />)
    expect(screen.getByLabelText('Carregando textos de WhatsApp')).toBeInTheDocument()
    await screen.findByLabelText('Convocação por estoque crítico')
    expect(convocacao().value).toBe('')
    expect(resposta().value).toBe('')
    expect(respostaNao().value).toBe('')
  })

  it('preenche os campos com os textos customizados existentes', async () => {
    svc.getMensagemTemplate.mockResolvedValue({ convocacaoTexto: 'Fala {nome}!', respostaSimTexto: 'Link: {link}', respostaNaoTexto: 'Sem problema!' })
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    expect(convocacao().value).toBe('Fala {nome}!')
    expect(resposta().value).toBe('Link: {link}')
    expect(respostaNao().value).toBe('Sem problema!')
  })

  it('campo da resposta ao "não" mostra o aviso ligado via aria-describedby', async () => {
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    const descId = respostaNao().getAttribute('aria-describedby')
    expect(descId).toBeTruthy()
    const desc = document.getElementById(descId!)!
    expect(desc).toHaveTextContent('o NÃO bloqueia o contato')
    expect(desc).toHaveTextContent('Não use links.')
    // explica que só o preâmbulo é editável e cita a pergunta fixa; não exige mais SIM/NÃO no texto da empresa
    expect(respostaNao()).toHaveAccessibleDescription(expect.stringContaining('O sistema sempre completa com a pergunta fixa'))
    expect(respostaNao()).toHaveAccessibleDescription(
      expect.stringContaining('Responda SIM para continuar ou NÃO para parar de receber.'),
    )
    expect(desc).not.toHaveTextContent('Mantenha')
  })

  it('campo sem variáveis mostra "Sem variáveis"; os outros listam as permitidas', async () => {
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    const desc = (el: HTMLElement) => document.getElementById(el.getAttribute('aria-describedby')!)!
    expect(desc(respostaNao())).toHaveTextContent('Sem variáveis')
    expect(desc(respostaNao())).not.toHaveTextContent('Variáveis permitidas')
    expect(desc(resposta())).toHaveTextContent('Variáveis permitidas: {link}')
    expect(desc(convocacao())).not.toHaveTextContent('Sem variáveis')
  })

  it('salvar a resposta ao "não" envia o PATCH só desse campo e o 422 aparece nele', async () => {
    const msg = 'Não use endereços (http://, www., mailto:, tel:) neste texto'
    svc.patchMensagemTemplate.mockRejectedValueOnce(new ApiError(msg, 422, 'TEMPLATE_INVALIDO'))
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    fireEvent.change(respostaNao(), { target: { value: 'Tudo bem! www.x.org' } })
    fireEvent.click(saveBtnFor(respostaNao()))
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ respostaNaoTexto: 'Tudo bem! www.x.org' }))
    const erro = await screen.findByText(msg)
    expect(respostaNao().closest('div.space-y-1\\.5')).toContainElement(erro)
    expect(respostaNao()).toHaveAttribute('aria-invalid', 'true')
  })

  it('erro de carga mostra mensagem e permite tentar de novo', async () => {
    svc.getMensagemTemplate.mockRejectedValueOnce(new Error('falhou'))
    render(<MensagemTemplateEditor />)
    await screen.findByRole('alert')
    expect(screen.getByText('falhou')).toBeInTheDocument()
    svc.getMensagemTemplate.mockResolvedValueOnce({ convocacaoTexto: null, respostaSimTexto: null, respostaNaoTexto: null })
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await screen.findByLabelText('Convocação por estoque crítico')
  })

  it('403 na carga mostra aviso de acesso, sem "Tentar de novo" e sem os campos', async () => {
    svc.getMensagemTemplate.mockRejectedValueOnce(new ApiError('Sem permissão', 403, 'FORBIDDEN'))
    render(<MensagemTemplateEditor />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Seu perfil não tem acesso aos textos de convocação da Captação.')
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
    expect(screen.queryByLabelText('Convocação por estoque crítico')).toBeNull()
    expect(svc.getMensagemTemplate).toHaveBeenCalledTimes(1)
  })
})

describe('MensagemTemplateEditor: edição e salvamento', () => {
  it('editar um campo habilita Salvar e Desfazer; salvar chama o PATCH só daquele campo', async () => {
    svc.patchMensagemTemplate.mockResolvedValue({ convocacaoTexto: 'Novo texto {nome}', respostaSimTexto: null, respostaNaoTexto: null })
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')

    fireEvent.change(convocacao(), { target: { value: 'Novo texto {nome}' } })
    const btn = saveBtnFor(convocacao())
    expect(btn).toHaveTextContent('Salvar')
    expect(btn).not.toBeDisabled()

    fireEvent.click(btn)
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ convocacaoTexto: 'Novo texto {nome}' }))
    await screen.findByText('Salvo')
  })

  it('desfazer volta ao valor salvo sem chamar a API', async () => {
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    fireEvent.change(convocacao(), { target: { value: 'rascunho' } })
    const undoBtn = convocacao().closest('div.space-y-1\\.5')!.querySelector('button:first-of-type') as HTMLButtonElement
    fireEvent.click(undoBtn)
    expect(convocacao().value).toBe('')
    expect(svc.patchMensagemTemplate).not.toHaveBeenCalled()
  })

  it('salvar um campo não apaga o rascunho não salvo dos outros (regressão)', async () => {
    svc.getMensagemTemplate.mockResolvedValue({ convocacaoTexto: 'Conv salva {nome}', respostaSimTexto: null, respostaNaoTexto: 'Preâmbulo salvo' })
    // o servidor devolve os valores SALVOS de todos os campos (o rascunho de convocação não foi enviado)
    svc.patchMensagemTemplate.mockResolvedValue({ convocacaoTexto: 'Conv salva {nome}', respostaSimTexto: 'Agende: {link}', respostaNaoTexto: 'Preâmbulo salvo' })
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    fireEvent.change(convocacao(), { target: { value: 'Rascunho A não salvo {nome}' } })
    fireEvent.change(respostaNao(), { target: { value: 'Rascunho C não salvo' } })
    fireEvent.change(resposta(), { target: { value: 'Agende: {link}' } })
    fireEvent.click(saveBtnFor(resposta()))
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ respostaSimTexto: 'Agende: {link}' }))
    await screen.findByText('Salvo')
    expect(resposta().value).toBe('Agende: {link}')
    expect(convocacao().value).toBe('Rascunho A não salvo {nome}')
    expect(respostaNao().value).toBe('Rascunho C não salvo')
    // os outros continuam "sujos": Salvar segue habilitado para eles
    expect(saveBtnFor(convocacao())).not.toBeDisabled()
    expect(saveBtnFor(respostaNao())).not.toBeDisabled()
    expect(saveBtnFor(resposta())).toBeDisabled()
  })

  it('texto em branco envia null (volta ao padrão)', async () => {
    svc.getMensagemTemplate.mockResolvedValue({ convocacaoTexto: 'Algo', respostaSimTexto: null, respostaNaoTexto: null })
    svc.patchMensagemTemplate.mockResolvedValue({ convocacaoTexto: null, respostaSimTexto: null, respostaNaoTexto: null })
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    fireEvent.change(convocacao(), { target: { value: '   ' } })
    fireEvent.click(saveBtnFor(convocacao()))
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ convocacaoTexto: null }))
  })
})

describe('MensagemTemplateEditor: resposta ao "não"', () => {
  it('digitar e salvar envia só respostaNaoTexto (sem as bordas), aplica o retorno e mostra "Salvo" só nesse campo', async () => {
    const salvo = 'Sem problema, a gente entende!'
    svc.patchMensagemTemplate.mockResolvedValue({ convocacaoTexto: null, respostaSimTexto: null, respostaNaoTexto: salvo })
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    expect(saveBtnFor(respostaNao())).toBeDisabled() // nada alterado ainda
    fireEvent.change(respostaNao(), { target: { value: `  ${salvo}  ` } })
    fireEvent.click(saveBtnFor(respostaNao()))
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledTimes(1))
    expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ respostaNaoTexto: salvo })
    const ok = await screen.findByText('Salvo')
    expect(respostaNao().closest('div.space-y-1\\.5')).toContainElement(ok)
    expect(screen.getAllByText('Salvo')).toHaveLength(1)
    expect(respostaNao().value).toBe(salvo)
    expect(saveBtnFor(respostaNao())).toBeDisabled() // limpo de novo
  })

  it('apagar o texto da resposta ao "não" envia null (volta ao padrão)', async () => {
    svc.getMensagemTemplate.mockResolvedValue({ convocacaoTexto: null, respostaSimTexto: null, respostaNaoTexto: 'Antigo preâmbulo' })
    svc.patchMensagemTemplate.mockResolvedValue({ convocacaoTexto: null, respostaSimTexto: null, respostaNaoTexto: null })
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    fireEvent.change(respostaNao(), { target: { value: '  \n ' } })
    fireEvent.click(saveBtnFor(respostaNao()))
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ respostaNaoTexto: null }))
    await waitFor(() => expect(respostaNao().value).toBe(''))
  })

  it('aviso e "Sem variáveis" compõem a descrição acessível SÓ da resposta ao "não"', async () => {
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    const ids = [convocacao(), resposta(), respostaNao()].map((el) => el.getAttribute('aria-describedby'))
    expect(new Set(ids).size).toBe(3) // cada campo aponta para a sua própria descrição
    expect(respostaNao()).toHaveAccessibleDescription(expect.stringContaining('o NÃO bloqueia o contato'))
    expect(respostaNao()).toHaveAccessibleDescription(expect.stringContaining('Sem variáveis'))
    for (const outro of [convocacao(), resposta()]) {
      expect(outro).not.toHaveAccessibleDescription(expect.stringContaining('bloqueia o contato'))
    }
  })
})

describe('MensagemTemplateEditor: erro do servidor', () => {
  it('422 do servidor mostra a mensagem no campo e não aplica o valor', async () => {
    svc.patchMensagemTemplate.mockRejectedValue(new ApiError('Variável não permitida', 422, 'TEMPLATE_INVALIDO'))
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    fireEvent.change(convocacao(), { target: { value: 'Oi {foo}' } })
    fireEvent.click(saveBtnFor(convocacao()))
    await screen.findByText('Variável não permitida')
  })

  it('422 da resposta ao "não": erro e aria-invalid só nesse campo; os outros dois ficam intactos; editar limpa o erro', async () => {
    const msg = 'Não use endereços (http://, www., mailto:, tel:) neste texto'
    svc.patchMensagemTemplate.mockRejectedValueOnce(new ApiError(msg, 422, 'TEMPLATE_INVALIDO'))
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    fireEvent.change(respostaNao(), { target: { value: 'Tudo bem! https://x.org' } })
    fireEvent.click(saveBtnFor(respostaNao()))
    const erro = await screen.findByText(msg)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(respostaNao().closest('div.space-y-1\\.5')).toContainElement(erro)
    for (const outro of [convocacao(), resposta()]) {
      expect(outro.closest('div.space-y-1\\.5')).not.toContainElement(erro)
      expect(outro).not.toHaveAttribute('aria-invalid')
      expect(outro).not.toBeDisabled()
    }
    // o valor rejeitado continua no rascunho (não some) e o Salvar segue disponível para corrigir
    expect(respostaNao().value).toBe('Tudo bem! https://x.org')
    expect(saveBtnFor(respostaNao())).not.toBeDisabled()
    fireEvent.change(respostaNao(), { target: { value: 'Tudo bem, obrigado!' } })
    expect(screen.queryByText(msg)).not.toBeInTheDocument()
    expect(respostaNao()).not.toHaveAttribute('aria-invalid')
  })

  it('403 trava a edição com aviso e desabilita os botões de salvar', async () => {
    svc.patchMensagemTemplate.mockRejectedValue(new ApiError('Sem permissão', 403, 'FORBIDDEN'))
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    fireEvent.change(convocacao(), { target: { value: 'x' } })
    fireEvent.click(saveBtnFor(convocacao()))
    await screen.findByText('Sem permissão')
    expect(saveBtnFor(resposta())).toBeDisabled()
    expect(saveBtnFor(respostaNao())).toBeDisabled()
    expect(respostaNao()).toBeDisabled()
  })
})
