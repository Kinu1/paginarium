import { Feather, Moon, Sparkle } from 'lucide-react'
import type { Book } from '@contracts/contracts'
import { BookCover } from '@/components/books/BookCover'
import { Button } from '@/components/ui/button'

export function CurrentReading({ book, onOpen, onRegister }: {
  book: Book
  onOpen: (book: Book, readingId?: string) => void
  onRegister: (book: Book, readingId?: string) => void
}) {
  const reading = book.readings.filter(item => !item.finished).at(-1)
  const percent = reading?.progressPercent
  const hasPages = reading?.format !== 'audio' && reading?.currentPage != null && reading.totalPages != null
  const days = reading?.days.length || 0
  return (
    <section className="current-reading" aria-label="Leitura em andamento">
      <div className="current-reading-copy">
        <h2 className="current-reading-label"><Moon aria-hidden="true" size={15} />
          {book.status === 'rereading' ? 'Relendo agora' : 'Lendo agora'}
        </h2>
        <h3 title={book.title}>{book.title}</h3>
        <div className="current-byline">
          <p className="current-author" title={book.author}>{book.author}</p>
          {days > 0 && <span className="current-days">{days} {days === 1 ? 'dia de leitura' : 'dias de leitura'}</span>}
        </div>
      </div>
      <div className="current-stage">
        <div className="lunar-chart" aria-hidden="true">
          <i className="lunar-meridian" /><i className="lunar-ecliptic" /><i className="lunar-crescent" />
          <Sparkle className="lunar-star first" /><Sparkle className="lunar-star second" /><Sparkle className="lunar-star third" />
        </div>
        <button className="current-cover" type="button" onClick={() => onOpen(book, reading?.id)} aria-label={'Ver ficha da leitura em andamento · ' + book.title}>
          <BookCover title={book.title} coverUrl={book.coverUrl} />
        </button>
      </div>
      <div className="current-activity">
        {percent != null && (
          <div className="current-progress">
            <div className="current-progress-caption">
              <span>{hasPages ? reading.currentPage + ' de ' + reading.totalPages + ' páginas' : 'Progresso da leitura'}</span>
              <strong>{percent.toLocaleString('pt-BR')}%</strong>
            </div>
            <progress max={100} value={percent} aria-label="Progresso da leitura" />
          </div>
        )}
        <div className="current-action">
          <Button onClick={() => onRegister(book, reading?.id)}><Feather size={16} aria-hidden="true" />Registrar leitura</Button>
        </div>
      </div>
    </section>
  )
}
