import { describe, expect, it } from "vitest";
import {
  emptyGoalsForm, extraQuestions, FIRST_TIME_PCT_SUGGESTION, goalsToForm, goalsToPayload, newMeta, newOpcao, newSituacao, shapeGoalsForm, simNaoOptions,
  validateGoals, withAsk, withoutGoalIds, withResponseType, type GoalsForm, type MetaForm,
} from "./campanhaGoals";
import { makeCampanha } from "./testFixtures";

const fixture = () => goalsToForm(makeCampanha().goals);
const meta = (p: Partial<MetaForm> = {}): MetaForm => ({ ...newMeta(), nome: "Tipo", opcoes: [{ ...newOpcao("A"), meta: "5" }, newOpcao("B")], ...p });
const goals = (p: Partial<GoalsForm> = {}): GoalsForm => ({ ...emptyGoalsForm(), ...p });

describe("campanhaGoals: conversões", () => {
  it("sugestão de primeira vez", () => {
    expect(FIRST_TIME_PCT_SUGGESTION).toBe(30);
  });

  it("sem goals (listagem/campanha nova) vira formulário vazio", () => {
    expect(goalsToForm(undefined)).toEqual({ metas: [], situacoes: [] });
  });

  it("detalhe -> formulário -> corpo mantém ids, ordem, alvos e prioridade", () => {
    const f = fixture();
    expect(f.metas[0]).toMatchObject({ uid: "m7", id: 7, nome: "Tipo sanguíneo", perguntar: true, perguntaTexto: "Qual é o seu tipo sanguíneo?" });
    expect(f.metas[0].opcoes[2]).toMatchObject({ id: 72, meta: "", prioritaria: false });
    expect(goalsToPayload(f)).toEqual({
      metas: [{
        id: 7, nome: "Tipo sanguíneo", tipoResposta: "LISTA", perguntar: true, perguntaTexto: "Qual é o seu tipo sanguíneo?", obrigatoria: false,
        opcoes: [{ id: 70, nome: "O-", meta: 40, prioritaria: true }, { id: 71, nome: "A+", meta: 60, prioritaria: false }, { id: 72, nome: "B+", meta: null, prioritaria: false }],
      }],
      situacoes: [{ id: 9, nome: "Primeira doação", meta: 50, perguntar: false, perguntaTexto: null }],
    });
  });

  it("uids derivados dos ids: duas conversões do mesmo detalhe são iguais (base do 'dirty')", () => {
    expect(fixture()).toEqual(fixture());
  });

  it("corpo: apara nomes, vazio vira null e alvo inválido vira null (a validação barra antes)", () => {
    const payload = goalsToPayload(goals({
      metas: [meta({ nome: "  Tipo  ", perguntaTexto: "  ", opcoes: [{ ...newOpcao(" A "), meta: " 7 " }, { ...newOpcao("B"), meta: "x" }] })],
      situacoes: [{ ...newSituacao(), nome: " Gestante ", meta: "", perguntar: true, perguntaTexto: " Está grávida? " }],
    }));
    expect(payload.metas[0]).toMatchObject({ id: null, nome: "Tipo", perguntaTexto: null });
    expect(payload.metas[0].opcoes).toEqual([{ id: null, nome: "A", meta: 7, prioritaria: false }, { id: null, nome: "B", meta: null, prioritaria: false }]);
    expect(payload.situacoes[0]).toEqual({ id: null, nome: "Gestante", meta: null, perguntar: true, perguntaTexto: "Está grávida?" });
  });

  it("cópia para outra campanha: sem ids e com uids novos", () => {
    const copy = withoutGoalIds(fixture());
    expect(copy.metas[0].id).toBeNull();
    expect(copy.metas[0].opcoes.every((o) => o.id === null)).toBe(true);
    expect(copy.situacoes[0].id).toBeNull();
    expect(copy.metas[0].uid).not.toBe("m7");
    expect(copy.metas[0].nome).toBe("Tipo sanguíneo");
  });

  it("Sim/Não: reaproveita opções existentes (id, alvo, prioridade) e cria as que faltam, nessa ordem", () => {
    const current = [{ ...newOpcao("não"), id: 5, meta: "9", prioritaria: true }];
    const [sim, nao] = simNaoOptions(current);
    expect(sim).toMatchObject({ nome: "Sim", id: null, meta: "" });
    expect(nao).toMatchObject({ nome: "Não", id: 5, meta: "9", prioritaria: true });
  });

  it("troca de tipo: Sim/Não fixa as duas opções; voltar a Lista mantém as atuais; igual não muda", () => {
    const m = meta();
    expect(withResponseType(m, "LISTA")).toBe(m);
    const yn = withResponseType(m, "SIM_NAO");
    expect(yn.tipoResposta).toBe("SIM_NAO");
    expect(yn.opcoes.map((o) => o.nome)).toEqual(["Sim", "Não"]);
    expect(withResponseType(yn, "LISTA").opcoes).toBe(yn.opcoes);
    expect(withResponseType({ ...yn, opcoes: [] }, "LISTA").opcoes).toHaveLength(1);
  });

  it("desligar a pergunta desliga 'obrigatória'", () => {
    const on = withAsk(meta({ perguntar: true, obrigatoria: true }), true);
    expect(on.obrigatoria).toBe(true);
    expect(withAsk(on, false)).toMatchObject({ perguntar: false, obrigatoria: false });
  });
});

