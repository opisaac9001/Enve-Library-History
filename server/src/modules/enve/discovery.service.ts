import { Inject, Injectable } from '@nestjs/common';
import { AUDIO_FORMAT_LIST, type EnveDiscovery, type EnveDiscoveryMode } from '@bookorbit/types';
import { and, desc, eq, exists, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { LibraryScopeService } from '../../common/library-scope/library-scope.service';
import { visibleIdsOrAllForPlace } from '../../common/library-visibility/library-visibility';
import type { RequestUser } from '../../common/types/request-user';
import { accentInsensitiveIlike, buildSearchPattern } from '../../common/utils/accent-insensitive-search.utils';
import { buildContentFilterClauses } from '../../common/utils/content-filter-sql.utils';
import { loadEnveEditions } from '../../common/utils/enve-editions';
import { READABLE_FORMATS } from '../../common/utils/resume-modes';
import { DB } from '../../db';
import type * as schema from '../../db/schema';
import { authors, bookAuthors, bookFiles, bookMetadata, bookNarrators, books, narrators } from '../../db/schema';
import type { DiscoverDto } from './dto/discover.dto';

const format = sql<string>`lower(${bookFiles.format})`;
const audio = inArray(format, AUDIO_FORMAT_LIST);
const readable = inArray(format, READABLE_FORMATS);

@Injectable()
export class DiscoveryService {
  constructor(
    @Inject(DB) private readonly db: NodePgDatabase<typeof schema>,
    private readonly libraryScope: LibraryScopeService,
  ) {}

  async discover(user: RequestUser, { mode, q, maxMinutes, offset, limit }: DiscoverDto): Promise<EnveDiscovery> {
    const libraryIds = await visibleIdsOrAllForPlace(this.libraryScope, user, 'shelves');
    if (libraryIds?.length === 0) return { books: [], hasMore: false };
    const visibility = user.isSuperuser ? [] : buildContentFilterClauses(user.contentFilters, this.db);
    const rows = await this.db
      .select({ id: books.id })
      .from(books)
      .where(
        and(
          eq(books.status, 'present'),
          libraryIds ? inArray(books.libraryId, libraryIds) : undefined,
          ...visibility,
          this.matchesMode(mode, maxMinutes),
          q ? this.matchesSearch(q) : undefined,
        ),
      )
      .orderBy(desc(books.addedAt), desc(books.id))
      .limit(limit + 1)
      .offset(offset);
    const ids = rows.slice(0, limit).map((row) => row.id);
    return { books: await loadEnveEditions(this.db, user.id, ids), hasMore: rows.length > limit };
  }

  private matchesMode(mode: EnveDiscoveryMode, maxMinutes?: number) {
    const files = (...conditions: SQL[]) =>
      this.db
        .select({ id: bookFiles.bookId })
        .from(bookFiles)
        .where(and(eq(bookFiles.bookId, books.id), eq(bookFiles.role, 'content'), ...conditions));
    const withAudio =
      maxMinutes === undefined
        ? exists(files(audio))
        : exists(
            files(audio)
              .groupBy(bookFiles.bookId)
              .having(sql`min(coalesce(${bookFiles.durationSeconds}, 0)) > 0 and sum(${bookFiles.durationSeconds}) <= ${maxMinutes * 60}`),
          );
    switch (mode) {
      case 'all':
        return maxMinutes === undefined ? exists(files(inArray(format, [...READABLE_FORMATS, ...AUDIO_FORMAT_LIST]))) : withAudio;
      case 'listen':
        return withAudio;
      case 'read-along':
        return and(exists(files(eq(format, 'epub'), eq(bookFiles.mediaOverlayAvailable, true))), maxMinutes === undefined ? undefined : withAudio);
      case 'paired':
      case 'read':
        return and(exists(files(readable)), mode === 'paired' || maxMinutes !== undefined ? withAudio : undefined);
    }
  }

  private matchesSearch(term: string) {
    const pattern = buildSearchPattern(term);
    const metadata = this.db
      .select({ id: bookMetadata.bookId })
      .from(bookMetadata)
      .where(or(accentInsensitiveIlike(bookMetadata.title, pattern), accentInsensitiveIlike(bookMetadata.seriesName, pattern)));
    const writtenBy = this.db
      .select({ id: bookAuthors.bookId })
      .from(bookAuthors)
      .innerJoin(authors, eq(authors.id, bookAuthors.authorId))
      .where(accentInsensitiveIlike(authors.name, pattern));
    const narratedBy = this.db
      .select({ id: bookNarrators.bookId })
      .from(bookNarrators)
      .innerJoin(narrators, eq(narrators.id, bookNarrators.narratorId))
      .where(accentInsensitiveIlike(narrators.name, pattern));
    return inArray(books.id, metadata.unionAll(writtenBy).unionAll(narratedBy));
  }
}
