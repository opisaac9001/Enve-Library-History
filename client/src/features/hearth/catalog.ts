import type { BookCard, CurrentlyReadingBook } from '@bookorbit/types'

export interface ShelfBook {
  id: number
  title: string
  byline: string
  formats: string[]
  progress?: number
  hasCover: boolean
}

type SearchHit = Pick<BookCard, 'id' | 'title' | 'authors'> & { formats: string[] }

export function localBook(book: CurrentlyReadingBook | BookCard | SearchHit): ShelfBook {
  const reading = 'bookId' in book
  const formats = reading
    ? [book.readFileFormat, book.hasAudio ? 'Audio' : null]
    : 'files' in book
      ? book.files.map((file) => file.format)
      : book.formats
  return {
    id: reading ? book.bookId : book.id,
    title: book.title || 'Untitled',
    byline: book.authors.join(', '),
    formats: [...new Set(formats.filter((format): format is string => !!format))],
    progress: reading ? book.progress : undefined,
    hasCover: 'hasCover' in book ? book.hasCover : true,
  }
}
