const bookOrReadingId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

function reviewsForBook(storage, key, bookId) {
  let entry
  try {
    entry = JSON.parse(storage.getItem(key))
  } catch {
    return []
  }
  if (entry?.book?.id !== bookId || entry?.base?.id !== bookId ||
    !Array.isArray(entry.book.readings) || !Array.isArray(entry.base.readings)) return []

  const initial = new Map(entry.base.readings.map((reading) => [reading?.id, reading?.review]))
  return entry.book.readings.flatMap((reading) => {
    const review = reading?.review
    if (!bookOrReadingId.test(reading?.id) || typeof review !== 'string' || !review.trim() ||
      review.length > 30_000 || initial.get(reading.id) === review) return []
    return [{ bookId, readingId: reading.id, review }]
  })
}

export function buildDraftFiles(storage, owner) {
  const prefix = 'paginarium:rascunho:' + encodeURIComponent(owner) + ':'
  const parts = []
  let current = []
  let size = 1_000
  const utf8 = new TextEncoder()
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index)
    if (!key?.startsWith(prefix)) continue
    const bookId = key.slice(prefix.length)
    if (!bookOrReadingId.test(bookId)) continue
    for (const entry of reviewsForBook(storage, key, bookId)) {
      const bytes = utf8.encode(JSON.stringify(entry)).length + 1
      if (current.length === 100 || size + bytes > 1_700_000) {
        parts.push(current)
        current = []
        size = 1_000
      }
      current.push(entry)
      size += bytes
    }
  }
  if (current.length) parts.push(current)
  return parts.map((entries) => ({ version: 1, owner, entries }))
}