describe("validateGoals (espelha o back; mesmos caminhos)", () => {
  it("válido: sem erros", () => {
    expect(validateGoals(fixture())).toEqual({});
    expect(validateGoals(emptyGoalsForm())).toEqual({});
  });

  it("meta: nome, repetição sem acento/caixa, pergunta e obrigatória", () => {
    const e = validateGoals(goals({
      metas: [
        meta({ nome: " " }),
        meta({ nome: "Árvore", perguntar: true, perguntaTexto: "" }),
        meta({ nome: "arvore", obrigatoria: true }),
        meta({ nome: "x".repeat(61), perguntar: true, perguntaTexto: "p".repeat(201) }),
      ],
    }));
    expect(e["customGoals.metas.0.nome"]).toBe("Informe o nome do campo");
    expect(e["customGoals.metas.1.perguntaTexto"]).toBe("Informe o texto da pergunta");
    expect(e["customGoals.metas.2.nome"]).toBe("Nome repetido");
    expect(e["customGoals.metas.2.obrigatoria"]).toMatch(/pergunta/);
    expect(e["customGoals.metas.3.nome"]).toBe("Até 60 caracteres");
    expect(e["customGoals.metas.3.perguntaTexto"]).toBe("Até 200 caracteres");
  });

  it("opções: lista exige 1 (2 se perguntar), nome, repetição, alvo 1..100.000 e teto de 30", () => {
    const e = validateGoals(goals({
      metas: [
        meta({ opcoes: [] }),
        meta({ nome: "M2", perguntar: true, perguntaTexto: "Q?", opcoes: [newOpcao("só uma")] }),
        meta({ nome: "M3", opcoes: [newOpcao(""), newOpcao("Sim"), newOpcao("sim")] }),
        meta({ nome: "M4", opcoes: [{ ...newOpcao("A"), meta: "0" }, { ...newOpcao("B"), meta: "100001" }, { ...newOpcao("C"), meta: "abc" }, { ...newOpcao("D"), meta: "100000" }] }),
        meta({ nome: "M5", opcoes: Array.from({ length: 31 }, (_, i) => newOpcao(`o${i}`)) }),
        meta({ nome: "M6", tipoResposta: "SIM_NAO", opcoes: [] }),
      ],
    }));
    expect(e["customGoals.metas.0.opcoes"]).toBe("Informe ao menos uma opção");
    expect(e["customGoals.metas.1.opcoes"]).toMatch(/ao menos duas/);
    expect(e["customGoals.metas.2.opcoes.0.nome"]).toBe("Informe o nome da opção");
    expect(e["customGoals.metas.2.opcoes.2.nome"]).toBe("Opção repetida");
    expect(["0", "1", "2"].map((j) => e[`customGoals.metas.3.opcoes.${j}.meta`])).toEqual(Array(3).fill("Inteiro entre 1 e 100.000"));
    expect(e["customGoals.metas.3.opcoes.3.meta"]).toBeUndefined();
    expect(e["customGoals.metas.4.opcoes"]).toBe("No máximo 30 opções");
    expect(e["customGoals.metas.5.opcoes"]).toBeUndefined(); // Sim/Não sem opções: o back as cria
  });

  it("situações: nome, repetição, alvo, pergunta e limites de quantidade", () => {
    const sit = (p: object) => ({ ...newSituacao(), nome: "S", ...p });
    const e = validateGoals(goals({
      situacoes: [sit({ nome: "" }), sit({ nome: "Gestante" }), sit({ nome: "gestante", meta: "0" }), sit({ nome: "Outra", perguntar: true }), sit({ nome: "y".repeat(81) })],
    }));
    expect(e["customGoals.situacoes.0.nome"]).toBe("Informe o nome da situação");
    expect(e["customGoals.situacoes.2.nome"]).toBe("Nome repetido");
    expect(e["customGoals.situacoes.2.meta"]).toBe("Inteiro entre 1 e 100.000");
    expect(e["customGoals.situacoes.3.perguntaTexto"]).toBe("Informe o texto da pergunta");
    expect(e["customGoals.situacoes.4.nome"]).toBe("Até 80 caracteres");
    const many = validateGoals(goals({
      metas: Array.from({ length: 11 }, (_, i) => meta({ nome: `m${i}` })),
      situacoes: Array.from({ length: 11 }, (_, i) => sit({ nome: `s${i}` })),
    }));
    expect(many["customGoals.metas"]).toBe("No máximo 10 metas");
    expect(many["customGoals.situacoes"]).toBe("No máximo 10 situações");
  });
});

