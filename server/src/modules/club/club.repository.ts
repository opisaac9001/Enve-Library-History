import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, eq, gt, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DB } from '../../db';
import type * as schema from '../../db/schema';
import { clubMembers, clubPicks, clubs, clubVotes, users } from '../../db/schema';

type Db = NodePgDatabase<typeof schema>;
const CLUB_LIMIT = 100;
const BALLOT_LIMIT = 50;
const membership = (clubId: number, userId: number) => and(eq(clubMembers.clubId, clubId), eq(clubMembers.userId, userId));

@Injectable()
export class ClubRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  async findMembership(clubId: number, userId: number) {
    const [club] = await this.db
      .select({ name: clubs.name, ownerId: clubs.ownerId })
      .from(clubMembers)
      .innerJoin(clubs, eq(clubs.id, clubMembers.clubId))
      .where(membership(clubId, userId));
    return club;
  }

  async findPick(clubId: number, pickId: number) {
    const [pick] = await this.db
      .select()
      .from(clubPicks)
      .where(and(eq(clubPicks.clubId, clubId), eq(clubPicks.id, pickId)));
    return pick;
  }

  async listForMember(userId: number, bookId?: number) {
    const query = this.db
      .select({ id: clubs.id, name: clubs.name, host: sql<boolean>`${clubs.ownerId} = ${userId}` })
      .from(clubMembers)
      .innerJoin(clubs, eq(clubs.id, clubMembers.clubId));
    const scoped =
      bookId === undefined
        ? query.where(eq(clubMembers.userId, userId))
        : query
            .innerJoin(clubPicks, eq(clubPicks.clubId, clubs.id))
            .where(and(eq(clubMembers.userId, userId), eq(clubPicks.phase, 'reading'), eq(clubPicks.bookId, bookId)));
    return scoped.orderBy(asc(clubs.name), asc(clubs.id)).limit(CLUB_LIMIT);
  }

  private async checkCapacity(tx: Pick<Db, 'select'>, userId: number) {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
    const [row] = await tx.select({ total: count() }).from(clubMembers).where(eq(clubMembers.userId, userId));
    if (row.total >= CLUB_LIMIT) throw new ConflictException('You have reached the club limit.');
  }

  create(userId: number, name: string) {
    return this.db.transaction(async (tx) => {
      await this.checkCapacity(tx, userId);
      const [club] = await tx.insert(clubs).values({ name, ownerId: userId }).returning({ id: clubs.id });
      await tx.insert(clubMembers).values({ clubId: club.id, userId });
      return club;
    });
  }

  async replaceInvitation(clubId: number, ownerId: number, invitation: string, expiresAt: Date) {
    const [club] = await this.db
      .update(clubs)
      .set({ invitation, expiresAt })
      .where(and(eq(clubs.id, clubId), eq(clubs.ownerId, ownerId)))
      .returning({ id: clubs.id });
    return club;
  }

  join(userId: number, invitation: string) {
    return this.db.transaction(async (tx) => {
      await this.checkCapacity(tx, userId);
      const [club] = await tx
        .update(clubs)
        .set({ invitation: null, expiresAt: null })
        .where(and(eq(clubs.invitation, invitation), gt(clubs.expiresAt, new Date())))
        .returning({ id: clubs.id });
      if (!club) throw new NotFoundException('Invalid or expired invitation.');
      const [joined] = await tx
        .insert(clubMembers)
        .values({ clubId: club.id, userId })
        .onConflictDoNothing()
        .returning({ clubId: clubMembers.clubId });
      if (!joined) throw new ConflictException('Already a member.');
      return club;
    });
  }

  async leave(clubId: number, userId: number) {
    await this.db.delete(clubMembers).where(membership(clubId, userId));
  }

  async room(clubId: number, userId: number) {
    const [[members], picks] = await Promise.all([
      this.db.select({ readers: count() }).from(clubMembers).where(eq(clubMembers.clubId, clubId)),
      this.db
        .select({
          id: clubPicks.id,
          bookId: clubPicks.bookId,
          phase: clubPicks.phase,
          finishBy: clubPicks.finishBy,
          votes: count(clubVotes.userId),
          mine: sql<boolean>`coalesce(bool_or(${clubVotes.userId} = ${userId}),false)`,
        })
        .from(clubPicks)
        .leftJoin(clubVotes, eq(clubVotes.pickId, clubPicks.id))
        .where(and(eq(clubPicks.clubId, clubId), inArray(clubPicks.phase, ['reading', 'ballot'])))
        .groupBy(clubPicks.id)
        .orderBy(asc(clubPicks.id))
        .limit(BALLOT_LIMIT + 1),
    ]);
    return { readers: members.readers, picks };
  }

  private async lockBallot(tx: Pick<Db, 'select'>, clubId: number) {
    await tx.select({ id: clubs.id }).from(clubs).where(eq(clubs.id, clubId)).for('update');
  }

  nominate(clubId: number, bookId: number) {
    return this.db.transaction(async (tx) => {
      await this.lockBallot(tx, clubId);
      const [row] = await tx
        .select({ total: count() })
        .from(clubPicks)
        .where(and(eq(clubPicks.clubId, clubId), eq(clubPicks.phase, 'ballot')));
      if (row.total >= BALLOT_LIMIT) throw new ConflictException('The ballot is full.');
      const [pick] = await tx.insert(clubPicks).values({ clubId, bookId }).onConflictDoNothing().returning({ id: clubPicks.id });
      if (!pick) throw new ConflictException('Already selected.');
      return pick;
    });
  }

  vote(clubId: number, userId: number, pickId: number) {
    return this.db.transaction(async (tx) => {
      await this.lockBallot(tx, clubId);
      const [open] = await tx
        .select({ id: clubPicks.id })
        .from(clubPicks)
        .where(and(eq(clubPicks.clubId, clubId), eq(clubPicks.id, pickId), eq(clubPicks.phase, 'ballot')))
        .for('update');
      if (!open) throw new ConflictException('The ballot changed.');
      await tx
        .insert(clubVotes)
        .values({ clubId, userId, pickId })
        .onConflictDoUpdate({ target: [clubVotes.clubId, clubVotes.userId], set: { pickId } });
    });
  }

  start(clubId: number, pickId: number, finishBy: Date | null) {
    return this.db.transaction(async (tx) => {
      await this.lockBallot(tx, clubId);
      await tx
        .update(clubPicks)
        .set({ phase: 'past', closedAt: new Date() })
        .where(and(eq(clubPicks.clubId, clubId), eq(clubPicks.phase, 'reading')));
      const [pick] = await tx
        .update(clubPicks)
        .set({ phase: 'reading', finishBy })
        .where(and(eq(clubPicks.clubId, clubId), eq(clubPicks.id, pickId), eq(clubPicks.phase, 'ballot')))
        .returning({ id: clubPicks.id });
      if (!pick) throw new ConflictException('The ballot changed.');
      await tx.delete(clubVotes).where(eq(clubVotes.clubId, clubId));
    });
  }
}
