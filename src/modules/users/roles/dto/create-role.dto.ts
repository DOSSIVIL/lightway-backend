import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateRoleDto {
  @ApiProperty({ example: 'ROAD_MAINTENANCE' })
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{1,49}$/)
  code!: string;

  @ApiProperty({ example: 'Road Maintenance Officer' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  label!: string;

  @ApiProperty({ example: 'Reports and tracks road maintenance incidents.' })
  @IsString()
  @MaxLength(1000)
  description!: string;

  @ApiProperty({ minimum: 1, maximum: 99, example: 20 })
  @IsInt()
  @Min(1)
  @Max(99)
  level!: number;
}
