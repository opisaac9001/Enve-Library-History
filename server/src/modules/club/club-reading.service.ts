import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DB } from '../../db';
import type * as schema from '../../db/schema';
import { audiobookProgress, bookFiles, clubMessages, readingProgress, userBookStatus, users } from '../../db/schema';

@Injectable()
export class ClubReadingService {
  constructor(@Inject(DB) private readonly db: NodePgDatabase<typeof schema>) {}

  async progress(userId: number, bookId: number) {
    const [[status], [text], [audio]] = await Promise.all([
      this.db
        .select({ value: userBookStatus.status })
        .from(userBookStatus)
        .where(and(eq(userBookStatus.userId, userId), eq(userBookStatus.bookId, bookId))),
      this.db
        .select({ percentage: readingProgress.percentage })
        .from(readingProgress)
        .innerJoin(bookFiles, eq(bookFiles.id, readingProgress.bookFileId))
        .where(and(eq(bookFiles.bookId, bookId), eq(readingProgress.userId, userId)))
        .orderBy(desc(readingProgress.lastReadAt), desc(readingProgress.bookFileId))
        .limit(1),
      this.db
        .select({ percentage: audiobookProgress.percentage })
        .from(audiobookProgress)
        .where(and(eq(audiobookProgress.userId, userId), eq(audiobookProgress.bookId, bookId))),
    ]);
    if (status?.value === 'read') return 100;
    // Keep audio and text resume positions independent, including rewinds within a format.
    return Math.floor(Math.max(text?.percentage ?? 0, audio?.percentage ?? 0));
  }

  async thread(pickId: number, progress: number) {
    const rows = await this.db
      .select({
        id: clubMessages.id,
        author: users.name,
        body: clubMessages.body,
        checkpoint: clubMessages.checkpoint,
        postedAt: clubMessages.postedAt,
      })
      .from(clubMessages)
      .innerJoin(users, eq(users.id, clubMessages.userId))
      .where(and(eq(clubMessages.pickId, pickId), lte(clubMessages.checkpoint, progress)))
      .orderBy(desc(clubMessages.id))
      .limit(60);
    return rows.map((row) => ({ ...row, postedAt: row.postedAt.toISOString() }));
  }
}
