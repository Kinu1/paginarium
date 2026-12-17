import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activityByDay, changeDraftStatus, completedByWork, ratingText, setStatus } from './model.ts'
import { draftKey, recoverDraft } from './draft.ts'
import { changeProgressChoice, initialProgressChoices } from './readingProgress.ts'
import { withReadingDefaults, pageProgress, readingProblem } from '../../journal/reading.ts'

const book = { id: 'b', revision: 1, workKey: '/works/OL1W', status: 'want',
  title: 'A ilha', author: 'Lua', tags: ['nacional', 'romance'], plannedYears: [], readings: [] }
const filters = { year: 2026, month: '', tags: [], rating: '', format: '', favorite: false }
const january = { id: 'r1', format: 'physical', days: [], finished: '2026-01', rating: null, favorite: false, review: '' }
const october = { id: 'r2', format: 'audio', days: ['2026-10-01', '2026-10-03'], finished: '2026-10-04', rating: 0, favorite: true, review: 'Ouvi na viagem.' }

test('cada mês abre a ficha correspondente e o ano agrupa por obra', () => {
  const books = [{ ...book, status: 'read', readings: [january, october] }]
  const year = completedByWork(books, filters)
  assert.equal(year.length, 1)
  assert.equal(year[0].length, 2)
  assert.equal(completedByWork(books, { ...filters, month: '01' })[0][0].reading.id, january.id)
  assert.equal(completedByWork(books, { ...filters, month: '10' })[0][0].reading.id, october.id)
  assert.equal(completedByWork(books, { ...filters, tags: ['romance', 'nacional'], format: 'audio', favorite: true, rating: '0' })[0][0].reading.id, october.id)
  assert.equal(completedByWork(books, { ...filters, format: 'audio', rating: 'none' }).length, 0)
  assert.equal(completedByWork(books, { ...filters, rating: 'none' })[0][0].reading.id, january.id)
})

test('recupera o percentual do e-book sem misturar as páginas de outra revisão', () => {
  const first = setStatus(book, 'reading', '2026-01-04')
  const pages = { ...first.readings[0], format: 'ebook', currentPage: 40, totalPages: 200, progressPercent: 20 }
  const base = { ...first, readings: [pages] }
  const local = { ...base, readings: [{ ...pages, currentPage: null, totalPages: null, progressPercent: 42.5 }] }
  const remote = { ...base, revision: 2, readings: [{ ...pages, currentPage: 60, progressPercent: 30, review: 'Nota da outra sessão' }] }
  const [reading] = recoverDraft({ base, book: local, readingId: pages.id }, remote).readings
  assert.equal(reading.progressPercent, 42.5)
  assert.equal(reading.currentPage, null)
  assert.equal(reading.totalPages, null)
  assert.equal(reading.review, 'Nota da outra sessão')
})

test('calendário une livros na data correta, sem supor dias pela conclusão', () => {
  const second = { ...book, id: 'b2', workKey: null, readings: [{ ...october, id: 'r3', days: ['2026-10-01'], finished: null }] }
  const books = [{ ...book, readings: [january, october] }, second]
  const days = activityByDay(books, filters, '2026-10')
  assert.equal(days.size, 2)
  assert.deepEqual(days.get('2026-10-01').map(entry => entry.book.id), ['b', 'b2'])
  assert.equal(days.has('2026-10-02'), false)
  assert.equal(activityByDay(books, filters, '2026-01').size, 0)
})

test('nova releitura preserva a anterior e distingue zero, meia lua e sem nota', () => {
  const first = setStatus(book, 'read', '2026-01-15')
  const second = setStatus(first, 'rereading')
  const complete = setStatus(second, 'read', '2026-10-12')
  assert.equal(complete.readings.length, 2)
  assert.equal(complete.readings[0].finished, '2026-01-15')
  assert.equal(complete.readings[1].finished, '2026-10-12')
  assert.notEqual(complete.readings[0].id, complete.readings[1].id)
  assert.equal(ratingText(4.5), '4,5 de 5 luas')
  assert.notEqual(ratingText(0), ratingText(null))
})

test('o rascunho respeita a conta e conserva campos editados no outro aparelho', () => {
  assert.notEqual(draftKey('u1', 'b'), draftKey('u2', 'b'))
  assert.notEqual(draftKey('a:b', 'c'), draftKey('a', 'b:c'))
  const original = { ...book, status: 'read', readings: [january] }
  const local = { ...original, readings: [{ ...january, review: 'Minha frase' }] }
  const remote = { ...original, revision: 2, tags: ['outra'], readings: [{ ...january, favorite: true, review: 'Frase do celular' }] }
  const saved = recoverDraft({ base: original, book: local, readingId: january.id }, remote)
  assert.deepEqual(saved.tags, ['outra'])
  assert.equal(saved.revision, 2)
  assert.equal(saved.readings[0].favorite, true)
  assert.equal(saved.readings[0].review, 'Frase do celular\n\nMinha frase')
})