describe("extraQuestions", () => {
  it("lista metas e depois situações com 'Perguntar' ligado e texto", () => {
    const f = goals({
      metas: [
        meta({ perguntar: true, perguntaTexto: " Tipo? ", obrigatoria: true }),
        meta({ nome: "Sem pergunta" }),
        meta({ nome: "Sim", tipoResposta: "SIM_NAO", perguntar: true, perguntaTexto: "Já doou?" }),
        meta({ nome: "Sem texto", perguntar: true, perguntaTexto: " " }),
      ],
      situacoes: [{ ...newSituacao(), nome: "G", perguntar: true, perguntaTexto: "Gestante?" }, { ...newSituacao(), nome: "H", perguntar: false, perguntaTexto: "oculta" }],
    });
    expect(extraQuestions(f).map((q) => [q.text, q.kind, q.required])).toEqual([
      ["Tipo?", "Lista de opções", true], ["Já doou?", "Sim ou não", false], ["Gestante?", "Situação", false],
    ]);
    expect(extraQuestions(emptyGoalsForm())).toEqual([]);
  });
});

describe("shapeGoalsForm (rascunho)", () => {
  const raw = () => JSON.parse(JSON.stringify(withoutGoalIds(fixture())));

  it("aceita o que foi serializado e gera uids novos, sem ids", () => {
    const back = shapeGoalsForm(raw())!;
    expect(back.metas[0].nome).toBe("Tipo sanguíneo");
    expect(back.metas[0].id).toBeNull();
    expect(back.situacoes[0].nome).toBe("Primeira doação");
    expect(goalsToPayload(back)).toEqual(goalsToPayload(withoutGoalIds(fixture())));
  });

  it("trunca textos acima dos limites", () => {
    const r = raw();
    r.metas[0].nome = "n".repeat(100);
    expect(shapeGoalsForm(r)!.metas[0].nome).toHaveLength(60);
  });

  it("rejeita formato inválido", () => {
    expect(shapeGoalsForm(null)).toBeNull();
    expect(shapeGoalsForm([])).toBeNull();
    expect(shapeGoalsForm({ metas: [] })).toBeNull();
    const bad = (mut: (r: ReturnType<typeof raw>) => void) => { const r = raw(); mut(r); return shapeGoalsForm(r); };
    expect(bad((r) => { r.metas = Array(11).fill(r.metas[0]); })).toBeNull();
    expect(bad((r) => { r.situacoes = Array(11).fill(r.situacoes[0]); })).toBeNull();
    expect(bad((r) => { r.metas[0] = 5; })).toBeNull();
    expect(bad((r) => { r.metas[0].tipoResposta = "TEXTO"; })).toBeNull();
    expect(bad((r) => { r.metas[0].perguntar = "sim"; })).toBeNull();
    expect(bad((r) => { r.metas[0].nome = 3; })).toBeNull();
    expect(bad((r) => { r.metas[0].id = "x"; })).toBeNull();
    expect(bad((r) => { r.metas[0].opcoes = Array(31).fill(r.metas[0].opcoes[0]); })).toBeNull();
    expect(bad((r) => { r.metas[0].opcoes[0] = null; })).toBeNull();
    expect(bad((r) => { r.metas[0].opcoes[0].prioritaria = 1; })).toBeNull();
    expect(bad((r) => { r.metas[0].opcoes[0].meta = 7; })).toBeNull();
    expect(bad((r) => { r.metas[0].opcoes[0].id = -1; })).toBeNull();
    expect(bad((r) => { r.situacoes[0].perguntar = null; })).toBeNull();
    expect(bad((r) => { r.situacoes[0].nome = 1; })).toBeNull();
    expect(bad((r) => { r.situacoes[0].id = 0; })).toBeNull();
  });
});
