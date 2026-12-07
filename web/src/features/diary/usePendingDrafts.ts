import { useEffect } from 'react'
import { draftKey, pendingDraftIds } from './draft'
import type { DraftsApi } from './draftApi'
import { DraftSync } from './draftSync'

/** Reconecta as fichas fechadas deste usuário. A ficha aberta tem seu próprio sincronizador. */
export function usePendingDrafts(owner: string | undefined, api: DraftsApi | null, openedBookId?: string) {
  useEffect(() => {
    if (!owner || !api) return
    let active = true
    let running = false
    let current: DraftSync | undefined
    async function scan() {
      if (!active || running || !navigator.onLine || !owner || !api) return
      running = true
      try {
        for (const id of pendingDraftIds(owner)) {
          if (!active) break
          if (id === openedBookId) continue
          current = new DraftSync(draftKey(owner, id), id, api)
          current.start(() => {})
          await current.flush()
          current.stop()
          current = undefined
        }
      } finally { running = false }
    }
    void scan()
    window.addEventListener('online', scan)
    return () => {
      active = false
      current?.stop()
      window.removeEventListener('online', scan)
    }
  }, [owner, api, openedBookId])
}