test('duas releituras iniciadas em paralelo viram uma ficha ativa com ambos os textos e dias', () => {
  const original = { ...book, status: 'read', readings: [january] }
  const remoteReading = { ...october, id: 'r2', finished: null, review: 'Texto do celular', days: ['2026-10-03'] }
  const localReading = { ...october, id: 'r3', finished: null, review: 'Texto do computador', days: ['2026-10-02'] }
  const remote = { ...original, revision: 2, status: 'rereading', readings: [january, remoteReading] }
  const local = { ...original, status: 'rereading', readings: [january, localReading] }
  const merged = recoverDraft({ base: original, book: local, readingId: localReading.id }, remote)
  assert.equal(merged.readings.length, 2)
  const active = merged.readings.filter(r => r.finished === null)
  assert.equal(active.length, 1)
  assert.equal(active[0].id, remoteReading.id)
  assert.equal(active[0].review, 'Texto do celular\n\nTexto do computador')
  assert.deepEqual(active[0].days, ['2026-10-02', '2026-10-03'])
})

test('abandonar e retomar mantém a ficha com a mesma data, páginas e percentual', () => {
  const first = setStatus(book,'reading','2026-01-04')
  const active = {...first.readings[0],currentPage:0,totalPages:180,progressPercent:0}
  const paused = setStatus({...first,readings:[active]},'abandoned')
  const resumed = setStatus(paused,'reading','2026-02-05')
  assert.deepEqual(resumed.readings,[active])
  assert.equal(resumed.readings[0].started,'2026-01-04')
  assert.equal(setStatus(book,'read','2026-01-15').readings[0].started,null)
  assert.equal(ratingText(4.25),'4,25 de 5 luas')
  assert.equal(ratingText(4.75),'4,75 de 5 luas')
})

test('livros antigos carregam campos vazios e validar progresso respeita zero e mês de conclusão',()=>{
  const legacy=withReadingDefaults({...book,readings:[january]}).readings[0]
  assert.equal(legacy.started,null)
  assert.equal(legacy.progressPercent,null)
  assert.equal(pageProgress(0,100),0)
  assert.equal(pageProgress(21,40),53)
  assert.equal(pageProgress(101,100),null)
  assert.equal(readingProblem({...legacy,started:'2026-01-31'}),null)
  assert.ok(readingProblem({...legacy,started:'2026-02-01'}))
  assert.ok(readingProblem({...legacy,currentPage:101,totalPages:100}))
})

test('o seletor desfaz a conclusão do rascunho sem tocar em leituras salvas', () => {
  const saved = setStatus({ ...book, status: 'read', readings: [january] }, 'rereading', '2026-10-01')
  const [old, active] = saved.readings
  const completed = changeDraftStatus(saved, saved, 'read', '2026-10-05')
  const preview = { ...completed, readings: [old, {
    ...completed.readings[1], rating: 5, favorite: true, review: 'Um texto ainda não salvo.', currentPage: 42, totalPages: 210,
  }] }
  const resumed = changeDraftStatus(preview, saved, 'rereading', '2026-10-05')
  assert.equal(resumed.readings.length, 2)
  assert.deepEqual(resumed.readings[0], january)
  assert.deepEqual(resumed.readings[1], { ...active, review: 'Um texto ainda não salvo.', currentPage: 42, totalPages: 210 })
  assert.equal(changeDraftStatus(completed, completed, 'rereading', '2026-10-06').readings.length, 3)
  assert.equal(setStatus(completed, 'rereading', '2026-10-06').readings.length, 3)
})

test('os formatos retomam o próprio progresso, inclusive a partir de um rascunho recuperado', () => {
  const [initial] = setStatus(book, 'reading', '2026-10-01').readings
  const saved = { ...initial, currentPage: 42, totalPages: 210, progressPercent: 20 }
  const audio = changeProgressChoice(saved, initialProgressChoices(saved), 'audio')
  assert.deepEqual(audio.progress, { format: 'audio', currentPage: null, totalPages: null, progressPercent: null })
  const audioEdit = { ...saved, ...audio.progress, progressPercent: 35 }
  const physical = changeProgressChoice(audioEdit, audio.choices, 'physical')
  assert.deepEqual(physical.progress, { format: 'physical', currentPage: 42, totalPages: 210, progressPercent: 20 })
  const restored = changeProgressChoice(audioEdit, initialProgressChoices(saved), 'physical')
  assert.deepEqual(restored.progress, physical.progress)
  const audioAgain = changeProgressChoice({ ...saved, ...physical.progress }, physical.choices, 'audio')
  assert.equal(audioAgain.progress.progressPercent, 35)
  const ebook = changeProgressChoice(saved, physical.choices, 'ebook')
  assert.equal(ebook.progress.currentPage, 42)
  const percent = changeProgressChoice({ ...saved, ...ebook.progress }, ebook.choices, 'ebook', 'percentage')
  assert.equal(percent.progress.currentPage, null)
  assert.equal(percent.progress.progressPercent, 20)
})
