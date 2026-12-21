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

import { ApiError } from '@/lib/apiClient'
import { hemovidaService } from '@/services/hemovidaService'
import type { HemovidaPageResult } from '@/services/hemovidaService'
import type { HemovidaSyncStatus } from '@/shared/hemovida'
import CaptacaoDoadores from './CaptacaoDoadores'

const svc = vi.mocked(hemovidaService)

const SYNC: HemovidaSyncStatus = {
  atualizadoEm: '2026-12-21T10:00:00.000Z', defasagemSegundos: 60, desatualizado: false, convocacaoBloqueada: false,
  emAndamento: false, ultimoStatus: 'SUCESSO', ultimoErroCodigo: null, totalDoadores: 0, syncManualDisponivelEm: null,
}

const pagina = (sync: HemovidaSyncStatus | undefined = SYNC): HemovidaPageResult => ({
  data: [], total: 0, page: 0, pageSize: 50, totalPages: 1, sync,
  counts: { CUMPRIDO: 0, PROXIMO: 0, AGUARDANDO: 0, total: 0, prontos: 0, ajuste: 0, invalidos: 0, contatados: 0, prontosNoCumprido: 0, mediaDiasAguardando: 0 },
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
