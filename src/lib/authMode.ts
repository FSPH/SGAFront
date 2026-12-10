export type AuthMode = 'local' | 'barramento';

/** Modo de autenticação do front (VITE_AUTH_MODE). Padrão `barramento`: o SSO legado segue como está. Lido a cada chamada (testável). */
export const getAuthMode = (): AuthMode => (import.meta.env.VITE_AUTH_MODE === 'local' ? 'local' : 'barramento');

export const isLocalAuth = (): boolean => getAuthMode() === 'local';
