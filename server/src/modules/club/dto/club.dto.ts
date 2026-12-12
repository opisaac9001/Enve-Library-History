import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { CLUB_CHECKPOINTS } from '@bookorbit/types';

function trim({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim() : value;
}

export class CreateClubDto {
  @Transform(trim) @IsString() @Length(1, 80) name: string;
}
export class JoinClubDto {
  @Matches(/^[a-f0-9]{32}$/) code: string;
}
export class NominateDto {
  @IsInt() @Min(1) @Max(2147483647) bookId: number;
}
export class PickDto {
  @IsInt() @Min(1) @Max(2147483647) pickId: number;
}
export class StartReadDto extends PickDto {
  @IsOptional() @IsISO8601({ strict: true }) finishBy?: string;
}
export class DiscussDto extends PickDto {
  @IsIn(CLUB_CHECKPOINTS) checkpoint: number;
  @Transform(trim) @IsString() @Length(1, 2000) body: string;
}
