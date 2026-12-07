import { createApiClient } from '@/shared/http/apiClient'

export interface AccountUser {
  uid: string
  email: string | null
  displayName: string | null
  emailVerified: boolean
}

interface Session {
  user: AccountUser | null
}

interface Credentials {
  email: string
  password: string
}

const api = createApiClient()

export const accountApi = {
  session: (signal?: AbortSignal) => api.json<Session>('/auth/session', { signal }),
  login: (data: Credentials) => api.json<Session>('/auth/login', { method: 'POST', data }),
  register: (data: Credentials) => api.json<Session>('/auth/register', { method: 'POST', data }),
  logout: () => api.raw('/auth/logout', { method: 'POST' }),
  resend: () => api.raw('/auth/verification/resend', { method: 'POST' }),
  recover: (email: string) => api.raw('/auth/recovery', { method: 'POST', data: { email } }),
  confirmEmail: (code: string) => api.raw('/auth/verification/confirm', { method: 'POST', data: { code } }),
  resetPassword: (code: string, password: string) =>
    api.raw('/auth/recovery/confirm', { method: 'POST', data: { code, password } }),
}

export function authMessage(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError || error instanceof DOMException)
    ? error.message : 'Confira sua conexão e tente novamente.'
}
