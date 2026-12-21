import { useEffect, useId, useRef } from 'react'
import { Moon, Trophy } from 'lucide-react'
import type { Book } from '@contracts/contracts'
import { BookCover } from '@/components/books/BookCover'
import './competition-celebration.css'

type Props = { book: Book; onClose: () => void }

function Firework({ side }: { side: 'left' | 'right' }) {
  return <svg className={'cup-firework cup-firework-' + side} viewBox="0 0 64 64" fill="none" focusable="false">
    <path d="M32 5v9m0 36v9M5 32h9m36 0h9M13 13l7 7m24 24 7 7m0-38-7 7M20 44l-7 7" />
    <path className="cup-firework-fine" d="m23 10 2 6m14 32 2 6M10 41l6-2m32-14 6-2M10 23l6 2m32 14 6 2M41 10l-2 6M25 48l-2 6" />
    <circle cx="32" cy="32" r="2" fill="currentColor" stroke="none"/>
  </svg>
}

export function CompetitionCelebration({ book, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current!
    const opener = document.activeElement
    dialog.showModal()
    closeButton.current?.focus({ preventScroll: true })
    return () => {
      dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  return <dialog ref={ref} className="cup-celebration" aria-labelledby={id + '-label'} aria-describedby={id + '-book'}
    onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="cup-celebration-card">
      <h2 id={id + '-label'} className="cup-celebration-label"><Trophy size={15} aria-hidden="true"/>Livro campeão</h2>
      <div className="cup-celebration-stage">
        <div className="cup-celebration-effects" aria-hidden="true">
          <Firework side="left"/><Firework side="right"/>
          <div className="cup-confetti">{Array.from({ length: 8 }, (_, index) => <i key={index}/>)}</div>
        </div>
        <div className="cup-prize-cover" aria-hidden="true"><BookCover title={book.title} coverUrl={book.coverUrl}/></div>
      </div>
      <div className="cup-celebration-copy">
        <div className="cup-prize-divider" aria-hidden="true"><Moon size={15}/></div>
        <h3 id={id + '-book'}>{book.title}</h3>
        {book.author && <p className="cup-prize-author">{book.author}</p>}
        <p>Você escolheu o vencedor desta competição.</p>
      </div>
      <button type="button" className="cup-prize-close" ref={closeButton} onClick={onClose}>Fechar</button>
    </div>
  </dialog>
}
