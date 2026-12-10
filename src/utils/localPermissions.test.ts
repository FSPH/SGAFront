import { describe, it, expect } from "vitest";
import { hasLocalRoutePermission, localCaptacaoAccess, localHomePath, localIsAdmin } from "./localPermissions";

describe("localPermissions", () => {
  it("rota por permissão nomeada, por segmento mais longo", () => {
    const p = ["cadastros.unidades.ler"];
    expect(hasLocalRoutePermission("/admin/unidades", p)).toBe(true);
    expect(hasLocalRoutePermission("/admin/unidades/3", p)).toBe(true);
    expect(hasLocalRoutePermission("/admin/servicos", p)).toBe(false);
    expect(hasLocalRoutePermission("/admin", p)).toBe(true); // índice: qualquer tela de administração
    expect(hasLocalRoutePermission("/admin/fluxo", ["acompanhamento.fluxo.ler"])).toBe(true);
    expect(hasLocalRoutePermission("/admin/fluxos", ["acompanhamento.fluxo.ler"])).toBe(false);
  });

  it("fecha /admin/totems e rotas desconhecidas; '/' é livre", () => {
    expect(hasLocalRoutePermission("/admin/totems", [])).toBe(false);
    expect(hasLocalRoutePermission("/admin/totems", ["dispositivos.totens.ler"])).toBe(true);
    expect(hasLocalRoutePermission("/qualquer-coisa", ["app.acessar"])).toBe(false);
    expect(hasLocalRoutePermission("/", [])).toBe(true);
  });

  it("Captação: atendimento x gestão", () => {
    expect(localCaptacaoAccess(["captacao.atendimento"])).toEqual({ management: false, attendance: true });
    expect(localCaptacaoAccess(["captacao.campanhas.gerir"])).toEqual({ management: true, attendance: true });
    expect(hasLocalRoutePermission("/captacao/campanhas", ["captacao.atendimento"])).toBe(false);
    expect(hasLocalRoutePermission("/captacao/campanhas/nova", ["captacao.campanhas.gerir"])).toBe(true);
    expect(hasLocalRoutePermission("/captacao/atendimento", ["captacao.atendimento"])).toBe(true);
    expect(hasLocalRoutePermission("/recepcao", ["captacao.atendimento"])).toBe(true);
  });

  it("super-admin só enxerga a plataforma", () => {
    const sa = ["plataforma.empresas.gerir"];
    expect(localHomePath(sa)).toBe("/plataforma");
    expect(hasLocalRoutePermission("/quick-access", sa)).toBe(false);
    expect(hasLocalRoutePermission("/admin/unidades", sa)).toBe(false);
    expect(hasLocalRoutePermission("/plataforma", ["app.acessar"])).toBe(false);
  });

  it("tela inicial e administrador", () => {
    expect(localHomePath(["app.acessar", "chamada.operar"])).toBe("/quick-access");
    expect(localHomePath(["chamada.operar"])).toBe("/operator");
    expect(localHomePath(["analytics.ler"])).toBe("/admin");
    expect(localHomePath([])).toBeNull();
    expect(localIsAdmin(["sistema.consentimento.gerir"])).toBe(true);
    expect(localIsAdmin(["app.acessar"])).toBe(false);
  });

  it("usuários e papéis: telas próprias e liberam o índice /admin", () => {
    expect(hasLocalRoutePermission("/admin/usuarios", ["usuarios.ler"])).toBe(true);
    expect(hasLocalRoutePermission("/admin/usuarios", ["usuarios.gerir"])).toBe(true);
    expect(hasLocalRoutePermission("/admin/usuarios", ["papeis.ler"])).toBe(false);
    expect(hasLocalRoutePermission("/admin/papeis", ["papeis.gerir"])).toBe(true);
    expect(hasLocalRoutePermission("/admin/papeis", ["cadastros.unidades.ler"])).toBe(false);
    expect(hasLocalRoutePermission("/admin", ["papeis.ler"])).toBe(true);
    expect(hasLocalRoutePermission("/plataforma/papeis", ["plataforma.empresas.gerir"])).toBe(true);
    expect(hasLocalRoutePermission("/plataforma/usuarios", ["usuarios.gerir"])).toBe(false);
  });
});
