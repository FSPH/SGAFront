import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/services/hemovidaConvocacaoService', () => ({
  CONVOCACOES_PAGE_SIZE: 20,
  hemovidaConvocacaoService: { listar: vi.fn(), detalhe: vi.fn() },
}))

import { hemovidaConvocacaoService } from '@/services/hemovidaConvocacaoService'
import type { HemovidaConvocacao } from '@/services/hemovidaConvocacaoService'
import { ConvocacoesHistorico } from './ConvocacoesHistorico'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const svc = vi.mocked(hemovidaConvocacaoService)

const conv = (id: number): HemovidaConvocacao => ({
  id, tipoSanguineo: 'A-', situacaoEstoque: 'EMERGENCIA', quantidadeEstoque: 1, modo: 'TODOS',
  totalDestinatarios: 5, criadoEm: '2026-12-10T13:00:00Z', criadoPorNome: 'Operador', contadores: { PENDING: 1, SENT: 3, FAILED: 1 },
})

describe('ConvocacoesHistorico', () => {
  it('estado vazio explica onde disparar', async () => {
    svc.listar.mockResolvedValue({ itens: [], total: 0 })
    render(<ConvocacoesHistorico />)
    expect(await screen.findByText('Nenhuma convocação ainda')).toBeInTheDocument()
  })

  it('expande a linha e mostra os envios com status', async () => {
    svc.listar.mockResolvedValue({ itens: [conv(7)], total: 1 })
    svc.detalhe.mockResolvedValue({
      convocacao: conv(7),
      envios: [{ registro: 'R1', status: 'FAILED', sentAt: null, lastError: 'número inexistente' }],
    })
    render(<ConvocacoesHistorico />)
    expect(await screen.findByText('Operador')).toBeInTheDocument()
    expect(screen.getByText(/3 enviados, 1 falhas, 1 pendentes/)).toBeInTheDocument()
    const toggle = screen.getByRole('button', { name: /Ver envios/ })
    fireEvent.click(toggle)
    expect(await screen.findByText('R1')).toBeInTheDocument()
    expect(screen.getByText('Falhou')).toBeInTheDocument()
    expect(svc.detalhe).toHaveBeenCalledWith(7)
    expect(screen.getByRole('button', { name: /Ocultar envios/ })).toHaveAttribute('aria-expanded', 'true')
  })

  it('pagina quando há mais que uma página', async () => {
    svc.listar.mockResolvedValue({ itens: [conv(1)], total: 45 })
    render(<ConvocacoesHistorico />)
    expect(await screen.findByText('Página 1 de 3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(svc.listar).toHaveBeenLastCalledWith(1)
  })

  it('erro ao carregar: alerta com tentar novamente', async () => {
    svc.listar.mockRejectedValue(new Error('falhou'))
    render(<ConvocacoesHistorico />)
    expect(await screen.findByRole('alert')).toHaveTextContent('falhou')
  })

  it('tentar novamente recarrega a mesma página e mostra os dados', async () => {
    svc.listar.mockRejectedValueOnce(new Error('falhou')).mockResolvedValue({ itens: [conv(2)], total: 1 })
    render(<ConvocacoesHistorico />)
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText('Operador')).toBeInTheDocument()
    expect(svc.listar).toHaveBeenLastCalledWith(0)
  })

  it('detalhe com erro: alerta e "Tentar de novo" busca de novo', async () => {
    svc.listar.mockResolvedValue({ itens: [conv(7)], total: 1 })
    svc.detalhe.mockRejectedValueOnce(new Error('sem rede')).mockResolvedValue({ convocacao: conv(7), envios: [] })
    render(<ConvocacoesHistorico />)
    fireEvent.click(await screen.findByRole('button', { name: /Ver envios/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('sem rede')
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByText('Nenhum envio registrado nesta convocação.')).toBeInTheDocument()
    expect(svc.detalhe).toHaveBeenCalledTimes(2)
  })

  it('recolher e expandir de novo não refaz a consulta do detalhe (cache)', async () => {
    svc.listar.mockResolvedValue({ itens: [conv(7)], total: 1 })
    svc.detalhe.mockResolvedValue({ convocacao: conv(7), envios: [{ registro: 'R1', status: 'SENT', sentAt: '2026-12-10T13:05:00Z', lastError: null }] })
    render(<ConvocacoesHistorico />)
    fireEvent.click(await screen.findByRole('button', { name: /Ver envios/ }))
    expect(await screen.findByText('Enviado')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Ocultar envios/ }))
    expect(screen.queryByText('R1')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Ver envios/ }))
    expect(await screen.findByText('R1')).toBeInTheDocument()
    expect(svc.detalhe).toHaveBeenCalledTimes(1)
  })

  it('envios nunca exibem telefone nem texto da mensagem (só registro, status, horário e código de erro)', async () => {
    svc.listar.mockResolvedValue({ itens: [conv(7)], total: 1 })
    svc.detalhe.mockResolvedValue({
      convocacao: conv(7),
      // mesmo que o back vazasse campos extras, a tela não os renderiza
      envios: [{ registro: 'R1', status: 'PENDING', sentAt: null, lastError: null, telefone: '5579999990000', texto: 'Olá, Ana!' } as never],
    })
    render(<ConvocacoesHistorico />)
    fireEvent.click(await screen.findByRole('button', { name: /Ver envios/ }))
    expect(await screen.findByText('Pendente')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('5579999990000')
    expect(document.body.textContent).not.toContain('Olá, Ana')
  })

  it('novo disparo (refreshKey) volta para a página 0 e recarrega', async () => {
    svc.listar.mockResolvedValue({ itens: [conv(1)], total: 45 })
    const { rerender } = render(<ConvocacoesHistorico refreshKey={0} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Próxima página' }))
    expect(await screen.findByText('Página 2 de 3')).toBeInTheDocument()
    rerender(<ConvocacoesHistorico refreshKey={1} />)
    expect(await screen.findByText('Página 1 de 3')).toBeInTheDocument()
    expect(svc.listar).toHaveBeenLastCalledWith(0)
  })
})
