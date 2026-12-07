import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Download, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { createApiClient } from '@/shared/http/apiClient'
import { accountApi, authMessage } from './accountApi'

const legacyUrl = new URL('https://paginarium-kinu1.web.app/recuperar-rascunhos/')

export function DraftMigration({ owner }: { owner: string }) {
  const input = useRef<HTMLInputElement>(null)
  const stopExport = useRef<(() => void) | null>(null)
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  useEffect(() => () => { stopExport.current?.() }, [owner])

  function openExport() {
    stopExport.current?.()
    setError('')
    const popup = window.open(legacyUrl, '_blank')
    if (!popup) {
      setError('Permita a abertura da janela de exportação e tente novamente.')
      return
    }
    async function authorize(event: MessageEvent) {
      if (event.origin !== legacyUrl.origin || event.source !== popup ||
          event.data?.type !== 'paginarium:export-request') return
      try {
        const { user } = await accountApi.session()
        if (!user?.emailVerified || user.uid !== owner) throw new Error('Entre novamente para autorizar a exportação.')
        if (stopExport.current === cleanup) {
          popup?.postMessage({ type: 'paginarium:export-owner', owner }, legacyUrl.origin)
          cleanup()
        }
      } catch (reason) {
        setError(authMessage(reason))
      }
    }
    function cleanup() {
      window.removeEventListener('message', authorize)
      stopExport.current = null
    }
    window.addEventListener('message', authorize)
    stopExport.current = cleanup
  }

  async function importDrafts(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setSending(true)
    setError('')
    setNotice('')
    try {
      if (file.size > 1_800_000) throw new Error('Selecione um arquivo de exportação do Paginarium de até 1,8 MB.')
      const data: unknown = await file.text().then(JSON.parse).catch(() => null)
      if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1 ||
          !('owner' in data) || !('entries' in data) || !Array.isArray(data.entries)) {
        throw new Error('Selecione um arquivo de rascunhos exportado pelo Paginarium.')
      }
      if (data.owner !== owner) throw new Error('Entre com a conta usada para exportar estes rascunhos.')
      const { imported, skipped } = await createApiClient(fetch, owner).json<{ imported: number; skipped: number }>('/drafts/import', {
        method: 'POST',
        data,
      })
      setNotice(`${imported} importado(s) para revisão nas fichas. ${skipped} ignorado(s).`)
    } catch (reason) {
      setError(authMessage(reason))
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="draft-migration" aria-labelledby="draft-migration-title">
      <h3 id="draft-migration-title">Rascunhos do endereço anterior</h3>
      <p>Use o navegador e o aparelho em que escreveu suas resenhas. Os textos importados ficam nas fichas para revisão.</p>
      <Button type="button" variant="outline" onClick={openExport}>
        <Download /> Exportar do endereço anterior
      </Button>
      <input ref={input} type="file" accept=".json,application/json" onChange={importDrafts} hidden />
      <Button type="button" variant="outline" disabled={sending} onClick={() => input.current?.click()}>
        <Upload /> {sending ? 'Importando…' : 'Importar arquivo de rascunhos'}
      </Button>
      {error && <p role="alert" className="form-error">{error}</p>}
      {notice && <p role="status" className="inline-notice">{notice}</p>}
    </section>
  )
}
