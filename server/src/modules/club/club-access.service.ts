import { Injectable, Inject, NotFoundException, ForbiddenException, ConflictException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { RequestUser } from '../../common/types/request-user';
import { DB } from '../../db';
import type * as schema from '../../db/schema';
import { clubs, clubMembers, clubPicks } from '../../db/schema';
import { BookService } from '../book/book.service';

type Db = NodePgDatabase<typeof schema>;
export const membership = (id: number, userId: number) => and(eq(clubMembers.clubId, id), eq(clubMembers.userId, userId));

@Injectable()
export class ClubAccessService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly books: BookService,
  ) {}
  async member(user: RequestUser, id: number) {
    const [club] = await this.db
      .select({ id: clubs.id, name: clubs.name, ownerId: clubs.ownerId })
      .from(clubMembers)
      .innerJoin(clubs, eq(clubs.id, clubMembers.clubId))
      .where(membership(id, user.id));
    if (!club) throw new NotFoundException('Club unavailable.');
    return { id, name: club.name, host: club.ownerId === user.id };
  }

  async selection(user: RequestUser, id: number, pickId: number, phase: 'ballot' | 'reading' | 'past' | 'discussion') {
    const club = await this.member(user, id);
    const [pick] = await this.db
      .select()
      .from(clubPicks)
      .where(and(eq(clubPicks.clubId, id), eq(clubPicks.id, pickId)));
    if (!pick || (phase === 'discussion' ? pick.phase === 'ballot' : pick.phase !== phase)) throw new NotFoundException('Pick unavailable.');
    await this.books.verifyBookAccess(pick.bookId, user);
    return { ...club, pick };
  }

  async write(
    user: RequestUser,
    id: number,
    pickId: number,
    hostOnly: boolean,
    action: (tx: Pick<Db, 'select' | 'insert' | 'delete' | 'update'>) => Promise<void>,
  ) {
    const club = await this.selection(user, id, pickId, 'reading');
    if (hostOnly && !club.host) throw new ForbiddenException('Host only.');
    await this.db.transaction(async (tx) => {
      const [pick] = await tx
        .select({ id: clubPicks.id })
        .from(clubPicks)
        .innerJoin(clubMembers, eq(clubMembers.clubId, clubPicks.clubId))
        .where(and(membership(id, user.id), eq(clubPicks.id, pickId), eq(clubPicks.phase, 'reading')))
        .for('update');
      if (!pick) throw new ConflictException('The club has changed.');
      await action(tx);
    });
  }
}
