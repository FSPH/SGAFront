import { describe, it, expect } from "vitest";
import {
  allEntries, computeAccess, expandKeys, filterGroups, flattenCatalog, grantBlockReason, indexByKey, moduleAllOn, overrideState, requiredBy,
  rolesPermissionUnion, setModule, setOverride, togglePermission,
} from "./permissionMatrixLogic";
import { catalogoPermissoesSchema } from "@/shared/identidade";

const catalog = catalogoPermissoesSchema.parse({
  modulos: [
    { modulo: "cadastros", permissoes: [
      { key: "cadastros.salas.ler", descricao: "Ver salas", platformOnly: false, implica: [] },
      { key: "cadastros.salas.escrever", descricao: "Editar salas", platformOnly: false, implica: ["cadastros.salas.ler"] },
      { key: "cadastros.unidades.ler", descricao: "Ver unidades", platformOnly: false, implica: [], concedivel: false },
    ] },
    { modulo: "captacao", permissoes: [
      { key: "captacao.atendimento", descricao: "Atendimento", platformOnly: false, implica: [] },
      { key: "captacao.campanhas.gerir", descricao: "Gerir campanhas", platformOnly: false, implica: ["captacao.atendimento"] },
    ] },
    { modulo: "plataforma", permissoes: [{ key: "plataforma.empresas.gerir", descricao: "Empresas", platformOnly: true, implica: [] }] },
  ],
});
const groups = flattenCatalog(catalog);
const entries = allEntries(groups);
const byKey = indexByKey(entries);

describe("catálogo", () => {
  it("omite chaves exclusivas da plataforma", () => {
    expect(entries.map((e) => e.key)).not.toContain("plataforma.empresas.gerir");
    expect(groups.map((g) => g.modulo)).toEqual(["cadastros", "captacao"]);
  });
  it("fecho de implicações", () => {
    expect([...expandKeys(["cadastros.salas.escrever"], byKey)].sort()).toEqual(["cadastros.salas.escrever", "cadastros.salas.ler"]);
  });
});

describe("togglePermission", () => {
  it("marcar escrever marca ler", () => {
    expect(togglePermission([], "cadastros.salas.escrever", byKey)).toEqual(["cadastros.salas.escrever", "cadastros.salas.ler"]);
  });
  it("desmarcar ler desmarca escrever; desmarcar escrever mantém ler", () => {
    const both = ["cadastros.salas.escrever", "cadastros.salas.ler"];
    expect(togglePermission(both, "cadastros.salas.ler", byKey)).toEqual([]);
    expect(togglePermission(both, "cadastros.salas.escrever", byKey)).toEqual(["cadastros.salas.ler"]);
  });
  it("gerir da captação implica atendimento", () => {
    expect(togglePermission([], "captacao.campanhas.gerir", byKey)).toEqual(["captacao.atendimento", "captacao.campanhas.gerir"]);
  });
  it("não adiciona o que o ator não pode conceder", () => {
    const canAdd = (k: string) => k !== "cadastros.salas.escrever";
    expect(togglePermission([], "cadastros.salas.escrever", byKey, canAdd)).toEqual([]);
  });
  it("permissão exigida por outra marcada não some sozinha", () => {
    expect(requiredBy("cadastros.salas.ler", ["cadastros.salas.escrever"], byKey)).toEqual(["cadastros.salas.escrever"]);
    expect(togglePermission(["cadastros.salas.escrever"], "cadastros.salas.ler", byKey)).toEqual(["cadastros.salas.escrever"]);
  });
});

describe("módulo", () => {
  const keys = groups[0].entries.map((e) => e.key);
  const canAdd = (k: string) => k !== "cadastros.unidades.ler";
  it("marcar módulo liga só o concedível e detecta 'tudo ligado'", () => {
    const on = setModule([], keys, true, byKey, canAdd);
    expect(on).toEqual(["cadastros.salas.escrever", "cadastros.salas.ler"]);
    expect(moduleAllOn(new Set(on), keys, canAdd)).toBe(true);
    expect(setModule(on, keys, false, byKey, canAdd)).toEqual([]);
  });
});

