import { useId, useRef } from 'react'
import { BookOpen, Check, ChevronDown, Trophy } from 'lucide-react'
import type { Book } from '@contracts/contracts'
import type { Competition } from '@contracts/competition'
import { BookCover } from '@/components/books/BookCover'
import { months } from './model'

type Props = {
  books: Book[]
  slots: (string | null)[]
  tournament?: Competition
  busy: boolean
  openPosition?: (index: number, trigger: HTMLButtonElement) => void
  onVote: (matchId: string, winnerId: string) => void
}

const stages = [
  { name: 'Primeira rodada', counter: '12 livros', prefix: 'A', groups: 6 },
  { name: 'Segunda rodada', counter: '6 livros', prefix: 'B', groups: 3 },
  { name: 'Final entre três', counter: '3 finalistas', prefix: 'F', groups: 1 },
] as const

// O mês identifica a vaga visual. A API continua recebendo os mesmos 12 índices ordenados.
const monthNames = months.map(month => month.charAt(0).toLocaleUpperCase('pt-BR') + month.slice(1))
export function competitionMonth(index: number) { return monthNames[index] }
const monthPair = (i: number) => competitionMonth(i*2) + ' × ' + competitionMonth(i*2+1)
const monthBlock = (i: number) => competitionMonth(i*4) + ' a ' + competitionMonth(i*4+3)

function Cover({ book, champion = false }: { book?: Book; champion?: boolean }) {
  return <span className="cup-cover" aria-hidden="true">{book
    ? <BookCover title={book.title} coverUrl={book.coverUrl}/>
    : champion ? <Trophy size={17}/> : <BookOpen size={17} strokeWidth={1.35}/>}</span>
}

