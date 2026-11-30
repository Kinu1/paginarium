import type { User } from 'firebase/auth'
import { createChallengesApi } from '@/features/challenges/challengesApi'
import { demoJournal } from '@/journal/adapters/demoJournal'
import { createHttpJournal } from '@/journal/adapters/httpJournal'
import { createApiClient } from '@/shared/http/apiClient'

export function createWorkspaceServices(user: User | null) {
  if (!user) return { journal: demoJournal, challenges: null }
  const base = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3000/api' : '/api')
  const api = createApiClient(base, () => user.getIdToken())
  return { journal: createHttpJournal(api), challenges: createChallengesApi(api) }
}
