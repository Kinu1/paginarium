import type { Draft, DraftVersion } from '@contracts/drafts'
import type { ApiClient } from '@/shared/http/apiClient'

export interface DraftsApi {
  read(bookId: string, signal?: AbortSignal): Promise<DraftVersion>
  write(bookId: string, revision: number, draft: Draft | null, signal?: AbortSignal): Promise<DraftVersion>
}

export function createDraftsApi(api: ApiClient): DraftsApi {
  const path = (id: string) => '/books/' + encodeURIComponent(id) + '/draft'
  const requestSignal = (signal?: AbortSignal) => signal ? AbortSignal.any([signal, AbortSignal.timeout(90_000)]) : undefined
  return {
    read: (id, signal) => api.json<DraftVersion>(path(id), { signal: requestSignal(signal) }),
    write: (id, revision, draft, signal) => api.json<DraftVersion>(path(id), {
      method: 'PUT', data: { revision, draft }, signal: requestSignal(signal),
    }),
  }
}
