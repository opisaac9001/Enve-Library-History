import { eq } from 'drizzle-orm';
import type { EnveHearth } from '@bookorbit/types';
import { audiobookProgress, bookFiles, readingProgress, userBookStatus } from '../src/db/schema';
import { createEpubFixture, writeFixtureFile } from './e2e/reader-state-isolation/reader-state-isolation-fixture-builder';
import {
  authHeader,
  closeReaderStateIsolationE2EContext,
  createLibraryWithFolder,
  createReaderStateIsolationE2EContext,
  createUserAndLogin,
  grantLibraryAccess,
  locateBookByAbsolutePath,
  triggerAndWaitForLibraryScan,
  type ReaderStateIsolationE2EContext,
  type TestUserSession,
} from './e2e/reader-state-isolation/reader-state-isolation-harness';

describe('Enve Library resume positions', { timeout: 90000 }, () => {
  let ctx: ReaderStateIsolationE2EContext;
  beforeAll(async () => {
    ctx = await createReaderStateIsolationE2EContext();
  });
  afterAll(async () => {
    await closeReaderStateIsolationE2EContext(ctx);
  });

  async function home(reader: TestUserSession) {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/v1/enve/hearth', headers: authHeader(reader.accessToken) });
    expect(res.statusCode).toBe(200);
    return res.json<EnveHearth>().currentlyReading?.books;
  }

  it('preserves separate positions for a mixed book without exposing another account or a filesystem path', async () => {
    const library = await createLibraryWithFolder(ctx, { mode: 'book_per_folder' });
    const path = await createEpubFixture(library.folderPath, 'Atlas/Atlas.epub', { title: 'Atlas' });
    const audio = await writeFixtureFile(library.folderPath, 'Atlas/Track 2.m4b', Buffer.alloc(512));
    const second = await writeFixtureFile(library.folderPath, 'Atlas/Track 10.m4b', Buffer.alloc(513));
    await triggerAndWaitForLibraryScan(ctx, library.libraryId);
    const { bookId, bookFileId } = await locateBookByAbsolutePath(ctx, path);
    const firstTrack = await locateBookByAbsolutePath(ctx, audio);
    const secondTrack = await locateBookByAbsolutePath(ctx, second);
    expect(secondTrack.bookId).toBe(bookId);
    const owner = await createUserAndLogin(ctx);
    const peer = await createUserAndLogin(ctx);
    for (const reader of [owner, peer]) {
      await grantLibraryAccess(ctx, reader.userId, library.libraryId, 'viewer');
      await ctx.db.insert(userBookStatus).values({ bookId, userId: reader.userId, status: 'reading' });
    }
    await ctx.db.update(bookFiles).set({ durationSeconds: 123 }).where(eq(bookFiles.id, firstTrack.bookFileId));
    const cfi = 'epubcfi(/6/4!/4/2:1)';
    await ctx.db.insert(readingProgress).values({ userId: owner.userId, bookFileId, percentage: 24, cfi });
    await ctx.db
      .insert(audiobookProgress)
      .values({ userId: owner.userId, bookId, currentFileId: secondTrack.bookFileId, percentage: 72, positionSeconds: 8.25 });
    const rows = await home(owner);
    expect(rows).toHaveLength(1);
    expect(rows?.[0]).toMatchObject({
      bookId,
      readFileId: bookFileId,
      positions: [{ fileId: bookFileId, percentage: 24, cfi }],
      audioPosition: {
        currentFileId: secondTrack.bookFileId,
        positionSeconds: 8.25,
        globalPositionMs: 131250,
        percentage: 72,
        assetId: expect.stringMatching(/^aud_/),
      },
    });
    expect(JSON.stringify(rows)).not.toContain(library.folderPath);
    expect(await home(peer)).toMatchObject([{ bookId, positions: [], audioPosition: null }]);
    expect(await home(await createUserAndLogin(ctx))).toEqual([]);
    await ctx.db.update(bookFiles).set({ durationSeconds: null }).where(eq(bookFiles.id, firstTrack.bookFileId));
    expect((await home(owner))?.[0]?.audioPosition?.globalPositionMs).toBeNull();
  });
});
