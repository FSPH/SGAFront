import { describe, expect, it, afterEach } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MetasEditor } from "./MetasEditor";
import { emptyGoalsForm, goalsToForm, goalsToPayload, newMeta, type GoalsForm } from "./campanhaGoals";
import { makeCampanha } from "./testFixtures";

afterEach(cleanup);

/** Editor controlado, como no formulário da campanha; expõe o estado atual para conferir o payload. */
const seen: { goals: GoalsForm } = { goals: emptyGoalsForm() };
const Harness = ({ initial = emptyGoalsForm(), errors = {} }: { initial?: GoalsForm; errors?: Record<string, string> }) => {
  const [goals, setGoals] = useState(initial);
  const change = (next: GoalsForm) => { seen.goals = next; setGoals(next); };
  return <MetasEditor goals={goals} errors={errors} onChange={change} />;
};
const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: RegExp | string) => fireEvent.click(screen.getByRole("button", { name }));

describe("MetasEditor", () => {
  it("vazio: explica e oferece Criar meta / Adicionar situação; caixa de perguntas extras zerada", () => {
    render(<Harness />);
    expect(screen.getByText(/Nenhuma meta personalizada/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Criar meta/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Adicionar situação/ })).toBeEnabled();
    expect(screen.getByRole("complementary", { name: "Perguntas extras no agendamento" })).toHaveTextContent("Perguntas extras no formulário de agendamento (0)");
  });

  it("meta de lista: nome, opções com meta, prioridade (Normal/Prioritária), adicionar e remover opção", () => {
    render(<Harness />);
    click(/Criar meta/);
    expect(screen.getByRole("radio", { name: "Lista de opções" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Sim ou não" })).not.toBeChecked();
    type("Nome do campo", "Tipo sanguíneo");
    type("Nome da opção 1", "O-");
    type("Meta de O-", "4a0"); // só dígitos
    expect(screen.getByLabelText("Meta de O-")).toHaveValue("40");
    click(/Adicionar opção/);
    type("Nome da opção 2", "A+");
    const pill = screen.getByRole("button", { name: /O-: normal/ });
    expect(pill).toHaveTextContent("Normal");
    fireEvent.click(pill);
    expect(screen.getByRole("button", { name: /O-: prioritária/ })).toHaveTextContent("Prioritária");
    click("Remover opção A+");
    expect(screen.queryByLabelText("Nome da opção 2")).toBeNull();
    expect(goalsToPayload(seen.goals).metas[0]).toMatchObject({
      nome: "Tipo sanguíneo", tipoResposta: "LISTA", opcoes: [{ nome: "O-", meta: 40, prioritaria: true }],
    });
  });

  it("Sim ou não: opções fixas (sem editar nome nem remover), com meta e prioridade; voltar a Lista mantém as opções", () => {
    render(<Harness />);
    click(/Criar meta/);
    type("Nome do campo", "Já doou antes?");
    fireEvent.click(screen.getByRole("radio", { name: "Sim ou não" }));
    expect(screen.getByRole("radio", { name: "Sim ou não" })).toBeChecked();
    const table = screen.getByRole("table", { name: /Opções de Já doou antes\?/ });
    expect(within(table).getByText("Sim")).toBeInTheDocument();
    expect(within(table).getByText("Não")).toBeInTheDocument();
    expect(screen.queryByLabelText("Nome da opção 1")).toBeNull();
    expect(screen.queryByRole("button", { name: /Adicionar opção/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Remover opção/ })).toBeNull();
    type("Meta de Sim", "20");
    fireEvent.click(screen.getByRole("radio", { name: "Lista de opções" }));
    expect(screen.getByLabelText("Nome da opção 1")).toHaveValue("Sim");
    expect(screen.getByLabelText("Meta de Sim")).toHaveValue("20");
  });

  it("perguntar no agendamento: texto, obrigatória, prévia 'Como o usuário vê' e caixa de perguntas extras", () => {
    render(<Harness />);
    click(/Criar meta/);
    type("Nome do campo", "Tipo");
    type("Nome da opção 1", "O-");
    expect(screen.queryByLabelText("Texto da pergunta")).toBeNull();
    fireEvent.click(screen.getByLabelText("Perguntar no agendamento"));
    type("Texto da pergunta", "Qual é o seu tipo?");
    fireEvent.click(screen.getByLabelText("Resposta obrigatória"));
    const preview = screen.getByLabelText("Como o usuário vê");
    expect(preview).toHaveTextContent("Qual é o seu tipo? *");
    expect(preview).toHaveTextContent("Respostas: O-");
    expect(screen.getByRole("complementary", { name: "Perguntas extras no agendamento" })).toHaveTextContent(/\(1\).*Qual é o seu tipo\? \(Lista de opções, obrigatória\)/);
    // desligar a pergunta zera "obrigatória"
    fireEvent.click(screen.getByLabelText("Perguntar no agendamento"));
    expect(seen.goals.metas[0]).toMatchObject({ perguntar: false, obrigatoria: false });
    expect(screen.queryByLabelText("Texto da pergunta")).toBeNull();
  });

  it("aviso fixo de saúde só aparece com 'Perguntar' ligado e erro 400 aparece no interruptor", () => {
    const initial = { metas: [{ ...newMeta(), nome: "Tipo", perguntar: false }], situacoes: [] };
    const err = { "customGoals.metas.0.perguntar": "Para perguntar no agendamento é preciso ter o consentimento de saúde publicado em Configurações." };
    render(<Harness initial={initial} errors={err} />);
    expect(screen.queryByText(/nunca para triagem individual/)).toBeNull();
    expect(screen.getByText(/consentimento de saúde publicado em Configurações/)).toBeInTheDocument();
    expect(screen.getByLabelText("Perguntar no agendamento")).toHaveAttribute("aria-invalid", "true");
    fireEvent.click(screen.getByLabelText("Perguntar no agendamento"));
    expect(screen.getByText("Perguntas de saúde servem só para contagem agregada da campanha, nunca para triagem individual.")).toBeInTheDocument();
  });

  it("situações: nome, meta opcional, pergunta com respostas Sim · Não e remoção", () => {
    render(<Harness />);
    click(/Adicionar situação/);
    type("Situação", "Primeira doação");
    type("Meta (opcional)", "50");
    fireEvent.click(screen.getByLabelText("Perguntar no agendamento"));
    type("Texto da pergunta", "É a sua primeira doação?");
    expect(screen.getByLabelText("Como o usuário vê")).toHaveTextContent("Respostas: Sim · Não");
    expect(screen.getByRole("complementary", { name: "Perguntas extras no agendamento" })).toHaveTextContent(/\(1\).*É a sua primeira doação\? \(Situação\)/);
    expect(goalsToPayload(seen.goals).situacoes).toEqual([{ id: null, nome: "Primeira doação", meta: 50, perguntar: true, perguntaTexto: "É a sua primeira doação?" }]);
    click("Remover situação Primeira doação");
    expect(seen.goals.situacoes).toEqual([]);
  });

  it("remove a meta inteira", () => {
    render(<Harness initial={goalsToForm(makeCampanha().goals)} />);
    expect(screen.getByLabelText("Nome do campo")).toHaveValue("Tipo sanguíneo");
    click("Remover meta Tipo sanguíneo");
    expect(seen.goals.metas).toEqual([]);
    expect(screen.getByText(/Nenhuma meta personalizada/)).toBeInTheDocument();
  });

  it("limites: 10 metas, 10 situações e 30 opções desabilitam o botão de adicionar", () => {
    const metas = Array.from({ length: 10 }, (_, i) => ({ ...newMeta(), nome: `M${i}` }));
    render(<Harness initial={{ metas, situacoes: [] }} />);
    expect(screen.getByRole("button", { name: /Criar meta/ })).toBeDisabled();
    cleanup();
    const many = { ...newMeta(), nome: "Muitas", opcoes: Array.from({ length: 30 }, (_, i) => ({ ...newMeta().opcoes[0], uid: `x${i}`, nome: `o${i}` })) };
    render(<Harness initial={{ metas: [many], situacoes: [] }} />);
    expect(screen.getByRole("button", { name: /Adicionar opção/ })).toBeDisabled();
    cleanup();
    const sit = Array.from({ length: 10 }, (_, i) => ({ uid: `s${i}`, id: null, nome: `S${i}`, meta: "", perguntar: false, perguntaTexto: "" }));
    render(<Harness initial={{ metas: [], situacoes: sit }} />);
    expect(screen.getByRole("button", { name: /Adicionar situação/ })).toBeDisabled();
  });

  it("mostra os erros por campo (nome, opção, meta, pergunta, lista) com aria-invalid", () => {
    const errors = {
      "customGoals.metas.0.nome": "Informe o nome do campo",
      "customGoals.metas.0.opcoes.0.nome": "Opção repetida",
      "customGoals.metas.0.opcoes.0.meta": "Inteiro entre 1 e 100.000",
      "customGoals.metas.0.opcoes": "Uma pergunta com lista precisa de ao menos duas opções",
      "customGoals.metas.0.perguntaTexto": "Informe o texto da pergunta",
      "customGoals.metas.0.obrigatoria": "Só vale se a pergunta for exibida no agendamento",
      "customGoals.metas": "No máximo 10 metas",
      "customGoals.situacoes.0.nome": "Nome repetido",
      "customGoals.situacoes.0.meta": "Inteiro entre 1 e 100.000",
      "customGoals.situacoes.0.perguntaTexto": "Informe o texto da pergunta",
      "customGoals.situacoes": "No máximo 10 situações",
    };
    const initial: GoalsForm = {
      metas: [{ ...newMeta(), perguntar: true }],
      situacoes: [{ uid: "s1", id: null, nome: "", meta: "", perguntar: true, perguntaTexto: "" }],
    };
    render(<Harness initial={initial} errors={errors} />);
    for (const msg of new Set(Object.values(errors))) expect(screen.getAllByText(msg).length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Nome do campo")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Nome da opção 1")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Meta de opção 1")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Situação")).toHaveAttribute("aria-invalid", "true");
  });
});
