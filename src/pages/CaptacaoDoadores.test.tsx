import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

vi.mock('@/components/layout/Navbar', () => ({ Navbar: () => <nav aria-label="menu" /> }))
vi.mock('@/services/hemovidaService', () => ({
  hemovidaService: {
    getDonors: vi.fn(), getSyncStatus: vi.fn(), syncNow: vi.fn(),
    markContacted: vi.fn(), unmarkContacted: vi.fn(), updatePhone: vi.fn(), deletePhone: vi.fn(),
  },
}))
// O diálogo real é testado em ConvocarDoadoresDialog.test.tsx: aqui só o contrato com a página (props e onConvocado).
vi.mock('@/components/captacao/hemovida/ConvocarDoadoresDialog', () => ({
  ConvocarDoadoresDialog: (p: { doadorUnico: { registro: string; nome: string }; onClose: () => void; onConvocado: (r: { id: number; totalDestinatarios: number }) => void }) => (
    <div role="dialog" aria-label={`Convite ${p.doadorUnico.nome}`}>
      <span>registro {p.doadorUnico.registro}</span>
      <button onClick={() => p.onConvocado({ id: 1, totalDestinatarios: 1 })}>simular envio</button>
      <button onClick={p.onClose}>simular fechar</button>
    </div>
  ),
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

describe('CaptacaoDoadores: convite individual (mesmo diálogo/endpoint da convocação)', () => {
  it('clicar em "Convidar pelo WhatsApp" abre o diálogo em modo individual com o doador da linha', async () => {
    svc.getDonors.mockResolvedValue(pagina(SYNC, [doador({ registro: '9', nome: 'BIA LIMA', situacao: 'PROXIMO DO RETORNO' })]))
    renderPage()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(await screen.findByTitle('Convidar pelo WhatsApp'))
    const dialogo = await screen.findByRole('dialog', { name: 'Convite BIA LIMA' })
    expect(dialogo).toHaveTextContent('registro 9')
    expect(screen.queryByText(/wa\.me/)).not.toBeInTheDocument()
  })

  it('convite agendado: avisa e NÃO marca contatado (quem marca é o worker após o envio)', async () => {
    svc.getDonors.mockResolvedValue(pagina(SYNC, [doador()]))
    renderPage()
    fireEvent.click(await screen.findByTitle('Convidar pelo WhatsApp'))
    fireEvent.click(await screen.findByRole('button', { name: 'simular envio' }))
    expect(await screen.findByText(/Convite agendado para ANA SOUZA/)).toBeInTheDocument()
    expect(svc.markContacted).not.toHaveBeenCalled()
    expect(screen.queryByText(/Contatado em/)).not.toBeInTheDocument()
  })

  it('fechar o diálogo remove-o da tela', async () => {
    svc.getDonors.mockResolvedValue(pagina(SYNC, [doador()]))
    renderPage()
    fireEvent.click(await screen.findByTitle('Convidar pelo WhatsApp'))
    fireEvent.click(await screen.findByRole('button', { name: 'simular fechar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('sem o antigo editor local de mensagens (botão "Mensagens")', async () => {
    renderPage()
    await waitFor(() => expect(svc.getDonors).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: /Mensagens/ })).not.toBeInTheDocument()
  })

  it('sem doador com whatsapp: botão de convite não aparece (só os de telefone e contatado)', async () => {
    svc.getDonors.mockResolvedValue(pagina(SYNC, [doador({ whatsapp: '' })]))
    renderPage()
    await waitFor(() => expect(svc.getDonors).toHaveBeenCalled())
    expect(screen.queryByTitle('Convidar pelo WhatsApp')).not.toBeInTheDocument()
  })
})
