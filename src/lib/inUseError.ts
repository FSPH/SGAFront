import { ApiError } from './apiClient';

/** 409 IN_USE do admin (exclusão barrada por vínculos): só essa mensagem do servidor é mostrada ao usuário. */
export function isInUse(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 409 && error.code === 'IN_USE';
}
