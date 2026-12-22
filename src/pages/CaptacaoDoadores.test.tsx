import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

vi.mock('@/components/layout/Navbar', () => ({ Navbar: () => <nav aria-label="menu" /> }))
vi.mock('@/services/hemovidaService', () => ({
  hemovidaService: {
    getDonors: vi.fn(), getSyncStatus: vi.fn(), syncNow: vi.fn(),
    markContacted: vi.fn(), unmarkContacted: vi.fn(), updatePhone: vi.fn(), deletePhone: vi.fn(),
    enviarConvite: vi.fn(),
  },
}))

import { ApiError } from '@/lib/apiClient'
import { hemovidaService } from '@/services/hemovidaService'
import type { HemovidaPageResult } from '@/services/hemovidaService'
import type { HemovidaDoador, HemovidaSyncStatus } from '@/shared/hemovida'
import CaptacaoDoadores from './CaptacaoDoadores'

const svc = vi.mocked(hemovidaService)

const SYNC: HemovidaSyncStatus = {
  atualizadoEm: '2026-12-21T10:00:00.000Z', defasagemSegundos: 60, desatualizado: false, convocacaoBloqueada: false,
  emAndamento: false, ultimoStatus: 'SUCESSO', ultimoErroCodigo: null, totalDoadores: 0, syncManualDisponivelEm: null,
}

const pagina = (sync: HemovidaSyncStatus | undefined = SYNC, data: HemovidaDoador[] = []): HemovidaPageResult => ({
  data, total: data.length, page: 0, pageSize: 50, totalPages: 1, sync,
  counts: { CUMPRIDO: 0, PROXIMO: 0, AGUARDANDO: 0, total: 0, prontos: 0, ajuste: 0, invalidos: 0, contatados: 0, prontosNoCumprido: 0, mediaDiasAguardando: 0 },
})

const doador = (over: Partial<HemovidaDoador> = {}): HemovidaDoador => ({
  registro: '1', nome: 'ANA SOUZA', documento: '', idade: 30, tipoSanguineo: 'O+',
  doacoes: 2, doacoes365: 1, ultimaDoacao: '2026-10-01', proximaDoacao: '2026-12-01',
  diasParaRetorno: 0, situacao: 'INTERVALO CUMPRIDO',
  telefoneOriginal: '79999990000', telefoneNumero: '79999990000', telefoneFormatado: '(79) 99999-0000',
  telefoneStatus: 'ok', telefoneMotivo: '', whatsapp: '5579999990000',
  contatado: false, contatadoEm: null, ...over,
})

const renderPage = () => render(<MemoryRouter><CaptacaoDoadores /></MemoryRouter>)
const atualizar = () => screen.getByRole('button', { name: /Atualizar/ })

beforeEach(() => { svc.getDonors.mockResolvedValue(pagina()) })
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers() })

