import type { ChallengeFormat, ChallengeRules, PersonalChallenge, TemplatePage } from '@contracts/challenges'
import type { Competition } from '@contracts/competition'
import type { ApiClient } from '@/shared/http/apiClient'

export function createChallengesApi(api: ApiClient) {
  return {
    listMine: () => api.json<PersonalChallenge[]>('/challenges/mine'),
    listTemplates(page: number, format: ChallengeFormat | '') {
      const query = new URLSearchParams({ page: String(page), pageSize: '12' })
      if (format) query.set('format', format)
      return api.json<TemplatePage>('/challenges/templates?' + query)
    },
    create: (rules: ChallengeRules) =>
      api.json<PersonalChallenge>('/challenges', { method: 'POST', data: { rules } }),
    update: (challenge: PersonalChallenge, rules: ChallengeRules, progress: PersonalChallenge['progress']) =>
      api.json<PersonalChallenge>('/challenges/' + challenge.id, {
        method: 'PUT',
        data: { revision: challenge.revision, rules, progress },
      }),
    setPublished: (challenge: PersonalChallenge, published: boolean) =>
      api.json<PersonalChallenge>('/challenges/' + challenge.id + '/publication', {
        method: 'PUT',
        data: { revision: challenge.revision, published },
      }),
    copyTemplate: (id: string) =>
      api.json<PersonalChallenge>('/challenges/templates/' + id + '/copy', { method: 'POST', data: {} }),
    listCompetitions: () => api.json<Competition[]>('/competitions'),
    startCompetition(
      name: string,
      bookIds: string[],
      challenge?: Pick<PersonalChallenge, 'id' | 'revision'>,
    ) {
      return challenge
        ? api.json<Competition>('/challenges/' + challenge.id + '/competition', {
            method: 'POST',
            data: { revision: challenge.revision, bookIds },
          })
        : api.json<Competition>('/competitions', { method: 'POST', data: { name, bookIds } })
    },
    replaceSlot: ({ id, revision }: Competition, index: number, bookId: string) =>
      api.json<Competition>('/competitions/' + id + '/slots/' + index, {
        method: 'PUT',
        data: { revision, bookId },
      }),
    vote: ({ id, revision }: Competition, matchId: string, winnerId: string) =>
      api.json<Competition>('/competitions/' + id + '/votes', {
        method: 'PUT',
        data: { revision, matchId, winnerId },
      }),
  }
}

export type ChallengesApi = ReturnType<typeof createChallengesApi>
