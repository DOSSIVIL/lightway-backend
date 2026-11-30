import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, Matches } from 'class-validator';

export class AssignUserRoleDto {
  @ApiProperty({ example: 'AUTHORITY' })
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{1,49}$/)
  roleCode!: string;

  @ApiProperty({ required: false, example: '2027-12-31T23:59:59.000Z' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
