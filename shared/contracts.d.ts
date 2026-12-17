export interface CatalogBook {
  title: string;
  author: string;
  coverUrl: string | null;
  workKey: string | null;
  editionKey: string | null;
}
export type CatalogSource = 'open-library' | 'google-books' | 'brasil-api' | 'demo';
export interface CatalogGroup {
  source: CatalogSource;
  status: 'ok' | 'unavailable';
  books: CatalogBook[];
  matchedIsbn?: string;
}
export type ReadingFormat = 'physical' | 'ebook' | 'audio';
export type BookStatus = 'want' | 'reading' | 'rereading' | 'read' | 'abandoned';
export interface Reading {
  id: string;
  format: ReadingFormat;
  started: string | null;
  currentPage: number | null;
  totalPages: number | null;
  progressPercent: number | null;
  days: string[];
  finished: string | null;
  rating: number | null;
  favorite: boolean;
  review: string;
}
export interface Book extends CatalogBook {
  id: string;
  revision: number;
  status: BookStatus;
  tags: string[];
  plannedYears: number[];
  readings: Reading[];
}
export interface YearState {
  revision: number;
  squares: Record<string, string>;
  squareLabels: Record<string, string>;
  letters: Record<string, string>;
  colors: Record<string, string>;
  monthly: Record<string, string>;
  rounds: Record<string, string>;
}
