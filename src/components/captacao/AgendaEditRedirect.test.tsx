import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { AgendaEditRedirect } from "./AgendaEditRedirect";

afterEach(cleanup);

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/captacao/agendas/:id/editar" element={<AgendaEditRedirect />} />
        <Route path="/captacao/agendas/:id/configurar" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

describe("AgendaEditRedirect", () => {
  it("leva o link antigo /:id/editar para /:id/configurar", () => {
    renderAt("/captacao/agendas/12/editar");
    expect(screen.getByTestId("where")).toHaveTextContent("/captacao/agendas/12/configurar");
  });

  it("preserva um id inválido (a página de configuração mostra 'não encontrada')", () => {
    renderAt("/captacao/agendas/abc/editar");
    expect(screen.getByTestId("where")).toHaveTextContent("/captacao/agendas/abc/configurar");
  });
});
