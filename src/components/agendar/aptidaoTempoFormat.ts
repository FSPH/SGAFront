/** "2026-12-21" -> "21/12/2026" (sem Date: nada de fuso). */
export const formatDateKey = (key: string): string => key.split("-").reverse().join("/");
