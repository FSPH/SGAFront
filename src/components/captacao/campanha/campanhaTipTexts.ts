/** Textos dos cartões de dicas da campanha (puro): por aba do gerenciador e por seção/etapa do formulário. */

export interface Tip { term: string; text: string }
export interface TipSet { title: string; tips: readonly Tip[] }

export const OVERVIEW_TIPS: TipSet = {
  title: "Como ler a visão geral",
  tips: [
    { term: "Andamento", text: "compareceram x meta de participantes, com o dia atual dentro do período." },
    { term: "Ritmo", text: "participantes que compareceram por dia decorrido." },
    { term: "Necessário por dia", text: "quanto falta para a meta dividido pelos dias restantes." },
    { term: "Projeção no fim", text: "total estimado ao final do período se o ritmo atual continuar." },
    { term: "Taxa de comparecimento", text: "compareceram em relação a quem compareceu ou faltou." },
    { term: "Faltaram x Cancelados", text: "faltaram são agendados que não vieram; cancelados avisaram ou foram cancelados antes." },
  ],
};

export const AGENDAS_TIPS: TipSet = {
  title: "Sobre as agendas da campanha",
  tips: [
    { term: "Agenda", text: "define dias, horários e vagas; herda o período e o status da campanha." },
    { term: "Gerar agenda", text: "cria uma agenda nova já preenchida com os dados da campanha." },
    { term: "Vincular agenda existente", text: "traz para a campanha uma agenda comum, sem campanha." },
    { term: "Desvincular", text: "tira a agenda da campanha; os agendamentos já feitos continuam nela." },
  ],
};

/** Dicas de cada seção de Dados (e etapa do assistente), na ordem de `CAMPANHA_STEPS` (a Revisão não tem dicas). */
export const DATA_TIPS: readonly TipSet[] = [
  {
    title: "Identificação",
    tips: [
      { term: "Nome", text: "como a campanha aparece para a equipe e para o público." },
      { term: "Identificador (slug)", text: "letras minúsculas, números e hífens; usado para sugerir o endereço das agendas." },
      { term: "Código", text: "sigla única para relatórios e materiais (3 a 20 caracteres)." },
      { term: "Tipo de ação", text: "classifica a campanha (mutirão, coleta externa…); gerencie os tipos em Tipos de ação." },
    ],
  },
  {
    title: "Datas da campanha",
    tips: [
      { term: "Início e fim dos atendimentos", text: "período em que as agendas oferecem vagas (fim inclusive, até 23:59)." },
      { term: "Janela de inscrição", text: "opcional; fora dela as agendas ficam fechadas mesmo dentro do período." },
      { term: "Fuso horário", text: "vale para o período e para a janela; não muda depois que houver agendas." },
    ],
  },
  {
    title: "Onde a campanha acontece",
    tips: [
      { term: "Unidade e serviço", text: "as agendas geradas usam os mesmos; não mudam depois que houver agendas." },
      { term: "Tipo de local", text: "unidade fixa, unidade móvel ou local de parceiro (exige parceiro cadastrado)." },
      { term: "Endereço", text: "herdado da unidade ou do parceiro; o CEP preenche rua, bairro e cidade." },
    ],
  },
  {
    title: "Para que servem as metas",
    tips: [
      { term: "Meta de participantes", text: "comparecimentos esperados; alimenta o andamento da visão geral." },
      { term: "Metas personalizadas", text: "acompanham categorias (ex.: tipo sanguíneo) com meta por opção." },
      { term: "Prioritária", text: "destaca a opção ou situação na visão geral; não reserva vagas." },
      { term: "Perguntar no agendamento", text: "inclui a pergunta no formulário público; sem ela, a equipe registra a resposta." },
    ],
  },
  {
    title: "Quem pode participar",
    tips: [
      { term: "Faixa etária", text: "idade mínima e máxima; abaixo de 18 anos exige aceitar menores." },
      { term: "Aberto", text: "qualquer pessoa elegível pode agendar." },
      { term: "Fechado", text: "somente o público de um parceiro cadastrado." },
      { term: "Orientações", text: "texto exibido ao participante antes do atendimento." },
    ],
  },
  {
    title: "Divulgação e medição",
    tips: [
      { term: "Texto público", text: "aparece na página de agendamento; não inclua dados internos nem pessoais." },
      { term: "UTM", text: "parâmetros para medir de onde vêm os acessos (origem, meio e campanha)." },
      { term: "Materiais", text: "links https de cartazes e peças de divulgação (até 20)." },
    ],
  },
  {
    title: "Uso interno",
    tips: [
      { term: "Orçamento", text: "previsto e realizado; nunca aparece para o público." },
      { term: "Notas internas", text: "contexto e combinados da equipe." },
    ],
  },
];
