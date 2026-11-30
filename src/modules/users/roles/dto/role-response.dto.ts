import { ApiProperty } from '@nestjs/swagger';

export class RoleResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'AUTHORITY' })
  code!: string;

  @ApiProperty({ example: 'Autorité (Gendarmerie / Police)' })
  label!: string;

  @ApiProperty({ example: 60 })
  level!: number;

  @ApiProperty({ example: true })
  isSystem!: boolean;

  @ApiProperty({ nullable: true })
  description!: string | null;

  @ApiProperty({ type: [String] })
  permissions!: string[];
}
