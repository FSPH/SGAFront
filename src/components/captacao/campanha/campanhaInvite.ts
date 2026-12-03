import { ApiError } from "@/lib/apiClient";

export const INVITE_COPY = {
  confirmRotate: "Gerar um novo link desativa o anterior. Quem ainda não agendou precisará do link novo.",
  rotated: "Novo link gerado. O link anterior deixou de funcionar.",
  shortened: "Link encurtado. Ele leva à mesma página de convite.",
  full: "Mostrando o link completo. Os dois levam à mesma página.",
  copied: "Link copiado.",
  copyFailed: "Não foi possível copiar. Selecione o link e copie manualmente.",
  emailSent: "E-mail com o link enviado para o contato do parceiro.",
  noPartnerEmail: "O parceiro não tem e-mail do coordenador cadastrado.",
  noOrigin: "A origem pública dos links não está configurada no servidor.",
} as const;

/** `https://wa.me/?text=<mensagem + link>`: abre o WhatsApp sem número (o gestor escolhe o contato). */
export function whatsappInviteUrl(campaignName: string, link: string): string {
  const text = `Olá! Este é o link de convite para o agendamento da campanha "${campaignName}". Só quem abrir a página por ele consegue agendar: ${link}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Texto amigável para falhas do cartão (nunca ecoa mensagem do servidor nem URL). */
export function describeInviteError(e: unknown, action: "load" | "rotate" | "email"): string {
  if (e instanceof ApiError) {
    if (e.status === 400 && e.fields?.partnerEmail) return INVITE_COPY.noPartnerEmail;
    if (e.status === 409) return "A campanha não é de público fechado. Salve o público como Fechado e tente de novo.";
    if (e.status === 429) return "Limite de e-mails para este endereço atingido hoje. Tente amanhã.";
    if (e.status === 503) {
      return action === "email" ? "O envio de e-mail está indisponível no momento. Copie o link e envie por outro meio." : "Serviço indisponível no momento. Tente novamente em instantes.";
    }
    if (e.status === 403) return "Você não tem permissão para gerenciar o link de convite.";
  }
  if (action === "load") return "Não foi possível carregar o link de convite.";
  return action === "rotate" ? "Não foi possível gerar um novo link. Tente novamente." : "Não foi possível enviar o e-mail. Tente novamente.";
}
