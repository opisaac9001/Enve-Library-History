import { describe, expect, it } from 'vitest'
import { combineShelves, localBook, remoteBook } from './catalog'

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
const remote = remoteBook(
  {
    id: 7,
    metadata: { title: 'North', authors: ['E. Fox'] },
    lastReadTime: '2026-11-12T10:05:00Z',
    audiobookProgress: { percentage: 28 },
    primaryFile: { bookType: 'AUDIOBOOK' },
    alternativeFormats: [{ bookType: 'EPUB' }],
  },
  true,
)

describe('Hearth shelves', () => {
  it('keeps matching IDs independent and honors the most recent rewind', () => {
    expect(combineShelves([local], [remote], false).map((b) => b.provider)).toEqual(['Grimmory', 'BookOrbit'])
    const newer = { ...local, time: remote.time + 1 }
    expect(combineShelves([newer], [remote], false).map((b) => b.progress)).toEqual([0, 28])
    expect(local.formats).toEqual(['epub', 'Audio'])
    expect(remote.formats).toEqual(['AUDIOBOOK', 'EPUB'])
  })
  it('sorts search by title and handles missing metadata', () => {
    const first = remoteBook({ id: 3, title: 'Atlas' }, false)
    expect(combineShelves([local], [first], true)).toEqual([first, local])
    expect(first.time).toBe(0)
    expect(first.byline).toBe('')
    expect(combineShelves([local], [], false)).toEqual([local])
  })
})