describe("filtro e bloqueio", () => {
  it("busca sem acento por chave, descrição e módulo", () => {
    const r = filterGroups(groups, "ATENDIMENTO", "todas", () => false);
    expect(r.flatMap((g) => g.entries.map((e) => e.key))).toEqual(["captacao.atendimento"]);
    expect(filterGroups(groups, "", "marcadas", (e) => e.key === "cadastros.salas.ler")).toHaveLength(1);
    expect(filterGroups(groups, "zzz", "todas", () => true)).toEqual([]);
  });
  it("motivo de bloqueio: concedivel, teto e plataforma", () => {
    const un = byKey.get("cadastros.unidades.ler")!;
    expect(grantBlockReason(un, { teto: null })).toMatch(/não pode conceder/);
    const sala = byKey.get("cadastros.salas.ler")!;
    expect(grantBlockReason(sala, { teto: null })).toBeNull();
    expect(grantBlockReason(sala, { teto: new Set() })).toMatch(/teto/);
    expect(grantBlockReason({ ...sala, platformOnly: true }, { teto: null })).toMatch(/plataforma/);
  });
});

describe("permissão efetiva", () => {
  const base = { entries, grants: [], denies: [], teto: null, isEmpresaAdmin: false } as const;
  it("papéis + grants - denies, com implicação", () => {
    const r = computeAccess({ ...base, rolePermissions: ["cadastros.salas.escrever"], grants: ["captacao.atendimento"], denies: [] });
    expect([...r.effective].sort()).toEqual(["cadastros.salas.escrever", "cadastros.salas.ler", "captacao.atendimento"]);
    expect(r.source.get("cadastros.salas.ler")).toBe("implicada");
    expect(r.source.get("captacao.atendimento")).toBe("permitida");
  });
  it("negar ler derruba escrever", () => {
    const r = computeAccess({ ...base, rolePermissions: ["cadastros.salas.escrever"], denies: ["cadastros.salas.ler"] });
    expect(r.effective.size).toBe(0);
    expect(r.source.get("cadastros.salas.escrever")).toBe("negada");
  });
  it("teto corta e administrador parte de todo o catálogo", () => {
    const r = computeAccess({ ...base, rolePermissions: [], isEmpresaAdmin: true, teto: ["cadastros.salas.escrever"] });
    expect([...r.effective].sort()).toEqual(["cadastros.salas.escrever", "cadastros.salas.ler"]);
    expect(r.source.get("captacao.atendimento")).toBe("fora-teto");
    const f = computeAccess({ ...base, rolePermissions: ["captacao.atendimento"], teto: ["cadastros.salas.ler"] });
    expect(f.source.get("captacao.atendimento")).toBe("fora-teto");
  });
  it("administrador sem teto conhecido tem tudo, menos o negado", () => {
    const r = computeAccess({ ...base, rolePermissions: [], isEmpresaAdmin: true, denies: ["captacao.atendimento"] });
    expect(r.effective.has("captacao.atendimento")).toBe(false);
    expect(r.effective.has("cadastros.unidades.ler")).toBe(true);
    expect(r.source.get("cadastros.unidades.ler")).toBe("admin");
  });
});

describe("estados individuais", () => {
  it("herdado/permitir/negar nunca coexistem", () => {
    let s = setOverride([], [], "a.b", "allow");
    expect(s).toEqual({ grants: ["a.b"], denies: [] });
    s = setOverride(s.grants, s.denies, "a.b", "deny");
    expect(s).toEqual({ grants: [], denies: ["a.b"] });
    expect(overrideState("a.b", s.grants, s.denies)).toBe("deny");
    s = setOverride(s.grants, s.denies, "a.b", "inherit");
    expect(overrideState("a.b", s.grants, s.denies)).toBe("inherit");
  });
  it("união de papéis", () => {
    const roles = [{ id: 1, permissoes: ["a"] }, { id: 2, permissoes: ["b"] }, { id: 3, permissoes: ["c"] }];
    expect([...rolesPermissionUnion(roles, [1, 3])].sort()).toEqual(["a", "c"]);
  });
});
