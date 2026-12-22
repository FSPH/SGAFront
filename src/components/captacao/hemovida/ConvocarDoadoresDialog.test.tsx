import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

vi.mock('@/services/hemovidaService', () => ({ hemovidaService: { getDonors: vi.fn(), getContagem: vi.fn() } }))
vi.mock('@/services/hemovidaConvocacaoService', () => ({ hemovidaConvocacaoService: { convocar: vi.fn(), listarAgendasConvocaveis: vi.fn() } }))

import { hemovidaService } from '@/services/hemovidaService'
import type { HemovidaPageResult } from '@/services/hemovidaService'
import { hemovidaConvocacaoService } from '@/services/hemovidaConvocacaoService'
import { ApiError } from '@/lib/apiClient'
import type { HemovidaContagem, HemovidaDoador } from '@/shared/hemovida'
import { ConvocarDoadoresDialog } from './ConvocarDoadoresDialog'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const donors = vi.mocked(hemovidaService.getDonors)
const contagem = vi.mocked(hemovidaService.getContagem)
const convocar = vi.mocked(hemovidaConvocacaoService.convocar)
const agendasConvocaveis = vi.mocked(hemovidaConvocacaoService.listarAgendasConvocaveis)

const AGENDAS = [
  { id: 3, slug: 'doacao-centro', name: 'Doação Centro', unidade: 'Hemocentro', campanha: null },
  { id: 4, slug: 'mutirao', name: 'Mutirão', unidade: null, campanha: { nome: 'Verão' } },
]
beforeEach(() => { agendasConvocaveis.mockResolvedValue(AGENDAS) })

const MENSAGEM_EXEMPLO = 'Olá, Maria! O estoque de sangue O- do Hemocentro está em nível crítico.'

/** Escolhe a agenda do link no passo de confirmação (obrigatória para enviar). */
const escolherAgenda = async (id = '3') =>
  fireEvent.change(await screen.findByLabelText('Agenda do link de agendamento'), { target: { value: id } })

const doador = (registro: string, nome: string, over: Partial<HemovidaDoador> = {}): HemovidaDoador => ({
  registro, nome, documento: '', idade: 30, tipoSanguineo: 'O-', doacoes: 1, doacoes365: 1,
  ultimaDoacao: '2026-01-10', proximaDoacao: null, diasParaRetorno: null, situacao: 'INTERVALO CUMPRIDO',
  telefoneOriginal: '', telefoneNumero: '', telefoneFormatado: '', telefoneStatus: 'ok', telefoneMotivo: '',
  whatsapp: `55119999${registro.padStart(5, '0')}`, contatado: false, contatadoEm: null, ...over,
})

const page = (data: HemovidaDoador[]): HemovidaPageResult => {
  const comWhatsApp = data.filter((d) => Boolean(d.whatsapp)).length
  return {
    data, total: data.length, page: 0, pageSize: 200, totalPages: 1,
    counts: {
      CUMPRIDO: data.length, PROXIMO: 0, AGUARDANDO: 0, total: data.length, prontos: comWhatsApp,
      ajuste: 0, invalidos: 0, contatados: 0, prontosNoCumprido: comWhatsApp, mediaDiasAguardando: 0,
    },
  }
}

/** Prévia do back (GET /doadores/contagem): elegíveis = com WhatsApp; o resto cumpre o intervalo sem WhatsApp. */
const previa = (lista: HemovidaDoador[], over: Partial<HemovidaContagem> = {}): HemovidaContagem => {
  const elegiveis = lista.filter((d) => Boolean(d.whatsapp)).length
  const item = { tipoSanguineo: 'O-', aptos: lista.length, semWhatsapp: lista.length - elegiveis, bloqueados: 0, emCooldown: 0, elegiveis }
  return {
    tipoSanguineo: 'O-', mensagemExemplo: MENSAGEM_EXEMPLO, tiposCompativeis: ['O-'], porTipo: [item], total: { ...item, limite: 0 },
    sync: {
      atualizadoEm: '2026-12-21T10:00:00.000Z', defasagemSegundos: 60, desatualizado: false, convocacaoBloqueada: false,
      emAndamento: false, ultimoStatus: 'SUCESSO', ultimoErroCodigo: null, totalDoadores: lista.length, syncManualDisponivelEm: null,
    },
    ...over,
  }
}

