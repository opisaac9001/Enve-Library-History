import { ClubAccessService, membership } from './club-access.service';
import { ClubMeetingService } from './club-meeting.service';
import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { and, asc, lte, count, eq, gt, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { ClubRoom, ClubSummary } from '@bookorbit/types';
import type { RequestUser } from '../../common/types/request-user';
import { DB } from '../../db';
import type * as schema from '../../db/schema';
import { clubs, clubCheckpoints, users, clubMembers, clubPicks, clubVotes, clubMessages } from '../../db/schema';
import { BookService } from '../book/book.service';
import { ClubReadingService } from './club-reading.service';
import type { DiscussDto, StartReadDto, CheckpointDto, RemovePostDto } from './dto/club.dto';

type Db = NodePgDatabase<typeof schema>;
const digest = (code: string) => createHash('sha256').update(code).digest('hex');
@Injectable()
export class ClubService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly access: ClubAccessService,
    private readonly meetings: ClubMeetingService,
    private readonly books: BookService,
    private readonly reading: ClubReadingService,
  ) {}

  async list(user: RequestUser): Promise<ClubSummary[]> {
    return this.db
      .select({ id: clubs.id, name: clubs.name, host: sql<boolean>`${clubs.ownerId} = ${user.id}` })
      .from(clubMembers)
      .innerJoin(clubs, eq(clubs.id, clubMembers.clubId))
      .where(eq(clubMembers.userId, user.id))
      .orderBy(asc(clubs.name), asc(clubs.id))
      .limit(100);
  }

  async readingClubs(user: RequestUser, bookId: number): Promise<ClubSummary[]> {
    await this.books.verifyBookAccess(bookId, user);
    return this.db
      .select({ id: clubs.id, name: clubs.name, host: sql<boolean>`${clubs.ownerId} = ${user.id}` })
      .from(clubMembers)
      .innerJoin(clubs, eq(clubs.id, clubMembers.clubId))
      .innerJoin(clubPicks, eq(clubPicks.clubId, clubs.id))
      .where(and(eq(clubMembers.userId, user.id), eq(clubPicks.phase, 'reading'), eq(clubPicks.bookId, bookId)))
      .orderBy(asc(clubs.name), asc(clubs.id))
      .limit(100);
  }

  private async checkCapacity(tx: Pick<Db, 'select'>, userId: number) {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
    const [row] = await tx.select({ total: count() }).from(clubMembers).where(eq(clubMembers.userId, userId));
    if (row.total >= 100) throw new ConflictException('You have reached the club limit.');
  }

  create(user: RequestUser, name: string) {
    return this.db.transaction(async (tx) => {
      await this.checkCapacity(tx, user.id);
      const [club] = await tx.insert(clubs).values({ name, ownerId: user.id }).returning({ id: clubs.id });
      await tx.insert(clubMembers).values({ clubId: club.id, userId: user.id });
      return club;
    });
  }

  async invite(user: RequestUser, id: number) {
    const code = randomBytes(16).toString('hex');
    const expiresAt = new Date(Date.now() + 48 * 3600000);
    const [row] = await this.db
      .update(clubs)
      .set({ invitation: digest(code), expiresAt })
      .where(and(eq(clubs.id, id), eq(clubs.ownerId, user.id)))
      .returning({ id: clubs.id });
    if (!row) throw new NotFoundException('Club unavailable.');
    return { code };
  }

  join(user: RequestUser, code: string) {
    return this.db.transaction(async (tx) => {
      await this.checkCapacity(tx, user.id);
      const [club] = await tx
        .update(clubs)
        .set({ invitation: null, expiresAt: null })
        .where(and(eq(clubs.invitation, digest(code)), gt(clubs.expiresAt, new Date())))
        .returning({ id: clubs.id });
      if (!club) throw new NotFoundException('Invalid or expired invitation.');
      const [joined] = await tx.insert(clubMembers).values({ clubId: club.id, userId: user.id }).onConflictDoNothing().returning();
      if (!joined) throw new ConflictException('Already a member.');
      return club;
    });
  }

  async room(user: RequestUser, id: number): Promise<ClubRoom> {
    const club = await this.access.member(user, id);
    const [[members], picks] = await Promise.all([
      this.db.select({ readers: count() }).from(clubMembers).where(eq(clubMembers.clubId, id)),
      this.db
        .select({
          id: clubPicks.id,
          bookId: clubPicks.bookId,
          phase: clubPicks.phase,
          finishBy: clubPicks.finishBy,
          votes: count(clubVotes.userId),
          mine: sql<boolean>`coalesce(bool_or(${clubVotes.userId} = ${user.id}),false)`,
        })
        .from(clubPicks)
        .leftJoin(clubVotes, eq(clubVotes.pickId, clubPicks.id))
        .where(and(eq(clubPicks.clubId, id), inArray(clubPicks.phase, ['reading', 'ballot'])))
        .groupBy(clubPicks.id)
        .orderBy(asc(clubPicks.id))
        .limit(51),
    ]);
    const titles = await this.books.visibleBookTitles(
      picks.map((p) => p.bookId),
      user,
    );
    const room: ClubRoom = { ...club, readers: members.readers, ballot: [], current: null, restricted: false };
    for (const pick of picks) {
      if (!titles.has(pick.bookId)) {
        if (pick.phase === 'reading') room.restricted = true;
        continue;
      }
      const selection = { id: pick.id, bookId: pick.bookId, title: titles.get(pick.bookId) || 'Untitled' };
      if (pick.phase === 'ballot') room.ballot.push({ ...selection, votes: pick.votes, mine: pick.mine });
      else {
        const [discussion, meeting] = await Promise.all([
          this.reading.discussion(user.id, pick.bookId, pick.id),
          this.meetings.get(user.id, pick.id),
        ]);
        room.current = {
          ...selection,
          ...discussion,
          meeting,
          finishBy: pick.finishBy?.toISOString() ?? null,
        };
      }
    }
    room.ballot.sort((a, b) => b.votes - a.votes);
    return room;
  }

  async nominate(user: RequestUser, id: number, bookId: number) {
    await this.access.member(user, id);
    await this.books.verifyBookAccess(bookId, user);
    return this.db.transaction(async (tx) => {
      await tx.select({ id: clubs.id }).from(clubs).where(eq(clubs.id, id)).for('update');
      const [row] = await tx
        .select({ total: count() })
        .from(clubPicks)
        .where(and(eq(clubPicks.clubId, id), eq(clubPicks.phase, 'ballot')));
      if (row.total >= 50) throw new ConflictException('The ballot is full.');
      const [pick] = await tx.insert(clubPicks).values({ clubId: id, bookId }).onConflictDoNothing().returning({ id: clubPicks.id });
      if (!pick) throw new ConflictException('Already selected.');
      return pick;
    });
  }

  async vote(user: RequestUser, id: number, pickId: number) {
    await this.access.selection(user, id, pickId, 'ballot');
    await this.db.transaction(async (tx) => {
      await tx.select({ id: clubs.id }).from(clubs).where(eq(clubs.id, id)).for('update');
      const [open] = await tx
        .select({ id: clubPicks.id })
        .from(clubPicks)
        .where(and(eq(clubPicks.id, pickId), eq(clubPicks.phase, 'ballot')))
        .for('update');
      if (!open) throw new ConflictException('The ballot changed.');
      await tx
        .insert(clubVotes)
        .values({ clubId: id, userId: user.id, pickId })
        .onConflictDoUpdate({ target: [clubVotes.clubId, clubVotes.userId], set: { pickId } });
    });
  }

  async start(user: RequestUser, id: number, { pickId, finishBy }: StartReadDto) {
    const club = await this.access.selection(user, id, pickId, 'ballot');
    if (!club.host) throw new ForbiddenException('Host only.');
    if (finishBy && Date.parse(finishBy) <= Date.now()) throw new BadRequestException('Choose a future finish date.');
    await this.db.transaction(async (tx) => {
      await tx.select({ id: clubs.id }).from(clubs).where(eq(clubs.id, id)).for('update');
      await tx
        .update(clubPicks)
        .set({ phase: 'past', closedAt: new Date() })
        .where(and(eq(clubPicks.clubId, id), eq(clubPicks.phase, 'reading')));
      const [pick] = await tx
        .update(clubPicks)
        .set({ phase: 'reading', finishBy: finishBy ? new Date(finishBy) : null })
        .where(and(eq(clubPicks.id, pickId), eq(clubPicks.phase, 'ballot')))
        .returning({ id: clubPicks.id });
      if (!pick) throw new ConflictException('The ballot changed.');
      await tx.delete(clubVotes).where(eq(clubVotes.clubId, id));
    });
  }

  async discuss(user: RequestUser, id: number, { pickId, checkpoint, body }: DiscussDto) {
    const { pick } = await this.access.selection(user, id, pickId, 'reading');
    const position = await this.reading.position(user.id, pick.bookId, pickId);
    if (checkpoint > Math.max(position.progress, position.offline)) throw new ForbiddenException('Keep reading to post here.');
    await this.access.write(user, id, pickId, false, async (tx) => {
      await tx.insert(clubMessages).values({ pickId, userId: user.id, checkpoint, body });
    });
  }

  async checkpoint(user: RequestUser, id: number, { pickId, checkpoint }: CheckpointDto) {
    await this.access.selection(user, id, pickId, 'discussion');
    if (!checkpoint) {
      await this.db.delete(clubCheckpoints).where(and(eq(clubCheckpoints.userId, user.id), eq(clubCheckpoints.pickId, pickId)));
      return;
    }
    await this.db
      .insert(clubCheckpoints)
      .values({ pickId, clubId: id, userId: user.id, checkpoint })
      .onConflictDoUpdate({ target: [clubCheckpoints.pickId, clubCheckpoints.userId], set: { checkpoint } });
  }

  async removePost(user: RequestUser, id: number, { pickId, messageId }: RemovePostDto) {
    const { pick, host } = await this.access.selection(user, id, pickId, 'discussion');
    const { progress, offline } = await this.reading.position(user.id, pick.bookId, pickId);
    const removed = await this.db
      .delete(clubMessages)
      .where(
        and(
          eq(clubMessages.pickId, pickId),
          eq(clubMessages.id, messageId),
          lte(clubMessages.checkpoint, Math.max(progress, offline)),
          host ? undefined : eq(clubMessages.userId, user.id),
        ),
      )
      .returning({ id: clubMessages.id });
    if (!removed.length) throw new NotFoundException('Message unavailable.');
  }

  async leave(user: RequestUser, id: number) {
    const club = await this.access.member(user, id);
    if (club.host) throw new ForbiddenException('The host must stay in the club.');
    await this.db.delete(clubMembers).where(membership(id, user.id));
  }

  finish(user: RequestUser, id: number, pickId: number) {
    return this.access.write(user, id, pickId, true, async (tx) => {
      await tx.update(clubPicks).set({ phase: 'past', closedAt: new Date() }).where(eq(clubPicks.id, pickId));
    });
  }
}
