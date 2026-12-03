import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { RegistrationPeriod } from '../../../shared/enums/registration-period.enum.js';

export class RegistrationStatsQueryDto {
  @ApiPropertyOptional({
    default: RegistrationPeriod.MONTH,
    enum: RegistrationPeriod,
  })
  @IsOptional()
  @IsEnum(RegistrationPeriod)
  period = RegistrationPeriod.MONTH;
}
