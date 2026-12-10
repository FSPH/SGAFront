import { FIELD_ORDER } from "./captacaoLogic";

/** Seções da aba "Dados" da agenda (menu lateral do protótipo). */
export type DataPane = "general" | "capacity" | "audience" | "email" | "status";

export const DATA_PANES: readonly { id: DataPane; label: string; description: string }[] = [
  { id: "general", label: "Dados gerais", description: "Nome, endereço e unidade" },
  { id: "capacity", label: "Capacidade", description: "Vagas e antecedência" },
  { id: "audience", label: "Público e dados", description: "Idade e dados do usuário" },
  { id: "email", label: "E-mail e confirmação", description: "Como o usuário é avisado" },
  { id: "status", label: "Situação", description: "Rascunho, ativa ou inativa" },
];

const PANE_OF_FIELD: Record<string, DataPane> = {
  name: "general", slug: "general", unitId: "general", serviceId: "general", timezone: "general", description: "general", instructions: "general",
  slotCapacity: "capacity", dailyCapacity: "capacity", minAdvanceMinutes: "capacity", maxAdvanceDays: "capacity",
  minAge: "audience", maxAge: "audience", acceptsMinors: "audience",
  "requiredFields.phone": "audience", "requiredFields.cpf": "audience", "requiredFields.birthDate": "audience",
  donorEmailMode: "email", confirmationMode: "email",
  confirmRequestSubject: "email", confirmRequestBody: "email", confirmedSubject: "email", confirmedBody: "email",
  status: "status",
};

/** Seção que contém o primeiro campo com erro (na ordem visual); sem erro conhecido, a primeira seção. */
export function paneOfFirstError(errors: Record<string, string>): DataPane {
  const first = FIELD_ORDER.find((k) => errors[k]) ?? Object.keys(errors)[0];
  return (first && PANE_OF_FIELD[first]) || "general";
}
