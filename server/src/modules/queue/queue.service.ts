import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ENVE_QUEUE_LIMIT, type EnveQueue } from '@bookorbit/types';
import { and, asc, eq, inArray, ne, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { LibraryScopeService } from '../../common/library-scope/library-scope.service';
import type { RequestUser } from '../../common/types/request-user';
import { buildContentFilterClauses } from '../../common/utils/content-filter-sql.utils';
import { loadEnveEditions } from '../../common/utils/enve-editions';
import { ScanGateway } from '../scanner/scan.gateway';
import { DB } from '../../db';
import type * as schema from '../../db/schema';
import { books, readingQueue } from '../../db/schema';

type Db = NodePgDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

@Injectable()
export class QueueService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly libraryScope: LibraryScopeService,
    private readonly gateway: ScanGateway,
  ) {}

  async list(user: RequestUser): Promise<EnveQueue> {
    const entries = await this.entries(this.db, user.id, await this.visibility(user));
    const ids = entries.filter((entry) => entry.visibleId !== null).map((entry) => entry.bookId);
    return { books: await loadEnveEditions(this.db, user.id, ids) };
  }

  async append(user: RequestUser, bookId: number): Promise<void> {
    const visible = await this.visibility(user);
    const added = await this.db.transaction(async (tx) => {
      const [book] = await tx
        .select({ id: books.id })
        .from(books)
        .where(and(eq(books.id, bookId), visible))
        .for('key share');
      if (!book) throw new NotFoundException('Book not found');
      await this.lock(tx, user.id);
      const entries = await this.entries(tx, user.id, visible);
      if (entries.some((entry) => entry.bookId === bookId)) return;

      if (entries.length === ENVE_QUEUE_LIMIT) {
        const stale = entries.find((entry) => entry.visibleId === null);
        if (!stale) throw new ConflictException(`Up next holds up to ${ENVE_QUEUE_LIMIT} books`);
        await this.deleteEntry(tx, user.id, stale.bookId);
      }

      const position = (entries.at(-1)?.position ?? 0) + 1;
      await tx.insert(readingQueue).values({ userId: user.id, bookId, position });
      return true;
    });
    if (added) this.gateway.emitQueueChanged(user.id);
  }

  async move(user: RequestUser, bookId: number, beforeBookId: number | null): Promise<void> {
    const visible = await this.visibility(user);
    const moved = await this.db.transaction(async (tx) => {
      await this.lock(tx, user.id);
      const entries = await this.entries(tx, user.id, visible);
      if (
        !entries.some((entry) => entry.visibleId === bookId) ||
        (beforeBookId !== null && !entries.some((entry) => entry.visibleId === beforeBookId))
      ) {
        throw new NotFoundException('Book not found in Up next');
      }
      if (bookId === beforeBookId) return;
      const ids = entries.map((entry) => entry.bookId).filter((id) => id !== bookId);
      ids.splice(beforeBookId === null ? ids.length : ids.indexOf(beforeBookId), 0, bookId);
      const position = sql<number>`array_position(${sql.param(ids)}::int[], ${readingQueue.bookId})`;
      const result = await tx
        .update(readingQueue)
        .set({ position })
        .where(and(eq(readingQueue.userId, user.id), ne(readingQueue.position, position)));
      return result.rowCount;
    });
    if (moved) this.gateway.emitQueueChanged(user.id);
  }

  async remove(user: RequestUser, bookId: number): Promise<void> {
    const removed = await this.db.transaction(async (tx) => {
      await this.lock(tx, user.id);
      return this.deleteEntry(tx, user.id, bookId);
    });
    if (removed) this.gateway.emitQueueChanged(user.id);
  }

  private async visibility(user: RequestUser) {
    const libraryIds = await this.libraryScope.visibleIdsOrAll(user);
    return and(
      eq(books.status, 'present'),
      libraryIds === null ? undefined : inArray(books.libraryId, libraryIds),
      ...(user.isSuperuser ? [] : buildContentFilterClauses(user.contentFilters, this.db)),
    );
  }

  private entries(db: Pick<Db, 'select'>, userId: number, visible: SQL | undefined) {
    return db
      .select({ bookId: readingQueue.bookId, position: readingQueue.position, visibleId: books.id })
      .from(readingQueue)
      .leftJoin(books, and(eq(books.id, readingQueue.bookId), visible))
      .where(eq(readingQueue.userId, userId))
      .orderBy(asc(readingQueue.position), asc(readingQueue.bookId))
      .limit(ENVE_QUEUE_LIMIT);
  }

  private async deleteEntry(tx: Tx, userId: number, bookId: number) {
    const result = await tx.delete(readingQueue).where(and(eq(readingQueue.userId, userId), eq(readingQueue.bookId, bookId)));
    return result.rowCount;
  }

  private async lock(tx: Tx, userId: number) {
    // Consolidation locks the books first, then the queues that reference them.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('reading_queue'), ${userId}::int)`);
  }
}
