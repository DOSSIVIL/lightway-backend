import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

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

  /** Poids dans la hiérarchie : 10 (le plus bas) à 100. */
  @ApiProperty({ minimum: 10, maximum: 100, example: 20 })
  @IsInt()
  @Min(10)
  @Max(100)
  level!: number;

  @ApiProperty({ example: ['report:read', 'danger_point:read'], type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  permissionCodes!: string[];
}
