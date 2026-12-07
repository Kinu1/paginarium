import type { Draft, DraftVersion } from '@contracts/drafts'
import type { DraftsApi } from './draftApi'
import { readDraftState, recoverDraft, storeDraftState, type StoredDraft } from './draft.ts'

type Event =
  | { kind: 'load'; draft: Draft | null }
  | { kind: 'conflict'; version: DraftVersion }
  | { kind: 'notice'; message: string }

// PostgreSQL jsonb não preserva a ordem das chaves de um objeto.
function sameData(left: unknown, right: unknown): boolean {
  if (left === right) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false
  if (Array.isArray(left) !== Array.isArray(right)) return false
  const first = left as Record<string, unknown>
  const second = right as Record<string, unknown>
  const keys = Object.keys(first)
  return keys.length === Object.keys(second).length &&
    keys.every(key => Object.hasOwn(second, key) && sameData(first[key], second[key]))
}

export class DraftSync {
  local: StoredDraft
  private remote: DraftVersion | null = null
  private conflict: DraftVersion | null = null
  private listener?: (event: Event) => void
  private controller?: AbortController
  private timer?: ReturnType<typeof setTimeout>
  private running?: Promise<void>
  private readonly key: string
  private readonly bookId: string
  private readonly api: DraftsApi | null
  private storedLocally = true

  constructor(key: string, bookId: string, api: DraftsApi | null) {
    this.key = key
    this.bookId = bookId
    this.api = api
    this.local = readDraftState(key, bookId)
  }

  start(listener: (event: Event) => void) {
    this.listener = listener
    this.controller = new AbortController()
    this.remote = null
    void this.flush()
  }

  stop() {
    this.controller?.abort()
    this.controller = undefined
    this.running = undefined
    this.listener = undefined
    clearTimeout(this.timer)
  }

  change(draft: Draft | null) {
    if (draft && (draft.base.id !== this.bookId || draft.book.id !== this.bookId)) throw new Error('Este rascunho pertence a outro livro.')
    this.local = { draft, revision: this.local.revision, pending: Boolean(this.api || draft) }
    this.storedLocally = storeDraftState(this.key, this.local)
    clearTimeout(this.timer)
    if (this.api && !this.conflict) this.timer = setTimeout(() => { void this.flush() }, 650)
    return this.storedLocally
  }

  /** Ao sair, um servidor indisponível não prende a ficha. A alteração permanece na cópia local. */
  async beforeClose() {
    if (!this.api || !this.local.pending || this.conflict) return
    const flushed = this.flush()
    let deadline: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([flushed, new Promise<void>(resolve => { deadline = setTimeout(resolve, 1000) })])
    } finally { clearTimeout(deadline) }
  }

  choose(keepLocal: boolean) {
    const server = this.conflict
    if (!server) return
    this.conflict = null
    this.remote = server
    const local = this.local.draft
    if (!keepLocal) {
      this.accept(server)
      this.listener?.({ kind: 'load', draft: server.draft })
      return
    }
    const draft = local && server.draft
      ? { base: server.draft.base, book: recoverDraft(local, server.draft.book), readingId: local.readingId }
      : local
    this.local = { revision: server.revision, draft, pending: true }
    storeDraftState(this.key, this.local)
    this.listener?.({ kind: 'load', draft })
    void this.flush()
  }

  private accept(version: DraftVersion) {
    const disk = readDraftState(this.key, this.bookId)
    // Uma resposta à cópia antiga não deve apagar alterações de outra aba no mesmo aparelho.
    const otherTabEdited = disk.pending && !sameData(disk.draft, this.local.draft)
    this.local = { revision: version.revision, draft: version.draft, pending: false }
    if (!otherTabEdited) this.storedLocally = storeDraftState(this.key, this.local)
  }

  private reconcile(version: DraftVersion) {
    this.remote = version
    if (sameData(this.local.draft, version.draft)) {
      this.accept(version)
    } else if (!this.local.pending) {
      this.accept(version)
      this.listener?.({ kind: 'load', draft: version.draft })
    } else if (version.revision !== (this.local.revision ?? 0)) {
      this.conflict = version
      this.listener?.({ kind: 'conflict', version })
    }
  }

  flush(): Promise<void> {
    clearTimeout(this.timer)
    const controller = this.controller
    if (!this.api || !controller || this.conflict) return Promise.resolve()
    if (this.running) return this.running
    this.running = this.synchronize(this.api, controller.signal).finally(() => {
      if (this.controller === controller) this.running = undefined
    })
    return this.running
  }

  private async synchronize(api: DraftsApi, signal: AbortSignal) {
    try {
      if (!this.remote) {
        const current = await api.read(this.bookId, signal)
        if (signal.aborted) return
        this.reconcile(current)
      }
      while (this.local.pending && !this.conflict && this.remote && !signal.aborted) {
        const next = this.local
        const saved = await api.write(this.bookId, this.remote.revision, next.draft, signal)
        if (signal.aborted) return
        this.remote = saved
        if (this.local === next) {
          this.accept(saved)
          if (saved.draft) this.listener?.({ kind: 'notice', message: 'Rascunho salvo na sua conta.' })
        } else {
          this.local = { ...this.local, revision: saved.revision }
          storeDraftState(this.key, this.local)
        }
      }
    } catch (error) {
      if (signal.aborted) return
      this.remote = null
      if (error instanceof Error && error.name === 'ConflictError') {
        try {
          const current = await api.read(this.bookId, signal)
          if (!signal.aborted) this.reconcile(current)
          return
        } catch { /* Ao reconectar, consulte a revisão do servidor antes da próxima tentativa. */ }
      }
      if (!signal.aborted) this.listener?.({ kind: 'notice', message: this.storedLocally
        ? 'Sincronização indisponível. Tentaremos de novo ao conectar.'
        : 'O armazenamento e a sincronização estão indisponíveis. Mantenha a ficha aberta até salvar.' })
    }
  }
}
