import { ApiProperty } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class SendWelcomeDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ minLength: 8, maxLength: 72, required: false })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  temporaryPassword?: string;
}
