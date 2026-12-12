import { Injectable, Inject } from '@nestjs/common';
import { and, asc, desc, eq, gt, lt } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { ClubAgenda, ClubArchive, ClubRead } from '@bookorbit/types';
import type { RequestUser } from '../../common/types/request-user';
import { DB } from '../../db';
import type * as schema from '../../db/schema';
import { clubs, clubMembers, clubPicks, clubMeetings } from '../../db/schema';
import { BookService } from '../book/book.service';
import { ClubReadingService } from './club-reading.service';
import { ClubAccessService } from './club-access.service';

@Injectable()
export class ClubHistoryService {
  constructor(
    @Inject(DB) private readonly db: NodePgDatabase<typeof schema>,
    private readonly books: BookService,
    private readonly access: ClubAccessService,
    private readonly reading: ClubReadingService,
  ) {}

  async agenda(user: RequestUser): Promise<ClubAgenda[]> {
    const rows = await this.db
      .select({
        clubId: clubs.id,
        name: clubs.name,
        id: clubPicks.id,
        bookId: clubPicks.bookId,
        finishBy: clubPicks.finishBy,
        startsAt: clubMeetings.startsAt,
        checkpoint: clubMeetings.checkpoint,
      })
      .from(clubMembers)
      .innerJoin(clubs, eq(clubs.id, clubMembers.clubId))
      .innerJoin(clubPicks, eq(clubPicks.clubId, clubs.id))
      .leftJoin(clubMeetings, and(eq(clubMeetings.pickId, clubPicks.id), gt(clubMeetings.startsAt, new Date())))
      .where(and(eq(clubMembers.userId, user.id), eq(clubPicks.phase, 'reading')))
      .orderBy(asc(clubMeetings.startsAt), asc(clubPicks.finishBy), asc(clubs.id))
      .limit(100);
    const titles = await this.books.visibleBookTitles(
      rows.map((r) => r.bookId),
      user,
    );
    return rows
      .filter((r) => titles.has(r.bookId))
      .map((r) => ({
        ...r,
        title: titles.get(r.bookId) || 'Untitled',
        startsAt: r.startsAt?.toISOString() ?? null,
        finishBy: r.finishBy?.toISOString() ?? null,
      }));
  }
  async posts(user: RequestUser, id: number, pickId: number, checkpoint: number, before?: number) {
    const { pick } = await this.access.selection(user, id, pickId, 'discussion');
    return this.reading.page(user.id, pick.bookId, pickId, checkpoint, before);
  }

  async archive(user: RequestUser, id: number, before?: number): Promise<ClubArchive> {
    await this.access.member(user, id);
    const rows = await this.db
      .select({ id: clubPicks.id, bookId: clubPicks.bookId, closedAt: clubPicks.closedAt })
      .from(clubPicks)
      .where(and(eq(clubPicks.clubId, id), eq(clubPicks.phase, 'past'), before ? lt(clubPicks.id, before) : undefined))
      .orderBy(desc(clubPicks.id))
      .limit(13);
    const page = rows.slice(0, 12);
    const titles = await this.books.visibleBookTitles(
      page.map((r) => r.bookId),
      user,
    );
    return {
      picks: page
        .filter((r) => titles.has(r.bookId))
        .map((r) => ({ ...r, title: titles.get(r.bookId) || 'Untitled', closedAt: r.closedAt?.toISOString() ?? null })),
      next: rows.length > 12 ? page[11].id : null,
    };
  }
  async past(user: RequestUser, id: number, pickId: number): Promise<ClubRead> {
    const { pick } = await this.access.selection(user, id, pickId, 'past');
    const titles = await this.books.visibleBookTitles([pick.bookId], user);
    return {
      id: pick.id,
      bookId: pick.bookId,
      title: titles.get(pick.bookId) || 'Untitled',
      finishBy: pick.finishBy?.toISOString() ?? null,
      ...(await this.reading.discussion(user.id, pick.bookId, pickId)),
    };
  }
}
