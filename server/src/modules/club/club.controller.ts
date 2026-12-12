import { Body, Controller, Get, Post, Param, ParseIntPipe, Header, HttpCode } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../common/types/request-user';
import { InteractiveOnly } from '../../common/decorators/api-key-policy.decorator';
import { ClubService } from './club.service';
import { CreateClubDto, JoinClubDto, NominateDto, PickDto, StartReadDto, DiscussDto } from './dto/club.dto';

@Controller('clubs')
@InteractiveOnly()
export class ClubController {
  constructor(private readonly clubs: ClubService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() user: RequestUser) {
    return this.clubs.list(user);
  }

  @Get('reading/:bookId')
  @Header('Cache-Control', 'private, no-store')
  readingClubs(@CurrentUser() user: RequestUser, @Param('bookId', ParseIntPipe) bookId: number) {
    return this.clubs.readingClubs(user, bookId);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  room(@CurrentUser() user: RequestUser, @Param('id', ParseIntPipe) id: number) {
    return this.clubs.room(user, id);
  }

  @Post()
  create(@CurrentUser() user: RequestUser, @Body() input: CreateClubDto) {
    return this.clubs.create(user, input.name);
  }

  @Post('join')
  join(@CurrentUser() user: RequestUser, @Body() input: JoinClubDto) {
    return this.clubs.join(user, input.code);
  }

  @Post(':id/invite')
  @Header('Cache-Control', 'private, no-store')
  invite(@CurrentUser() user: RequestUser, @Param('id', ParseIntPipe) id: number) {
    return this.clubs.invite(user, id);
  }

  @Post(':id/nominate')
  nominate(@CurrentUser() user: RequestUser, @Param('id', ParseIntPipe) id: number, @Body() input: NominateDto) {
    return this.clubs.nominate(user, id, input.bookId);
  }

  @Post(':id/vote')
  @HttpCode(204)
  vote(@CurrentUser() user: RequestUser, @Param('id', ParseIntPipe) id: number, @Body() input: PickDto) {
    return this.clubs.vote(user, id, input.pickId);
  }

  @Post(':id/start')
  @HttpCode(204)
  start(@CurrentUser() user: RequestUser, @Param('id', ParseIntPipe) id: number, @Body() input: StartReadDto) {
    return this.clubs.start(user, id, input);
  }

  @Post(':id/discuss')
  @HttpCode(204)
  discuss(@CurrentUser() user: RequestUser, @Param('id', ParseIntPipe) id: number, @Body() input: DiscussDto) {
    return this.clubs.discuss(user, id, input);
  }
}
