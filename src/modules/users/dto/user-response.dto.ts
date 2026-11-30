import { ApiProperty } from '@nestjs/swagger';
import { UserStatus } from '../../../shared/enums/user-status.enum.js';

export class UserResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Amina Mballa' })
  name!: string;

  @ApiProperty({ example: 'amina@example.com' })
  email!: string;

  @ApiProperty({ type: [Object] })
  roles!: Array<{
    code: string;
    label: string;
    level: number;
    expiresAt: Date | null;
  }>;

  @ApiProperty({ enum: UserStatus })
  status!: UserStatus;

  @ApiProperty()
  mustChangePassword!: boolean;

  @ApiProperty({ nullable: true })
  firstLoginAt!: Date | null;

  @ApiProperty({ nullable: true })
  lastLoginAt!: Date | null;

  @ApiProperty()
  loginCount!: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
