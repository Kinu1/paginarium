import { ConflictError } from '../ConflictError.ts'

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  data?: unknown
  signal?: AbortSignal
}

export function createApiClient(baseUrl: string, getToken: () => Promise<string>, send = fetch) {
  const base = baseUrl.replace(/\/$/, '')
  async function raw(path: string, { method = 'GET', data, signal }: RequestOptions = {}) {
    const headers = new Headers({ Authorization: 'Bearer ' + (await getToken()) })
    let body: BodyInit | undefined
    if (data instanceof FormData) body = data
    else if (data !== undefined) {
      headers.set('Content-Type', 'application/json')
      body = JSON.stringify(data)
    }
    const response = await send(base + path, {
      method,
      headers,
      body,
      signal: signal ?? AbortSignal.timeout(90_000),
      redirect: 'error',
    })
    if (!response.ok) {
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
