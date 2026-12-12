import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, count, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { ClubMeeting } from '@bookorbit/types';
import { DB } from '../../db';
import type * as schema from '../../db/schema';
import { clubAttendees, clubMeetings } from '../../db/schema';
import type { RequestUser } from '../../common/types/request-user';
import { ClubAccessService } from './club-access.service';
import type { PlanMeetingDto, MeetingDto, AttendanceDto } from './dto/club.dto';

@Injectable()
export class ClubMeetingService {
  constructor(
    @Inject(DB) private readonly db: NodePgDatabase<typeof schema>,
    private readonly access: ClubAccessService,
  ) {}
  async get(userId: number, pickId: number): Promise<ClubMeeting | null> {
    const [row] = await this.db
      .select({
        id: clubMeetings.id,
        startsAt: clubMeetings.startsAt,
        checkpoint: clubMeetings.checkpoint,
        going: count(clubAttendees.userId),
        attending: sql<boolean>`coalesce(bool_or(${clubAttendees.userId} = ${userId}),false)`,
      })
      .from(clubMeetings)
      .leftJoin(clubAttendees, eq(clubAttendees.meetingId, clubMeetings.id))
      .where(eq(clubMeetings.pickId, pickId))
      .groupBy(clubMeetings.id);
    return row ? { ...row, startsAt: row.startsAt.toISOString() } : null;
  }
  plan(user: RequestUser, id: number, { pickId, startsAt, checkpoint }: PlanMeetingDto) {
    const date = new Date(startsAt);
    if (!(date.getTime() > Date.now())) throw new BadRequestException('Choose a future meeting time.');
    return this.access.write(user, id, pickId, true, async (tx) => {
      const added = await tx
        .insert(clubMeetings)
        .values({ clubId: id, pickId, startsAt: date, checkpoint })
        .onConflictDoNothing()
        .returning({ id: clubMeetings.id });
      if (!added.length) throw new ConflictException('Cancel the existing meeting first.');
    });
  }
  cancel(user: RequestUser, id: number, { pickId, meetingId }: MeetingDto) {
    return this.access.write(user, id, pickId, true, async (tx) => {
      const removed = await tx
        .delete(clubMeetings)
        .where(and(eq(clubMeetings.id, meetingId), eq(clubMeetings.pickId, pickId)))
        .returning({ id: clubMeetings.id });
      if (!removed.length) throw new ConflictException('The meeting changed.');
    });
  }
  attend(user: RequestUser, id: number, { pickId, meetingId, attending }: AttendanceDto) {
    return this.access.write(user, id, pickId, false, async (tx) => {
      const [row] = await tx
        .select({ id: clubMeetings.id })
        .from(clubMeetings)
        .where(and(eq(clubMeetings.id, meetingId), eq(clubMeetings.pickId, pickId), gt(clubMeetings.startsAt, new Date())));
      if (!row) throw new ConflictException('The meeting changed.');
      if (attending) await tx.insert(clubAttendees).values({ clubId: id, meetingId, userId: user.id }).onConflictDoNothing();
      else await tx.delete(clubAttendees).where(and(eq(clubAttendees.meetingId, meetingId), eq(clubAttendees.userId, user.id)));
    });
  }
}