export function CompetitionBoard({ books, slots, tournament, busy, openPosition, onVote }: Props) {
  const id = useId()
  const wrap = useRef<HTMLDivElement>(null)
  const byId = new Map(books.map(book => [book.id, book]))
  const matches = new Map(tournament?.matches.map(match => [match.id, match]) ?? [])
  const championId = matches.get('F1')?.winner
  const champion = championId ? byId.get(championId) : undefined
  const missing = Boolean(tournament?.slots.some(slot => !slot))
  const nextMatch = !missing && tournament ? (['final','last6','first12'] as const).flatMap(round=>
    tournament.matches.filter(m=>m.round===round && !m.winner && m.left && m.right && (round!=='final'||m.third))
  )[0] : undefined
  const nextStep = nextMatch?.round==='final' ? 'A final está pronta. Escolha o campeão entre os três finalistas.'
    : nextMatch?.round==='last6' ? 'A segunda rodada já tem duelo pronto. Escolha quem vai para a final.'
    : 'Os livros já estão nos meses. Agora escolha um vencedor em cada dupla da primeira rodada.'
  const titleId = (stage: number) => id + '-stage-' + stage
  function goToMatch(matchId:string) {
    const button = document.getElementById(id+'-group-'+matchId)?.querySelector<HTMLButtonElement>('button:not(:disabled)')
    if (!button) return
    button.scrollIntoView({ block:'center', inline:'center', behavior:'instant' })
    button.focus({preventScroll:true})
  }
  function goTo(stage: number) {
    const el = document.getElementById(titleId(stage))
    if (!el || !wrap.current) return
    wrap.current.scrollBy({ left: el.getBoundingClientRect().left - wrap.current.getBoundingClientRect().left - 8 })
    el.focus({ preventScroll: true })
  }
  return <div className="cup-board">
    {nextMatch && <div className="cup-next-turn"><p>{nextStep}</p>
      <button type="button" disabled={busy} onClick={()=>goToMatch(nextMatch.id)}>Ir para o próximo duelo</button>
    </div>}
    <nav className="cup-index" aria-label="Navegar pelas etapas da chave">
      <span>Ir para:</span>{['12 livros', '6 livros', 'Final', 'Campeão'].map((label, i) =>
        <button key={label} type="button" aria-controls={titleId(i)} onClick={()=>goTo(i)}>{label}</button>)}
    </nav>
    <div className="cup-viewport" ref={wrap} role="region" aria-label="Chave completa da competição" tabIndex={0}>
      <div className={'cup-map'+(tournament?' cup-map-voting':'')}>
        {stages.map((stage, si) =>
          <section className={'cup-lane cup-stage-'+si} key={stage.prefix} aria-labelledby={titleId(si)}>
            <div className="cup-lane-head"><span>{stage.counter}</span><h3 id={titleId(si)} tabIndex={-1}>{stage.name}</h3></div>
            <div className="cup-lane-body">{Array.from({length:stage.groups}, (_, group) => {
              const matchId = stage.prefix+(group+1)
              const match = matches.get(matchId)
              const candidates = si===0 ? slots.slice(group*2, group*2+2)
                : si===1 ? [match?.left, match?.right] : [match?.left, match?.right, match?.third]
              const groupLabel = si===2 ? stage.name : stage.name+', '+(si===0 ? monthPair(group) : monthBlock(group))
              const ready = candidates.every(Boolean)
              const awaiting = si===1 ? candidates.flatMap((candidate,k)=>candidate?[]:[monthPair(group*2+k)]).join(' e ') : ''
              const instruction = missing ? 'Reponha as vagas para votar.'
                : match?.winner ? (si===2?'Campeão escolhido':'Duelo decidido')
                : ready ? (si===2?'Escolha o campeão entre três':'Escolha o vencedor deste duelo')
                : si===2 ? 'Aguardando finalistas: '+candidates.filter(Boolean).length+' de 3 definidos.'
                : 'Aguardando: '+awaiting+'.'
              return <div key={matchId} id={id+'-group-'+matchId} role="group" aria-label={groupLabel}
                aria-describedby={tournament?id+'-help-'+matchId:undefined}
                className={'cup-pair'+(si===2?' cup-trio':'')+(!missing&&ready&&!match?.winner?' cup-ready':'')}>
                {tournament && <span id={id+'-help-'+matchId} className="cup-duel-hint">{instruction}</span>}
                {candidates.map((bookId, side) => {
                  const index = group*2+side
                  const book = bookId ? byId.get(bookId) : undefined
                  const context = si===0 ? competitionMonth(index) : si===1 ? monthPair(index) : monthBlock(side)
                  const contextId = id+'-'+matchId+'-'+side
                  if (si===0 && !tournament) return <button className="cup-node cup-slot" key={side} type="button"
                    aria-label={'Escolher livro de '+context} aria-describedby={contextId} aria-haspopup="dialog" disabled={busy}
                    onClick={event=>openPosition?.(index,event.currentTarget)}>
                    <Cover book={book}/>
                    <span className="cup-node-text"><small>{context}</small><strong id={contextId}>{book?.title ?? 'Escolher livro'}</strong></span>
                    <ChevronDown aria-hidden="true" size={14}/>
                  </button>
                  if (!book) return <div className="cup-node cup-await" key={side}>
                    <Cover/><span className="cup-node-text"><small>{context}</small><span>{si===0
                      ? 'Livro a repor' : si===1 ? 'Vencedor a definir' : 'Finalista a definir'}</span></span>
                  </div>
                  const won = match?.winner===book.id
                  const action = won ? (si===2?'Campeão':'Vencedor') : !ready||missing ? 'Ainda não disponível'
                    : match?.winner ? (si===2?'Alterar campeão':'Alterar vencedor') : si===2 ? 'Escolher campeão':'Escolher vencedor'
                  return <button type="button" key={side} disabled={!ready||busy||missing} onClick={()=>onVote(matchId,book.id)}
                    title={book.title} aria-label={book.title} aria-describedby={contextId+' '+contextId+'-action'} aria-pressed={won}
                    className={'cup-node cup-candidate'+(won?' cup-selected':'')+(!ready||missing?' cup-locked':'')}>
                    <Cover book={book}/><span className="cup-node-text"><small id={contextId}>{context}</small><strong>{book.title}</strong>
                      <span className="cup-action" id={contextId+'-action'}>{action}</span></span>
                    {won && <Check size={14} aria-hidden="true"/>}
                  </button>
                })}
              </div>
            })}</div>
          </section>
        )}
        <section className="cup-lane cup-champion" aria-labelledby={titleId(3)}>
          <div className="cup-lane-head"><span>1 livro</span><h3 id={titleId(3)} tabIndex={-1}>Campeão</h3></div>
          <div className="cup-lane-body"><div className={'cup-crown'+(champion?' has-winner':'')} role={champion?'status':undefined}>
            <Trophy aria-hidden="true" size={23}/><Cover book={champion} champion/>
            {champion ? <><span>Campeão · </span><strong>{champion.title}</strong></> : <strong>Aguardando sua escolha</strong>}
          </div></div>
        </section>
      </div>
    </div>
  </div>
}
