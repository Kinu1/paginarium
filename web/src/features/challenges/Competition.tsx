import { useEffect, useRef, useState } from 'react'
import { Trophy } from 'lucide-react'
import type { Book } from '@contracts/contracts'
import type { Competition, CompetitionRound } from '@contracts/competition'
import { BookCover } from '@/components/books/BookCover'
import type { ChallengesApi } from './challengesApi'
import { CompetitionBoard, competitionMonth } from './CompetitionBoard'
import { CompetitionBookPicker } from './CompetitionBookPicker'
import { CompetitionCelebration } from './CompetitionCelebration'
import './competition.css'

const rounds: [CompetitionRound, string][] = [
  ['preliminary', 'Preliminares'], ['last16', 'Oitavas de final'], ['quarter', 'Quartas de final'],
  ['semi', 'Semifinais'], ['final', 'Final'],
]

type Props = { books: Book[]; api: ChallengesApi | null; challenge?: { id: string; revision: number; name: string }; onStarted?: () => void }

const emptySlots = () => Array<string>(12).fill('')

function ChangeVote({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog ref={dialog} className="cup-vote-dialog" aria-labelledby="cup-vote-title"
    onCancel={event=>{event.preventDefault(); onCancel()}}>
    <h2 id="cup-vote-title">Alterar este vencedor?</h2>
    <p>As escolhas das próximas etapas que dependem deste resultado serão desfeitas. Os outros duelos continuam iguais.</p>
    <footer><button type="button" autoFocus onClick={onCancel}>Manter resultado</button>
      <button type="button" className="jr-primary" onClick={onConfirm}>Alterar vencedor</button></footer>
  </dialog>
}

export function CompetitionPanel({ books, api, challenge, onStarted }: Props) {
  const [saved, setSaved] = useState<Competition[]>([])
  const [active, setActive] = useState('')
  const [name, setName] = useState('')
  const [selection, setSelection] = useState(emptySlots)
  const [picker, setPicker] = useState<{index:number; mode:'setup'|'replace'; label:string}|null>(null)
  const pickerTrigger = useRef<HTMLButtonElement|null>(null)
  const restorePickerFocus = useRef(false)
  const [pendingVote, setPendingVote] = useState<{matchId:string; winnerId:string}|null>(null)
  const [celebrationId,setCelebrationId] = useState<string|null>(null)
  const voteTrigger = useRef<HTMLButtonElement|null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const focusAfterStart = useRef(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)
  const privateId = challenge?.id
  useEffect(() => {
    if (!api) return
    let current = true
    setLoading(true)
    setError('')
    api.listCompetitions().then(all => {
      if (!current) return
      const list = all.filter(item => item.challengeId === (privateId ?? null))
      setSaved(list)
      setActive(id => list.some(t => t.id === id) ? id : list[0]?.id ?? '')
    }).catch(reason => { if (current) setError(reason.message) })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [api, privateId, reload])
  const byId = new Map(books.map(book => [book.id, book]))
  const tournament = saved.find(t => t.id === active)
  const celebration = celebrationId ? byId.get(celebrationId) : undefined
  useEffect(()=>{
    if (picker || busy || !restorePickerFocus.current) return
    restorePickerFocus.current=false
    if (pickerTrigger.current?.isConnected) pickerTrigger.current.focus({preventScroll:true})
    else title.current?.focus({preventScroll:true})
    pickerTrigger.current=null
  },[picker,busy])
  function openPicker(index:number, mode:'setup'|'replace', label:string, trigger:HTMLButtonElement) {
    pickerTrigger.current=trigger
    setError(''); setPicker({index,mode,label})
  }
  function closePicker() {
    restorePickerFocus.current=true
    setPicker(null)
  }
  useEffect(()=>{
    if (busy || pendingVote || celebration) return
    if (voteTrigger.current?.isConnected) voteTrigger.current.focus({preventScroll:true})
    voteTrigger.current = null
    if (focusAfterStart.current && tournament) {
      focusAfterStart.current = false
      title.current?.focus()
    }
  },[busy,pendingVote,tournament,celebration])
  async function change(operation: () => Promise<Competition>, onSaved?: (result:Competition) => void) {
    setBusy(true)
    setError('')
    try {
      const result = await operation()
      setSaved(items => [result, ...items.filter(t => t.id !== result.id)])
      setActive(result.id)
      onSaved?.(result)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Falha ao salvar a competição.') }
    finally { setBusy(false) }
  }
  function setPosition(index: number, id: string) {
    setSelection(previous => {
      if (id && previous.some((used,i)=>i!==index && used===id)) return previous
      const next = [...previous]
      next[index] = id
      return next
    })
  }
  function persistVote(matchId:string, winnerId:string) {
    if (!api || !tournament || busy) return
    const manual = tournament.format==='manual12' || tournament.slots.length===12
    const celebrateFinal = manual && matchId==='F1' && tournament.matches.find(m=>m.id==='F1')?.winner!==winnerId
    void change(()=>api.vote(tournament,matchId,winnerId), result=>{
      if (celebrateFinal && result.id===tournament.id && result.matches.find(m=>m.id==='F1')?.winner===winnerId && byId.has(winnerId))
        setCelebrationId(winnerId)
    })
  }
  function vote(matchId:string, winnerId:string) {
    if (!api || !tournament || busy) return
    const match = tournament.matches.find(m=>m.id===matchId)
    if (match?.winner === winnerId) return
    voteTrigger.current = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null
    const downstream = matchId.startsWith('A') ? ['B'+Math.ceil(Number(matchId.slice(1))/2), 'F1']
      : matchId.startsWith('B') ? ['F1'] : []
    if (match?.winner && downstream.some(id=>tournament.votes[id])) {
      setPendingVote({matchId,winnerId}); return
    }
    persistVote(matchId,winnerId)
  }
  if (!api) return <p>Entre na sua conta para escolher um livro por mês e montar sua competição de leitura.</p>
  const final = tournament?.matches.find(m => m.round === 'final')
  const champion = final?.winner && byId.get(final.winner)
  const placed = selection.filter(Boolean).length
  const missing = tournament?.slots.filter(slot=>!slot).length ?? 0
  const manual = tournament?.format==='manual12' || tournament?.slots.length===12
  const finalVote = tournament?.matches.find(match=>match.id==='F1')?.winner
  const picked = tournament?.matches.filter(match=>Boolean(match.winner)).length ?? 0
  return <section className="tournament" aria-label="Competição de livros">
    {error && !picker && <p role="alert">{error} <button onClick={() => setReload(n => n + 1)}>Recarregar competição</button></p>}
    {loading ? <p role="status">Abrindo competições…</p> : <>
      {saved.length > 0 && !challenge && <label>Competição
        <select disabled={busy} value={active} onChange={e => { setActive(e.target.value); setError(''); setPendingVote(null) }}>
          <option value="">Criar outra competição</option>
          {saved.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>}
      {!tournament ? <form className="cup-setup" onSubmit={e => {
        e.preventDefault()
        if (busy || placed!==12 || (!challenge && !name.trim())) return
        void change(() => api.startCompetition(name.trim(), selection, challenge), ()=>{
          focusAfterStart.current=true; setSelection(emptySlots()); setName(''); onStarted?.()
        })
      }}>
        <div className="cup-intro"><small>Competição de leitura</small><h2>{challenge?.name ?? 'Monte sua chave'}</h2>
          <p>Escolha um livro da sua estante para cada mês. Janeiro enfrenta fevereiro, março enfrenta abril e assim por diante. Você decide quem avança até a final entre três.</p></div>
        {!challenge && <label className="cup-name">Nome da competição<input required maxLength={100} value={name}
          placeholder="Ex.: Minhas leituras do ano" onChange={e => setName(e.target.value)}/></label>}
        <div className="cup-setup-actions"><span role="status">{placed} de 12 meses preenchidos</span>
          <button type="submit" className="jr-primary" disabled={busy || placed!==12 || (!challenge && !name.trim())}>Iniciar competição</button></div>
        {books.length < 12 && <p className="cup-note">Sua estante tem {books.length} de 12 livros necessários. Adicione mais {12-books.length} para começar.</p>}
        <p className="cup-help">Toque em um mês para escolher o livro, independentemente da data de leitura. Cada livro representa um único mês. Para usá-lo em outro, retire-o do mês atual.</p>
        <CompetitionBoard books={books} slots={selection} busy={busy} onVote={vote}
          openPosition={(index,trigger)=>openPicker(index,'setup','Escolher livro de '+competitionMonth(index),trigger)}/>
      </form> : <>
        <div className="cup-intro"><small>{manual?'Competição de leitura':'Formato anterior · 22 livros'}</small><h2 ref={title} tabIndex={-1}>{tournament.name}</h2>
          {manual && <p>{finalVote ? 'Competição concluída. A chave mostra o caminho até sua escolha final.'
            : 'Escolha o vencedor de cada duelo tocando na capa. A final só é decidida quando você escolher um dos três finalistas.'}</p>}</div>
        {!manual && champion && <div className="an-winner an-champion" role="status">
          <Trophy aria-hidden="true" size={25}/>
          <span className="an-cover" aria-hidden="true"><BookCover title={champion.title} coverUrl={champion.coverUrl}/></span>
          <div><span>Campeão · </span><strong>{champion.title}</strong></div>
        </div>}
        {manual && <p className="cup-progress">{picked} de 10 escolhas registradas</p>}
        {manual && missing>0 && <p className="cup-note">Um participante saiu da estante. Reponha as vagas abaixo para continuar a votar.</p>}
        {tournament.slots.map((id, index) => {
          if (id!==null) return null
          const label=manual?'Repor livro de '+competitionMonth(index):'Repor participante da vaga '+(index+1)
          return <button className="cup-replace" type="button" key={index} disabled={busy} aria-haspopup="dialog"
            onClick={event=>openPicker(index,'replace',label,event.currentTarget)}>{label}</button>
        })}
        {manual ? <CompetitionBoard books={books} slots={tournament.slots} tournament={tournament} busy={busy} onVote={vote}/>
          : rounds.map(([key, label]) => <section className="an-round" key={key}><h3>{label}</h3>
          {tournament.matches.filter(m => m.round === key).map(match => <div className="an-match" role="group" aria-label={match.id} key={match.id}>
            {[match.left, match.right].map((id, side) => {
              const book = id && byId.get(id)
              return book ? <button key={side} type="button" aria-pressed={match.winner === id}
                disabled={busy || tournament.slots.includes(null) || !match.left || !match.right}
                onClick={() => void change(() => api.vote(tournament, match.id, book.id))}>
                <span className="an-book"><span className="an-cover" aria-hidden="true"><BookCover title={book.title} coverUrl={book.coverUrl}/></span>{book.title}</span>
              </button> : <span className="competition-pending" key={side}>A definir</span>
            })}
          </div>)}
        </section>)}
        {pendingVote && <ChangeVote onCancel={()=>setPendingVote(null)} onConfirm={()=>{
          const {matchId,winnerId}=pendingVote; setPendingVote(null)
          persistVote(matchId,winnerId)
        }}/>}
      </>}
    </>}
    {picker && <CompetitionBookPicker key={picker.mode+':'+picker.index} title={picker.label} busy={busy} error={error}
      books={books.filter(book=>picker.mode==='setup'
        ? !selection.some((used,i)=>i!==picker.index && used===book.id)
        : !tournament?.slots.includes(book.id))}
      current={picker.mode==='setup'?selection[picker.index]:undefined}
      onCancel={closePicker} onChoose={id=>{
        if (busy) return
        if (picker.mode==='setup') { setPosition(picker.index,id); closePicker() }
        else if (id && tournament) void change(()=>api.replaceSlot(tournament,picker.index,id),closePicker)
      }}/>}
    {celebration && <CompetitionCelebration book={celebration} onClose={()=>setCelebrationId(null)}/>}
  </section>
}
