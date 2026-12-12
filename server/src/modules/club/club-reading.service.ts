import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, lt, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { unionAll } from 'drizzle-orm/pg-core';
import { CLUB_CHECKPOINTS, type ClubThreadPage } from '@bookorbit/types';
import { DB } from '../../db';
import type * as schema from '../../db/schema';
import { audiobookProgress, bookFiles, clubCheckpoints, clubMessages, readingProgress, userBookStatus, users } from '../../db/schema';

const PAGE_SIZE = 12;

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

  async position(userId: number, bookId: number, pickId: number) {
    const [progress, [manual]] = await Promise.all([
      this.progress(userId, bookId),
      this.db
        .select({ checkpoint: clubCheckpoints.checkpoint })
        .from(clubCheckpoints)
        .where(and(eq(clubCheckpoints.pickId, pickId), eq(clubCheckpoints.userId, userId))),
    ]);
    return { progress, offline: manual?.checkpoint ?? 0 };
  }

  async discussion(userId: number, bookId: number, pickId: number) {
    const position = await this.position(userId, bookId, pickId);
    const allowed = CLUB_CHECKPOINTS.filter((point) => point <= Math.max(position.progress, position.offline));
    // Each branch can use the thread index and stops after one page plus a lookahead.
    const queries = allowed.map((point) => this.thread(userId, pickId, point));
    const rows = await (queries.length === 1 ? queries[0] : unionAll(queries[0], queries[1], ...queries.slice(2)));
    const olderCheckpoints: number[] = [];
    const counts = new Map<number, number>();
    const posts = rows
      .sort((a, b) => b.id - a.id)
      .filter(({ checkpoint }) => {
        const count = (counts.get(checkpoint) ?? 0) + 1;
        counts.set(checkpoint, count);
        if (count > PAGE_SIZE) olderCheckpoints.push(checkpoint);
        return count <= PAGE_SIZE;
      });
    return { ...position, posts: posts.map(serializePost), olderCheckpoints };
  }

  async page(userId: number, bookId: number, pickId: number, checkpoint: number, before?: number): Promise<ClubThreadPage> {
    const { progress, offline } = await this.position(userId, bookId, pickId);
    if (checkpoint > Math.max(progress, offline)) throw new ForbiddenException('Checkpoint locked.');
    const rows = await this.thread(userId, pickId, checkpoint, before);
    return {
      posts: rows.slice(0, PAGE_SIZE).map(serializePost),
      next: rows.length > PAGE_SIZE ? rows[PAGE_SIZE - 1].id : null,
    };
  }

  private thread(userId: number, pickId: number, checkpoint: number, before?: number) {
    return this.db
      .select({
        id: clubMessages.id,
        author: users.name,
        mine: sql<boolean>`${clubMessages.userId} = ${userId}`,
        body: clubMessages.body,
        checkpoint: clubMessages.checkpoint,
        postedAt: clubMessages.postedAt,
      })
      .from(clubMessages)
      .innerJoin(users, eq(users.id, clubMessages.userId))
      .where(and(eq(clubMessages.pickId, pickId), eq(clubMessages.checkpoint, checkpoint), before ? lt(clubMessages.id, before) : undefined))
      .orderBy(desc(clubMessages.id))
      .limit(PAGE_SIZE + 1);
  }
}

function serializePost(row: Pick<typeof clubMessages.$inferSelect, 'id' | 'body' | 'checkpoint' | 'postedAt'> & { author: string; mine: boolean }) {
  return { ...row, postedAt: row.postedAt.toISOString() };
}