describe('CaptacaoDoadores: espelho de doadores', () => {
  it('base em dia: sem aviso; a lista não pede mais atualização síncrona ao legado', async () => {
    renderPage()
    await waitFor(() => expect(svc.getDonors).toHaveBeenCalled())
    expect(screen.queryByText(/desatualizados/)).not.toBeInTheDocument()
    for (const [params] of svc.getDonors.mock.calls) expect(params).not.toHaveProperty('atualizar')
  })

  it('base desatualizada: aviso com a data da última cópia; bloqueada: explica o bloqueio da convocação', async () => {
    svc.getDonors.mockResolvedValue(pagina({ ...SYNC, desatualizado: true, convocacaoBloqueada: true }))
    renderPage()
    expect(await screen.findByText(/Dados de doadores possivelmente desatualizados/)).toBeInTheDocument()
    expect(screen.getByText(/convocações por WhatsApp fica bloqueado/)).toBeInTheDocument()
  })

  it('Atualizar: pede o sync (202), acompanha o status e recarrega a lista ao terminar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    svc.syncNow.mockResolvedValue({ execucaoId: '7', emAndamento: true })
    svc.getSyncStatus.mockResolvedValueOnce({ ...SYNC, emAndamento: true }).mockResolvedValue(SYNC)
    renderPage()
    await waitFor(() => expect(svc.getDonors).toHaveBeenCalledTimes(1))
    fireEvent.click(atualizar())
    expect(await screen.findByText(/Atualização com o Hemovida iniciada/)).toBeInTheDocument()
    expect(atualizar()).toBeDisabled()
    await act(async () => { await vi.advanceTimersByTimeAsync(6100) })
    expect(svc.getSyncStatus).toHaveBeenCalledTimes(2)
    expect(await screen.findByText('Base de doadores atualizada.')).toBeInTheDocument()
    await waitFor(() => expect(svc.getDonors).toHaveBeenCalledTimes(2))
    expect(atualizar()).not.toBeDisabled()
  })

  it('Atualizar no cooldown (429): avisa quanto esperar e não acompanha nada', async () => {
    svc.syncNow.mockRejectedValue(new ApiError('Aguarde', 429, 'SYNC_COOLDOWN', undefined, 240))
    renderPage()
    await waitFor(() => expect(svc.getDonors).toHaveBeenCalled())
    fireEvent.click(atualizar())
    expect(await screen.findByText(/Tente de novo em 4 min/)).toBeInTheDocument()
    expect(atualizar()).not.toBeDisabled()
    expect(svc.getSyncStatus).not.toHaveBeenCalled()
  })

  it('Atualizar com outra rodada em andamento (409): avisa e acompanha a rodada em curso', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    svc.syncNow.mockRejectedValue(new ApiError('Em andamento', 409, 'SYNC_EM_ANDAMENTO'))
    svc.getSyncStatus.mockResolvedValue({ ...SYNC, ultimoStatus: 'FALHA', ultimoErroCodigo: 'ETIMEOUT' })
    renderPage()
    await waitFor(() => expect(svc.getDonors).toHaveBeenCalled())
    fireEvent.click(atualizar())
    expect(await screen.findByText(/Já há uma atualização em andamento/)).toBeInTheDocument()
    await act(async () => { await vi.advanceTimersByTimeAsync(3100) })
    expect(await screen.findByText(/Não foi possível atualizar com o Hemovida agora/)).toBeInTheDocument()
  })
})

describe('CaptacaoDoadores: convite pela Evolution (sem link wa.me manual)', () => {
  it('clicar em "Convidar pelo WhatsApp" chama o backend e marca contatado no sucesso', async () => {
    svc.getDonors.mockResolvedValue(pagina(SYNC, [doador()]))
    svc.enviarConvite.mockResolvedValue({ ok: true })
    renderPage()
    const botao = await screen.findByTitle('Convidar pelo WhatsApp')
    fireEvent.click(botao)
    await waitFor(() => expect(svc.enviarConvite).toHaveBeenCalledWith('1', expect.any(String)))
    expect(screen.queryByText(/wa\.me/)).not.toBeInTheDocument()
  })

  it('contato bloqueado (409): mostra o aviso na linha, sem travar a tela', async () => {
    svc.getDonors.mockResolvedValue(pagina(SYNC, [doador()]))
    svc.enviarConvite.mockRejectedValue(new ApiError('parou', 409, 'CONTATO_BLOQUEADO'))
    renderPage()
    const botao = await screen.findByTitle('Convidar pelo WhatsApp')
    fireEvent.click(botao)
    expect(await screen.findByText(/pediu para não ser mais contatado/)).toBeInTheDocument()
  })

  it('WhatsApp desligado (503): aviso específico', async () => {
    svc.getDonors.mockResolvedValue(pagina(SYNC, [doador()]))
    svc.enviarConvite.mockRejectedValue(new ApiError('desligado', 503, 'WHATSAPP_DISABLED'))
    renderPage()
    fireEvent.click(await screen.findByTitle('Convidar pelo WhatsApp'))
    expect(await screen.findByText(/não configurado/)).toBeInTheDocument()
  })

  it('sem doador com whatsapp: botão de convite não aparece (só os de telefone e contatado)', async () => {
    svc.getDonors.mockResolvedValue(pagina(SYNC, [doador({ whatsapp: '' })]))
    renderPage()
    await waitFor(() => expect(svc.getDonors).toHaveBeenCalled())
    expect(screen.queryByTitle('Convidar pelo WhatsApp')).not.toBeInTheDocument()
  })
})
