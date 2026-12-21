import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { BookOpen, Check, Heart, Grid2X2, List, Pencil, Plus, Type, Palette, Trophy } from 'lucide-react';
import type { Book, YearState } from '@contracts/contracts';
import type { Journal } from '@/journal/Journal';
import { BookCover } from '@/components/books/BookCover';
import { CompetitionPanel } from './Competition';
import { BingoEditor } from './BingoEditor';
import { ChallengeBookPicker } from './ChallengeBookPicker';
import { ConflictError } from '@/shared/ConflictError';
import type { ChallengesApi } from './challengesApi'
import { annualProgress, bingoSquares, bracket, colorLabel, colors, inMonth, letters, months } from './model';
import './annual.css';
import './annual-designs.css';

type Props = {books: Book[]; journal: Journal; api: ChallengesApi | null; children?: ReactNode};
type Group = keyof Omit<YearState,'revision' | 'squareLabels'>;
type Category = 'Bingo' | 'De A a Z' | 'Arco-íris' | 'Favoritos' | 'Competição';
const categories: Category[] = ['Bingo','De A a Z','Arco-íris','Favoritos','Competição'];
const categoryIcons = { Bingo: Grid2X2, 'De A a Z': Type, 'Arco-íris': Palette, Favoritos: Heart, Competição: Trophy };

function AnnualBook({book}: {book: Book}) {
  return <span className="an-book">
    <span className="an-cover" aria-hidden="true"><BookCover title={book.title} coverUrl={book.coverUrl}/></span>
    <span className="an-book-title">{book.title}</span>
  </span>;
}

