import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

vi.mock('@/services/hemovidaConvocacaoService', () => ({
  CONVOCACOES_PAGE_SIZE: 20,
  hemovidaConvocacaoService: { listar: vi.fn(), detalhe: vi.fn() },
}))

import { hemovidaConvocacaoService } from '@/services/hemovidaConvocacaoService'
import type { HemovidaConvocacao, HemovidaConvocacaoEnvio } from '@/services/hemovidaConvocacaoService'
import { ConvocacoesHistorico } from './ConvocacoesHistorico'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const svc = vi.mocked(hemovidaConvocacaoService)

const SEM_RESPOSTAS = { AGUARDANDO_RESPOSTA: 0, CONFIRMADA: 0, RECUSADA: 0, BLOQUEADA: 0, EXPIRADA: 0, SUBSTITUIDA: 0 }

const conv = (id: number, over: Partial<HemovidaConvocacao> = {}): HemovidaConvocacao => ({
  id, tipoSanguineo: 'A-', situacaoEstoque: 'EMERGENCIA', quantidadeEstoque: 1, modo: 'TODOS',
  totalDestinatarios: 5, criadoEm: '2026-12-10T13:00:00Z', criadoPorNome: 'Operador',
  agenda: { id: 3, name: 'Doação Centro' }, contadores: { PENDING: 1, SENT: 3, FAILED: 1, CANCELED: 0 }, respostas: SEM_RESPOSTAS,
  ...over,
})

let envioId = 0
const envio = (over: Partial<HemovidaConvocacaoEnvio> = {}): HemovidaConvocacaoEnvio => ({
  id: ++envioId, registro: 'R1', tipo: 'CONVOCACAO', conversaEstado: null, status: 'SENT', sentAt: null, lastError: null, ...over,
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
      envios: [envio({ status: 'FAILED', lastError: 'número inexistente' })],
    })
    render(<ConvocacoesHistorico />)
    expect(await screen.findByText('Operador')).toBeInTheDocument()
    expect(screen.getByText(/3 enviados, 1 falhas, 1 pendentes, 0 cancelados/)).toBeInTheDocument()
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
    svc.detalhe.mockResolvedValue({ convocacao: conv(7), envios: [envio({ sentAt: '2026-12-10T13:05:00Z' })] })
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
      envios: [{ ...envio({ status: 'PENDING' }), telefone: '5579999990000', texto: 'Olá, Ana!' } as never],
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
  it('mostra a agenda vinculada ("Sem agenda" nas antigas), cancelados e o resumo das respostas', async () => {
    svc.listar.mockResolvedValue({
      itens: [
        conv(1, {
          contadores: { PENDING: 0, SENT: 16, FAILED: 0, CANCELED: 2 },
          respostas: { ...SEM_RESPOSTAS, CONFIRMADA: 12, RECUSADA: 3, BLOQUEADA: 1 },
        }),
        conv(2, { agenda: null, criadoPorNome: 'Outro' }),
      ],
      total: 2,
    })
    render(<ConvocacoesHistorico />)
    expect(await screen.findByText('Doação Centro')).toBeInTheDocument()
    expect(screen.getByText('Sem agenda')).toBeInTheDocument()
    expect(screen.getByText(/16 enviados, 0 falhas, 0 pendentes, 2 cancelados/)).toBeInTheDocument()
    expect(screen.getByText('12 confirmaram')).toBeInTheDocument()
    expect(screen.getByText('3 recusaram')).toBeInTheDocument()
    expect(screen.getByText('1 bloqueou')).toBeInTheDocument()
    expect(screen.getByText('Sem respostas')).toBeInTheDocument()
  })

  it('envios: tipo (Convocação/Resposta), status Cancelado e o estado da conversa só na convocação, sem o texto do doador', async () => {
    svc.listar.mockResolvedValue({ itens: [conv(7)], total: 1 })
    svc.detalhe.mockResolvedValue({
      convocacao: conv(7),
      envios: [
        envio({ registro: 'R1', conversaEstado: 'CONFIRMADA' }),
        envio({ registro: 'R1', tipo: 'RESPOSTA_SIM', status: 'PENDING' }),
        envio({ registro: 'R2', status: 'CANCELED', lastError: 'CONTATO_BLOQUEADO' }),
        { ...envio({ registro: 'R3', conversaEstado: 'BLOQUEADA' }), respostaTexto: 'PARE de me mandar', motivoBloqueio: 'pediu para sair' } as never,
      ],
    })
    render(<ConvocacoesHistorico />)
    fireEvent.click(await screen.findByRole('button', { name: /Ver envios/ }))
    const tabela = await screen.findByRole('table', { name: 'Envios da convocação' })
    // duas linhas do mesmo registro (convocação + resposta automática) convivem
    expect(within(tabela).getAllByText('R1')).toHaveLength(2)
    expect(within(tabela).getAllByText('Convocação')).toHaveLength(3)
    expect(within(tabela).getByText('Resposta')).toBeInTheDocument()
    expect(within(tabela).getByText('Confirmado')).toBeInTheDocument()
    expect(within(tabela).getByText('Bloqueado')).toBeInTheDocument()
    expect(within(tabela).getByText('Cancelado')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('PARE de me mandar')
    expect(document.body.textContent).not.toContain('pediu para sair')
  })
})
