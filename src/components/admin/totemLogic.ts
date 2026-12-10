import type { Service } from "@/shared/types";

/** Endereço público do totem (a lista de serviços vem do cadastro; o link só carrega unidade e totem). */
export const totemUrl = (origin: string, t: { id: number; unit_id: number }): string => `${origin}/#/totem/${t.unit_id}?totemId=${t.id}`;

/** Serviços ativos da unidade (os que o totem pode oferecer). */
export const unitServices = (services: readonly Service[], unitId: number): Service[] =>
  services.filter((s) => s.unit_id === unitId && s.is_active === 1);

/** Texto da coluna "Serviços vinculados": lista vazia = todos da unidade. */
export function servicesText(ids: readonly number[] | undefined, services: readonly Pick<Service, "id" | "name">[]): string {
  if (!ids || ids.length === 0) return "Todos os serviços da unidade";
  const names = ids.map((id) => services.find((s) => s.id === id)?.name).filter((n): n is string => !!n);
  return names.length ? names.join(", ") : "Nenhum serviço";
}

/** "Todos" ou "2 de 5" (contagem do painel). */
export const servicesCount = (all: boolean, picked: number, total: number): string => (all ? "Todos" : `${picked} de ${total}`);