export function Annual({books,journal,api,children}: Props) {
  const now = new Date().getFullYear();
  const [year,setYear] = useState(now);
  const [category,setCategory] = useState<Category>('Bingo');
  const [otherYear,setOtherYear] = useState<string|null>(null);
  const yearSelect = useRef<HTMLSelectElement>(null);
  const years = [...new Set([now,now-1,now+1,year,...books.flatMap(b => [
    ...b.plannedYears, ...b.readings.flatMap(r => r.finished ? [+r.finished.slice(0,4)] : [])
  ])])].sort((a,b) => b-a);
  function closeYearForm() {
    setOtherYear(null);
    requestAnimationFrame(()=>yearSelect.current?.focus());
  }
  const yearPicker = otherYear === null ? <label className="an-year-picker">Diário de <select ref={yearSelect} value={year}
    onChange={e=>e.target.value==='other' ? setOtherYear('') : setYear(Number(e.target.value))}>
    {years.map(y=><option key={y}>{y}</option>)}<option value="other">Outro ano…</option>
  </select></label> : <form className="annual-year-other" onSubmit={e=>{
    e.preventDefault(); setYear(Number(otherYear)); closeYearForm();
  }}><label>Outro ano<input autoFocus type="number" min="1000" max="9999" required step="1" inputMode="numeric"
    value={otherYear} onChange={e=>setOtherYear(e.target.value)} placeholder={String(year)}/></label>
    <button type="submit">Abrir ano</button><button type="button" onClick={closeYearForm}>Cancelar</button>
  </form>;
  return <section className="annual">
    <YearJournal key={year} books={books} journal={journal} api={api} year={year} yearPicker={yearPicker}
      category={category} onCategoryChange={setCategory}>{children}</YearJournal>
  </section>;
}
function YearJournal({books,journal,api,year,yearPicker,category,onCategoryChange,children}:Props & {
  year:number; yearPicker:ReactNode; category:Category; onCategoryChange:(category:Category)=>void;
}) {
  const [state,setState] = useState<YearState|null>(null);
  const [editingLabels,setEditingLabels] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const [selection,setSelection] = useState<{group:Group,key:string,label:string}|null>(null);
  const [view, setView] = useState<'grid' | 'list'>(() => window.matchMedia('(max-width: 640px)').matches ? 'list' : 'grid');
  const [conflict,setConflict] = useState(false);
  const choiceButton = useRef<HTMLButtonElement|null>(null);
  const restoreChoiceFocus = useRef(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [reload,setReload] = useState(0);
  useEffect(()=>{
    let live = true;
    setState(null);
    setError('');
    journal.getYear(year).then(s=>{if(live)setState(s)}).catch(()=>{if(live)setError('Não foi possível abrir o diário anual.')});
    return ()=>{live=false};
  },[journal,year,reload]);
  const available = books.filter(b=>b.readings.some(r=>r.finished?.startsWith(year+'-')));
  const booksById = new Map(books.map(book=>[book.id,book]));
  useEffect(()=>{
    if (!selection && !busy && restoreChoiceFocus.current) {
      restoreChoiceFocus.current = false;
      choiceButton.current?.focus();
    }
  },[selection,busy]);
  function closePicker() {
    restoreChoiceFocus.current = true;
    setSelection(null);
    setError(''); setConflict(false);
  }
  async function refreshChoice() {
    if (!selection || busy) return;
    setBusy(true);
    try {
      const latest = await journal.getYear(year);
      const value = latest[selection.group][selection.key];
      const current = value === '*' ? 'Concluído' : !value ? 'Pendente' : booksById.get(value)?.title ?? 'Livro indisponível';
      setState(latest); setConflict(false);
      setError('Escolha atual: ' + current + '. Confira antes de confirmar a sua.');
    } catch { setError('Não foi possível carregar a versão atual. Sua escolha continua aqui.'); }
    finally { setBusy(false); }
  }
  async function select(group:Group,key:string,id:string) {
    if (!state || busy) return;
    const next = {...state,[group]:{...state[group]}};
    if(id) next[group][key] = id; else delete next[group][key];
    setBusy(true); setError('');
    try { setState(await journal.saveYear(year,next)); if (selection) closePicker(); }
    catch(reason) {
      if (selection && reason instanceof ConflictError) {
        setConflict(true); setError('O desafio mudou em outra janela. Compare a versão atual antes de confirmar.');
      } else setError(reason instanceof Error ? reason.message : 'Não foi possível salvar a escolha.');
    }
    finally {setBusy(false);}
  }
  if(!state) return <>{yearPicker}<div role="status">{error || 'Abrindo o diário anual…'} {error && <button onClick={()=>setReload(n=>n+1)}>Tentar novamente</button>}</div>{children}</>;
  const nominees=months.map((_,i)=>available.find(b=>b.id===state.monthly[String(i+1)] && inMonth(b,year,i+1))?.id || '');
  const tournament=bracket(nominees,state.rounds);
  const winner = booksById.get(tournament.winner);
  const group = category==='Bingo' ? 'squares' : category==='De A a Z' ? 'letters' : 'colors';
  const items=category==='Bingo'?bingoSquares(year, state.squareLabels):category==='De A a Z'?letters:Object.keys(colors);
  const progress = annualProgress(state);
  const done = progress.squares.done + progress.letters.done + progress.colors.done;
  const total = progress.squares.total + progress.letters.total + progress.colors.total;
  const percent = Math.round(done / total * 100);
  const categoryMetric = {
    Bingo: `${progress.squares.done}/${progress.squares.total} casas`,
    'De A a Z': `${progress.letters.done}/${progress.letters.total} letras`,
    'Arco-íris': `${progress.colors.done}/${progress.colors.total} cores`,
    Favoritos: `${nominees.filter(Boolean).length}/12 meses`,
    Competição: '12 livros por chave',
  };
  return <>
    <header className="challenge-overview">
      <div>{yearPicker}<h2>Progresso anual</h2><p>{done} de {total} metas de bingo, letras e cores concluídas.</p></div>
      <div className="challenge-ring" style={{'--completed': percent + '%'} as CSSProperties}
        aria-label={percent + '% das metas anuais concluídas'} role="img"><span aria-hidden="true">{percent}<small>%</small></span></div>
    </header>
    {children}
    <nav aria-label="Desafios anuais" className="an-tabs challenge-categories">{categories.map((c, index)=>{
      const Icon = categoryIcons[c];
      const metricId = 'annual-category-metric-' + index;
      return <button type="button" key={c} aria-label={c} aria-describedby={metricId} aria-pressed={category===c} onClick={()=>{onCategoryChange(c);setSelection(null)}}>
        <Icon aria-hidden="true" size={20}/><span>{c}</span><small id={metricId}>{categoryMetric[c]}</small>
      </button>;
    })}</nav>
    {error && !selection && <p role="alert">{error} <button onClick={()=>{setSelection(null);setReload(n=>n+1)}}>Atualizar o diário</button></p>}
    {category==='Competição' ? <CompetitionPanel books={books} api={api}/> : category!=='Favoritos' ? <>
      <div className="an-heading an-feature">
        <h2>{category==='Bingo'?'Bingo literário':category==='De A a Z'?'Um título por letra':'Arco-íris de capas'}</h2>
        {category==='Bingo' && <button type="button" ref={editButton} className="an-edit-labels" disabled={busy} onClick={()=>{
          setSelection(null); setEditingLabels(true);
        }}>Editar textos</button>}
        <div className="an-progress">
          <span>{progress[group].done} de {progress[group].total}</span>
          <progress aria-label="Progresso do desafio" value={progress[group].done} max={progress[group].total} />
        </div>
      </div>
      <div className="annual-guide">
        <p>{group==='squares' ? 'Escolha uma casa para vincular um livro ou marcar a meta como concluída. O centro é livre.'
          : group==='letters' ? 'Use a primeira letra do título como guia. Você pode ignorar o artigo inicial. A escolha do livro é livre.'
          : 'Preencha cada moldura com um livro cuja capa tenha a cor indicada.'}</p>
        {group==='squares' && <div className="annual-view" role="group" aria-label="Visualização do bingo">
          <button type="button" aria-pressed={view==='grid'} onClick={()=>setView('grid')}><Grid2X2 size={15} aria-hidden="true"/>Cartela</button>
          <button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}><List size={16} aria-hidden="true"/>Lista</button>
        </div>}
      </div>
      <div className={'an-grid an-'+group+' annual-sheet'+(group==='squares' ? ' annual-bingo-'+view : '')}>{items.map((label,i)=>{
        const key=group==='squares'?String(i):label, value=state[group][key];
        const book = booksById.get(value);
        const ActionIcon = value ? Pencil : Plus;
        const status = book?.title ?? (value==='*' ? 'Concluído' : value ? 'Livro indisponível' : 'Escolher livro');
        const title = group==='letters' ? 'Letra '+label : group==='colors' ? 'Capa em '+colorLabel(key).toLocaleLowerCase('pt-BR') : label;
        if(group==='squares' && i===12) return <div className="an-free" key={key} role="img" aria-label="Paginarium, casa livre">
          <img src="/marca/paginarium.svg" alt=""/><span>Casa livre</span></div>;
        return <button type="button" disabled={busy} key={key} className={'an-cell'+(value?' chosen':'')}
          aria-haspopup="dialog" aria-label={(group==='squares' ? 'Casa '+(i+1)+', ' : '')+title+': '+status}
          style={group==='colors'?{'--frame-color': colors[key]} as CSSProperties:undefined} onClick={event=>{
          choiceButton.current=event.currentTarget;
          setConflict(false); setError(''); setSelection({group,key,label:title});
        }}>
          {group==='colors' ? <>
            <span className="annual-cover-frame" aria-hidden="true">{book
              ? <BookCover title={book.title} coverUrl={book.coverUrl}/>
              : <BookOpen size={25} strokeWidth={1.25}/>}</span>
            <strong>{colorLabel(key)}</strong><span className="annual-slot-status">{status}</span>
          </> : group==='letters' ? <>
            <strong>{label}</strong><span className="annual-letter-rule" aria-hidden="true"/>
            {book ? <AnnualBook book={book}/> : <span className="annual-slot-status">{status}</span>}
            <ActionIcon aria-hidden="true" size={15} className="annual-letter-action" />
          </> : <>
            <span className="annual-cell-number">Casa {String(i+1).padStart(2,'0')}</span><strong>{label}</strong>
            {book ? <AnnualBook book={book}/> : value && <small><Check aria-hidden="true" size={13}/>{status}</small>}
          </>}
        </button>;
      })}</div>
      {editingLabels && <BingoEditor year={year} journal={journal} initial={state} onState={setState} onClose={()=>{
        setEditingLabels(false); editButton.current?.focus();
      }}/>}
      {selection&&<ChallengeBookPicker key={selection.group+':'+selection.key} title={selection.label} books={books}
        context={category+' · '+year} allowMark={selection.group==='squares'}
        initial={state[selection.group][selection.key]||''} busy={busy} error={error} conflict={conflict}
        onRefresh={()=>void refreshChoice()} onSave={id=>void select(selection.group,selection.key,id)} onCancel={closePicker}/>}
    </> : <>
      <div className="an-heading"><h2>Favoritos do mês</h2><Heart size={22}/></div>
      <div className="an-months">{months.map((m,i)=>{
        const choices=available.filter(b=>inMonth(b,year,i+1));
        return <label key={m}>{m}<select disabled={!choices.length||busy} value={nominees[i]} onChange={e=>void select('monthly',String(i+1),e.target.value)}>
          <option value="">{choices.length?'Escolha um favorito':'Nenhuma leitura'}</option>{choices.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select></label>;
      })}</div>
      <div className="an-heading"><h2>Favorito do ano</h2><Trophy size={22}/></div>
      {!nominees.some(Boolean)&&<p>Escolha um favorito mensal para iniciar as rodadas.</p>}
      {tournament.stages.map((stage,i)=>{
        const matches=stage.filter(m=>!m.pending && m.pair.length>1);
        return matches.length>0&&<section className="an-round" key={i}><h3>{['Primeira rodada','Quartas de final','Semifinal','Final'][i]}</h3>{matches.map(m=>
          <div className="an-match" key={m.key}>{m.pair.map(id=>{
            const candidate = booksById.get(id);
            return candidate && <button disabled={busy} key={id} aria-pressed={m.winner===id} onClick={()=>void select('rounds',m.key,id)}>
              <AnnualBook book={candidate}/>
            </button>;
          })}</div>)}</section>;
      })}
      {winner&&<p className="an-winner" role="status"><Trophy aria-hidden="true" size={20}/><AnnualBook book={winner}/></p>}
    </>}
  </>;
}
