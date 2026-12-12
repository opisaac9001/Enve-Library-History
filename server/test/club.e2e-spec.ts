import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { ClubRoom } from '@bookorbit/types';
import { audiobookProgress, readingProgress, userBookStatus } from '../src/db/schema';
import { createEpubFixture } from './e2e/authorization-matrix/authorization-matrix-fixture-builder';
import {
  authHeader,
  closeAuthorizationMatrixE2EContext,
  createAuthorizationMatrixE2EContext,
  createLibraryWithFolder,
  createUserAndLogin,
  grantLibraryAccess,
  locateBookByAbsolutePath,
  triggerAndWaitForLibraryScan,
  type AuthorizationMatrixE2EContext,
  type TestUserSession,
} from './e2e/authorization-matrix/authorization-matrix-harness';

describe('Native library clubs', { timeout: 90000 }, () => {
  let ctx: AuthorizationMatrixE2EContext;
  beforeAll(async () => {
    ctx = await createAuthorizationMatrixE2EContext();
  });
  afterAll(async () => {
    await closeAuthorizationMatrixE2EContext(ctx);
  });

  it('keeps membership, library visibility and spoiler gates independent', async () => {
    const library = await createLibraryWithFolder(ctx, { name: randomUUID() });
    const path = await createEpubFixture(library.folderPath, 'glass.epub', { title: 'The Glass Tide' });
    await triggerAndWaitForLibraryScan(ctx, library.libraryId);
    const { bookId, bookFileId } = await locateBookByAbsolutePath(ctx, path);
    const host = await createUserAndLogin(ctx, { permissions: [] });
    const reader = await createUserAndLogin(ctx, { permissions: [] });
    const guest = await createUserAndLogin(ctx, { permissions: [] });
    for (const account of [host, reader]) await grantLibraryAccess(ctx, account.userId, library.libraryId);
    const call = (account: TestUserSession, path: string, payload?: object) =>
      ctx.app.inject({
        method: payload ? 'POST' : 'GET',
        url: '/api/v1/clubs' + path,
        headers: authHeader(account.accessToken),
        ...(payload ? { payload } : {}),
      });
    const created = await call(host, '', { name: 'Sunday readers' });
    expect(created.statusCode, created.body).toBe(201);
    const room = '/' + created.json().id;
    const view = async (account: TestUserSession) => (await call(account, room)).json<ClubRoom>();
    expect((await call(reader, room)).statusCode).toBe(404);
    expect((await call(host, room + '/nominate', { bookId, userId: reader.userId })).statusCode).toBe(400);
    const { id: pickId } = (await call(host, room + '/nominate', { bookId })).json();
    expect(pickId).toBeDefined();
    for (const member of [reader, guest]) {
      const invite = (await call(host, room + '/invite', {})).json();
      expect((await call(member, '/join', invite)).statusCode).toBe(201);
      expect((await call(member, '/join', invite)).statusCode).toBe(404);
    }
    expect((await view(guest)).ballot).toEqual([]);
    expect((await call(guest, room + '/vote', { pickId })).statusCode).toBe(404);
    for (let i = 0; i < 2; i++) expect((await call(reader, room + '/vote', { pickId })).statusCode).toBe(204);
    expect((await view(host)).ballot[0]).toMatchObject({ votes: 1, mine: false });
    expect((await call(reader, room + '/start', { pickId })).statusCode).toBe(403);
    expect((await call(host, room + '/start', { pickId })).statusCode).toBe(204);
    expect((await view(guest)).current).toBeNull();
    expect((await call(reader, '/reading/' + bookId)).json()).toMatchObject([{ name: 'Sunday readers', host: false }]);
    expect((await call(guest, '/reading/' + bookId)).statusCode).toBe(404);
    const post = { pickId, body: 'The lighthouse opens.', checkpoint: 50 };
    expect((await call(reader, room + '/discuss', post)).statusCode).toBe(403);
    await ctx.db.insert(readingProgress).values({ userId: host.userId, bookFileId, percentage: 60 });
    expect((await call(host, room + '/discuss', post)).statusCode).toBe(204);
    expect((await view(reader)).current).toMatchObject({ progress: 0, posts: [] });
    await ctx.db.insert(readingProgress).values({ userId: reader.userId, bookFileId, percentage: 50 });
    expect((await view(reader)).current?.posts[0].body).toBe(post.body);
    await ctx.db.update(readingProgress).set({ percentage: 49.9 }).where(eq(readingProgress.userId, reader.userId));
    expect((await view(reader)).current?.posts).toEqual([]);
    await ctx.db.insert(audiobookProgress).values({ userId: reader.userId, bookId, currentFileId: bookFileId, percentage: 75 });
    expect((await view(reader)).current?.progress).toBe(75);
    expect((await view(host)).current?.progress).toBe(60);
    await ctx.db.insert(userBookStatus).values({ userId: reader.userId, bookId, status: 'read' });
    expect((await view(reader)).current?.progress).toBe(100);
    expect((await call(reader, room + '/discuss', { ...post, checkpoint: 40 })).statusCode).toBe(400);
    expect((await call(reader, room + '/discuss', { ...post, body: '   ' })).statusCode).toBe(400);
  });
});
