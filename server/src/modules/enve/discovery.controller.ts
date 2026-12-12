import { Controller, Get, Header, Query } from '@nestjs/common';
import type { EnveDiscovery } from '@bookorbit/types';

import { InteractiveOnly } from '../../common/decorators/api-key-policy.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../common/types/request-user';
import { DiscoveryService } from './discovery.service';
import { DiscoverDto } from './dto/discover.dto';

@Controller('enve')
export class DiscoveryController {
  constructor(private readonly service: DiscoveryService) {}

  @Get('discover')
  @InteractiveOnly()
  @Header('Cache-Control', 'private, no-store')
  discover(@CurrentUser() user: RequestUser, @Query() options: DiscoverDto): Promise<EnveDiscovery> {
    return this.service.discover(user, options);
  }
}
