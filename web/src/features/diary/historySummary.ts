import type { Book } from '@contracts/contracts'
import { completedByWork } from './model.ts'

export function annualSummary(books: Book[], year: number) {
  const works = completedByWork(books, { year, month: '', tags: [], format: '', rating: '', favorite: false })
  const entries = works.flat()
  const rated = entries.flatMap(({ reading }) => reading.rating === null ? [] : [reading.rating])
  return {
    works: works.length,
    readings: entries.length,
    averageRating: rated.length ? rated.reduce((sum, rating) => sum + rating, 0) / rated.length : null,
  }
}

export function activitySummary(days: ReadonlyMap<string, readonly unknown[]>) {
  const dates = [...days.keys()].sort()
  let previous = -Infinity
  let current = 0
  let longest = 0
  let entries = 0
  for (const date of dates) {
    const dayNumber = Date.parse(date + 'T00:00:00Z') / 86_400_000
    current = dayNumber === previous + 1 ? current + 1 : 1
    longest = Math.max(longest, current)
    previous = dayNumber
    entries += days.get(date)!.length
  }
  return { dates, longest, average: dates.length ? entries / dates.length : null }
}
