import type { AccountUser } from '@/features/account/accountApi'
import { createChallengesApi } from '@/features/challenges/challengesApi'
import { createDraftsApi } from '@/features/diary/draftApi'
import { demoJournal } from '@/journal/adapters/demoJournal'
import { createHttpJournal } from '@/journal/adapters/httpJournal'
import { createApiClient } from '@/shared/http/apiClient'

export function createWorkspaceServices(owner: string | undefined) {
  if (!owner) return { journal: demoJournal, challenges: null, drafts: null }
  const api = createApiClient(fetch, owner)
  return { journal: createHttpJournal(api), challenges: createChallengesApi(api), drafts: createDraftsApi(api) }
}
