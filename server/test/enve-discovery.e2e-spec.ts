import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { EnveDiscovery } from '@bookorbit/types';

import * as schema from '../src/db/schema';
import {
  authHeader,
  closeReaderStateIsolationE2EContext,
  createLibraryWithFolder,
  createReaderStateIsolationE2EContext,
  createUserAndLogin,
  grantLibraryAccess,
  type CreatedLibrary,
  type ReaderStateIsolationE2EContext,
  type TestUserSession,
} from './e2e/reader-state-isolation/reader-state-isolation-harness';

describe('Enve discovery', { timeout: 60_000 }, () => {
  let ctx: ReaderStateIsolationE2EContext;
  let library: CreatedLibrary;
  let owner: TestUserSession;
  let peer: TestUserSession;
  let paired: number;
  let overlay: number;
  let plain: number;
  let firstTrack: number;
  let lastTrack: number;
  const authorName = `Renée ${randomUUID()}`;
  const narratorName = `Thierry ${randomUUID()}`;

  async function seed(
    title: string,
    files: Pick<typeof schema.bookFiles.$inferInsert, 'format' | 'durationSeconds' | 'mediaOverlayAvailable' | 'role' | 'sortOrder'>[],
  ) {
    const { libraryId, libraryFolderId } = library;
    const folderPath = `${library.folderPath}/${title}`;
    const [book] = await ctx.db
      .insert(schema.books)
      .values({ libraryId, libraryFolderId, folderPath, addedAt: new Date('2026-01-01') })
      .returning();
    const bookId = book.id;
    await ctx.db.insert(schema.bookMetadata).values({ bookId, title });
    const rows = await ctx.db
      .insert(schema.bookFiles)
      .values(
        files.map((file, index) => ({
          ...file,
          bookId,
          libraryFolderId,
          ino: BigInt(index + 1),
          absolutePath: `${folderPath}/${index}.${file.format}`,
        })),
      )
      .returning({ id: schema.bookFiles.id });
    await ctx.db.update(schema.books).set({ primaryFileId: rows[0].id }).where(eq(schema.books.id, bookId));
    return { bookId, fileIds: rows.map((file) => file.id) };
  }

  beforeAll(async () => {
    ctx = await createReaderStateIsolationE2EContext();
    library = await createLibraryWithFolder(ctx);
    owner = await createUserAndLogin(ctx);
    peer = await createUserAndLogin(ctx);
    for (const user of [owner, peer]) await grantLibraryAccess(ctx, user.userId, library.libraryId);
    const mixed = await seed('Orbits 100%', [
      { format: 'm4b', durationSeconds: 74, sortOrder: 2 },
      { format: 'm4b', durationSeconds: 46, sortOrder: 1 },
      { format: 'epub' },
    ]);
    paired = mixed.bookId;
    [lastTrack, firstTrack] = mixed.fileIds;
    await ctx.db.update(schema.bookMetadata).set({ seriesName: 'Harbor Lights', seriesIndex: '2.5' }).where(eq(schema.bookMetadata.bookId, paired));
    const [author] = await ctx.db.insert(schema.authors).values({ name: authorName }).returning();
    const [narrator] = await ctx.db.insert(schema.narrators).values({ name: narratorName }).returning();
    await ctx.db.insert(schema.bookAuthors).values({ authorId: author.id, bookId: paired });
    await ctx.db.insert(schema.bookNarrators).values({ narratorId: narrator.id, bookId: paired });
    await ctx.db.insert(schema.readingProgress).values({ bookFileId: mixed.fileIds[2], userId: owner.userId, percentage: 12 });
    await ctx.db
      .insert(schema.audiobookProgress)
      .values({ bookId: paired, userId: owner.userId, currentFileId: lastTrack, percentage: 64, positionSeconds: 30 });
    const synchronized = await seed('Tide', [
      { format: 'epub', mediaOverlayAvailable: true },
      { format: 'epub' },
      { format: 'mp3', durationSeconds: 10, role: 'supplement' },
    ]);
    [overlay, plain] = synchronized.fileIds;
    await ctx.db.insert(schema.readingProgress).values([
      { bookFileId: overlay, userId: owner.userId, percentage: 7, narrationPercentage: 56 },
      { bookFileId: plain, userId: owner.userId, percentage: 21 },
    ]);
    await seed('Tales', [{ format: 'mp3', durationSeconds: 30 }, { format: 'mp3' }]);
    const missing = await seed('Missing', [{ format: 'mp3' }]);
    await ctx.db.update(schema.books).set({ status: 'missing' }).where(eq(schema.books.id, missing.bookId));
  });

  afterAll(async () => {
    await closeReaderStateIsolationE2EContext(ctx);
  });

  async function discover(query = '', user = owner) {
    const response = await ctx.app.inject({ method: 'GET', url: `/api/v1/enve/discover?${query}`, headers: authHeader(user.accessToken) });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.headers['cache-control']).toContain('no-store');
    expect(response.body).not.toContain(library.folderPath);
    return response.json<EnveDiscovery>();
  }

  it('separates paired and synchronized editions, prioritizing the plain copy for reading', async () => {
    expect((await discover('mode=paired')).books).toMatchObject([
      {
        id: paired,
        authors: [authorName],
        narrators: [narratorName],
        seriesName: 'Harbor Lights',
        seriesIndex: '2.5',
        readFileFormat: 'epub',
        readAlongFileId: null,
        readPercentage: 12,
        audioPercentage: 64,
        audioFile: { id: lastTrack, format: 'm4b' },
        durationSeconds: 120,
      },
    ]);
    expect((await discover('mode=read-along')).books).toMatchObject([
      { title: 'Tide', readFileId: plain, readAlongFileId: overlay, audioFile: null, readPercentage: 21, narrationPercentage: 56 },
    ]);
    expect((await discover('mode=read')).books.map((book) => book.title)).toEqual(['Tide', 'Orbits 100%']);
  });

  it('selects the first ordered track for another reader and does not share progress', async () => {
    expect((await discover('mode=read-along', peer)).books).toMatchObject([{ readPercentage: null, narrationPercentage: null }]);
    expect((await discover('mode=paired', peer)).books).toMatchObject([
      { audioFile: { id: firstTrack }, audioPercentage: null, readPercentage: null },
    ]);
  });

  it('includes all tracks and excludes partially known durations when filtering', async () => {
    expect((await discover('mode=listen')).books).toMatchObject([
      { title: 'Tales', durationSeconds: null },
      { id: paired, durationSeconds: 120 },
    ]);
    expect((await discover('mode=listen&maxMinutes=2')).books).toMatchObject([{ id: paired }]);
    expect((await discover('mode=listen&maxMinutes=1')).books).toEqual([]);
  });

  it('searches names and titles without treating a wildcard as a pattern', async () => {
    for (const term of ['Renee', 'thierry', 'ORBITS', 'harbor', '%']) {
      expect((await discover(`q=${encodeURIComponent(term)}`)).books).toMatchObject([{ id: paired }]);
    }
  });

  it('paginates ties consistently and scopes the page before deciding hasMore', async () => {
    expect(await discover('limit=2')).toMatchObject({ books: [{ title: 'Tales' }, { title: 'Tide' }], hasMore: true });
    expect(await discover('limit=2&offset=2')).toMatchObject({ books: [{ id: paired }], hasMore: false });
    const excluded = await createUserAndLogin(ctx);
    const [tag] = await ctx.db.insert(schema.tags).values({ name: randomUUID() }).returning();
    await ctx.db.insert(schema.bookTags).values({ tagId: tag.id, bookId: paired });
    await ctx.db.insert(schema.userContentFilterTags).values({ userId: excluded.userId, tagId: tag.id, filterType: 'exclude' });
    await grantLibraryAccess(ctx, excluded.userId, library.libraryId);
    expect(await discover('limit=2', excluded)).toMatchObject({ books: [{ title: 'Tales' }, { title: 'Tide' }], hasMore: false });
    expect(await discover('q=thierry', excluded)).toEqual({ books: [], hasMore: false });
    expect(await discover('', await createUserAndLogin(ctx))).toEqual({ books: [], hasMore: false });
  });

  it('requires a session and rejects invalid query parameters', async () => {
    const url = '/api/v1/enve/discover';
    expect((await ctx.app.inject({ method: 'GET', url })).statusCode).toBe(401);
    for (const query of ['mode=audio', 'limit=51', 'offset=-1', 'maxMinutes=0', 'maxMinutes=1.5', 'userId=4', 'q=%00']) {
      const response = await ctx.app.inject({ method: 'GET', url: `${url}?${query}`, headers: authHeader(owner.accessToken) });
      expect(response.statusCode, query).toBe(400);
    }
  });
});
