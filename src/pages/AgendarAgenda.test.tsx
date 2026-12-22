import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { HashRouter, Route, Routes } from "react-router";

// O fluxo e a moldura são testados à parte: aqui só interessa o que a página entrega ao fluxo e o que sobra na URL.
const fluxoProps = vi.fn();
vi.mock("@/components/agendar/AgendarFluxo", () => ({
  AgendarFluxo: (props: { slug: string; convocacaoToken?: string }) => {
    fluxoProps(props);
    return <p data-testid="fluxo">{props.slug}:{props.convocacaoToken ?? "sem-token"}</p>;
  },
}));
vi.mock("@/components/agendar/PublicShell", () => ({
  PublicShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import AgendarAgendaPage from "./AgendarAgenda";

const CV = "C".repeat(43);

const renderAt = (hash: string) => {
  window.location.hash = hash;
  return render(
    <HashRouter>
      <Routes><Route path="/agendar/:slug" element={<AgendarAgendaPage />} /></Routes>
    </HashRouter>,
  );
};

afterEach(() => { cleanup(); vi.clearAllMocks(); window.location.hash = ""; });

describe("AgendarAgendaPage: link da convocação (cv)", () => {
  it("lê o cv do hash para a memória, passa ao fluxo e o tira da URL visível (mantendo a empresa)", async () => {
    window.location.hash = `#/agendar/doacao-centro?empresa=acme&cv=${CV}`;
    const tamanhoHistorico = window.history.length;
    renderAt(window.location.hash);
    expect(await screen.findByTestId("fluxo")).toHaveTextContent(`doacao-centro:${CV}`);
    await waitFor(() => expect(window.location.hash).toBe("#/agendar/doacao-centro?empresa=acme"));
    // replace: nenhuma entrada nova no histórico com o token
    expect(window.history.length).toBe(tamanhoHistorico);
    // depois de sair da URL o token continua no estado (vai no POST)
    expect(screen.getByTestId("fluxo")).toHaveTextContent(`doacao-centro:${CV}`);
    expect(fluxoProps).toHaveBeenLastCalledWith(expect.objectContaining({ convocacaoToken: CV }));
  });

  it("cv mal formado é descartado (não vai ao fluxo) e também sai da URL", async () => {
    renderAt("#/agendar/doacao-centro?cv=lixo");
    expect(await screen.findByTestId("fluxo")).toHaveTextContent("doacao-centro:sem-token");
    await waitFor(() => expect(window.location.hash).toBe("#/agendar/doacao-centro"));
  });

  it("sem cv: a URL fica como está e o fluxo não recebe token", async () => {
    renderAt("#/agendar/doacao-centro?empresa=acme");
    expect(await screen.findByTestId("fluxo")).toHaveTextContent("doacao-centro:sem-token");
    expect(window.location.hash).toBe("#/agendar/doacao-centro?empresa=acme");
  });
});
