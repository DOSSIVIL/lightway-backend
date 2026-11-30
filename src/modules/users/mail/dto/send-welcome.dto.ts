import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class SendWelcomeDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId!: string;
}
