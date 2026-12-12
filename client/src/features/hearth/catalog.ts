import type { BookCard, CurrentlyReadingBook } from '@bookorbit/types'

export interface ShelfBook {
  provider: 'BookOrbit' | 'Grimmory'
  id: number
  title: string
  byline: string
  formats: string[]
  time: number
  progress?: number
  hasCover: boolean
}

interface GrimmoryFile {
  bookType?: string
}
interface GrimmoryBook {
  id: number
  title?: string
  metadata?: { title?: string; authors?: string[] }
  lastReadTime?: string
  addedOn?: string
  primaryFile?: GrimmoryFile
  alternativeFormats?: GrimmoryFile[]
  epubProgress?: { percentage?: number }
  pdfProgress?: { percentage?: number }
  cbxProgress?: { percentage?: number }
  audiobookProgress?: { percentage?: number }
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
    provider: 'BookOrbit',
    id: reading ? book.bookId : book.id,
    title: book.title || 'Untitled',
    byline: book.authors.join(', '),
    formats: [...new Set(formats.filter((format): format is string => !!format))],
    time: Date.parse((reading ? book.lastReadAt : 'addedAt' in book ? book.addedAt : '') ?? '') || 0,
    progress: reading ? book.progress : undefined,
    hasCover: 'hasCover' in book ? book.hasCover : true,
  }
}

export function remoteBook(book: GrimmoryBook, reading: boolean): ShelfBook {
  const formats = [book.primaryFile, ...(book.alternativeFormats ?? [])].map((file) => file?.bookType).filter((format): format is string => !!format)
  return {
    provider: 'Grimmory',
    id: book.id,
    title: book.metadata?.title || book.title || 'Untitled',
    byline: book.metadata?.authors?.join(', ') ?? '',
    formats: [...new Set(formats)],
    time: Date.parse((reading ? book.lastReadTime : book.addedOn) ?? '') || 0,
    progress: reading ? (book.epubProgress ?? book.pdfProgress ?? book.cbxProgress ?? book.audiobookProgress)?.percentage : undefined,
    hasCover: true,
  }
}

export function combineShelves(local: ShelfBook[], remote: ShelfBook[], searching: boolean) {
  return [...local, ...remote].sort(
    (a, b) => (searching ? 0 : b.time - a.time) || a.title.localeCompare(b.title) || a.provider.localeCompare(b.provider) || a.id - b.id,
  )
}
