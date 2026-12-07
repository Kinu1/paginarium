import { ConflictError } from '../ConflictError.ts'

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  data?: unknown
  signal?: AbortSignal
}

export const sessionExpiredEvent = 'paginarium:session-expired'

export function createApiClient(send = fetch, owner?: string) {
  async function raw(path: string, { method = 'GET', data, signal }: RequestOptions = {}) {
    const headers = new Headers()
    if (owner) headers.set('X-Paginarium-Account', owner)
    let body: BodyInit | undefined
    if (data instanceof FormData) body = data
    else if (data !== undefined) {
      headers.set('Content-Type', 'application/json')
      body = JSON.stringify(data)
    }
    const response = await send('/api' + path, {
      method,
      headers,
      body,
      signal: signal ?? AbortSignal.timeout(90_000),
      redirect: 'error',
      credentials: 'same-origin',
      cache: 'no-store',
    })
    if (!response.ok) {
      if (response.status === 401 && !path.startsWith('/auth/') && typeof window !== 'undefined') {
        window.dispatchEvent(new Event(sessionExpiredEvent))
      }
      const error = await response.json().catch(() => null)
      const message = Array.isArray(error?.message) ? error.message.join(' ') : error?.message
      if (response.status === 409) throw new ConflictError(typeof message === 'string' ? message : undefined)
      throw new Error(
        typeof message === 'string' ? message : 'Não foi possível concluir a operação. Tente novamente.',
      )
    }
    return response
  }
  async function json<T>(path: string, options?: RequestOptions): Promise<T> {
    return (await raw(path, options)).json() as Promise<T>
  }
  return { raw, json }
}

export type ApiClient = ReturnType<typeof createApiClient>
