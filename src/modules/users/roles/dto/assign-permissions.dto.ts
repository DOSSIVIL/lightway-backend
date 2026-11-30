import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsString, MaxLength } from 'class-validator';

export class AssignPermissionsDto {
  @ApiProperty({ example: ['danger_point:read', 'report:read'], type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  permissionCodes!: string[];
}