/** Simula o back: filtra por busca, ordena por nome e pagina de verdade (data já ordenada/paginada). */
const setup = (lista: HemovidaDoador[]) => {
  contagem.mockResolvedValue(previa(lista))
  donors.mockImplementation(async (params) => {
    const search = (params?.search ?? '').toString().trim().toLowerCase()
    const filtrado = search ? lista.filter((d) => d.nome.toLowerCase().includes(search)) : lista
    const ordenado = [...filtrado].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    const pageNum = params?.page ?? 0
    const pageSize = params?.pageSize ?? ordenado.length
    const slice = ordenado.slice(pageNum * pageSize, (pageNum + 1) * pageSize)
    const result = page(ordenado)
    return { ...result, data: slice, total: ordenado.length, page: pageNum, pageSize, totalPages: Math.max(1, Math.ceil(ordenado.length / pageSize)) }
  })
  const onClose = vi.fn()
  const onConvocado = vi.fn()
  render(<ConvocarDoadoresDialog open onClose={onClose} tipoSanguineo="O-" situacao="CRITICO" quantidadeEstoque={3} onConvocado={onConvocado} />)
  return { onClose, onConvocado }
}

const btn = (name: string | RegExp) => screen.getByRole('button', { name })

describe('ConvocarDoadoresDialog', () => {
  it('contagem do passo 1 numa ÚNICA chamada (prévia do servidor) com os elegíveis com WhatsApp', async () => {
    setup([doador('1', 'Ana'), doador('2', 'Bia', { whatsapp: '' })])
    expect(await screen.findByText(/Cerca de 1 doador com WhatsApp/)).toBeInTheDocument()
    expect(contagem).toHaveBeenCalledTimes(1)
    expect(contagem).toHaveBeenCalledWith('O-')
    // a contagem não usa mais a lista (antes: uma chamada por tipo somando contadores globais)
    expect(donors).not.toHaveBeenCalled()
    expect(btn('Continuar')).toBeDisabled()
  })

  it('base de doadores desatualizada (convocação bloqueada no servidor): aviso e Enviar desabilitado', async () => {
    const lista = [doador('1', 'Ana')]
    setup(lista)
    contagem.mockResolvedValue(previa(lista, { sync: { ...previa(lista).sync, desatualizado: true, convocacaoBloqueada: true } }))
    cleanup()
    render(<ConvocarDoadoresDialog open onClose={vi.fn()} tipoSanguineo="O-" situacao="CRITICO" quantidadeEstoque={3} />)
    expect(await screen.findByText(/A base de doadores está desatualizada/)).toBeInTheDocument()
    fireEvent.click(await screen.findByLabelText(/Chamar todos elegíveis/))
    fireEvent.click(btn('Continuar'))
    expect(btn('Enviar 1 mensagem')).toBeDisabled()
  })

  it('sem elegíveis: estado vazio explicando o critério', async () => {
    setup([doador('2', 'Bia', { whatsapp: '' })])
    expect(await screen.findByText('Nenhum doador elegível agora')).toBeInTheDocument()
    expect(screen.getByText(/sem WhatsApp válido/)).toBeInTheDocument()
    expect(btn('Continuar')).toBeDisabled()
  })

  it('TODOS: confirma e envia sem registros, avisa a página e fecha', async () => {
    convocar.mockResolvedValue({ id: 9, totalDestinatarios: 2 })
    const { onClose, onConvocado } = setup([doador('1', 'Ana'), doador('3', 'Caio')])
    fireEvent.click(await screen.findByLabelText(/Chamar todos elegíveis/))
    fireEvent.click(btn('Continuar'))
    expect(screen.getByText('2 doadores serão chamados')).toBeInTheDocument()
    await escolherAgenda()
    fireEvent.click(btn('Enviar 2 mensagens'))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(convocar).toHaveBeenCalledWith({ tipoSanguineo: 'O-', modo: 'TODOS', agendaId: 3 })
    expect(onConvocado).toHaveBeenCalledWith({ id: 9, totalDestinatarios: 2 })
  })

  it('SELECIONADOS: telefone mascarado, busca por nome e envia só os marcados', async () => {
    convocar.mockResolvedValue({ id: 1, totalDestinatarios: 1 })
    setup([doador('1', 'Ana'), doador('3', 'Caio')])
    fireEvent.click(await screen.findByLabelText(/Escolher pessoas específicas/))
    fireEvent.click(btn('Continuar'))
    expect(await screen.findAllByText(/^••••\d{4}$/)).toHaveLength(2)
    expect(screen.queryByText(/5511999900001/)).not.toBeInTheDocument()
    expect(btn('Continuar')).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Buscar doador por nome'), { target: { value: 'cai' } })
    await waitFor(() => expect(screen.queryByText('Ana')).not.toBeInTheDocument())
    expect(await screen.findByRole('checkbox', { name: 'Selecionar Caio' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Caio' }))
    fireEvent.click(btn('Continuar'))
    expect(screen.getByRole('listitem')).toHaveTextContent('1 ignorado: elegíveis não selecionados')
    await escolherAgenda('4')
    fireEvent.click(btn('Enviar 1 mensagem'))
    await waitFor(() => expect(convocar).toHaveBeenCalledWith({ tipoSanguineo: 'O-', modo: 'SELECIONADOS', registros: ['3'], agendaId: 4 }))
  })

  it('WhatsApp desligado no servidor: aviso e botão Enviar desabilitado', async () => {
    convocar.mockRejectedValue(new ApiError('off', 503, 'WHATSAPP_DISABLED'))
    const { onClose } = setup([doador('1', 'Ana')])
    fireEvent.click(await screen.findByLabelText(/Chamar todos elegíveis/))
    fireEvent.click(btn('Continuar'))
    await escolherAgenda()
    fireEvent.click(btn('Enviar 1 mensagem'))
    expect(await screen.findByText(/está desativado no servidor/)).toBeInTheDocument()
    expect(btn('Enviar 1 mensagem')).toBeDisabled()
    expect(onClose).not.toHaveBeenCalled()
  })

  const irParaConfirmarTodos = async (lista: HemovidaDoador[]) => {
    const r = setup(lista)
    fireEvent.click(await screen.findByLabelText(/Chamar todos elegíveis/))
    fireEvent.click(btn('Continuar'))
    await escolherAgenda()
    return r
  }

  it.each([
    ['409 ESTOQUE_NAO_CRITICO', new ApiError('O estoque deste tipo sanguíneo não está crítico', 409, 'ESTOQUE_NAO_CRITICO')],
    ['422 SEM_DESTINATARIOS', new ApiError('Nenhum doador elegível para esta convocação', 422, 'SEM_DESTINATARIOS')],
    ['409 DEMO_MODE', new ApiError('Modo demonstração: a convocação por WhatsApp está desativada', 409, 'DEMO_MODE')],
  ])('recusa do back (%s): mostra a mensagem, não fecha nem avisa a página, sem banner de WhatsApp', async (_l, err) => {
    convocar.mockRejectedValue(err)
    const { onClose, onConvocado } = await irParaConfirmarTodos([doador('1', 'Ana')])
    fireEvent.click(btn('Enviar 1 mensagem'))
    expect(await screen.findByRole('alert')).toHaveTextContent(err.message)
    expect(screen.queryByText(/está desativado no servidor/)).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(onConvocado).not.toHaveBeenCalled()
    expect(btn('Enviar 1 mensagem')).toBeEnabled()
  })

  it('erro sem mensagem: texto padrão orientando tentar de novo', async () => {
    convocar.mockRejectedValue(new Error(''))
    await irParaConfirmarTodos([doador('1', 'Ana')])
    fireEvent.click(btn('Enviar 1 mensagem'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível agendar as mensagens')
  })

  it('duplo clique em Enviar dispara UMA convocação', async () => {
    let resolver: (v: { id: number; totalDestinatarios: number }) => void = () => {}
    convocar.mockImplementation(() => new Promise((r) => { resolver = r }))
    const { onClose } = await irParaConfirmarTodos([doador('1', 'Ana')])
    const enviar = btn('Enviar 1 mensagem')
    fireEvent.click(enviar)
    fireEvent.click(enviar)
    expect(await screen.findByRole('button', { name: /Agendando/ })).toBeDisabled()
    expect(convocar).toHaveBeenCalledTimes(1)
    resolver({ id: 1, totalDestinatarios: 1 })
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('SELECIONADOS: seleção sobrevive à busca e ao Voltar; desmarcar remove do envio; payload nunca leva telefone', async () => {
    convocar.mockResolvedValue({ id: 1, totalDestinatarios: 1 })
    setup([doador('1', 'Ana'), doador('3', 'Caio'), doador('5', 'Duda')])
    fireEvent.click(await screen.findByLabelText(/Escolher pessoas específicas/))
    fireEvent.click(btn('Continuar'))
    expect(await screen.findByRole('checkbox', { name: 'Selecionar Ana' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Ana' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Caio' }))
    fireEvent.change(screen.getByLabelText('Buscar doador por nome'), { target: { value: 'duda' } })
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Selecionar Duda' }))
    fireEvent.change(screen.getByLabelText('Buscar doador por nome'), { target: { value: '' } })
    expect(await screen.findByRole('checkbox', { name: 'Selecionar Caio' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Caio' })) // desmarca
    fireEvent.click(btn('Continuar'))
    fireEvent.click(btn('Voltar'))
    expect(await screen.findByRole('checkbox', { name: 'Selecionar Ana' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Selecionar Caio' })).not.toBeChecked()
    fireEvent.click(btn('Continuar'))
    await escolherAgenda()
    fireEvent.click(btn('Enviar 2 mensagens'))
    await waitFor(() => expect(convocar).toHaveBeenCalledTimes(1))
    const payload = convocar.mock.calls[0][0]
    expect(payload).toEqual({ tipoSanguineo: 'O-', modo: 'SELECIONADOS', registros: ['1', '5'], agendaId: 3 })
    expect(JSON.stringify(payload)).not.toMatch(/5511/)
  })

  it('busca sem resultado: estado vazio e Continuar segue desabilitado sem seleção', async () => {
    setup([doador('1', 'Ana')])
    fireEvent.click(await screen.findByLabelText(/Escolher pessoas específicas/))
    fireEvent.click(btn('Continuar'))
    await screen.findByRole('checkbox', { name: 'Selecionar Ana' })
    fireEvent.change(screen.getByLabelText('Buscar doador por nome'), { target: { value: 'zzz' } })
    expect(await screen.findByText('Nenhum doador encontrado com esse nome.')).toBeInTheDocument()
    expect(btn('Continuar')).toBeDisabled()
  })

  it('tipo A+: a contagem é pedida pelo tipo em falta (o servidor soma os compatíveis) e a lista usa só A+, A-, O+, O-', async () => {
    const lista = [doador('1', 'Ana', { tipoSanguineo: 'A+' })]
    contagem.mockResolvedValue(previa(lista, { tipoSanguineo: 'A+', tiposCompativeis: ['A+', 'A-', 'O+', 'O-'] }))
    donors.mockResolvedValue(page(lista))
    render(<ConvocarDoadoresDialog open onClose={vi.fn()} tipoSanguineo="A+" situacao="CRITICO" quantidadeEstoque={3} />)
    fireEvent.click(await screen.findByLabelText(/Escolher pessoas específicas/))
    fireEvent.click(btn('Continuar'))
    await screen.findByRole('checkbox', { name: 'Selecionar Ana' })
    expect(contagem).toHaveBeenCalledWith('A+')
    for (const c of donors.mock.calls) {
      expect(c[0]?.tipo).toEqual(['A+', 'A-', 'O+', 'O-'])
      expect(c[0]?.situacao).toBe('INTERVALO CUMPRIDO')
      expect(c[0]?.contagens).toBe(false)
    }
  })

  it('pagina a lista do passo 2 com 1 chamada por página (tipos compatíveis em CSV/array, pageSize fixo)', async () => {
    const lista = Array.from({ length: 51 }, (_, i) =>
      doador(String(i + 1), `Doador ${String(i + 1).padStart(2, '0')}`))
    setup(lista)
    fireEvent.click(await screen.findByLabelText(/Escolher pessoas específicas/))
    fireEvent.click(btn('Continuar'))
    await screen.findByRole('checkbox', { name: 'Selecionar Doador 01' })
    await waitFor(() => expect(donors).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: ['O-'], situacao: 'INTERVALO CUMPRIDO', search: undefined, page: 0, pageSize: 50, contagens: false }),
    ))
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }))
    await waitFor(() => expect(donors).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: ['O-'], situacao: 'INTERVALO CUMPRIDO', search: undefined, page: 1, pageSize: 50 }),
    ))
    expect(await screen.findByText('Doador 51')).toBeInTheDocument()
    expect(screen.queryByText('Doador 01')).not.toBeInTheDocument()
  })

  it('falha de rede ao carregar: mostra o erro e permite tentar de novo', async () => {
    contagem.mockRejectedValueOnce(new Error('sem conexão'))
    render(<ConvocarDoadoresDialog open onClose={vi.fn()} tipoSanguineo="O-" situacao="EMERGENCIA" quantidadeEstoque={0} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('sem conexão')
    contagem.mockResolvedValue(previa([doador('1', 'Ana')]))
    fireEvent.click(btn('Tentar de novo'))
    expect(await screen.findByText(/Cerca de 1 doador/)).toBeInTheDocument()
  })
  it('sem agenda escolhida o envio fica desabilitado; escolher habilita; a lista mostra unidade e campanha', async () => {
    setup([doador('1', 'Ana')])
    fireEvent.click(await screen.findByLabelText(/Chamar todos elegíveis/))
    fireEvent.click(btn('Continuar'))
    const select = await screen.findByLabelText('Agenda do link de agendamento')
    expect(select).toHaveValue('')
    expect(btn('Enviar 1 mensagem')).toBeDisabled()
    expect(within(select).getByRole('option', { name: 'Doação Centro · Hemocentro' })).toBeInTheDocument()
    expect(within(select).getByRole('option', { name: 'Mutirão · Campanha Verão' })).toBeInTheDocument()
    await escolherAgenda()
    expect(btn('Enviar 1 mensagem')).toBeEnabled()
    fireEvent.change(select, { target: { value: '' } })
    expect(btn('Enviar 1 mensagem')).toBeDisabled()
    expect(agendasConvocaveis).toHaveBeenCalledTimes(1)
  })

  it('nenhuma agenda convocável: explica e não deixa enviar', async () => {
    agendasConvocaveis.mockResolvedValue([])
    setup([doador('1', 'Ana')])
    fireEvent.click(await screen.findByLabelText(/Chamar todos elegíveis/))
    fireEvent.click(btn('Continuar'))
    expect(await screen.findByText('Nenhuma agenda ativa para receber convocações')).toBeInTheDocument()
    expect(screen.queryByLabelText('Agenda do link de agendamento')).not.toBeInTheDocument()
    expect(btn('Enviar 1 mensagem')).toBeDisabled()
  })

  it('falha ao carregar as agendas: alerta com tentar de novo', async () => {
    agendasConvocaveis.mockRejectedValueOnce(new Error('sem rede'))
    setup([doador('1', 'Ana')])
    fireEvent.click(await screen.findByLabelText(/Chamar todos elegíveis/))
    fireEvent.click(btn('Continuar'))
    expect(await screen.findByRole('alert')).toHaveTextContent('sem rede')
    fireEvent.click(btn('Tentar de novo'))
    expect(await screen.findByLabelText('Agenda do link de agendamento')).toBeInTheDocument()
    expect(agendasConvocaveis).toHaveBeenCalledTimes(2)
  })

  it('422 AGENDA_INDISPONIVEL: erro no campo da agenda, recarrega a lista e bloqueia até escolher de novo', async () => {
    convocar.mockRejectedValueOnce(new ApiError('A agenda escolhida não pode receber convocações agora', 422, 'AGENDA_INDISPONIVEL', { agendaId: 'Agenda inativa' }))
    const { onClose, onConvocado } = await irParaConfirmarTodos([doador('1', 'Ana')])
    fireEvent.click(btn('Enviar 1 mensagem'))
    const select = await screen.findByLabelText('Agenda do link de agendamento')
    await waitFor(() => expect(select).toHaveAttribute('aria-invalid', 'true'))
    expect(screen.getByRole('alert')).toHaveTextContent('Agenda inativa')
    expect(select).toHaveAccessibleDescription(/Agenda inativa/)
    expect(btn('Enviar 1 mensagem')).toBeDisabled()
    expect(agendasConvocaveis).toHaveBeenCalledTimes(2)
    expect(onClose).not.toHaveBeenCalled()
    expect(onConvocado).not.toHaveBeenCalled()
    // escolher outra agenda limpa o erro e libera o envio
    convocar.mockResolvedValue({ id: 2, totalDestinatarios: 1 })
    await escolherAgenda('4')
    expect(screen.queryByText('Agenda inativa')).not.toBeInTheDocument()
    fireEvent.click(btn('Enviar 1 mensagem'))
    await waitFor(() => expect(convocar).toHaveBeenLastCalledWith({ tipoSanguineo: 'O-', modo: 'TODOS', agendaId: 4 }))
  })

  it('prévia: mostra a mensagem de exemplo do servidor e quantos pediram para não receber mensagens', async () => {
    const lista = [doador('1', 'Ana'), doador('3', 'Caio')]
    setup(lista)
    const base = previa(lista)
    contagem.mockResolvedValue({ ...base, total: { ...base.total, bloqueados: 2 } })
    cleanup()
    render(<ConvocarDoadoresDialog open onClose={vi.fn()} tipoSanguineo="O-" situacao="CRITICO" quantidadeEstoque={3} />)
    expect(await screen.findByText(/Ficam de fora 2 doadores que pediram para não receber mensagens/)).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText(/Chamar todos elegíveis/))
    fireEvent.click(btn('Continuar'))
    expect(screen.getByText('2 ignorados')).toBeInTheDocument()
    expect(screen.getByText(/pediram para não receber mensagens/, { selector: 'li' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Prévia da mensagem' })).toHaveTextContent(MENSAGEM_EXEMPLO)
  })
})
