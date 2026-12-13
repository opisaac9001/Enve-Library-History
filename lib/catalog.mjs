import { check, digest, integer, transaction } from './common.mjs'

function card(raw) {
  const m = raw.metadata ?? {}
  const files = [raw.primaryFile, ...(raw.alternativeFormats ?? [])].filter(Boolean).map((file, index) => {
    const filename = file.fileName?.split(/[\\/]/).pop() || 'Book'
    const format = file.folderBased
      ? 'mp3'
      : (file.extension || filename.split('.').pop()).replace(/^\./, '').toLowerCase()
    const version = digest(
      JSON.stringify([raw.id, file.id, file.bookType, filename, file.fileSizeKb, file.addedOn]),
    )
    return {
      id: file.id,
      format,
      filename,
      role: index ? 'content' : 'primary',
      version,
      kind: file.bookType,
      folder: !!file.folderBased,
    }
  })
  return {
    id: raw.id,
    libraryId: raw.libraryId,
    libraryName: raw.libraryName ?? '',
    formats: files.map((f) => f.format),
    title: m.title || raw.title || files[0]?.filename,
    subtitle: m.subtitle,
    authors: m.authors ?? [],
    narrators: m.narrator ? [m.narrator] : [],
    seriesName: m.seriesName,
    seriesIndex: m.seriesNumber,
    language: m.language,
    genres: m.categories ?? [],
    tags: m.tags ?? [],
    publisher: m.publisher,
    isbn13: m.isbn13,
    pageCount: m.pageCount,
    publishedYear: Number(m.publishedDate?.slice(0, 4)) || undefined,
    addedAt: raw.addedOn,
    files,
    readStatus: raw.readStatus ? { status: raw.readStatus.toLowerCase() } : undefined,
    description: m.description
      ?.replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  }
}

export function catalog(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS editions (
    user INTEGER, file INTEGER, book INTEGER, version TEXT, PRIMARY KEY(user,file)
  )`)
  const record = db.prepare('INSERT OR IGNORE INTO editions VALUES(?,?,?,?)')
  const find = db.prepare('SELECT book,version FROM editions WHERE user=? AND file=?')

  function remember(client, rows) {
    return transaction(db, () =>
      rows.map((row) => {
        const book = card(row)
        for (const file of book.files) record.run(client.user, file.id, book.id, file.version)
        return book
      }),
    )
  }

  async function detail(client, id) {
    const row = await client.get('books/' + integer(id) + '?withDescription=true')
    check(row.id === id, 502)
    return remember(client, [row])[0]
  }

  async function batch(client, ids) {
    if (!ids.length) return new Map()
    check(ids.length <= 50)
    const rows = await client.get('books/batch?ids=' + ids.map((id) => integer(id)).join(','))
    return new Map(remember(client, rows).map((book) => [book.id, book]))
  }

  async function byFiles(client, ids) {
    const entries = ids.map((id) => {
      const row = find.get(client.user, integer(id))
      check(row, 404, 'Refresh your library to locate this file')
      return row
    })
    const books = await batch(client, [...new Set(entries.map((row) => row.book))])
    return ids.map((id, i) => {
      const book = books.get(entries[i].book)
      const file = book?.files.find((item) => item.id === id)
      check(file, 404, 'Edition unavailable')
      check(file.version === entries[i].version, 412, 'File changed. Import it as a new edition.')
      return { book, file }
    })
  }

  async function page(client, { pagination, query, sort, tag, shelf, format }, library) {
    const page = integer(pagination?.page ?? 0, 0)
    const size = integer(pagination?.size ?? 24, 1, 200)
    check(page * size <= 1000000)
    const field = sort?.[0]?.field === 'title' ? 'title' : 'addedOn'
    const params = new URLSearchParams({ page, size, sort: (sort?.[0]?.dir === 'asc' ? '' : '-') + field })
    if (library) params.append('facet', 'library:' + integer(library))
    if (format) {
      check(['EPUB', 'AUDIOBOOK', 'PDF', 'CBX'].includes(format))
      params.append('facet', 'file_type:' + format)
    }
    if (shelf) params.append('facet', 'shelf:' + integer(shelf))
    if (tag) {
      check(typeof tag === 'string' && tag.length <= 100 && !tag.includes(','))
      params.append('facet', 'tag:' + tag)
    }
    if (query) {
      check(typeof query === 'string' && query.length <= 300)
      params.set('query', query)
    }
    const limit = Math.min(100, size)
    const offset = page * size
    const start = Math.floor(offset / limit)
    const skip = offset % limit
    params.set('size', limit)
    const content = []
    let total
    for (let n = start; content.length < skip + size; n++) {
      params.set('page', n)
      const result = await client.get('books/page?' + params)
      check(result.page?.number === n && result.content?.length <= limit, 502)
      total = result.page.totalElements
      content.push(...result.content)
      if (result.content.length < limit || (n + 1) * limit >= total) break
    }
    const rows = content.slice(skip, skip + size)
    if (library)
      check(
        rows.every((book) => book.libraryId === library),
        502,
      )
    return { page, size, total, items: remember(client, rows) }
  }
  return { page, detail, batch, byFiles }
}
