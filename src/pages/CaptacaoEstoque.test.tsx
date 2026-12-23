import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'

const perms = vi.hoisted(() => ({ canEditEstoqueParams: vi.fn(() => false), canManageInternalNotifications: vi.fn(() => false) }))
vi.mock('@/utils/routePermissions', () => perms)

const svc = vi.hoisted(() => ({
  getEstoque: vi.fn(),
  getMensagemTemplate: vi.fn(),
  getMensagemModelo: vi.fn(),
  patchMensagemTemplate: vi.fn(),
}))
vi.mock('@/services/estoqueService', () => ({ estoqueService: svc }))

// Página pesada: o shell só expõe as ações do cabeçalho e o conteúdo; o histórico de convocações tem a própria suíte.
vi.mock('@/components/captacao/CaptacaoShell', () => ({
  CaptacaoShell: ({ actions, children }: { actions?: React.ReactNode; children: React.ReactNode }) => (
    <div><header>{actions}</header>{children}</div>
  ),
}))
vi.mock('@/components/captacao/hemovida/ConvocacoesHistorico', () => ({ ConvocacoesHistorico: () => null }))

import { ADMIN_ROUTES } from '@/lib/adminRoutes'
import CaptacaoEstoquePage from './CaptacaoEstoque'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const LINK = /Textos do WhatsApp: Notificações do Sistema/

const renderPage = async () => {
  svc.getEstoque.mockResolvedValue({ itens: [], total: 0, atualizadoEm: null })
  render(
    <MemoryRouter initialEntries={['/captacao/estoque']}>
      <Routes>
        <Route path="/captacao/estoque" element={<CaptacaoEstoquePage />} />
        <Route path={ADMIN_ROUTES.notificacoes} element={<p>Tela de Notificações do Sistema</p>} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByText('Nenhum dado de estoque disponível')
}

describe('CaptacaoEstoque: textos ao doador movidos para Notificações do Sistema', () => {
  it('com a permissão de Notificações mostra o link e ele leva para /admin/notificacoes', async () => {
    perms.canManageInternalNotifications.mockReturnValue(true)
    await renderPage()
    const link = screen.getByRole('link', { name: LINK })
    expect(link).toHaveAttribute('href', '/admin/notificacoes')
    fireEvent.click(link)
    expect(await screen.findByText('Tela de Notificações do Sistema')).toBeInTheDocument()
  })

  it('sem a permissão de Notificações não mostra o link (evita levar o usuário para o /403)', async () => {
    perms.canManageInternalNotifications.mockReturnValue(false)
    await renderPage()
    expect(screen.queryByRole('link', { name: LINK })).toBeNull()
  })

  it('o editor de textos não fica mais no Estoque: não renderiza os campos nem consulta os textos', async () => {
    perms.canManageInternalNotifications.mockReturnValue(true)
    await renderPage()
    expect(screen.queryByLabelText('Convocação por estoque crítico')).toBeNull()
    expect(svc.getMensagemTemplate).not.toHaveBeenCalled()
    expect(svc.getMensagemModelo).not.toHaveBeenCalled()
  })
})
