import { describe, expect, it } from 'vitest'
import { localBook } from './catalog'

const local = localBook({
  bookId: 7,
  title: 'North',
  authors: ['E. Fox'],
  progress: 0,
  hasCover: true,
  fileId: 1,
  fileFormat: 'm4b',
  readFileId: 3,
  readFileFormat: 'epub',
  readAlongFileId: null,
  hasAudio: true,
  lastReadAt: '2026-11-12T10:00:00Z',
})

describe('Hearth shelves', () => {
  it('keeps independent audio and text formats and a rewind to zero', () => {
    expect(local.formats).toEqual(['epub', 'Audio'])
    expect(local.progress).toBe(0)
  })
  it('keeps the catalog identity for a nomination', () => {
    expect(localBook({ id: 9, title: 'Dawn', authors: ['A. Finch'], formats: ['epub'] })).toMatchObject({ id: 9, title: 'Dawn', byline: 'A. Finch' })
  })
})
