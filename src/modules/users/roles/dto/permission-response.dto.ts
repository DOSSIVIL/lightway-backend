import { ApiProperty } from '@nestjs/swagger';

export class PermissionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'user:read' })
  code!: string;

  @ApiProperty({ example: 'user' })
  resource!: string;

  @ApiProperty({ example: 'read' })
  action!: string;

  @ApiProperty({ nullable: true })
  description!: string | null;
}
