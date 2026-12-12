import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { BookRepository } from '../src/modules/book/book.repository';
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
    await ctx.db.update(bookFiles).set({ durationSeconds: 60 }).where(eq(bookFiles.id, secondTrack.bookFileId));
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
        totalDurationMs: 183000,
        percentage: 72,
        assetId: expect.stringMatching(/^aud_/),
      },
    });
    expect(JSON.stringify(rows)).not.toContain(library.folderPath);
    expect(await home(peer)).toMatchObject([{ bookId, positions: [], audioPosition: null, audioFile: { id: firstTrack.bookFileId, format: 'm4b' } }]);
    expect(await home(await createUserAndLogin(ctx))).toEqual([]);
    await ctx.db.update(bookFiles).set({ durationSeconds: null }).where(eq(bookFiles.id, firstTrack.bookFileId));
    expect((await home(owner))?.[0]?.audioPosition).toMatchObject({ globalPositionMs: null, totalDurationMs: null });
  });

  it('orders edits by device time across devices, including rewinds and equal percentages', async () => {
    const library = await createLibraryWithFolder(ctx, { mode: 'book_per_folder' });
    const path = await createEpubFixture(library.folderPath, 'North/North.epub', { title: 'North' });
    const audio = await writeFixtureFile(library.folderPath, 'North/North.m4b', Buffer.alloc(1024));
    await triggerAndWaitForLibraryScan(ctx, library.libraryId);
    const { bookId, bookFileId: fileId } = await locateBookByAbsolutePath(ctx, path);
    const track = await locateBookByAbsolutePath(ctx, audio);
    await ctx.db.update(bookFiles).set({ durationSeconds: 100 }).where(eq(bookFiles.id, track.bookFileId));
    const reader = await createUserAndLogin(ctx);
    await grantLibraryAccess(ctx, reader.userId, library.libraryId, 'viewer');
    const headers = authHeader(reader.accessToken);
    const time = (minutes: number) => new Date(Date.UTC(2026, 0, 1, 10, minutes)).toISOString();
    const put = async (minute: number, percentage: number, offset: number) => {
      const payload = { writes: [{ fileId, percentage, kind: 'text', editedAt: time(minute), text: { cfi: 'epubcfi(/6/4!/4/2:' + offset + ')' } }] };
      const response = await ctx.app.inject({ method: 'PUT', url: '/api/v1/reading-progress', headers, payload });
      expect(response.statusCode).toBe(200);
      return response.json().results[0];
    };
    expect(await put(2, 18, 3)).toMatchObject({ status: 'saved' });
    expect(await put(1, 8, 0)).toMatchObject({ status: 'superseded', progress: { percentage: 18 } });
    expect(await put(3, 18, 7)).toMatchObject({ status: 'saved', progress: { text: { cfi: 'epubcfi(/6/4!/4/2:7)' } } });
    await Promise.all([put(4, 24, 8), put(5, 12, 2)]);
    const page = await ctx.app.inject({ method: 'GET', url: '/api/v1/reading-progress?fileId=' + fileId, headers });
    expect(page.json().items[0]).toMatchObject({ fileId, percentage: 12, text: { cfi: 'epubcfi(/6/4!/4/2:2)', updatedAt: time(5) } });
    const base = '/api/v1/audiobooks/' + bookId;
    const url = base + '/playback-state';
    const empty = await ctx.app.inject({ method: 'GET', url, headers });
    expect(empty.statusCode).toBe(204);
    const manifest = (await ctx.app.inject({ method: 'GET', url: base + '/manifest', headers })).json();
    const play = (minute: number, positionMs: number, baseRevision: number, operationId = randomUUID(), capturedAt = time(minute)) =>
      ctx.app.inject({
        method: 'PUT',
        url,
        headers,
        payload: {
          assetId: manifest.assets[0].assetId,
          positionMs,
          baseRevision,
          capturedAt,
          operationId,
          manifestRevision: manifest.revision,
        },
      });
    const operationId = randomUUID();
    expect((await play(8, 35000, 0, operationId)).json()).toMatchObject({ revision: 1 });
    expect((await play(8, 35000, 0, operationId)).json()).toMatchObject({ revision: 1 });
    expect((await play(6, 5000, 1)).statusCode).toBe(409);
    expect((await play(9, 5000, 0)).statusCode).toBe(409);
    expect((await play(9, 5000, 1)).json()).toMatchObject({ revision: 2, positionMs: 5000 });
    const resume = (await home(reader))?.find((item) => item.bookId === bookId);
    expect(resume?.audioPosition).toMatchObject({ updatedAt: time(9), globalPositionMs: 5000 });
    expect(resume?.positions[0]).toMatchObject({ fileId, percentage: 12, cfi: 'epubcfi(/6/4!/4/2:2)' });

    expect((await ctx.app.inject({ method: 'DELETE', url, headers })).statusCode).toBe(204);
    for (const revision of [0, 2]) {
      const stale = await play(8, 35000, revision, operationId);
      expect(stale.statusCode).toBe(409);
      expect(stale.json()).toMatchObject({ errorCode: 'PLAYBACK_RESET', errorMeta: { resetAt: expect.any(String) } });
      expect(Date.parse(stale.json().errorMeta.resetAt)).toBeGreaterThan(Date.parse(time(9)));
    }
    const repo = ctx.app.get(BookRepository);
    expect(await repo.upsertAudioProgress(reader.userId, bookId, track.bookFileId, 32, 32, new Date(time(8)))).toBeFalsy();
    expect((await ctx.app.inject({ method: 'GET', url, headers })).statusCode).toBe(204);
    const afterReset = await ctx.app.inject({ method: 'GET', url: '/api/v1/reading-progress?fileId=' + fileId, headers });
    expect(afterReset.json().items[0]).toMatchObject({ fileId, percentage: 12, text: { cfi: 'epubcfi(/6/4!/4/2:2)' } });
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const fresh = await play(10, 3100, 0, randomUUID(), future);
    expect(fresh.json()).toMatchObject({ revision: 1, positionMs: 3100 });
    expect(Date.parse(fresh.json().capturedAt)).toBeLessThanOrEqual(Date.now());
    const obsolete = await play(8, 35000, 0, operationId);
    expect(obsolete.statusCode).toBe(409);
    expect(obsolete.json()).not.toHaveProperty('errorCode');
    const correctClock = await play(11, 1500, 1, randomUUID(), new Date().toISOString());
    expect(correctClock.json()).toMatchObject({ revision: 2, positionMs: 1500 });

    for (const field of ['textUpdatedAt', 'narrationUpdatedAt']) {
      await ctx.db
        .update(readingProgress)
        .set({ textUpdatedAt: null, narrationUpdatedAt: null, [field]: new Date(time(9)) })
        .where(eq(readingProgress.bookFileId, fileId));
      expect(
        await repo.upsertSyncedEpubProgressIfNewer({
          userId: reader.userId,
          fileId,
          cfi: 'epubcfi(/6/4!/4/2:8)',
          percentage: 30,
          positionSeconds: 30,
          mediaOverlayFragment: null,
          mediaOverlaySectionIndex: null,
          koreaderProgress: null,
          sourceUpdatedAt: new Date(time(8)),
        }),
      ).toBe(false);
    }
  });
});
