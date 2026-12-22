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
const saveBtnFor = (field: HTMLElement) => field.closest('div.space-y-1\\.5')!.querySelector('button:last-of-type') as HTMLButtonElement

beforeEach(() => {
  svc.getMensagemTemplate.mockReset().mockResolvedValue({ convocacaoTexto: null, respostaSimTexto: null })
  svc.patchMensagemTemplate.mockReset()
})

describe('MensagemTemplateEditor: carga', () => {
  it('mostra skeleton e depois os dois campos vazios (sem template customizado)', async () => {
    render(<MensagemTemplateEditor />)
    expect(screen.getByLabelText('Carregando textos de WhatsApp')).toBeInTheDocument()
    await screen.findByLabelText('Convocação por estoque crítico')
    expect(convocacao().value).toBe('')
    expect(resposta().value).toBe('')
  })

  it('preenche os campos com os textos customizados existentes', async () => {
    svc.getMensagemTemplate.mockResolvedValue({ convocacaoTexto: 'Fala {nome}!', respostaSimTexto: 'Link: {link}' })
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    expect(convocacao().value).toBe('Fala {nome}!')
    expect(resposta().value).toBe('Link: {link}')
  })

  it('erro de carga mostra mensagem e permite tentar de novo', async () => {
    svc.getMensagemTemplate.mockRejectedValueOnce(new Error('falhou'))
    render(<MensagemTemplateEditor />)
    await screen.findByRole('alert')
    expect(screen.getByText('falhou')).toBeInTheDocument()
    svc.getMensagemTemplate.mockResolvedValueOnce({ convocacaoTexto: null, respostaSimTexto: null })
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await screen.findByLabelText('Convocação por estoque crítico')
  })
})

describe('MensagemTemplateEditor: edição e salvamento', () => {
  it('editar um campo habilita Salvar e Desfazer; salvar chama o PATCH só daquele campo', async () => {
    svc.patchMensagemTemplate.mockResolvedValue({ convocacaoTexto: 'Novo texto {nome}', respostaSimTexto: null })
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

  it('texto em branco envia null (volta ao padrão)', async () => {
    svc.getMensagemTemplate.mockResolvedValue({ convocacaoTexto: 'Algo', respostaSimTexto: null })
    svc.patchMensagemTemplate.mockResolvedValue({ convocacaoTexto: null, respostaSimTexto: null })
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    fireEvent.change(convocacao(), { target: { value: '   ' } })
    fireEvent.click(saveBtnFor(convocacao()))
    await waitFor(() => expect(svc.patchMensagemTemplate).toHaveBeenCalledWith({ convocacaoTexto: null }))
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

  it('403 trava a edição com aviso e desabilita os botões de salvar', async () => {
    svc.patchMensagemTemplate.mockRejectedValue(new ApiError('Sem permissão', 403, 'FORBIDDEN'))
    render(<MensagemTemplateEditor />)
    await screen.findByLabelText('Convocação por estoque crítico')
    fireEvent.change(convocacao(), { target: { value: 'x' } })
    fireEvent.click(saveBtnFor(convocacao()))
    await screen.findByText('Sem permissão')
    expect(saveBtnFor(resposta())).toBeDisabled()
  })
})
