import { ENVE_DISCOVERY_MODES, type EnveDiscoveryMode } from '@bookorbit/types';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, NotContains } from 'class-validator';

export class DiscoverDto {
  @IsIn(ENVE_DISCOVERY_MODES)
  mode: EnveDiscoveryMode = 'all';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  @NotContains('\0')
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  q?: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  offset = 0;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 24;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10080)
  maxMinutes?: number;
}
