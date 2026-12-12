import { Controller, Get, Header } from '@nestjs/common';
import { ENVE_FEATURES, ENVE_LIBRARY, type EnveHearth } from '@bookorbit/types';

import { InteractiveOnly } from '../../common/decorators/api-key-policy.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import type { RequestUser } from '../../common/types/request-user';
import { ListeningService } from '../dashboard/listening.service';
import { EnveService } from './enve.service';

@Controller('enve')
export class EnveController {
  constructor(
    private readonly service: EnveService,
    private readonly listening: ListeningService,
  ) {}

  @Get('listening')
  @InteractiveOnly()
  @Header('Cache-Control', 'private, no-store')
  listen(@CurrentUser() user: RequestUser) {
    return this.listening.home(user);
  }

  @Get()
  @Public()
  @Header('Cache-Control', 'no-store')
  discover() {
    return { ...ENVE_LIBRARY, features: ENVE_FEATURES };
  }

  @Get('hearth')
  @InteractiveOnly()
  @Header('Cache-Control', 'private, no-store')
  hearth(@CurrentUser() user: RequestUser): Promise<EnveHearth> {
    return this.service.hearth(user);
  }
}
