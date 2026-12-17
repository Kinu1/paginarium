import type { CatalogBook } from '@contracts/contracts'
import { ExternalLink } from 'lucide-react'
import { sourceLink } from './catalogSource'
import './catalog.css'

export function GoogleAttribution() {
  return <img className="google-attribution" src="/marca/powered-by-google.png" alt="Powered by Google" />
}

export function BookSource({ book, prominent = false }: { book: CatalogBook; prominent?: boolean }) {
  const source = sourceLink(book)
  if (!source) return null
  return (
    <span className={prominent ? "catalog-source catalog-source-primary" : "catalog-source"}>
      <a href={source.url} target="_blank" rel="noopener noreferrer">
        {prominent ? "Abrir no " + source.name : source.name} <ExternalLink size={13} aria-hidden="true" />
      </a>
    </span>
  )
}
