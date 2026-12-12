import type { AudiobookManifest } from '@bookorbit/types';

import { writeFixtureFile } from './e2e/reader-state-isolation/reader-state-isolation-fixture-builder';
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
} from './e2e/reader-state-isolation/reader-state-isolation-harness';

describe('Audiobook streaming (e2e)', { timeout: 60_000 }, () => {
  const bytes = Buffer.from(Array.from({ length: 256 }, (_, index) => index));
  let ctx: ReaderStateIsolationE2EContext;
  let url: string;
  let headers: Record<string, string>;

  beforeAll(async () => {
    ctx = await createReaderStateIsolationE2EContext();
    const library = await createLibraryWithFolder(ctx, { mode: 'book_per_folder' });
    const path = await writeFixtureFile(library.folderPath, 'Atlas/Atlas.m4b', bytes);
    await triggerAndWaitForLibraryScan(ctx, library.libraryId);
    const { bookId } = await locateBookByAbsolutePath(ctx, path);
    const listener = await createUserAndLogin(ctx);
    await grantLibraryAccess(ctx, listener.userId, library.libraryId, 'viewer');
    headers = authHeader(listener.accessToken);
    const manifest = await ctx.app.inject({ method: 'GET', url: `/api/v1/audiobooks/${bookId}/manifest`, headers });
    expect(manifest.statusCode).toBe(200);
    const { assetId } = manifest.json<AudiobookManifest>().assets[0]!;
    url = `/api/v1/audiobooks/${bookId}/assets/${assetId}/content`;
  });

  afterAll(async () => {
    await closeReaderStateIsolationE2EContext(ctx);
  });

  it.each([
    ['bytes=0-1', 0, 1],
    ['bytes=253-', 253, 255],
    ['bytes=250-1023', 250, 255],
    ['bytes=-7', 249, 255],
    ['bytes=-512', 0, 255],
  ] as const)('streams exactly the requested audio bytes for %s', async (range, start, end) => {
    const response = await ctx.app.inject({ method: 'GET', url, headers: { ...headers, range, 'accept-encoding': 'gzip' } });
    expect(response.statusCode).toBe(206);
    expect(response.headers['accept-ranges']).toBe('bytes');
    expect(response.headers['content-type']).toBe('audio/mp4');
    expect(response.headers['content-encoding']).toBeUndefined();
    expect(response.headers['content-range']).toBe(`bytes ${start}-${end}/${bytes.length}`);
    expect(Number(response.headers['content-length'])).toBe(end - start + 1);
    expect(response.rawPayload).toEqual(bytes.subarray(start, end + 1));
  });

  it.each(['bytes=256-', 'bytes=-0'])('returns the full size without streaming bytes for %s', async (range) => {
    const response = await ctx.app.inject({ method: 'GET', url, headers: { ...headers, range } });
    expect(response.statusCode).toBe(416);
    expect(response.headers['content-range']).toBe(`bytes */${bytes.length}`);
    expect(response.rawPayload).toHaveLength(0);
  });

  it('serves the whole asset for a player that sends no range or requests unsupported multiple ranges', async () => {
    for (const requestHeaders of [headers, { ...headers, range: 'bytes=0-1,5-6' }]) {
      const response = await ctx.app.inject({ method: 'GET', url, headers: requestHeaders });
      expect(response.statusCode).toBe(200);
      expect(response.headers['content-range']).toBeUndefined();
      expect(response.rawPayload).toEqual(bytes);
    }
  });

  it('checks the session and library grant before revealing the asset length', async () => {
    const outsider = await createUserAndLogin(ctx);
    const range = 'bytes=256-';
    const anonymous = await ctx.app.inject({ method: 'GET', url, headers: { range } });
    const denied = await ctx.app.inject({ method: 'GET', url, headers: { ...authHeader(outsider.accessToken), range } });
    expect(anonymous.statusCode).toBe(401);
    expect(denied.statusCode).toBe(404);
    expect(denied.headers['content-range']).toBeUndefined();
  });
});
